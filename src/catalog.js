import {normalizeRepo, parseFullName, inCategory} from "./lib.js";

export function readRepo(raw, translations = {}) {
  const repo = normalizeRepo(raw);
  const p = parseFullName(repo.fullName);
  if (!p) return null;
  repo.name = p.repo;
  repo.ownerLogin = p.owner;
  repo.htmlUrl = "https://github.com/" + repo.fullName;
  const entry = translations[repo.fullName];
  if (entry && typeof entry === "object") {
    if (entry.source === repo.description && typeof entry.zh === "string") repo.descriptionZh = entry.zh;
  } else if (typeof entry === "string") {
    repo.descriptionZh = entry;
  }
  if (repo.description && /\p{Script=Han}/u.test(repo.description) && !/[ぁ-ヿ가-힣]/.test(repo.description)
      && !/\b(?:[a-z]{2,}\s+){4}[a-z]{2,}\b/i.test(repo.description)) repo.descriptionZh ||= repo.description;
  return repo;
}

export function rankRepos(repos, {tab = "total", category = "all", language = "", keyword = ""}, now = Date.now()) {
  const terms = keyword.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const days = {"1d":1, "3d":3, "7d":7}[tab];
  const delta = days && repos.some(r => Number.isFinite(r.starDelta?.[tab]));
  const matches = repos.filter(r => {
    if (language && r.language !== language) return false;
    if (!inCategory(r, category)) return false;
    if (days && (delta ? !Number.isFinite(r.starDelta?.[tab]) : !(Date.parse(r.pushedAt) >= now - days * 86400000))) return false;
    if (!terms.length) return true;
    const text = [r.fullName, r.description, r.descriptionZh, r.language, ...r.topics].join(" ").toLowerCase();
    return terms.every(t => text.includes(t));
  });
  matches.sort((a,b) => {
    if (delta) return b.starDelta[tab] - a.starDelta[tab] || b.stars - a.stars;
    if (tab === "latest") return (b.pushedAt || "").localeCompare(a.pushedAt || "");
    return b.stars - a.stars;
  });
  return {matches, delta, days};
}

export function inspectSnapshot(payload, translations = {}) {
  if (!Array.isArray(payload?.repos) || !payload.repos.length || payload.totalCollected !== payload.repos.length) return null;
  const repos = payload.repos.map(r => readRepo(r,translations));
  if (!Number.isFinite(Date.parse(payload.generatedAt)) || repos.some(r => !r || r.stars <= 10000)
      || new Set(repos.map(r=>r.fullName.toLowerCase())).size !== repos.length) return null;
  return {repos, generatedAt:payload.generatedAt, added:Array.isArray(payload.added) ? payload.added : []};
}

export function platform(name) {
  const s = name.toLowerCase();
  if (/\.apk$|android/.test(s)) return "Android";
  if (/\.(exe|msi|msix)$|windows|win32|win64/.test(s)) return "Windows";
  if (/\.(dmg|pkg)$|macos|darwin|osx/.test(s)) return "macOS";
  if (/\.(deb|rpm|appimage|flatpak)$|linux/.test(s)) return "Linux";
  return "其他";
}
