import { test } from "node:test";
import assert from "node:assert/strict";
import { buildQuery, searchUrl, normalizeRepo, inCategory, formatCount, safeGithubUrl, safeDownloadUrl, sourceDownloadUrls, normalizeRelease, formatBytes, installHints, detailIntro, suitableScenes, mergeRepos, parseFullName } from "../src/lib.js";

test("总榜查询限定 star 过万并按 star 排序", () => {
  const q = buildQuery({ tab: "total" });
  assert.match(q.q, /stars:>10000/);
  assert.equal(q.sort, "stars");
});
test("7天榜带 pushed 日期，最新榜按更新排序", () => {
  const now = new Date("2026-12-22T00:00:00Z");
  assert.match(buildQuery({ tab: "7d" }, now).q, /pushed:>=2026-12-15/);
  assert.equal(buildQuery({ tab: "latest" }, now).sort, "updated");
});
test("分类与关键词进入查询", () => {
  const q = buildQuery({ category: "ai", keyword: "agent" });
  assert.match(q.q, /topic:ai/);
  assert.match(q.q, /agent/);
  assert.match(searchUrl({}), /^https:\/\/api\.github\.com\/search\/repositories\?/);
});
test("normalizeRepo 规范化 API 条目", () => {
  const r = normalizeRepo({ id: 1, name: "x", full_name: "a/x", owner: { login: "a" }, html_url: "https://github.com/a/x", stargazers_count: 12345, forks_count: 3, topics: ["ai"] });
  assert.equal(r.fullName, "a/x");
  assert.equal(r.stars, 12345);
  assert.equal(inCategory(r, "ai"), true);
  assert.equal(inCategory(r, "game"), false);
});
test("formatCount", () => {
  assert.equal(formatCount(570490), "57万");
  assert.equal(formatCount(1500), "1.5k");
  assert.equal(formatCount(42), "42");
});

test("safeGithubUrl 只放行 github.com https 链接", () => {
  assert.equal(safeGithubUrl("https://github.com/a/x"), "https://github.com/a/x");
  assert.equal(safeGithubUrl("javascript:alert(1)"), "#");
  assert.equal(safeGithubUrl("https://evil.example/a"), "#");
  assert.equal(safeGithubUrl("http://github.com/a/x"), "#");
  const r = normalizeRepo({ fullName: "a/x", htmlUrl: "javascript:alert(1)", topics: ["ai", 123], evil: "<script>" });
  assert.equal(r.htmlUrl, "#");
  assert.deepEqual(r.topics, ["ai"]);
  assert.equal("evil" in r, false);
});

test("源码包直链走 codeload 官方域名，无需登录", () => {
  const urls = sourceDownloadUrls({ fullName: "a/b", defaultBranch: "main" });
  assert.equal(urls[0].url, "https://codeload.github.com/a/b/zip/refs/heads/main");
  assert.match(urls[1].url, /tar\.gz\/refs\/heads\/main$/);
  assert.match(sourceDownloadUrls({ fullName: "a/b" })[0].url, /zip\/HEAD$/);
  assert.deepEqual(sourceDownloadUrls({ fullName: "../evil" }), []);
  assert.equal(parseFullName("a/b/c"), null);
});
test("safeDownloadUrl 只放行 GitHub 官方下载域名", () => {
  assert.match(safeDownloadUrl("https://objects.githubusercontent.com/x/y.apk"), /^https:/);
  assert.match(safeDownloadUrl("https://release-assets.githubusercontent.com/x"), /^https:/);
  assert.equal(safeDownloadUrl("https://evil.example/x.apk"), "#");
  assert.equal(safeDownloadUrl("javascript:alert(1)"), "#");
  assert.equal(safeDownloadUrl("http://codeload.github.com/a/b"), "#");
});
test("normalizeRelease 资产白名单与大小格式化", () => {
  const rel = normalizeRelease({ tag_name: "v1.0", html_url: "https://github.com/a/b/releases/v1.0",
    zipball_url: "https://api.github.com/repos/a/b/zipball/v1.0",
    assets: [
      { name: "app.apk", size: 5242880, download_count: 12, browser_download_url: "https://github.com/a/b/releases/download/v1.0/app.apk" },
      { name: "evil.exe", size: 1, browser_download_url: "https://evil.example/evil.exe" },
    ] });
  assert.equal(rel.assets.length, 1);
  assert.equal(rel.assets[0].name, "app.apk");
  assert.equal(rel.sourceZipUrl, "https://codeload.github.com/a/b/zip/refs/tags/v1.0");
  assert.equal(formatBytes(5242880), "5 MB");
});
test("详情介绍/场景/安装提示只依据真实字段", () => {
  const r = normalizeRepo({ id: 1, name: "x", full_name: "a/x", owner: { login: "a" }, description: "A tool", language: "Python", stargazers_count: 20000, topics: ["ai"], default_branch: "main" });
  assert.match(detailIntro(r, "一个工具")[0], /一个工具/);
  assert.ok(suitableScenes(r).some((x) => x.includes("AI")));
  assert.ok(installHints(r).some((h) => h.command?.includes("git clone https://github.com/a/x.git")));
  assert.ok(installHints(r).some((h) => h.command?.includes("requirements.txt")));
});
test("mergeRepos 去重、新项目录入、保留译文、未译队列", () => {
  const existing = [{ githubId: 1, fullName: "a/old", description: "old", descriptionZh: "旧译文", stars: 10001 }];
  const fresh = [
    { githubId: 1, fullName: "a/old", description: "old", descriptionZh: null, stars: 11000 },
    { githubId: 2, fullName: "b/new", description: "brand new", descriptionZh: null, stars: 10002 },
    { githubId: 3, fullName: "c/zh", description: "has zh", descriptionZh: null, stars: 10003 },
  ];
  const { repos, added, untranslated } = mergeRepos(existing, fresh, { "c/zh": "已有译文" });
  assert.equal(repos.length, 3);
  assert.deepEqual(added.sort(), ["b/new", "c/zh"]);
  assert.equal(repos.find((r) => r.fullName === "a/old").descriptionZh, "旧译文");
  assert.deepEqual(untranslated, ["b/new"]);
});
