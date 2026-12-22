#!/usr/bin/env node
// 全量抓取 star>10000 的 GitHub 项目到 data/repos.json。
// GitHub Search API 单次查询最多返回 1000 条，这里按 star 区间递归切分绕过上限。
// 用法：node scripts/fetch-data.mjs   （可选环境变量 GITHUB_TOKEN 提高限额，切勿把 token 提交进仓库）
import { writeFile, readFile } from "node:fs/promises";
import { normalizeRepo, mergeRepos } from "../src/lib.js";

const token = process.env.GITHUB_TOKEN || "";
const headers = { Accept: "application/vnd.github+json", "User-Agent": "github-explorer-app" };
if (token) headers.Authorization = `Bearer ${token}`;

async function search(q, page = 1, perPage = 100) {
  const u = new URL("https://api.github.com/search/repositories");
  u.searchParams.set("q", q);
  u.searchParams.set("sort", "stars");
  u.searchParams.set("order", "desc");
  u.searchParams.set("per_page", String(perPage));
  u.searchParams.set("page", String(page));
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(u, { headers });
    if (res.ok) return res.json();
    if ((res.status === 403 || res.status === 429) && attempt < 5) {
      const wait = Number(res.headers.get("retry-after") || 60);
      console.error(`限流，等待 ${wait}s 后重试…（设置 GITHUB_TOKEN 可提高限额）`);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  }
}

async function collectRange(lo, hi, out) {
  const q = hi ? `stars:${lo}..${hi}` : `stars:>=${lo}`;
  const first = await search(q, 1, 1);
  const total = first.total_count;
  if (total === 0) return;
  if (total > 1000 && hi && hi > lo) {
    const mid = Math.floor((lo + hi) / 2);
    await collectRange(lo, mid, out);
    await collectRange(mid + 1, hi, out);
    return;
  }
  const pages = Math.ceil(Math.min(total, 1000) / 100);
  for (let p = 1; p <= pages; p++) {
    const data = await search(q, p, 100);
    for (const item of data.items) out.set(item.id, normalizeRepo(item));
    console.error(`${q} 第 ${p}/${pages} 页，累计 ${out.size}`);
  }
}

// 自动更新：抓取最新万星项目 → 与已有数据去重合并 → 新项目自动录入 →
// 保留已有中文译文，未译项目进入翻译队列（data/translation-queue.json，标注未译，不编造译文）。
const out = new Map();
await collectRange(10001, 1000000, out);
const fresh = [...out.values()];

let translations = {};
try { translations = JSON.parse(await readFile(new URL("../data/translations.json", import.meta.url), "utf8")); } catch {}
let existing = null;
try { existing = JSON.parse(await readFile(new URL("../data/repos.json", import.meta.url), "utf8")); } catch {}
const { repos, added, untranslated } = mergeRepos(existing?.repos || [], fresh, translations);
if (added.length) console.error(`新录入 ${added.length} 个项目：${added.slice(0, 20).join(", ")}${added.length > 20 ? " …" : ""}`);
console.error(`翻译队列：未译 ${untranslated.length} 个（页面显示原文并标注「未译」，补译后写入 data/translations.json 即可）`);

const queuePayload = { generatedAt: new Date().toISOString(), totalCollected: repos.length, untranslatedCount: untranslated.length, untranslated };
let existingQueue = null;
try { existingQueue = JSON.parse(await readFile(new URL("../data/translation-queue.json", import.meta.url), "utf8")); } catch {}
const reposChanged = !existing || JSON.stringify(existing.repos) !== JSON.stringify(repos);
const queueChanged = !existingQueue || JSON.stringify(existingQueue.untranslated) !== JSON.stringify(untranslated);
if (!reposChanged && !queueChanged) {
  console.error(`数据未变化（${repos.length} 个），不重写数据文件`);
} else {
  if (reposChanged) {
    const payload = { generatedAt: new Date().toISOString(), totalCollected: repos.length, addedCount: added.length, added: added.slice(0, 200), repos };
    await writeFile(new URL("../data/repos.json", import.meta.url), JSON.stringify(payload));
  }
  if (queueChanged) await writeFile(new URL("../data/translation-queue.json", import.meta.url), JSON.stringify(queuePayload));
  console.error(`完成：共 ${repos.length} 个项目（新录入 ${added.length}），已更新数据文件`);
}
