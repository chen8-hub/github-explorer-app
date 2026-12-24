#!/usr/bin/env node
// 在同步之后运行，仅读取公开仓库简介，模型进程拿不到 GitHub 令牌。
import { execFile } from "node:child_process";
import { readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { translationQueue } from "./fetch-data.mjs";
import { parseFullName } from "../src/lib.js";

const hasChinese = s => /\p{Script=Han}/u.test(s);
const otherScripts = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Arabic}]/u;
const unsafe = /[<>]|[\x00-\x1f\u202a-\u202e\u2066-\u2069\ufffd]|https?:|www\.|[\w.-]+\.(com|org|net|io|app|dev|cn)\b/i;
const englishPhrase = /\b(?:[a-z]{2,}\s+){4}[a-z]{2,}\b/i;

export function validZh(source, text) {
  if (typeof text !== "string" || !hasChinese(text) || unsafe.test(text) || otherScripts.test(text)) return false;
  if (text.length < Math.max(2, source.length * 0.12) || text.length > source.length * 2 + 10) return false;
  if (/(.{2,12})\1\1|(\p{Script=Han})\2\2/u.test(text) || englishPhrase.test(text)) return false;
  // 新增或改写版本号、数量等数值时宁可暂缺，也不要发布错误信息。
  return (source.match(/\d+/g) || []).sort().join(",") === (text.match(/\d+/g) || []).sort().join(",");
}

export function localModel(descriptions) {
  const env = {};
  for (const name of ["PATH", "SYSTEMROOT", "TMP", "TEMP", "TMPDIR", "TRANSLATOR_MODEL_DIR"]) {
    if (process.env[name]) env[name] = process.env[name];
  }
  return new Promise((resolve, reject) => {
    const script = fileURLToPath(new URL("./translate.py", import.meta.url));
    const child = execFile(process.env.TRANSLATOR_PYTHON || "python3", ["-I", script],
      { env, windowsHide: true, timeout: 480_000, maxBuffer: 12 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return reject(err);
        try { resolve(JSON.parse(stdout)); } catch (error) { reject(error); }
      });
    child.stdin.on("error", reject);
    child.stdin.end(JSON.stringify(descriptions));
  });
}

// 排名前列和新增项目优先，剩下的每天轮换，避免少数失败条目长期占满额度。
function choose(rows, { added = [], generatedAt }, limit) {
  const newNames = new Set(added);
  rows.sort((a, b) => Number(newNames.has(b.fullName)) - Number(newNames.has(a.fullName)));
  if (rows.length <= limit) return rows;
  const high = rows.splice(0, Math.floor(limit / 3));
  const day = Math.floor(Date.parse(generatedAt) / 86400000) || 0;
  const offset = (day * (limit - high.length)) % rows.length;
  return high.concat(rows.slice(offset).concat(rows.slice(0, offset)).slice(0, limit - high.length));
}

const clean = source => source.replace(/https?:\/\/\S+|:[\w+-]+:|\p{Extended_Pictographic}/gu, " ")
  .replace(/\s+/g, " ").trim();

export async function translateCatalog(catalog, translations, model = localModel, limit = 900) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10000) throw Error("翻译上限应为 1 至 10000 的整数");
  const repos = catalog.repos.map(repo => ({ ...repo }));
  const cache = { ...translations };
  const candidates = [];
  let original = 0;
  for (const repo of repos) {
    if (!parseFullName(repo.fullName)) continue;
    const source = repo.description;
    if (!source?.trim()) continue;
    const old = cache[repo.fullName];
    if (old?.source === source && typeof old.zh === "string" && old.zh.trim()) repo.descriptionZh = old.zh;
    if (old?.source && old.source !== source && old.zh === repo.descriptionZh) repo.descriptionZh = null;
    if (repo.descriptionZh?.trim()) continue;
    if (otherScripts.test(source)) continue;
    if (hasChinese(source)) {
      if (!englishPhrase.test(source) && (source.match(/\p{Script=Han}/gu) || []).length >= 2) {
        repo.descriptionZh = source;
        original++;
      }
      continue;
    }
    if (source.length <= 500 && /[A-Za-z]{2,}/.test(clean(source))) candidates.push(repo);
  }
  const batch = choose(candidates, catalog, limit);
  const inputs = batch.map(r => clean(r.description));
  const answers = batch.length ? await model(inputs) : [];
  if (!Array.isArray(answers) || answers.length !== batch.length) throw Error("模型返回行数不符，取消整批更新");
  let translated = 0;
  answers.forEach((answer, i) => {
    if (!inputs[i] || !validZh(inputs[i], answer)) return;
    const repo = batch[i];
    repo.descriptionZh = answer.trim();
    cache[repo.fullName] = { source: repo.description, zh: repo.descriptionZh, machine: true };
    translated++;
  });
  return { catalog: { ...catalog, repos }, cache, original, translated, attempted: batch.length };
}

async function save(path, value, spaces = 0) {
  const text = JSON.stringify(value, null, spaces) + (spaces ? "\n" : "");
  const tmp = new URL(path.href + ".tmp");
  await writeFile(tmp, text);
  await rename(tmp, path);
}

export async function updateTranslations(dir = new URL("../data/", import.meta.url), model, limit) {
  const catalogFile = new URL("repos.json", dir);
  const cacheFile = new URL("translations.json", dir);
  const catalog = JSON.parse(await readFile(catalogFile, "utf8"));
  const translations = JSON.parse(await readFile(cacheFile, "utf8"));
  const result = await translateCatalog(catalog, translations, model, limit);
  const queue = translationQueue(result.catalog.repos);
  if (result.translated) await save(cacheFile, result.cache, 2);
  if (JSON.stringify(catalog.repos) !== JSON.stringify(result.catalog.repos)) {
    await save(catalogFile, result.catalog);
    await save(new URL("translation-queue.json", dir), queue);
  }
  return { original: result.original, translated: result.translated, attempted: result.attempted, pending: queue.untranslatedCount };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const stats = await updateTranslations(undefined, undefined, Number(process.env.TRANSLATE_LIMIT || 900));
  console.log("本轮翻译统计", stats);
}
