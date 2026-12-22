// 纯函数：榜单/分类查询构造与本地分类，可在浏览器和 Node 测试中共用。
export const TABS = [
  { id: "total", label: "总榜" },
  { id: "1d", label: "1天" },
  { id: "3d", label: "3天" },
  { id: "7d", label: "7天" },
  { id: "latest", label: "最新" },
];
export const CATEGORIES = [
  { id: "all", label: "全部", query: "" },
  { id: "ai", label: "AI", query: "topic:ai" },
  { id: "frontend", label: "前端", query: "topic:frontend" },
  { id: "backend", label: "后端", query: "topic:backend" },
  { id: "data", label: "数据", query: "topic:data" },
  { id: "devtools", label: "开发工具", query: "topic:developer-tools" },
  { id: "mobile", label: "移动", query: "topic:mobile" },
  { id: "game", label: "游戏", query: "topic:game" },
  { id: "security", label: "安全", query: "topic:security" },
  { id: "system", label: "系统", query: "topic:linux" },
  { id: "learning", label: "学习资源", query: "topic:awesome-list" },
];

export function isoDaysAgo(days, now = new Date()) {
  const d = new Date(now.getTime() - days * 86400000);
  return d.toISOString().slice(0, 10);
}

/** 构造 GitHub Search API 查询：始终限定 star>10000。 */
export function buildQuery({ tab = "total", category = "all", keyword = "" } = {}, now = new Date()) {
  const parts = ["stars:>10000"];
  const cat = CATEGORIES.find((c) => c.id === category);
  if (cat && cat.query) parts.push(cat.query);
  if (tab === "1d") parts.push(`pushed:>=${isoDaysAgo(1, now)}`);
  if (tab === "3d") parts.push(`pushed:>=${isoDaysAgo(3, now)}`);
  if (tab === "7d") parts.push(`pushed:>=${isoDaysAgo(7, now)}`);
  const kw = String(keyword || "").trim();
  if (kw) parts.push(kw);
  const sort = tab === "latest" ? "updated" : "stars";
  return { q: parts.join(" "), sort, order: "desc" };
}

export function searchUrl(params, page = 1, perPage = 30) {
  const { q, sort, order } = buildQuery(params);
  const u = new URL("https://api.github.com/search/repositories");
  u.searchParams.set("q", q);
  u.searchParams.set("sort", sort);
  u.searchParams.set("order", order);
  u.searchParams.set("per_page", String(perPage));
  u.searchParams.set("page", String(page));
  return u.toString();
}

/** 只允许 https://github.com/ 链接，防 javascript:/data: 等危险协议注入。 */
export function safeGithubUrl(url) {
  try {
    const u = new URL(String(url || ""));
    if (u.protocol === "https:" && u.hostname === "github.com") return u.toString();
  } catch {}
  return "#";
}
const str = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** 把 GitHub API 原始条目或本地数据规范化为应用内部结构（字段白名单，不透传未知字段）。 */
export function normalizeRepo(r = {}) {
  const internal = Boolean(r.fullName);
  return {
    githubId: num(internal ? r.githubId : r.id),
    name: str(r.name),
    fullName: str(internal ? r.fullName : r.full_name),
    ownerLogin: str(internal ? r.ownerLogin : r.owner?.login),
    description: str(r.description),
    descriptionZh: typeof r.descriptionZh === "string" ? r.descriptionZh : null,
    htmlUrl: safeGithubUrl(internal ? r.htmlUrl : r.html_url),
    language: typeof r.language === "string" ? r.language : null,
    stars: num(internal ? r.stars : r.stargazers_count),
    forks: num(internal ? r.forks : r.forks_count),
    openIssues: num(internal ? r.openIssues : r.open_issues_count),
    license: typeof (internal ? r.license : r.license?.spdx_id) === "string" ? (internal ? r.license : r.license.spdx_id) : null,
    topics: Array.isArray(r.topics) ? r.topics.filter((t) => typeof t === "string").slice(0, 20) : [],
    pushedAt: typeof (internal ? r.pushedAt : r.pushed_at) === "string" ? (internal ? r.pushedAt : r.pushed_at) : null,
    updatedAt: typeof (internal ? r.updatedAt : r.updated_at) === "string" ? (internal ? r.updatedAt : r.updated_at) : null,
    createdAt: typeof (internal ? r.createdAt : r.created_at) === "string" ? (internal ? r.createdAt : r.created_at) : null,
    defaultBranch: typeof (internal ? r.defaultBranch : r.default_branch) === "string" ? (internal ? r.defaultBranch : r.default_branch) : null,
    sizeKb: num(internal ? r.sizeKb : r.size),
    watchers: num(internal ? r.watchers : r.watchers_count),
    archived: Boolean(r.archived),
  };
}

const CATEGORY_TOPICS = {
  ai: ["ai", "llm", "machine-learning", "deep-learning", "chatgpt", "agent", "ai-agents"],
  frontend: ["frontend", "react", "vue", "css", "javascript", "ui"],
  backend: ["backend", "api", "server", "database"],
  data: ["data", "data-science", "analytics", "database"],
  devtools: ["developer-tools", "cli", "devtools", "productivity"],
  mobile: ["mobile", "android", "ios", "flutter", "react-native"],
  game: ["game", "games", "game-engine"],
  security: ["security", "privacy", "encryption"],
  system: ["linux", "operating-system", "kernel", "self-hosted"],
  learning: ["awesome-list", "awesome", "tutorial", "education", "learning"],
};

/** 本地全量数据（data/repos.json）时的分类判断。 */
export function inCategory(repo, category) {
  if (!category || category === "all") return true;
  const wanted = CATEGORY_TOPICS[category] || [];
  const topics = (repo.topics || []).map((t) => String(t).toLowerCase());
  return wanted.some((w) => topics.includes(w));
}

export function formatCount(n) {
  if (n == null) return "—";
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, "") + "万";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return String(n);
}

// ---------- 详情页 / 直接下载 / 自动更新（纯函数，可测） ----------

/** 校验 owner/repo 形式，防路径注入拼下载地址。 */
export function parseFullName(fullName) {
  const m = /^([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})$/.exec(String(fullName || ""));
  if (!m || m[2] === "." || m[2] === "..") return null;
  return { owner: m[1], repo: m[2] };
}

const DOWNLOAD_HOSTS = new Set([
  "github.com",
  "codeload.github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

/** 下载链接白名单：只放行 GitHub 官方域名 https，防钓鱼/危险协议。 */
export function safeDownloadUrl(url) {
  try {
    const u = new URL(String(url || ""));
    if (u.protocol === "https:" && DOWNLOAD_HOSTS.has(u.hostname)) return u.toString();
  } catch {}
  return "#";
}

/**
 * 源码包直链（无需 GitHub 账号、无需登录）：
 * codeload.github.com 是 GitHub 官方源码打包域名，公开仓库可直接下载。
 */
export function sourceDownloadUrls(repo) {
  const p = parseFullName(repo?.fullName);
  if (!p) return [];
  const branch = /^[A-Za-z0-9._/-]{1,200}$/.test(repo.defaultBranch || "") && !String(repo.defaultBranch).includes("..")
    ? repo.defaultBranch : "HEAD";
  const ref = branch === "HEAD" ? "HEAD" : `refs/heads/${branch.split("/").map(encodeURIComponent).join("/")}`;
  return [
    { kind: "zip", label: `源码包 ZIP（${branch === "HEAD" ? "默认分支" : branch}）`, url: `https://codeload.github.com/${p.owner}/${p.repo}/zip/${ref}` },
    { kind: "tar", label: `源码包 TAR.GZ（${branch === "HEAD" ? "默认分支" : branch}）`, url: `https://codeload.github.com/${p.owner}/${p.repo}/tar.gz/${ref}` },
  ];
}

/** 最新 Release 的公开 API 地址（无需账号；assets 里有安装包直链）。 */
export function latestReleaseApiUrl(fullName) {
  const p = parseFullName(fullName);
  return p ? `https://api.github.com/repos/${p.owner}/${p.repo}/releases/latest` : null;
}
export function repoApiUrl(fullName) {
  const p = parseFullName(fullName);
  return p ? `https://api.github.com/repos/${p.owner}/${p.repo}` : null;
}

/** 规范化 Release 资产（字段白名单 + 下载链接白名单）。 */
export function normalizeRelease(data) {
  if (!data || typeof data !== "object") return null;
  const assets = (Array.isArray(data.assets) ? data.assets : []).slice(0, 50).map((a) => ({
    name: str(a?.name),
    size: num(a?.size),
    downloadCount: num(a?.download_count),
    updatedAt: typeof a?.updated_at === "string" ? a.updated_at : null,
    url: safeDownloadUrl(a?.browser_download_url),
  })).filter((a) => a.name && a.url !== "#");
  return {
    tag: str(data.tag_name),
    name: str(data.name),
    publishedAt: typeof data.published_at === "string" ? data.published_at : null,
    htmlUrl: safeGithubUrl(data.html_url),
    assets,
    sourceZipUrl: safeDownloadUrl(data.zipball_url?.replace("https://api.github.com/repos/", "https://codeload.github.com/").replace("/zipball/", "/zip/refs/tags/")),
    sourceTarUrl: safeDownloadUrl(data.tarball_url?.replace("https://api.github.com/repos/", "https://codeload.github.com/").replace("/tarball/", "/tar.gz/refs/tags/")),
  };
}

export function formatBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 ** 2) return `${(v / 1024).toFixed(1).replace(/\.0$/, "")} KB`;
  if (v < 1024 ** 3) return `${(v / 1024 ** 2).toFixed(1).replace(/\.0$/, "")} MB`;
  return `${(v / 1024 ** 3).toFixed(2).replace(/\.?0+$/, "")} GB`;
}

const CATEGORY_SCENES = {
  ai: "AI 应用开发、模型调用与智能体工作流",
  frontend: "网页界面开发与前端工程",
  backend: "服务端、接口与后端系统开发",
  data: "数据处理、分析与数据库相关工作",
  devtools: "提升开发效率的工具链与日常编程",
  mobile: "手机应用开发",
  game: "游戏开发与图形娱乐",
  security: "安全、隐私与加密相关场景",
  system: "系统、运维与自托管部署",
  learning: "学习编程与查阅精选资源",
};

/** 项目所属分类（中文标签）与适合场景——只依据 topics/语言等真实字段推导，不编造功能。 */
export function repoCategories(repo) {
  return CATEGORIES.filter((c) => c.id !== "all" && inCategory(repo, c.id));
}
export function suitableScenes(repo) {
  const scenes = repoCategories(repo).map((c) => CATEGORY_SCENES[c.id]).filter(Boolean);
  if (repo.language === "Markdown" || (repo.topics || []).includes("awesome-list")) scenes.push("查资料、找资源清单时当索引使用");
  return [...new Set(scenes)];
}

/** 通用安装/使用提示：按语言给常见命令，明确标注以原项目 README 为准。 */
export function installHints(repo) {
  const p = parseFullName(repo?.fullName);
  const hints = [];
  if (p) hints.push({ label: "克隆源码（需装 Git）", command: `git clone https://github.com/${p.owner}/${p.repo}.git` });
  hints.push({ label: "或下载上方源码包 ZIP，解压后进入目录", command: null });
  const lang = String(repo.language || "");
  const topics = (repo.topics || []).map((t) => String(t).toLowerCase());
  if (["JavaScript", "TypeScript"].includes(lang)) {
    hints.push({ label: "若含 package.json，常见启动方式", command: "npm install && npm run dev" });
  } else if (lang === "Python") {
    hints.push({ label: "若含 requirements.txt，常见安装方式", command: "pip install -r requirements.txt" });
    hints.push({ label: "若是可安装的 Python 包，也可尝试", command: `pip install ${repo.name || ""}`.trim() });
  } else if (lang === "Rust") {
    hints.push({ label: "Rust 项目常见构建方式", command: "cargo build --release" });
  } else if (lang === "Go") {
    hints.push({ label: "Go 项目常见构建方式", command: "go build ./..." });
  } else if (["Java", "Kotlin"].includes(lang)) {
    hints.push({ label: "若含 pom.xml（Maven）", command: "mvn package" });
    hints.push({ label: "若含 build.gradle（Gradle）", command: "./gradlew build" });
  } else if (["C", "C++"].includes(lang)) {
    hints.push({ label: "若含 CMakeLists.txt，常见构建方式", command: "cmake -B build && cmake --build build" });
  } else if (lang === "Shell") {
    hints.push({ label: "脚本类项目，先看清脚本内容再决定是否运行", command: null });
  }
  if (topics.includes("docker") || topics.includes("self-hosted")) {
    hints.push({ label: "若提供 Docker 部署，常见方式", command: "docker compose up -d" });
  }
  if (lang === "Markdown") hints.push({ label: "文档/资源清单类项目，一般直接阅读即可，无需安装", command: null });
  return hints;
}

/** 详情介绍段落：只用描述、分类、star、语言、更新时间等真实数据组装。 */
export function detailIntro(repo, zhText) {
  const parts = [];
  const desc = zhText || repo.description;
  parts.push(desc ? `这个项目是做什么的：${desc}` : "原项目暂未填写简介，可通过下方原仓库链接查看 README。");
  const cats = repoCategories(repo).map((c) => c.label);
  const facts = [];
  if (cats.length) facts.push(`属于${cats.join("、")}方向`);
  if (repo.language) facts.push(`主要语言 ${repo.language}`);
  facts.push(`已有 ${formatCount(repo.stars)} star、${formatCount(repo.forks)} fork`);
  if (repo.pushedAt) facts.push(`最近代码更新 ${String(repo.pushedAt).slice(0, 10)}`);
  if (repo.license) facts.push(`开源协议 ${repo.license}`);
  if (repo.archived) facts.push("注意：原仓库已归档（archived），可能不再维护");
  parts.push(facts.join("，") + "。");
  return parts;
}

/**
 * 自动更新合并：新抓取数据与已有数据按 githubId/fullName 去重合并，
 * 保留已有中文译文，算出新增项目与未译队列。纯函数，供脚本与测试共用。
 */
export function mergeRepos(existingRepos = [], freshRepos = [], translations = {}) {
  const prevByKey = new Map();
  for (const r of existingRepos) prevByKey.set(r.githubId || r.fullName, r);
  const added = [];
  const repos = freshRepos.map((r) => {
    const prev = prevByKey.get(r.githubId || r.fullName) || prevByKey.get(r.fullName);
    if (!prev && existingRepos.length) added.push(r.fullName);
    const descriptionZh = r.descriptionZh || translations[r.fullName] || prev?.descriptionZh || null;
    return { ...r, descriptionZh };
  }).sort((a, b) => b.stars - a.stars);
  const untranslated = repos.filter((r) => r.description && !r.descriptionZh).map((r) => r.fullName);
  return { repos, added, untranslated };
}
