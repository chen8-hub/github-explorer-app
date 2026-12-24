import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { scanSkills, validateSources } from "../scripts/scan-skills.mjs";

const anthropic = "anthropics/skills";
const vercel = "vercel-labs/agent-skills";
const sha = "b".repeat(40);
const tree = "d".repeat(40);
const blob = (path, size = 100, mode = "100644") => ({path:"skills/" + path, mode, type:"blob", size});
const seedRow = id => ({repo:anthropic, ref:"main", id, path:"skills/" + id, files:null, hasScripts:null});
const seed = {version:1, sources:[seedRow("alpha")]};

async function fixture(t, data = seed) {
  const dir = await mkdtemp(join(tmpdir(), "skill-index-"));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = pathToFileURL(join(dir, "skill-sources.json"));
  await writeFile(file, JSON.stringify(data));
  const read = () => readFile(file, "utf8");
  const urls = [], delays = [];
  const scan = (override = () => {}) => scanSkills({
    file, profiles:false, token:"unit-test", wait:ms => delays.push(ms),
    request(url, options) {
      assert.equal(url.origin, "https://api.github.com");
      assert.equal(options.redirect, "error");
      assert.equal(options.headers.Authorization, "Bearer unit-test");
      urls.push(url.pathname + url.search);
      const repo = url.pathname.startsWith("/repos/" + anthropic) ? anthropic : vercel;
      const route = url.pathname.slice(("/repos/" + repo).length);
      let value;
      if (!route) value = {full_name:repo, private:false, visibility:"public", default_branch:"release/v1"};
      else if (route === "/commits") {
        assert.equal(url.searchParams.get("sha"), "release/v1");
        assert.equal(url.searchParams.get("per_page"), "1");
        value = [{sha, commit:{tree:{sha:tree}}}];
      } else {
        assert.equal(route, "/git/trees/" + tree);
        assert.equal(url.searchParams.get("recursive"), "1");
        value = {sha:tree, truncated:false, tree:[
          blob("beta/scripts/publish.py"), blob("beta/SKILL.md"),
          blob("alpha/SKILL.md"), blob("alpha/assets/template.md"), blob("alpha.zip"),
          blob("empty/SKILL.md", 0), blob("linked/SKILL.md", 100, "120000"),
          blob("large/SKILL.md", 300000), blob("nested/other/SKILL.md"),
          blob("../SKILL.md"), blob("foo\u0022bar/SKILL.md"),
          blob("alpha/../../../fake.js"), blob("alpha/not-regular", 20, "120000"),
        ]};
      }
      return override(repo, route, value) ?? Response.json(value);
    },
  });
  return {file, read, scan, urls, delays};
}

test("逐仓固定提交，仅列目录元数据，允许同名 Skill，按仓库区分作者 ZIP", async t => {
  const {read, scan, urls, delays} = await fixture(t);
  assert.equal(await scan(), 4);
  assert.equal(urls.length, 6);
  assert.deepEqual(delays, Array(5).fill(1000));
  const expected = {version:1, sources:[anthropic,vercel].flatMap(repo => [
    {repo, ref:sha, path:"skills/alpha", id:"alpha", files:2, hasScripts:false, hasZip:repo===vercel},
    {repo, ref:sha, path:"skills/beta", id:"beta", files:2, hasScripts:true, hasZip:false},
  ])};
  const saved = await read();
  assert.deepEqual(JSON.parse(saved), expected);
  await scan();
  assert.equal(await read(), saved);
});

test("忽略空包、符号链接和不同目录的 ZIP", async t => {
  const {read, scan} = await fixture(t);
  for (const bad of [blob("alpha.zip", 0), blob("alpha.zip", 100, "120000"), blob("archive/alpha.zip")]) {
    await scan((repo, route, value) => {
      if (repo === vercel && value.tree) {
        value.tree = value.tree.filter(x => !x.path.endsWith(".zip")).concat(bad);
      }
    });
    assert.equal(JSON.parse(await read()).sources.some(s => s.hasZip), false);
  }
});

test("第二个来源失败、目录残缺、版本不符、私有仓库和超限均不覆盖已保存数据", async t => {
  const {read, scan} = await fixture(t);
  await scan();
  const saved = await read();
  for (const fail of [
    (route, data) => {if (!route) data.private = true;},
    (route, data) => {if (!route) data.full_name = "other/untrusted";},
    (route, data) => {if (route === "/commits") data[0].sha = "../main";},
    (route, data) => {if (data.tree) data.truncated = true;},
    (route, data) => {if (data.tree) data.sha = sha;},
    (route, data) => {if (data.tree) data.tree.push(data.tree[0]);},
    (route, data) => {if (data.tree) data.tree = [blob("only/SKILL.md")];},
    (route, data) => {if (data.tree) data.tree = [blob("only/README.md")];},
    () => new Response("", {status:429}),
    () => new Response("{}", {headers:{"content-length":"2000000"}}),
    () => new Response(" ".repeat(1024 * 1024 + 1)),
    () => {throw new Error("offline");},
  ]) {
    await assert.rejects(scan((repo, route, data) => repo === vercel ? fail(route, data) : undefined));
    assert.equal(await read(), saved);
  }
});

test("不允许不完整或夹带额外字段的目录提交，逐条检查来源与路径", async t => {
  const {read, scan} = await fixture(t);
  validateSources(seed, true);
  assert.throws(() => validateSources(seed));
  await scan();
  const good = JSON.parse(await read());
  validateSources(good);
  for (const bad of [
    {path:"skills/../../foo"}, {repo:"bad/repo"}, {id:"alpha#"}, {ref:"main"},
    {hasZip:true}, {hasScripts:null}, {files:0}, {url:"https://example.com"},
    {ref:"1".repeat(40)}, {id:"beta",path:"skills/beta"},
  ]) {
    const mutated = structuredClone(good);
    Object.assign(mutated.sources[0], bad);
    assert.throws(() => validateSources(mutated));
  }
  assert.throws(() => validateSources({version:1, sources:good.sources.slice(0,2)}));
});
