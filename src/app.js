import { TABS, CATEGORIES, searchUrl, normalizeRepo, inCategory, formatCount, isoDaysAgo, sourceDownloadUrls, latestReleaseApiUrl, repoApiUrl, normalizeRelease, formatBytes, suitableScenes, installHints, detailIntro, safeDownloadUrl } from "./lib.js";

const state = {
  tab: "total", category: "all", keyword: "", page: 1,
  showZh: true, showFavs: false, repos: [], total: null,
  translations: {}, localData: null, loading: false,
};
const $ = (s) => document.querySelector(s);
const favKey = "github-explorer:favorites";
const favorites = () => { try { const v = JSON.parse(localStorage.getItem(favKey) || "[]"); return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 1000) : []); } catch { return new Set(); } };
const saveFavs = (set) => localStorage.setItem(favKey, JSON.stringify([...set]));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function renderTabs() {
  $("#tabs").innerHTML = TABS.map((t) =>
    `<button data-tab="${t.id}" class="${state.tab === t.id ? "on" : ""}">${t.label}</button>`).join("");
  $("#cats").innerHTML = CATEGORIES.map((c) =>
    `<button data-cat="${c.id}" class="${state.category === c.id ? "on" : ""}">${c.label}</button>`).join("");
  $("#langToggle").textContent = state.showZh ? "看原文" : "翻译中文";
  $("#favToggle").textContent = state.showFavs ? "★ 我的收藏" : "☆ 我的收藏";
  $("#favToggle").classList.toggle("on", state.showFavs);
}

function descriptionOf(r) {
  const zh = r.descriptionZh || state.translations[r.fullName];
  if (state.showZh && zh) return { text: zh, untranslated: false };
  return { text: r.description || "（暂无描述）", untranslated: state.showZh && !zh };
}

function card(r, rank) {
  const favs = favorites();
  const d = descriptionOf(r);
  const topics = (r.topics || []).slice(0, 4).map((t) => `<span class="tag">${esc(t)}</span>`).join("");
  return `<article class="card">
    <div class="rank">${rank}</div>
    <div class="body">
      <h2><button class="titleBtn" data-detail="${esc(r.fullName)}" title="查看详细介绍与下载">${esc(r.fullName)}</button>
        <button class="fav" data-fav="${esc(r.fullName)}" title="收藏/取消">${favs.has(r.fullName) ? "★" : "☆"}</button></h2>
      <p class="desc">${esc(d.text)}${d.untranslated ? ' <span class="untranslated">未译</span>' : ""}</p>
      <p class="meta">★ ${formatCount(r.stars)} · ⑂ ${formatCount(r.forks)}${r.language ? ` · ${esc(r.language)}` : ""}${r.license ? ` · ${esc(r.license)}` : ""}${r.pushedAt ? ` · 更新 ${esc(String(r.pushedAt).slice(0, 10))}` : ""}</p>
      <div class="tags">${topics}</div>
      <p class="cardActions"><button data-detail="${esc(r.fullName)}">详细介绍 / 下载</button>
      <a href="${esc(r.htmlUrl)}" target="_blank" rel="noopener noreferrer">原仓库 ↗</a></p>
    </div></article>`;
}

function render() {
  renderTabs();
  let list = [...state.repos];
  if (state.showFavs) {
    const favs = favorites();
    list = list.filter((r) => favs.has(r.fullName));
    // 收藏可能不在当前榜单页内：用本地全量/种子补齐
    const known = new Set(list.map((r) => r.fullName));
    for (const r of state.localData?.repos || []) if (favs.has(r.fullName) && !known.has(r.fullName)) list.push(r);
  }
  $("#grid").innerHTML = list.length
    ? list.map((r, i) => card(r, i + 1)).join("")
    : `<p class="empty">${state.showFavs ? "还没有收藏，点项目旁的 ☆ 收藏。" : "没有符合条件的结果。"}</p>`;
  $("#moreBtn").hidden = state.showFavs || !state.total || state.repos.length >= Math.min(state.total, 1000);
}

function setStatus(msg) { $("#status").textContent = msg || ""; }

function localFilter() {
  const all = state.localData.repos;
  const days = { "1d": 1, "3d": 3, "7d": 7 }[state.tab];
  let list = all.filter((r) => inCategory(r, state.category));
  if (days) { const since = isoDaysAgo(days); list = list.filter((r) => (r.pushedAt || "") >= since); }
  if (state.keyword) {
    const kw = state.keyword.toLowerCase();
    list = list.filter((r) => (r.fullName + " " + (r.description || "") + " " + (r.descriptionZh || "")).toLowerCase().includes(kw));
  }
  list.sort((a, b) => state.tab === "latest"
    ? String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    : b.stars - a.stars);
  state.total = list.length;
  state.repos = list.slice(0, state.page * 30);
}

let loadSeq = 0;
async function load(append = false) {
  const seq = ++loadSeq;
  state.loading = true;
  setStatus("加载中…");
  try {
    if (state.localData?.repos?.length > 100) {
      localFilter();
      setStatus(`本地全量数据 ${state.localData.repos.length} 个项目 · 当前筛选 ${state.total} 个`);
    } else {
      const res = await fetch(searchUrl(state, state.page), { headers: { Accept: "application/vnd.github+json" } });
      if (res.status === 403 || res.status === 429) throw new Error("GitHub 公开 API 限流（未登录约 10 次/分钟），稍后再试；已显示离线种子数据。");
      if (!res.ok) throw new Error(`GitHub API 返回 ${res.status}`);
      const data = await res.json();
      const items = (data.items || []).map(normalizeRepo);
      state.total = data.total_count;
      state.repos = append ? [...state.repos, ...items] : items;
      setStatus(`共 ${state.total} 个 star 过万项目（GitHub 实时数据）`);
      $("#meta").textContent = `star 过万项目共 ${state.total} 个 · 总榜/1天/3天/7天/最新`;
    }
  } catch (e) {
    if (seq !== loadSeq) return;
    if (!append && state.localData?.repos?.length) { localFilter(); }
    setStatus(String(e.message || e));
  } finally {
    if (seq === loadSeq) { state.loading = false; render(); }
  }
}

async function init() {
  try { const t = await (await fetch("data/translations.json")).json(); state.translations = Object.fromEntries(Object.entries(t || {}).filter(([, v]) => typeof v === "string")); } catch {}
  // 优先全量数据（scripts/fetch-data.mjs 生成），没有则用种子（总榜前 60，含中文）
  for (const path of ["data/repos.json", "data/seed.json"]) {
    try {
      const r = await fetch(path);
      if (r.ok) { const d = await r.json(); state.localData = { totalCollected: Number(d.totalCollected) || 0, repos: Array.isArray(d.repos) ? d.repos.map(normalizeRepo) : [] }; break; }
    } catch {}
  }
  if (state.localData?.totalCollected) $("#meta").textContent = `star 过万项目共 ${state.localData.totalCollected} 个 · 总榜/1天/3天/7天/最新`;
  renderTabs();
  await load();
  checkForUpdates();
  const m = /^#repo=(.+)$/.exec(location.hash);
  if (m) openDetail(decodeURIComponent(m[1]));
}

// ---------- 项目详情页：介绍 / 适合场景 / 安装 / 直接下载（无需 GitHub 账号） ----------
const detailCache = new Map();
const releaseCache = new Map();
function findRepo(fullName) {
  return state.repos.find((r) => r.fullName === fullName)
    || state.localData?.repos.find((r) => r.fullName === fullName)
    || detailCache.get(fullName) || null;
}
async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove();
  }
  if (btn) { const old = btn.textContent; btn.textContent = "已复制 ✓"; setTimeout(() => btn.textContent = old, 1500); }
}
function downloadRow(label, url, extra = "") {
  const safe = safeDownloadUrl(url);
  if (safe === "#") return "";
  return `<li><a class="dlBtn" href="${esc(safe)}" target="_blank" rel="noopener noreferrer">⬇ ${esc(label)}</a>
    <button data-copy="${esc(safe)}">复制下载地址</button>${extra}</li>`;
}
function renderDetail(r, release, releaseNote) {
  const d = descriptionOf(r);
  const intro = detailIntro(r, state.showZh ? (r.descriptionZh || state.translations[r.fullName]) : null);
  const scenes = suitableScenes(r);
  const hints = installHints(r);
  const favs = favorites();
  const srcDls = sourceDownloadUrls(r).map((x) => downloadRow(x.label, x.url)).join("");
  let releaseHtml = "";
  if (release) {
    const assets = release.assets.map((a) => downloadRow(
      a.name, a.url,
      ` <span class="meta">${formatBytes(a.size)}${a.downloadCount ? ` · 已下载 ${formatCount(a.downloadCount)} 次` : ""}</span>`)).join("");
    const relSrc = [release.sourceZipUrl !== "#" ? downloadRow(`Release ${release.tag} 源码 ZIP`, release.sourceZipUrl) : "",
                    release.sourceTarUrl !== "#" ? downloadRow(`Release ${release.tag} 源码 TAR.GZ`, release.sourceTarUrl) : ""].join("");
    releaseHtml = `<h3>安装包下载（最新 Release ${esc(release.tag)}${release.publishedAt ? ` · ${esc(release.publishedAt.slice(0, 10))}` : ""}）</h3>
      ${assets ? `<ul class="dlList">${assets}</ul>` : `<p class="meta">这个 Release 没有附带安装包文件，可下载下方源码包，或看原仓库说明。</p>`}
      ${relSrc ? `<ul class="dlList">${relSrc}</ul>` : ""}`;
  } else {
    releaseHtml = `<h3>安装包下载</h3><p class="meta">${esc(releaseNote || "正在查询最新 Release…")}</p>`;
  }
  const info = [
    ["项目", r.fullName], ["作者/组织", r.ownerLogin], ["Star", formatCount(r.stars)],
    ["Fork", formatCount(r.forks)], ["主要语言", r.language || "—"],
    ["开源协议", r.license || "未标注"], ["默认分支", r.defaultBranch || "—"],
    ["最近更新", r.pushedAt ? r.pushedAt.slice(0, 10) : "—"],
    ["创建时间", r.createdAt ? r.createdAt.slice(0, 10) : "—"],
    ["未关闭 Issue", formatCount(r.openIssues)],
    ["仓库大小", r.sizeKb ? formatBytes(r.sizeKb * 1024) : "—"],
    ["标签", (r.topics || []).join("、") || "—"],
  ];
  $("#detail").innerHTML = `
    <button id="detailBack">← 返回榜单</button>
    <h2>${esc(r.fullName)}
      <button class="fav" data-fav="${esc(r.fullName)}" title="收藏/取消">${favs.has(r.fullName) ? "★" : "☆"}</button></h2>
    <p class="desc">${esc(d.text)}${d.untranslated ? ' <span class="untranslated">未译</span>' : ""}</p>
    ${r.description && state.showZh && (r.descriptionZh || state.translations[r.fullName]) ? `<p class="meta">原文：${esc(r.description)}</p>` : ""}
    <h3>详细介绍</h3>${intro.map((t) => `<p>${esc(t)}</p>`).join("")}
    <h3>适合什么场景</h3>
    ${scenes.length ? `<ul>${scenes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="meta">原项目未标注分类标签，请结合上方介绍与原仓库 README 判断。</p>`}
    <h3>怎么用 / 怎么安装</h3>
    <ul>${hints.map((h) => `<li>${esc(h.label)}${h.command ? `：<code>${esc(h.command)}</code> <button data-copy="${esc(h.command)}">复制命令</button>` : ""}</li>`).join("")}</ul>
    <p class="meta">以上为按语言/类型的通用方式，具体步骤以原项目 README 为准；运行陌生代码前请先看清内容。</p>
    <h3>直接下载（不用 GitHub 账号、不用登录）</h3>
    <p class="meta">下载地址来自 GitHub 官方公开域名（codeload.github.com / objects.githubusercontent.com），点按钮直接下载，也可以复制地址到下载工具。</p>
    <ul class="dlList">${srcDls}</ul>
    ${releaseHtml}
    <h3>关键信息</h3>
    <table class="infoTable">${info.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>
    <p class="cardActions"><a href="${esc(r.htmlUrl)}" target="_blank" rel="noopener noreferrer">跳转 GitHub 原仓库 ↗</a>
    ${release?.htmlUrl && release.htmlUrl !== "#" ? `<a href="${esc(release.htmlUrl)}" target="_blank" rel="noopener noreferrer">Release 页面 ↗</a>` : ""}</p>`;
  $("#detail").hidden = false;
  $("#grid").hidden = true; $("#moreBtn").hidden = true;
  $("#detailBack").onclick = closeDetail;
  window.scrollTo({ top: 0 });
}
function closeDetail() {
  $("#detail").hidden = true; $("#detail").innerHTML = "";
  $("#grid").hidden = false;
  if (location.hash.startsWith("#repo=")) history.pushState(null, "", location.pathname + location.search);
  render();
}
let detailSeq = 0;
async function openDetail(fullName) {
  const seq = ++detailSeq;
  let r = findRepo(fullName);
  if (!r) { setStatus("未找到该项目，请先在榜单中搜索。"); return; }
  history.replaceState(null, "", `#repo=${encodeURIComponent(fullName)}`);
  renderDetail(r, null, "正在查询最新 Release 安装包…");
  // 公开 API 补全详情（默认分支/创建时间等）+ 最新 Release 资产，均无需账号
  const headers = { Accept: "application/vnd.github+json" };
  try {
    const res = await fetch(repoApiUrl(fullName), { headers });
    if (res.ok) {
      const fresh = normalizeRepo(await res.json());
      r = { ...r, ...Object.fromEntries(Object.entries(fresh).filter(([, v]) => v !== null && v !== "" && v !== 0)) , descriptionZh: r.descriptionZh };
      detailCache.set(fullName, r);
      if (seq === detailSeq) renderDetail(r, null, "正在查询最新 Release 安装包…");
    }
  } catch {}
  let release = null, note = "";
  try {
    const res = await fetch(latestReleaseApiUrl(fullName), { headers });
    if (res.status === 404) note = "这个项目没有发布 Release 安装包，可直接下载上方源码包。";
    else if (res.status === 403 || res.status === 429) note = "GitHub 公开 API 限流，安装包列表暂时查不到；上方源码包直链不受影响，可直接下载。";
    else if (!res.ok) note = `Release 查询失败（${res.status}），可直接下载上方源码包。`;
    else release = normalizeRelease(await res.json());
  } catch { note = "网络异常，安装包列表暂时查不到；上方源码包直链可直接下载。"; }
  releaseCache.set(fullName, { release, note });
  if (seq === detailSeq) renderDetail(r, release, note);
}

// ---------- 自动更新提示：打开时比对本地数据与最新收录数，不强制 ----------
async function checkForUpdates() {
  const banner = $("#updateBanner");
  try {
    const seenKey = "github-explorer:lastSeenTotal";
    const lastSeen = Number(localStorage.getItem(seenKey) || 0);
    const localTotal = state.localData?.totalCollected || state.localData?.repos?.length || 0;
    // 轻量查询当前万星项目总数（公开 API，1 次请求）
    const res = await fetch("https://api.github.com/search/repositories?q=stars:%3E10000&per_page=1", { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) return;
    const total = Number((await res.json()).total_count) || 0;
    const baseline = Math.max(lastSeen, localTotal);
    if (total > baseline && baseline > 0) {
      banner.innerHTML = `有新项目录入：star 过万项目已达 ${total} 个（比你上次看到多 ${total - baseline} 个）。<button id="updateNowBtn">立即刷新查看</button> <button id="updateDismissBtn">知道了</button>`;
      banner.hidden = false;
      $("#updateNowBtn").onclick = () => { localStorage.setItem(seenKey, String(total)); banner.hidden = true; state.page = 1; load(); };
      $("#updateDismissBtn").onclick = () => { localStorage.setItem(seenKey, String(total)); banner.hidden = true; };
    } else if (total > 0) {
      localStorage.setItem(seenKey, String(total));
    }
  } catch {}
}

document.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-tab]")?.dataset.tab;
  const cat = e.target.closest("[data-cat]")?.dataset.cat;
  const fav = e.target.closest("[data-fav]")?.dataset.fav;
  const detailName = e.target.closest("[data-detail]")?.dataset.detail;
  const copy = e.target.closest("[data-copy]")?.dataset.copy;
  if (copy) copyText(copy, e.target.closest("[data-copy]"));
  if (detailName) openDetail(detailName);
  if (tab) { state.tab = tab; state.page = 1; load(); }
  if (cat) { state.category = cat; state.page = 1; load(); }
  if (fav) {
    const set = favorites();
    set.has(fav) ? set.delete(fav) : set.add(fav);
    saveFavs(set); if (!$("#detail").hidden) { const cur = decodeURIComponent(location.hash.replace("#repo=", "")); const r = findRepo(cur); if (r) { const rc = releaseCache.get(cur) || {}; renderDetail(r, rc.release || null, rc.note || ""); } } else render();
  }
});
$("#langToggle").onclick = () => { state.showZh = !state.showZh; renderTabs(); const cur = decodeURIComponent(location.hash.replace("#repo=", "")); const r = !$("#detail").hidden && findRepo(cur); if (r) { const rc = releaseCache.get(cur) || {}; renderDetail(r, rc.release || null, rc.note || ""); } else render(); };
$("#favToggle").onclick = () => { state.showFavs = !state.showFavs; render(); };
$("#refreshBtn").onclick = () => { state.page = 1; load(); };
$("#moreBtn").onclick = () => { state.page += 1; load(true); };
$("#search").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { state.keyword = e.target.value.trim(); state.page = 1; load(); }
});
init();

// PWA：添加到主屏幕后可像软件一样打开（iOS/Android 浏览器均可）。仅本站 Service Worker。
if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
