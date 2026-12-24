// Actions 只读取公开目录与发生变化的 SKILL.md，不运行第三方内容。
import { appendFile, readFile, rename, writeFile } from "node:fs/promises";
import { refreshProfiles, translateProfiles, translationQueueForSkills, validateProfile } from "./skill-profiles.mjs";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const repos = ["anthropics/skills", "vercel-labs/agent-skills"];
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const shaPattern = /^[a-f0-9]{40}$/;
const validId = id => typeof id === "string" && id.length <= 64 && idPattern.test(id);
const validSha = sha => typeof sha === "string" && shaPattern.test(sha);
const catalog = new URL("../data/skill-sources.json", import.meta.url);
const MAX_ROWS = 500;
const MAX_TREE = 25000;

export function validateSources(data, allowSeeds = false) {
  if (data?.version !== 1 || Object.keys(data).length !== 2 ||
      !Array.isArray(data.sources) || !data.sources.length || data.sources.length > MAX_ROWS) {
    throw new Error("Skill 目录格式或数量异常");
  }
  const seen = new Set(), commits = new Map();
  for (const item of data.sources) {
    const {repo, ref, id, path, files, hasScripts, hasZip} = item ?? {};
    const seed = allowSeeds && ref === "main";
    if (item && Object.hasOwn(item,"profile")) validateProfile(item.profile);
    if (!repos.includes(repo) || Object.keys(item).length !== (seed && hasZip === undefined ? 6 : 7) + (item.profile ? 1 : 0) ||
        (!(seed && hasZip === undefined) && typeof hasZip !== "boolean") ||
        (hasZip && repo !== "vercel-labs/agent-skills") ||
        !validId(id) || path !== "skills/" + id || seen.has(repo + "/" + path) ||
        (!seed && !validSha(ref)) ||
        (!(seed && files === null) && !(Number.isSafeInteger(files) && files > 0 && files <= MAX_TREE)) ||
        (!(seed && hasScripts === null) && typeof hasScripts !== "boolean")) {
      throw new Error("Skill 来源、路径或文件信息异常");
    }
    if (!allowSeeds && commits.has(repo) && commits.get(repo) !== ref) {
      throw new Error("同一仓库含不同版本");
    }
    seen.add(repo + "/" + path);
    commits.set(repo, ref);
  }
  if (!allowSeeds && commits.size !== repos.length) throw new Error("Skill 来源不全");
}

// 仅识别两个可信来源共同采用的 skills/<名称>/SKILL.md 结构，跳过示例、软链接等。
function scanTree(repo, ref, treeSha, result, entries) {
  if (result?.sha !== treeSha || result.truncated !== false || !Array.isArray(result.tree) ||
      !result.tree.length || result.tree.length > MAX_TREE) throw new Error(repo + " 目录树不完整");
  const byId = new Map(), seen = new Set(), archives = new Set();
  for (const row of result.tree) {
    if (typeof row?.path !== "string" || seen.has(row.path) ||
        !["blob", "tree", "commit"].includes(row.type)) throw new Error(repo + " 目录树无效");
    seen.add(row.path);
    if (row.type !== "blob" || !["100644", "100755"].includes(row.mode)) continue;
    if (repo === "vercel-labs/agent-skills" && row.path.endsWith(".zip") &&
        Number.isSafeInteger(row.size) && row.size > 0) archives.add(row.path);
    const [root, id, ...rest] = row.path.split("/");
    if (root !== "skills" || !validId(id) || !rest.length ||
        rest.some(s => !s || s === "." || s === ".." || s.includes("\\"))) continue;
    const item = byId.get(id) ?? {files:0, hasScripts:false, entry:false};
    item.files++;
    if (rest.length === 1 && rest[0] === "SKILL.md" && Number.isSafeInteger(row.size) &&
        row.size > 0 && row.size <= 256 * 1024) {
      item.entry = true;
      entries.set(repo + "/skills/" + id, row.sha);
    }
    // 这是目录线索，不能据此判定文件安全性或确认可独立安装。
    if (row.mode === "100755" || rest.includes("scripts") ||
        /\.(?:[cm]?[jt]s|py|rb|sh|bash|zsh|ps1|bat|cmd|exe)$/i.test(rest.at(-1))) item.hasScripts = true;
    byId.set(id, item);
  }
  const sources = [];
  for (const id of [...byId.keys()].sort()) {
    const {entry, files, hasScripts} = byId.get(id);
    const path = "skills/" + id;
    if (entry) sources.push({repo, ref, path, id, files, hasScripts, hasZip:archives.has(path + ".zip")});
  }
  if (!sources.length) throw new Error(repo + " 未找到有效 Skill 目录");
  return sources;
}

async function readResponse(response, limit) {
  if (!response.ok) throw new Error("GitHub API 请求失败（" + response.status + "）");
  if (!response.body || Number(response.headers.get("content-length")) > limit) {
    throw new Error("GitHub 响应为空或过大");
  }
  let bytes = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > limit) throw new Error("GitHub 响应过大");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function saveCatalog(file, data, original) {
  validateSources(data);
  const next = JSON.stringify(data, null, 2) + "\n";
  if (next === original) return;
  const temp = new URL(file.href + ".tmp");
  await writeFile(temp, next, {flag:"wx"});
  await rename(temp, file);
}

// 每个来源三次目录请求，另按需读取简介。全程串行，限流、网络异常时不覆盖原文件。
export async function scanSkills({request, wait = sleep, token, file = catalog, profiles = true}) {
  const original = await readFile(file, "utf8");
  const previous = JSON.parse(original);
  validateSources(previous, true);
  const headers = {Accept:"application/vnd.github+json", "User-Agent":"github-explorer-app"};
  if (token) headers.Authorization = "Bearer " + token;
  let first = true;
  async function get(route, limit = 1024 * 1024) {
    if (!first) await wait(1000);
    first = false;
    const res = await request(new URL("https://api.github.com/repos/" + route), {
      headers, redirect:"error", signal:AbortSignal.timeout(20000),
    });
    return readResponse(res, limit);
  }
  const sources = [], entries = new Map();
  for (const repo of repos) {
    const meta = await get(repo);
    const branch = meta?.default_branch;
    if (meta?.full_name?.toLowerCase() !== repo || meta.private !== false || meta.visibility !== "public" ||
        typeof branch !== "string" || !branch) throw new Error(repo + " 无法确认公开来源");
    const commits = await get(repo + "/commits?" + new URLSearchParams({sha:branch, per_page:"1"}));
    const ref = commits?.[0]?.sha, tree = commits?.[0]?.commit?.tree?.sha;
    if (!validSha(ref) || !validSha(tree)) throw new Error(repo + " 无法确认版本");
    const rows = scanTree(repo, ref, tree, await get(repo + "/git/trees/" + tree + "?recursive=1", 8 * 1024 * 1024), entries);
    const oldCount = previous.sources.filter(row => row.repo === repo).length;
    if (rows.length < oldCount * 0.7) throw new Error(repo + " 收录数量下降超过 30%");
    sources.push(...rows);
  }
  if (profiles) {
    const changed = await refreshProfiles(sources, previous.sources, entries, get);
    console.log("新增或更新了 " + changed + " 个 Skill 的作者说明。");
  }
  await saveCatalog(file, {version:1, sources}, original);
  return sources.length;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] === "--check") {
    validateSources(JSON.parse(await readFile(process.argv[3], "utf8")));
  } else {
    if (process.env.GITHUB_ACTIONS !== "true") throw new Error("外部 Skill 目录只在 GitHub Actions 刷新");
    if (process.argv[2] === "--translate") {
      const original = await readFile(catalog, "utf8");
      const data = JSON.parse(original);
      validateSources(data);
      const done = await translateProfiles(data.sources);
      await saveCatalog(catalog, data, original);
      console.log("已补译 " + done + " 段作者说明，剩余 " + translationQueueForSkills(data.sources).length + " 段。");
    } else {
      const count = await scanSkills({request:fetch, token:process.env.GITHUB_TOKEN});
      const {sources} = JSON.parse(await readFile(catalog,"utf8"));
      const pending = translationQueueForSkills(sources).length;
      console.log("收录 " + count + " 个外部 Skill 目录，待译 " + pending + " 段。");
      if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, "pending="+pending+"\n");
    }
  }
}
