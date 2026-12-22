import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { buildSnapshot, collectRepos, githubSearch, updateData } from "../scripts/fetch-data.mjs";

function item(id, stars = 12000) {
  return {
    id, private: false, visibility: "public",
    owner: { login: "org" }, name: `repo${id}`, full_name: `org/repo${id}`,
    html_url: `https://github.com/org/repo${id}`, description: `Tool ${id}`, stargazers_count: stars,
  };
}

const result = (items, total_count = items.length) => ({ incomplete_results: false, items, total_count });

test("完整收录超过 1000 条，含同星项目、万星边界与百万星以上项目", async () => {
  const rows = Array.from({ length: 1630 }, (_, i) => item(i + 1, 10001 + Math.floor(i / 2)));
  rows.push(item(2000, 1800000));
  const repos = await collectRepos((query, page = 1) => {
    assert.match(query, /is:public fork:true/);
    assert.ok(page <= 10);
    const [, low, high] = query.match(/stars:(?:>=)?(\d+)(?:\.\.(\d+))?/);
    const matches = rows.filter(r => r.stargazers_count >= Number(low) && (!high || r.stargazers_count <= Number(high)));
    return result(matches.slice((page - 1) * 100, page * 100), matches.length);
  });
  assert.equal(repos.length, rows.length);
  assert.equal(repos[0].githubId, 2000);
  assert.equal(repos.at(-1).stars, 10001);
  assert.equal(new Set(repos.map(r => r.githubId)).size, rows.length);
});

test("拒绝空集、重复、缺页、跨区间遗漏、非公开及不合格数据", async () => {
  await assert.rejects(collectRepos(() => result([])), /为空/);
  await assert.rejects(collectRepos(() => result([item(1), item(1)])), /分页不完整/);
  await assert.rejects(collectRepos(() => result([item(1)], 2)), /分页不完整/);
  await assert.rejects(collectRepos(q => q.includes(">=10001") ? result([item(1)], 1001) : result([item(1)])), /全量校验/);
  await assert.rejects(collectRepos(() => result([{ ...item(1), private: true }])), /非公开/);
  await assert.rejects(collectRepos(() => result([{ ...item(1), visibility: "internal" }])), /非公开/);
  await assert.rejects(collectRepos(() => result([item(1, 10000)])), /不符合条件/);
});

test("搜索遵守 Retry-After，重试网络、5xx 和超时残缺响应", async () => {
  let count = 0;
  const delays = [];
  const search = githubSearch({
    wait: ms => delays.push(ms),
    request: (url, options) => {
      assert.equal(url.origin, "https://api.github.com");
      assert.equal(url.searchParams.get("page"), "3");
      assert.equal(options.redirect, "error");
      if (++count === 1) return new Response("", { status: 429, headers: { "retry-after": "42" } });
      if (count === 2) throw new Error("network");
      if (count === 3) return new Response("", { status: 503 });
      if (count === 4) return Response.json({ ...result([]), incomplete_results: true });
      return Response.json(result([item(1)]));
    },
  });
  assert.equal((await search("test", 3)).items[0].id, 1);
  assert.equal(delays.length, 4);
  assert.ok(delays[0] >= 41000);
});

test("持续返回残缺结果时停止重试", async () => {
  let requests = 0;
  const search = githubSearch({
    wait: () => {},
    request: () => {
      requests++;
      return Response.json({ ...result([]), incomplete_results: true });
    },
  });
  await assert.rejects(search("test"), /结果不完整/);
  assert.equal(requests, 5);
});

test("按仓库 ID 跟踪改名和新增，原文变动时清除旧译文并入队", async () => {
  const fresh = await collectRepos(() => result([item(1), item(2), item(3), item(4), { ...item(5), description: null }]));
  const previous = { repos: [
    { ...fresh[0], fullName: "org/old", descriptionZh: "工具一" },
    { ...fresh[1], description: "outdated", descriptionZh: "失效译文" },
  ] };
  const { catalog, queue } = buildSnapshot(fresh, { previous, translations: {
    "org/repo2": { source: "outdated", zh: "失效译文" },
    "org/repo3": { source: fresh[2].description, zh: "工具三" },
    "org/repo4": "旧格式译文",
  } });
  assert.deepEqual(catalog.repos.map(r => r.descriptionZh), ["工具一", null, "工具三", "旧格式译文", null]);
  assert.deepEqual(catalog.added, ["org/repo3", "org/repo4", "org/repo5"]);
  assert.deepEqual(queue.untranslated, ["org/repo2"]);
  assert.equal(queue.totalCollected, 5);
  assert.equal(queue.untranslatedCount, 1);
  assert.throws(() => buildSnapshot(fresh.slice(0, 1), { previous }), /下降/);
});

test("按 UTC 日期计算净增，允许下降、零增长，缺少基线时为 null", async () => {
  const now = new Date("2026-01-02T00:30:00Z");
  const fresh = await collectRepos(() => result([item(1), item(2)]));
  const previous = { generatedAt: "2026-01-01T00:30:00Z", repos: [{ ...fresh[0], stars: 12005 }] };
  const { catalog, history } = buildSnapshot(fresh, { now, previous, history: {
    "2025-12-25": { 1: 11000 },
    "2025-12-26": { 1: 11820 },
    "2025-12-30": { 1: 12000 },
    "2025-12-31": { 2: 11000 },
  } });
  assert.deepEqual(catalog.repos[0].starDelta, { "1d": -5, "3d": 0, "7d": 180 });
  assert.deepEqual(catalog.repos[1].starDelta, { "1d": null, "3d": null, "7d": null });
  assert.equal(history["2025-12-25"], undefined);
  assert.equal(history["2026-01-02"][1], 12000);
});

test("同日无变动不改时间戳，抓取失败或缓存损坏不覆盖已有数据", async t => {
  const folder = await mkdtemp(join(tmpdir(), "github-explorer-test-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const dir = pathToFileURL(folder + sep);
  const files = ["repos.json", "star-history.json", "translation-queue.json"];
  const read = () => Promise.all(files.map(file => readFile(new URL(file, dir), "utf8")));
  const search = () => result([item(1)]);
  await updateData(search, dir, new Date("2026-02-01T12:00:00Z"));
  const saved = await read();
  await updateData(search, dir, new Date("2026-02-01T15:00:00Z"));
  assert.deepEqual(await read(), saved);
  await assert.rejects(updateData(() => result([]), dir), /为空/);
  assert.deepEqual(await read(), saved);
  await writeFile(new URL("translations.json", dir), "{");
  await assert.rejects(updateData(search, dir), SyntaxError);
  assert.deepEqual(await read(), saved);
});
