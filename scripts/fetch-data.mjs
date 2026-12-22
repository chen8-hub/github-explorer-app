#!/usr/bin/env node
// 同步公开万星项目。仅命令行入口读取凭据，导入此模块不会联网或更改文件。
import { readFile, rename, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { normalizeRepo, parseFullName } from "../src/lib.js";

const PAGE_SIZE = 100;
const MAX_RESULTS = 1000;
const MIN_STARS = 10001;

export function githubSearch({ token = "", request = fetch, wait = sleep } = {}) {
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "github-explorer-app" };
  if (token) headers.Authorization = `Bearer ${token}`;
  let nextRequestAt = 0;
  return async function search(q, page = 1) {
    const url = new URL("https://api.github.com/search/repositories");
    url.search = new URLSearchParams({ q, sort: "stars", order: "desc", per_page: PAGE_SIZE, page });
    for (let attempt = 0; ; attempt++) {
      const delay = nextRequestAt - Date.now();
      if (delay > 0) await wait(delay);
      let res, data;
      try {
        res = await request(url, { headers, redirect: "error", signal: AbortSignal.timeout(30000) });
        if (res.ok) data = await res.json();
      } catch {
        // 网络中断、超时或响应被截断，统一限次重试。不要把请求头或响应体写入日志。
      }
      const exhausted = res?.headers.get("x-ratelimit-remaining") === "0";
      const reset = Number(res?.headers.get("x-ratelimit-reset"));
      nextRequestAt = exhausted && reset ? (reset + 1) * 1000 : 0;
      if (data?.incomplete_results === false && Number.isSafeInteger(data.total_count)
          && data.total_count >= 0 && Array.isArray(data.items)) return data;

      const limited = res?.status === 403 || res?.status === 429;
      if (attempt >= 4 || (res && !res.ok && !limited && res.status < 500)) {
        throw new Error(`GitHub 搜索失败或结果不完整（${res?.status ?? "网络异常"}），终止更新`);
      }
      const retryAfter = Number(res?.headers.get("retry-after")) || 0;
      const backoff = limited && !retryAfter && nextRequestAt <= Date.now() ? 60 : 2;
      nextRequestAt = Math.max(nextRequestAt, Date.now() + Math.max(retryAfter, backoff * 2 ** attempt) * 1000);
    }
  };
}

function publicRepo(item) {
  if (item?.private !== false || (item.visibility && item.visibility !== "public")) {
    throw new Error("搜索结果包含非公开或无法确认可见性的仓库");
  }
  const repo = normalizeRepo(item);
  if (!Number.isSafeInteger(repo.githubId) || repo.githubId <= 0 || !parseFullName(repo.fullName)
      || !Number.isSafeInteger(repo.stars) || repo.stars < MIN_STARS || repo.htmlUrl === "#") {
    throw new Error("搜索结果包含不符合条件的仓库");
  }
  return repo;
}

// 不预设最大 star 数。超过搜索窗口时二分区间，保留每次查询的第一页。
export async function collectRepos(search) {
  const all = new Map();
  async function collectRange(low, high) {
    const stars = high === undefined ? `>=${low}` : `${low}..${high}`;
    const q = `is:public fork:true stars:${stars}`;
    const first = await search(q);
    const total = first.total_count;
    if (total <= MAX_RESULTS) {
      const rows = new Map();
      for (let page = 1; page <= Math.ceil(total / PAGE_SIZE); page++) {
        const data = page === 1 ? first : await search(q, page);
        for (const item of data.items) {
          const repo = publicRepo(item);
          rows.set(repo.githubId, repo);
        }
      }
      if (rows.size === total) {
        for (const [id, repo] of rows) all.set(id, repo);
        return total;
      }
      // 同星数项目跨页时，排序可能漂移。缩小查询范围重取，不发布部分结果。
      if (total <= PAGE_SIZE) throw new Error(`分页不完整：${q}，只取得 ${rows.size}/${total} 条`);
    }
    if (high === low) throw new Error(`无法完整收录 ${q}，终止更新`);
    const mid = high === undefined ? low * 2 - 1 : Math.floor((low + high) / 2);
    await collectRange(low, mid);
    await collectRange(mid + 1, high);
    return total;
  }

  const expected = await collectRange(MIN_STARS);
  if (!all.size) throw new Error("搜索结果为空，保留原数据");
  if (all.size < expected) {
    // 跨区间去重后再次核对总数，允许同步期间个别仓库退出万星榜。
    const current = await search(`is:public fork:true stars:>=${MIN_STARS}`);
    if (all.size < current.total_count) throw new Error(`全量校验失败：${all.size}/${current.total_count}`);
  }
  return [...all.values()].sort((a, b) => b.stars - a.stars || a.githubId - b.githubId);
}

function cachedZh(repo, old, entry) {
  if (!repo.description.trim()) return null;
  const unchanged = old?.description === repo.description;
  // 只有旧格式缺少来源，兼容首次导入；新缓存必须与最新原文匹配。
  if (typeof entry === "string" && (!old || (unchanged && old.descriptionZh))) return entry.trim() || null;
  if (entry?.source === repo.description && typeof entry.zh === "string") return entry.zh.trim() || null;
  return unchanged && typeof old.descriptionZh === "string" ? old.descriptionZh.trim() || null : null;
}

export function translationQueue(repos, generatedAt = new Date().toISOString()) {
  const untranslated = repos.filter(r => r.description?.trim() && !r.descriptionZh?.trim()).map(r => r.fullName);
  return { generatedAt, totalCollected: repos.length, untranslatedCount: untranslated.length, untranslated };
}

const starsById = repos => Object.fromEntries(repos.map(r => [r.githubId, r.stars]));

export function buildSnapshot(fresh, { previous, translations = {}, history = {}, now = new Date() } = {}) {
  if (!fresh.length || (previous && fresh.length < previous.repos.length * 0.9)) {
    throw new Error("收录数为空或较上次下降超过 10%，请核查后再更新");
  }
  const oldById = new Map(previous?.repos.map(r => [r.githubId, r]));
  const added = [];
  const generatedAt = now.toISOString();
  const date = days => new Date(now.getTime() - days * 86400000).toISOString().slice(0, 10);

  // 每个 UTC 自然日只保留最后一次同步，缺失日期不得拿邻近日期代替。
  const days = {};
  for (let age = 7; age >= 1; age--) {
    const key = date(age);
    if (history[key]) days[key] = history[key];
    else if (previous?.generatedAt?.slice(0, 10) === key) days[key] = starsById(previous.repos);
  }
  days[date(0)] = starsById(fresh);
  const baselines = [1, 3, 7].map(n => [`${n}d`, days[date(n)]]);
  const repos = fresh.map(repo => {
    const old = oldById.get(repo.githubId);
    if (!old && previous) added.push(repo.fullName);
    const descriptionZh = cachedZh(repo, old, translations[repo.fullName]);
    const starDelta = {};
    for (const [label, baseline] of baselines) {
      const stars = baseline?.[repo.githubId];
      starDelta[label] = Number.isSafeInteger(stars) ? repo.stars - stars : null;
    }
    return { ...repo, descriptionZh, starDelta };
  });
  const catalog = { generatedAt, totalCollected: repos.length, addedCount: added.length, added: added.slice(0, 200), repos };
  return { catalog, history: days, queue: translationQueue(repos, generatedAt) };
}

async function readJson(url, fallback) {
  try {
    return JSON.parse(await readFile(url, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

async function saveJson(url, data) {
  const temp = new URL(url.href + ".tmp");
  await writeFile(temp, JSON.stringify(data));
  await rename(temp, url);
}

export async function updateData(search, dir = new URL("../data/", import.meta.url), now) {
  const catalogFile = new URL("repos.json", dir);
  const historyFile = new URL("star-history.json", dir);
  const queueFile = new URL("translation-queue.json", dir);
  const [previous, history, oldQueue, translations] = await Promise.all([
    readJson(catalogFile), readJson(historyFile, {}), readJson(queueFile),
    readJson(new URL("translations.json", dir), {}),
  ]);
  const fresh = await collectRepos(search);
  const snapshot = buildSnapshot(fresh, { previous, history, translations, now });
  const { catalog, queue } = snapshot;
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!equal(history, snapshot.history)) await saveJson(historyFile, snapshot.history);
  if (oldQueue?.totalCollected !== queue.totalCollected || !equal(oldQueue?.untranslated, queue.untranslated)) {
    await saveJson(queueFile, queue);
  }
  if (previous?.generatedAt?.slice(0, 10) !== catalog.generatedAt.slice(0, 10) || !equal(previous.repos, catalog.repos)) {
    await saveJson(catalogFile, catalog);
  }
  return { count: catalog.totalCollected, added: catalog.addedCount, pending: queue.untranslatedCount };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const search = githubSearch({ token: process.env.GITHUB_TOKEN });
  const { count, added, pending } = await updateData(search);
  console.log(`已收录 ${count} 个公开万星项目，本次新增 ${added}，待翻译 ${pending}。`);
}
