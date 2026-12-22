import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { translateCatalog, updateTranslations, validZh } from "../scripts/translate.mjs";

const rows = (...descriptions) => descriptions.map((description, index) => ({
  fullName: "owner/app-" + index, description, descriptionZh: null,
}));

test("种子项目均含中文简介，自动补译后允许缓存的原文随上游更新", async () => {
  const data = new URL("../data/", import.meta.url);
  const seed = JSON.parse(await readFile(new URL("seed.json", data), "utf8"));
  const cache = JSON.parse(await readFile(new URL("translations.json", data), "utf8"));
  for (const repo of seed.repos) {
    const entry = cache[repo.fullName];
    assert.ok(entry.source?.trim());
    assert.match(entry.zh, /\p{Script=Han}/u);
    if (entry.source !== repo.description) assert.ok(repo.descriptionZh?.trim());
  }
});

test("已有中文、空简介、非英语内容和已校订条目不会被模型覆盖", async () => {
  const repos = rows("中文原文", " ", "チェック用", "A tool", "A new version 🚀 https://example.org", "https://example.org");
  repos[4].descriptionZh = "旧版";
  const prior = { "owner/app-3": { source: "A tool", zh: "已校订" }, "owner/app-4": { source: "Old", zh: "旧版" } };
  const { catalog, cache } = await translateCatalog({ repos }, prior, async texts => {
    assert.deepEqual(texts, ["A new version"]);
    return ["新版本"];
  });
  assert.deepEqual(catalog.repos.map(r => r.descriptionZh), ["中文原文", null, null, "已校订", "新版本", null]);
  assert.deepEqual(cache["owner/app-4"], { source: repos[4].description, zh: "新版本", machine: true });
  assert.equal(prior["owner/app-4"].zh, "旧版");
  assert.equal(repos[4].descriptionZh, "旧版");
  await translateCatalog(catalog, cache, async () => assert.fail("不得重复翻译"));
});

test("机器翻译拒绝英文残留、异常重复、下载地址、标签与数值改写", () => {
  for (const text of ["Test", "测试 tests the speed of the system", "工具工具工具", "你好 https://foo.test", "输出<script>", "升级到 v3", null]) {
    assert.equal(validZh("A simple tool", text), false);
  }
  assert.equal(validZh("For Python 3.12", "适用于 Python 3.12"), true);
});

test("限制每批数量，新增优先且其余队列轮换", async () => {
  const repos = rows(...Array.from({ length: 10 }, (_, i) => "Sample tool " + i));
  async function run(generatedAt) {
    let inputs;
    await translateCatalog({ generatedAt, repos, added: ["owner/app-9"] }, {}, items => {
      inputs = items;
      return items.map(() => "");
    }, 3);
    assert.equal(inputs.length, 3);
    assert.equal(inputs[0], "Sample tool 9");
    return inputs;
  }
  assert.notDeepEqual(await run("2026-12-21"), await run("2026-12-22"));
});

test("错位响应不写文件，部分合格时仅保留有效翻译并更新待译清单", async t => {
  const dir = new URL("./.tmp-" + randomUUID() + "/", import.meta.url);
  await mkdir(dir);
  t.after(() => rm(dir, { recursive: true, force: true }));
  const repos = rows("Text editor", "Data tool", "");
  const read = async file => JSON.parse(await readFile(new URL(file, dir), "utf8"));
  await writeFile(new URL("repos.json", dir), JSON.stringify({ repos }));
  await writeFile(new URL("translations.json", dir), "{}");
  await assert.rejects(updateTranslations(dir, () => ["编辑器"]), /行数/);
  assert.deepEqual(await read("repos.json"), { repos });
  assert.deepEqual(await read("translations.json"), {});
  const stats = await updateTranslations(dir, () => ["文本编辑器", "Data tool"]);
  assert.deepEqual(stats, { original: 0, attempted: 2, translated: 1, pending: 1 });
  assert.deepEqual((await read("translation-queue.json")).untranslated, ["owner/app-1"]);
  assert.equal((await read("repos.json")).repos[0].descriptionZh, "文本编辑器");
  assert.deepEqual(Object.keys(await read("translations.json")), ["owner/app-0"]);
});
