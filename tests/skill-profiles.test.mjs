import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { scanSkills, validateSources } from "../scripts/scan-skills.mjs";
import {
  extractProfile, translateProfiles, translationQueueForSkills, validateProfile,
} from "../scripts/skill-profiles.mjs";

const anthropic = "anthropics/skills";
const vercel = "vercel-labs/agent-skills";
const summary = "Compare invoice totals.";
const usage = "Use when checking expenses.";
const document = text => "---\nname: review\ndescription: " + text + "\n---\n";
const gitBlob = content => {
  const bytes = Buffer.from(content);
  const sha = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
  return {sha, size:bytes.length, encoding:"base64", content:bytes.toString("base64")};
};

// 两个来源可以有同名目录。请求只由内存里的文件生成，扫描使用默认的简介同步流程。
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "skill-profiles-"));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = pathToFileURL(join(dir, "skill-sources.json"));
  const read = () => readFile(file, "utf8");
  const save = data => writeFile(file, JSON.stringify(data, null, 2) + "\n");
  await save({version:1, sources:[
    {repo:anthropic, ref:"main", id:"review", path:"skills/review", files:null, hasScripts:null},
  ]});
  const docs = {
    [anthropic]:{review:document(summary + " " + usage)},
    [vercel]:{review:document("检查网页配色。适合发布前复核。")},
  };
  const blobs = [];
  let version = 0;
  function scan(override = () => {}) {
    blobs.length = 0;
    const ref = (++version).toString(16).padStart(40,"0");
    const tree = "f".repeat(40);
    return scanSkills({file, wait:() => {}, request(url, options) {
      assert.equal(url.origin, "https://api.github.com");
      assert.equal(options.redirect, "error");
      const repo = Object.keys(docs).find(repo => url.pathname.startsWith("/repos/" + repo));
      assert.ok(repo);
      const route = url.pathname.slice(("/repos/" + repo).length);
      const files = Object.entries(docs[repo]).map(([id, content]) => ({id, ...gitBlob(content)}));
      if (!route) return Response.json({full_name:repo, private:false, visibility:"public", default_branch:"main"});
      if (route === "/commits") return Response.json([{sha:ref, commit:{tree:{sha:tree}}}]);
      if (route === "/git/trees/" + tree) return Response.json({
        sha:tree, truncated:false, tree:files.map(({id, sha, size}) => ({
          path:"skills/" + id + "/SKILL.md", type:"blob", mode:"100644", sha, size,
        })),
      });
      const blob = files.find(b => route === "/git/blobs/" + b.sha);
      assert.ok(blob, "只按目录树里的说明文件版本取回正文");
      blobs.push([repo, blob.id]);
      return override(repo, blob) ?? Response.json(blob);
    }});
  }
  return {docs, blobs, scan, read, save};
}

test("折行说明与场景标题可提取，优先使用明确的触发条件", () => {
  const folded = "\uFEFF---\r\ndescription: >-\r\n  Compare invoice\r\n  totals. More details. " + usage +
    "\r\nlicense: MIT\r\n---\r\n# Title\r\n## When to use\r\n- Other notes.";
  assert.deepEqual(extractProfile(folded), {summary, usage});
  assert.deepEqual(extractProfile(document(summary) + "## Use cases\n\n- Check claims."), {
    summary, usage:"Check claims.",
  });
  assert.deepEqual(extractProfile("# 订单管理\n\n核对订单明细并标记异常金额。\n\n## 适用场景\n- 月底核对账单"), {
    summary:"核对订单明细并标记异常金额。", usage:"月底核对账单",
  });
});

test("metadata 后的冒号不会被误判为地址，正文回退跳过代码块及其中的伪场景标题", () => {
  const description = "Extract metadata: compare documents.";
  const profile = extractProfile(document(description));
  assert.deepEqual(profile, {summary:description});
  validateProfile({...profile, blob:"a".repeat(40)});
  for (const fence of ["```", "~~~"]) {
    const snippet = [
      "# Manual", fence + "bash", "echo this is a snippet", "## Use cases", "echo example",
      fence, "    echo indented code", "\techo tabbed code", "",
    ].join("\n");
    assert.equal(extractProfile(snippet), null);
    assert.deepEqual(extractProfile(snippet + summary + "\n## When to use\n" + usage), {summary, usage});
  }
});

test("首次扫描与新增目录均补全简介，同名 Skill 分仓缓存，仓库换提交不重复读取", async t => {
  const {docs, blobs, scan, read} = await fixture(t);
  assert.equal(await scan(), 2);
  assert.deepEqual(blobs, [[anthropic,"review"], [vercel,"review"]]);
  const initial = JSON.parse(await read());
  validateSources(initial);
  assert.deepEqual(initial.sources.map(s => s.profile), [
    {blob:gitBlob(docs[anthropic].review).sha, summary, usage},
    {blob:gitBlob(docs[vercel].review).sha, summary:"检查网页配色。", usage:"适合发布前复核。"},
  ]);
  assert.equal(await scan(), 2);
  assert.deepEqual(blobs, []);
  assert.notEqual(JSON.parse(await read()).sources[0].ref, initial.sources[0].ref);
  docs[vercel].export = document("导出审阅结果。适合团队交接。");
  assert.equal(await scan(), 3);
  assert.deepEqual(blobs, [[vercel,"export"]]);
  assert.equal(JSON.parse(await read()).sources.find(s => s.id === "export").profile.usage, "适合团队交接。");
});

test("上游修改场景后只读变化的文件，保留原摘要译文并只重译场景", async t => {
  const {docs, blobs, scan, read, save} = await fixture(t);
  await scan();
  const initial = JSON.parse(await read());
  assert.equal(await translateProfiles(initial.sources, texts => {
    assert.deepEqual(texts, [summary, usage]);
    return ["对比发票总额。", "适合检查支出。"];
  }), 2);
  await save(initial);
  docs[anthropic].review = document(summary + " Use when checking receipts.");
  await scan();
  assert.deepEqual(blobs, [[anthropic,"review"]]);
  const data = JSON.parse(await read());
  const p = data.sources[0].profile;
  assert.equal(p.revised, true);
  assert.equal(p.summaryZh, "对比发票总额。");
  assert.ok(!Object.hasOwn(p, "usageZh"));
  assert.deepEqual(translationQueueForSkills(data.sources), [[p,"usage"]]);
  assert.equal(await translateProfiles(data.sources, texts => {
    assert.deepEqual(texts, ["Use when checking receipts."]);
    return ["适合核对收据。"];
  }), 1);
  validateSources(data);
  await save(data);
  await scan();
  assert.deepEqual(blobs, []);
  assert.deepEqual(JSON.parse(await read()).sources[0].profile, p);
});

test("后一个仓库说明响应损坏、内容不符或原文不可用时，保留整份旧目录", async t => {
  const {docs, scan, read} = await fixture(t);
  await scan();
  const original = await read();
  docs[anthropic].review = document("Summarize monthly invoices.");
  docs[vercel].review = document("检查表格内的数字格式和计量单位。");
  for (const fail of [
    () => new Response("", {status:429}),
    blob => {blob.sha = "0".repeat(40);},
    blob => {blob.encoding = "utf-8";},
    blob => {blob.size++;},
    blob => {blob.size = 256 * 1024 + 1;},
    blob => {blob.content = Buffer.alloc(blob.size, 65).toString("base64");},
  ]) {
    await assert.rejects(scan((repo, blob) => repo === vercel ? fail(blob) : undefined));
    assert.equal(await read(), original);
  }
  for (const content of [Buffer.from([0xc3,0x28]), "# No summary", document("<script>bad</script>")]) {
    docs[vercel].review = content;
    await assert.rejects(scan());
    assert.equal(await read(), original);
  }
});

test("相同原文合并翻译，失败和低质量结果待重试，已译及中文原文跳过", async () => {
  const sources = [
    {profile:{summary, usage}}, {profile:{summary}},
    {profile:{summary:"核对报销记录。"}}, {},
  ];
  const before = structuredClone(sources);
  await assert.rejects(translateProfiles(sources, () => ["少一条"]), /数量/);
  await assert.rejects(translateProfiles(sources, async () => {throw Error("offline");}), /offline/);
  assert.deepEqual(sources, before);
  assert.equal(await translateProfiles(sources, texts => {
    assert.deepEqual(texts, [summary, usage]);
    return ["比较发票总额。", "适合报销 3 次。"];
  }), 2);
  assert.equal(await translateProfiles(sources, () => ["点击 https://example.test"]), 0);
  assert.equal(await translateProfiles(sources, texts => {
    assert.deepEqual(texts, [usage]);
    return ["适合核对报销记录。"];
  }), 1);
  assert.equal(await translateProfiles(sources, () => assert.fail("不应重复调用模型")), 0);
});

test("外部文本去掉链接和格式，限制长度，拒绝控制符、标签、可执行地址和额外字段", () => {
  const linked = document("Use [**reports**](https://example.test/manual) and CSV. When checking invoices.");
  assert.deepEqual(extractProfile(linked), {summary:"Use reports and CSV.", usage:"When checking invoices."});
  const long = extractProfile(document("报销".repeat(149) + "💡再补充更多细节")).summary;
  assert.ok(long.length <= 300 && long.endsWith("…") && long.isWellFormed());
  const valid = {blob:"a".repeat(40), summary, usage};
  validateProfile(valid);
  for (const text of ["<img>", "格式\u202e逆转", "javascript:alert(1)", "data:text/html", "\0破损"]) {
    assert.equal(extractProfile(document(text)), null);
    for (const key of ["summary","usage","summaryZh","usageZh"]) {
      assert.throws(() => validateProfile({...valid, [key]:text}));
    }
  }
  for (const extra of [{blob:"main"}, {url:"https://example.test"}, {summary:"长".repeat(301)}, {usageZh:"错误数字 123"}]) {
    assert.throws(() => validateProfile({...valid, ...extra}));
  }
});

test("保留 JSX 组件名，拒绝把技术名词译成普通词，等待后续补译", async () => {
  const profile = extractProfile(document("Use React <ViewTransition> to animate page changes."));
  assert.equal(profile.summary,"Use React ViewTransition to animate page changes.");
  const rows=[{profile}];
  assert.equal(await translateProfiles(rows,()=>["使用反应和视图转换实现页面动画。"]),0);
  assert.equal(await translateProfiles(rows,()=>["使用 React ViewTransition 实现页面动画。"]),1);
  const code=[{profile:{summary:"Use addTransitionType for navigation."}}];
  assert.equal(await translateProfiles(code,()=>["使用添加转换类型来导航。"]),0);
  assert.equal(await translateProfiles(code,()=>["使用 addTransitionType 设置导航动画。"]),1);
});
