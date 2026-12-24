import { TABS, CATEGORIES, searchUrl, formatCount, sourceDownloadUrls, latestReleaseApiUrl,
  repoApiUrl, normalizeRelease, formatBytes, suitableScenes, parseFullName } from "./lib.js";
import {readRepo, rankRepos, inspectSnapshot, platform} from "./catalog.js";
import {icon} from "./icons.js";
import {startShop} from "./market.js";

const $ = selector => document.querySelector(selector);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const native = !!window.__TAURI_INTERNALS__;
const root = native ? "https://chen8-hub.github.io/github-explorer-app/" : "./";
const key = "github-explorer:";
const storage = {
  get(name, fallback) { try { return JSON.parse(localStorage.getItem(key+name)) ?? fallback; } catch { return fallback; } },
  set(name,value) { try { localStorage.setItem(key+name,JSON.stringify(value)); return true; } catch { return false; } },
};
const int = n => n.toLocaleString("zh-CN");
const saved = storage.get("favorites", []);
const favorites = new Set(Array.isArray(saved) ? saved.filter(n => typeof n === "string" && parseFullName(n)) : []);
const savedRepos = new Map();
const previous = storage.get("favoriteDetails", []);
if (Array.isArray(previous)) for (const item of previous) {
  const r = readRepo(item);
  if (r && favorites.has(r.fullName)) savedRepos.set(r.fullName,r);
}
let translations = {};
let catalog = {repos:[],generatedAt:null};
let seed = true;
let view = {tab:"total",category:"all",language:"",keyword:"",favs:false,zh:storage.get("zh",true),limit:30};
let online = null;
let listSeq = 0, detailSeq = 0, refreshSeq = 0;
let current = null, promptInstall, toastTimer;
const detail = $("#detail");
const releases = new Map();
const repoCache = new Map();
const link = (url,content,cls="",title="") => `<a class="${cls}" href="${esc(url)}" title="${esc(title)}" target="_blank" rel="noopener noreferrer">${content}</a>`;

function toast(message) {
  const el = detail.open ? $("#feedback") : $("#toast");
  if (!el) return;
  clearTimeout(toastTimer);
  for (const t of document.querySelectorAll("#feedback,#toast")) t.hidden = true;
  el.hidden = false;
  el.textContent = message;
  toastTimer = setTimeout(() => { el.hidden = true; },2600);
}

async function request(url, format = "json") {
  const response = await fetch(url,{cache:"no-cache", credentials:"omit", referrerPolicy:"no-referrer",
    headers: format === "readme" ? {Accept:"application/vnd.github.raw+json"} : {},
    signal: AbortSignal.timeout(15000)});
  if (!response.ok) throw Object.assign(new Error(String(response.status)),{status:response.status});
  return format === "readme" ? response.text() : response.json();
}
function explain(e) {
  if ([403,429].includes(e.status)) return "GitHub 请求次数已达上限，稍后再试。";
  if (e.status === 422) return "GitHub 无法识别这个查询，请调整关键词。";
  return "连接失败，请检查网络后重试。";
}

function description(r) {
  if (!r.description) return "原仓库暂无简介";
  if (!view.zh) return esc(r.description);
  return r.descriptionZh ? esc(r.descriptionZh) : '<small class="pending">待翻译</small>' + esc(r.description);
}
const saveButton = name => `<button class="save" data-save="${esc(name)}" title="${favorites.has(name)?"取消收藏":"收藏项目"}" aria-label="${favorites.has(name)?"取消收藏":"收藏"} ${esc(name)}" aria-pressed="${favorites.has(name)}">${icon("bookmark")}</button>`;
const colors = new Map([["TypeScript","blue"],["JavaScript","yellow"],["Python","cyan"],["C++","pink"],["C","gray"],["Markdown","violet"],["Rust","orange"],["Java","orange"],["Shell","green"],["Go","cyan"]]);

function card(r,index,delta) {
  const n = r.starDelta?.[view.tab];
  return `<article class="card" data-name="${esc(r.fullName)}">
    <div class="title"><span class="rank">${String(index+1).padStart(2,"0")}</span>
    <h2><button data-detail="${esc(r.fullName)}" title="${esc(r.fullName)}"><span>${esc(r.ownerLogin)} / </span>${esc(r.name)}</button></h2>
    ${saveButton(r.fullName)}</div>
    <p class="description">${description(r)}</p>
    <div class="cardFoot">
      <div class="numbers">
        <span title="${int(r.stars)} Stars">${icon("star")}${formatCount(r.stars)}</span>
        ${delta ? `<span class="delta">${n > 0 ? "+" : ""}${int(n)}</span>` : `<span title="${int(r.forks)} Forks">${icon("fork")}${formatCount(r.forks)}</span>`}
        ${r.language ? `<span class="tech ${colors.get(r.language) || "green"}">${esc(r.language)}</span>` : ""}
      </div>
      <div class="links">${link(r.htmlUrl,icon("external")+'<span>原仓库</span>',"externalLink","打开 GitHub 原仓库")}
      <button class="downloadBtn" data-detail="${esc(r.fullName)}">${icon("download")}<span>详情与</span>下载</button></div>
    </div>
  </article>`;
}

function find(name) {
  return online?.items.find(r => r.fullName===name) || catalog.repos.find(r => r.fullName===name) || repoCache.get(name) || savedRepos.get(name);
}
function toggleSave(name) {
  if (favorites.has(name)) { favorites.delete(name); savedRepos.delete(name); }
  else {
    const r = current?.fullName === name ? current : find(name);
    if (!r) return;
    favorites.add(name); savedRepos.set(name,r);
  }
  const ok = storage.set("favorites",[...favorites]) && storage.set("favoriteDetails",[...savedRepos.values()]);
  toast(ok ? (favorites.has(name) ? "已加入我的收藏" : "已取消收藏") : "本机存储不可用，本次更改可能无法保留");
  if (detail.open && current) $("#detail .save").outerHTML = saveButton(name);
  render();
}

function render() {
  const {favs,zh,category,tab,keyword} = view;
  const global = $("#scope").value === "global";
  const savedList = favs ? [...favorites].map(name => find(name) || readRepo({fullName:name})).filter(Boolean) : [];
  const rows=view.onlyAdded ? catalog.repos.filter(r=>catalog.added.includes(r.fullName)) : catalog.repos;
  const {matches,delta,days} = rankRepos(favs?savedList:rows,view, Date.parse(catalog.generatedAt) || Date.now());
  const items = online ? online.items : global ? [] : matches.slice(0,view.limit);
  const count = online ? online.total : global ? 0 : matches.length;
  const total = catalog.repos.length;
  const zhCount = catalog.repos.filter(r => r.descriptionZh).length;
  const stamp = catalog.generatedAt?.slice(0,10);
  $("#heading").textContent = favs ? "我的收藏" : global ? "GitHub 全站搜索" : "万星项目热榜";
  $("#meta").innerHTML = favs ? `本机收藏 <b>${int(favorites.size)}</b> 个项目`
    : global ? "搜索 GitHub 全部公开仓库，不限 Star 数量"
    : `<span class="live"></span>${seed?"内置":"已收录"} <b>${int(total)}</b> 个项目 <em>·</em> ${int(zhCount)} 条中文简介${stamp?`<em>·</em> 更新于 ${esc(stamp)}`:""}`;
  $("#langToggle").innerHTML = icon("translate")+(zh?"看原文":"翻译中文");
  $("#langToggle").setAttribute("aria-pressed",String(!!zh));
  $("#favToggle").innerHTML = icon("bookmark") + (favs?"返回热榜":"我的收藏");
  $("#favToggle").setAttribute("aria-pressed",String(favs));
  $("#favToggle").title=favs?"返回热榜":"我的收藏";
  $("#tabs").innerHTML = TABS.map(t=>`<button data-tab="${t.id}" aria-pressed="${tab===t.id}">${t.id==="total"?icon("chart"):t.id==="latest"?icon("clock"):""}${t.label}</button>`).join("");
  $("#cats").innerHTML = CATEGORIES.map(c=>`<button data-cat="${c.id}" aria-pressed="${category===c.id}">${c.label}</button>`).join("");
  $(".filters").hidden = global;
  const note = [];
  if (online) {
    if (online.loading) note.push("正在查询 GitHub…");
    else if (online.error) note.push(online.error);
    else note.push(`GitHub 共 ${int(count)} 个结果${count>1000?"，最多展示前 1,000 个，请缩小搜索范围":""}${online.incomplete?"，部分结果可能缺失":""}`);
  } else if (!global) {
    if (view.onlyAdded) note.push("本次新收录");
    if (days) note.push(delta ? `按近 ${days} 天净增 Star 排序，仅含有历史记录的项目` : `历史数据积累中，暂按近 ${days} 天有代码更新的项目总星数排序`);
    if (tab==="latest") note.push("按最近一次代码推送时间排序");
    if (category!=="all" || view.language || keyword || days) note.push(`${int(count)} 个匹配项目`);
    if (!navigator.onLine) note.push("离线浏览");
  }
  $("#status").textContent = note.join(" · ");
  $("#grid").innerHTML = items.length ? items.map((r,i)=>card(r,i,!online && delta)).join("") :
    `<div class="empty">${online?.loading?"查询中…":global&&!keyword?"输入项目名或关键词，按回车搜索":favs&&!favorites.size?"还没有收藏，点击项目右上角的书签即可收藏。":online?.error?"可稍后重试或返回万星榜。":"没有匹配的项目，试试其他关键词或分类。"}
    <br>${online?.loading?"":'<button data-reset>返回万星总榜</button>'}</div>`;
  $("#moreBtn").hidden = items.length >= (online?Math.min(1000,count):count) || !items.length;
  $("#moreBtn").disabled = Boolean(online?.loading);
  $("#moreBtn").textContent = online?.loading ? "加载中…" : `加载更多 · ${int(items.length)} / ${int(count)}`;
}

async function search(append=false) {
  const seq = ++listSeq;
  view.keyword = $("#search").value.trim();
  if (!append) view.limit = 30;
  online = onlineState(append);
  render();
  if (!online) return;
  const page = online.page + 1;
  try {
    const data = await request(searchUrl({keyword:view.keyword,global:true},page));
    if (seq !== listSeq) return;
    const more = data.items.filter(r=>r.private===false).map(r=>readRepo(r,translations)).filter(Boolean);
    const rows = new Map([...online.items,...more].map(r=>[r.fullName,r]));
    online = {items:[...rows.values()],total:page>=34 || !more.length ? Math.min(1000,rows.size) : data.total_count,page,incomplete:data.incomplete_results};
    if (page===34) online.items.length = Math.min(1000,online.items.length);
  } catch (err) {
    if (seq !== listSeq) return;
    online.loading=false; online.error=explain(err);
  }
  render();
}
function onlineState(append) {
  if ($("#scope").value!=="global" || !view.keyword) return null;
  return append && online ? {...online,error:null,loading:true} : {items:[],total:0,page:0,loading:true};
}
function reset(favs=false) {
  view = {...view,tab:"total",category:"all",language:"",favs,onlyAdded:false};
  $("#scope").value="local";
  $("#updateBanner").hidden=true;
  $("#search").value=$("#language").value="";
  $("#search").placeholder=favs ? "搜索我的收藏" : "搜索项目、中文简介或标签";
  search();
}

function row(label,url,meta="") {
  return `<li>${link(url,icon("download")+"<span>"+esc(label)+"</span>","file",label)}
    ${meta ? "<small>"+esc(meta)+"</small>" : ""}
    <button data-copy="${esc(url)}" aria-label="复制下载地址" title="复制下载地址">${icon("copy")}</button></li>`;
}
function renderRelease(r,filter="全部") {
  const target = $("#release");
  if (!target || current?.fullName !== r.fullName) return;
  const result = releases.get(r.fullName);
  if (!result) {
    target.innerHTML = "<p>正在查询最新发布文件…</p>";
    return;
  }
  if (result.note) {
    target.innerHTML = "<p>"+esc(result.note)+(result.retry?' <button data-retry>重试</button>':"")+"</p>";
    return;
  }
  const {assets,tag,publishedAt} = result.release;
  const platforms = ["全部",...new Set(assets.map(a=>platform(a.name)))];
  const filtered = assets.filter(a=>filter==="全部" || platform(a.name)===filter);
  target.innerHTML = `<p>${esc(tag)} · ${esc(publishedAt?.slice(0,10))} · ${assets.length} 个文件</p>
    ${platforms.length>2 ? '<div class="platforms">'+platforms.map(k=>`<button data-platform="${k}" aria-pressed="${k===filter}">${k}</button>`).join("")+"</div>" : ""}
    ${assets.length ? '<ul class="files">'+filtered.map(a=>row(a.name,a.url,platform(a.name)+" · "+formatBytes(a.size)+" · "+int(a.downloadCount)+" 次下载")).join("")+"</ul>" : "<p>此版本没有附带文件，可以下载源码。</p>"}`;
}
function renderDetail() {
  const r = current;
  const orig = r.descriptionZh && r.descriptionZh !== r.description;
  const scenes = suitableScenes(r);
  const clone = "git clone https://github.com/"+r.fullName+".git";
  const oldY = detail.scrollTop;
  detail.innerHTML = `
    <div class="dialogBar">
      <button data-toggle-lang>${icon("translate")} ${view.zh?"看原文":"翻译中文"}</button>
      ${saveButton(r.fullName)}<button data-close aria-label="关闭">${icon("close")}</button>
    </div>
    <div class="content">
      <h2 id="detailTitle">${esc(r.fullName)}</h2>
      <p>${description(r)}</p>
      ${orig && view.zh ? `<details><summary>对照原文${translations[r.fullName]?.machine?" · 机器翻译":""}</summary><p>${esc(r.description)}</p></details>`:""}
      ${r.archived?'<p class="warning">此仓库已经归档，可能不再维护。</p>':""}
      <div class="repoMeta">
        <span>${icon("star")}${int(r.stars)}</span><span>${icon("fork")}${int(r.forks)}</span>
        ${[r.language,r.license && r.license!=="NOASSERTION"? r.license:null,r.pushedAt?"更新于 "+r.pushedAt.slice(0,10):null].filter(Boolean).map(v=>"<span>"+esc(v)+"</span>").join("")}
      </div>
      ${scenes.length?`<p class="muted">相关用途（按标签归类） · ${esc(scenes.join("、"))}</p>`:""}
      <div class="entryLinks">
        ${link(r.htmlUrl,icon("external")+"GitHub 原仓库","outline")}
        <button class="outline" data-readme>阅读项目说明</button>
        <button data-copy="${esc(location.protocol==="file:"?"https://chen8-hub.github.io/github-explorer-app/"+location.hash:location.href)}" title="复制项目链接" aria-label="复制项目链接">${icon("copy")}</button>
      </div>
      <div id="readme" hidden></div>
      <h3>直接下载</h3>
      <p class="muted">公开文件无需登录。请核对作者和版本，下载前确认文件适合你的设备。</p>
      <h4>最新发布文件</h4><div id="release"></div>
      <h4>项目源码</h4><ul class="files">${sourceDownloadUrls(r).map(d=>row(d.label,d.url)).join("")}</ul>
      <p class="muted">源码需要解压，通常还需自行构建。安装步骤请查看项目说明。</p>
      <details><summary>用 Git 获取源码</summary>
        <p><code>${esc(clone)}</code> <button data-copy="${esc(clone)}">复制</button></p>
      </details>
      ${r.topics.length ? '<div class="topics">'+r.topics.map(t=>"<span>"+esc(t)+"</span>").join("")+"</div>" : ""}
    </div><div id="feedback" role="status" hidden></div>`;
  renderRelease(r);
  detail.scrollTop = oldY;
}
async function loadRelease(r,seq) {
  if (releases.has(r.fullName)) return;
  let result;
  try {
    const release = normalizeRelease(await request(latestReleaseApiUrl(r.fullName)),r.fullName);
    if (!release) throw new Error();
    result = {release};
  } catch(e) {
    result = e.status===404 ? {note:"暂无公开发行版，可下载下方源码。"} : {note:explain(e)+" 源码链接仍可使用。",retry:true};
  }
  if (seq !== detailSeq) return;
  releases.set(r.fullName,result);
  renderRelease(r);
}
async function showReadme() {
  const el = $("#readme");
  if (el.hasChildNodes()) { el.hidden = !el.hidden; return; }
  el.hidden=false;
  el.textContent="正在加载原仓库 README…";
  try {
    const source = await request(repoApiUrl(current.fullName)+"/readme","readme");
    el.replaceChildren();
    const pre = document.createElement("pre");
    pre.textContent=source.slice(0,30000)+(source.length>30000?"\n…完整内容请前往原仓库查看。":"");
    el.append(pre);
  } catch(e) { el.textContent=e.status===404?"未找到项目说明文件。":explain(e); }
}
function closeDetail() {
  if (history.state?.openedHere) history.back();
  else { history.replaceState(null,"","#trending"); route(); }
}
async function route() {
  const seq=++detailSeq;
  current=null;
  let name;
  try { if (location.hash.startsWith("#repo=")) name=decodeURIComponent(location.hash.slice(6)); } catch {}
  if (!parseFullName(name)) {
    detail.close();
    detail.replaceChildren();
    return;
  }
  let r=find(name);
  detail.innerHTML='<button data-close aria-label="关闭">'+icon("close")+'</button><p id="detailTitle">正在读取项目…</p>';
  if (!detail.open) detail.showModal();
  if (!r || !r.githubId) {
    try {
      const raw = await request(repoApiUrl(name));
      if (seq!==detailSeq) return;
      r=readRepo(raw,translations);
      if (!r || raw.private!==false) throw new Error();
      repoCache.set(name,r);
    } catch (e) {
      if (seq===detailSeq) $("#detailTitle").textContent=e.status===404?"未找到该公开仓库。":explain(e);
      return;
    }
  }
  current=r;
  renderDetail();
  detail.scrollTop=0;
  detail.querySelector("[data-close]").focus({preventScroll:true});
  loadRelease(r,seq);
}
detail.addEventListener("cancel",e=>{e.preventDefault();closeDetail();});
detail.addEventListener("click",e=>{
  if(e.target===detail && !isInside(detail,e)) closeDetail();
});
function isInside(el,e) {
  const rect=el.getBoundingClientRect();
  return e.clientX>=rect.left && e.clientX<=rect.right && e.clientY>=rect.top && e.clientY<=rect.bottom;
}
async function copy(value) {
  try { await navigator.clipboard.writeText(value); toast("已复制"); }
  catch { window.prompt("请手动复制",value); }
}

function applyCatalog(snapshot, isSeed) {
  catalog=snapshot;
  seed=isSeed;
  const language=$("#language");
  language.replaceChildren(new Option("全部语言",""));
  for (const l of [...new Set(catalog.repos.map(r=>r.language).filter(Boolean))].sort()) language.add(new Option(l,l));
  language.value=view.language;
  if (language.selectedIndex<0) { language.selectedIndex=0; view.language=""; }
  const last = storage.get("lastUpdate","");
  view.onlyAdded=false;
  const banner=$("#updateBanner");
  banner.hidden=true;
  if (!seed) {
    if (last && last < catalog.generatedAt && catalog.added.length) {
      banner.innerHTML=`本次更新新收录 ${int(catalog.added.length)} 个项目 <button data-new>查看新项目</button><button data-dismiss>知道了</button>`;
      banner.hidden=false;
    }
    storage.set("lastUpdate",catalog.generatedAt);
  }
  render();
}

async function refresh(initial=false) {
  const seq=++refreshSeq;
  $("#refreshBtn").disabled=true;
  try {
    if (initial || !catalog.repos.length) {
      const [cache,backup]=await Promise.all([request("data/translations.json").catch(()=>({})),request("data/seed.json")]);
      translations=cache;
      const repos=backup.repos.map(r=>readRepo(r,cache)).filter(Boolean);
      applyCatalog({repos,generatedAt:backup.generatedAt,added:[]},true);
    }
    const base=native && initial ? "./" : root;
    const snapshot=inspectSnapshot(await request(base+"data/repos.json").catch(()=>null));
    if(seq!==refreshSeq) return;
    if(snapshot && (seed || snapshot.generatedAt>=catalog.generatedAt)) applyCatalog(snapshot,false);
    if(native && initial) {
      try {
        const newer=inspectSnapshot(await request(root+"data/repos.json"),{});
        if (seq===refreshSeq && newer && (seed || newer.generatedAt>=catalog.generatedAt)) applyCatalog(newer,false);
      } catch {}
    }
    if(!initial) toast(!snapshot?"未获取到新数据，保留当前榜单":navigator.onLine?"榜单已刷新":"当前为离线缓存");
  } catch {
    $("#status").textContent="无法加载数据，请稍后刷新。";
  } finally { if(seq===refreshSeq) $("#refreshBtn").disabled=false; }
}

function toggleLang() {
  view.zh=!view.zh;
  storage.set("zh",view.zh);
  render();
  if (current) renderDetail();
}

document.addEventListener("click", e=>{
  const action = e.target.closest("button");
  if (!action) {
    const tile=e.target.closest(".card");
    if (tile && !e.target.closest("a") && !window.getSelection()?.toString()) tile.querySelector("[data-detail]").click();
    return;
  }
  const d=action.dataset;
  if (d.detail) {
    history.pushState({openedHere:true},"","#repo="+encodeURIComponent(d.detail)); route();
  } else if (d.save) toggleSave(d.save);
  else if (d.tab || d.cat) {
    if (d.tab) view.tab=d.tab;
    if (d.cat) view.category=d.cat;
    view.limit=30; render();
    if(e.detail===0) document.querySelector(d.tab?'[data-tab="'+d.tab+'"]':'[data-cat="'+d.cat+'"]')?.focus();
  } else if (d.copy) copy(d.copy);
  else if ("close" in d) closeDetail();
  else if ("toggleLang" in d) toggleLang();
  else if ("readme" in d) showReadme();
  else if ("retry" in d && current) { releases.delete(current.fullName); renderRelease(current); loadRelease(current,detailSeq); }
  else if (d.platform && current) renderRelease(current,d.platform);
  else if ("reset" in d) reset();
  else if ("dismiss" in d) $("#updateBanner").hidden=true;
  else if ("new" in d) {
    reset(); view.onlyAdded=true; render(); $("#updateBanner").hidden=false;
    $("#updateBanner").innerHTML='正在查看新收录项目 <button data-all>查看全部</button>';
  } else if ("all" in d) { $("#updateBanner").hidden=true; reset(); }
});
for(const el of document.querySelectorAll("[data-icon]")) el.innerHTML=icon(el.dataset.icon);
$("#favToggle").onclick=()=>reset(!view.favs);
$("#langToggle").onclick=toggleLang;
$("#refreshBtn").onclick=()=>refresh();
$("#moreBtn").onclick=()=>{ if(online) search(true); else {view.limit+=30;render();} };
$("#language").onchange=e=>{view.language=e.target.value;view.limit=30;render();};
$("#scope").onchange=e=>{
  view.favs=false;
  view.onlyAdded=false;
  $("#search").placeholder=e.target.value==="global"?"输入关键词，按回车搜索 GitHub":"搜索项目、中文简介或标签";
  search(); $("#search").focus();
};
$("#searchBox").onsubmit=e=>{e.preventDefault();search();};
$("#search").oninput=e=>{
  if($("#scope").value==="local" || !e.target.value.trim()) search();
};
$("#install").hidden=native || location.protocol==="file:" || matchMedia("(display-mode: standalone)").matches;
$("#marketInstall").hidden=$("#install").hidden;
$("#marketInstall").onclick=()=>$("#help").showModal();
$("#repoApp .brand").href="#discover";
$("#install").onclick=()=>$("#help").showModal();
window.addEventListener("beforeinstallprompt",e=>{
  e.preventDefault(); promptInstall=e; $("#promptInstall").hidden=false;
});
$("#promptInstall").onclick=async()=>{
  await promptInstall?.prompt(); promptInstall=null; $("#promptInstall").hidden=true;
};
const shop=startShop({request,storage,toast,esc,native});
let repoReady;
async function navigate(){
  const trending=location.hash==="#trending" || location.hash.startsWith("#repo=");
  $("#market").hidden=trending;
  $("#repoApp").hidden=!trending;
  shop.navigate(!trending);
  document.title=trending?"万星热榜 · GitHub 项目浏览":"Skill 集市 · GitHub 项目浏览";
  if(!trending){ await route(); return; }
  repoReady??=refresh(true);
  await repoReady;
  await route();
}
window.addEventListener("hashchange",navigate);
window.addEventListener("online",render);
window.addEventListener("offline",render);
await navigate();
if (!native && location.protocol!=="file:" && "serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch(()=>{});
}
