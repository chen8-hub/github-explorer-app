import {createHash} from "node:crypto";
import {localModel, validZh} from "./translate.mjs";

// 只接受短纯文本。上游文件没有运行权限，字段不能改变下载地址、仓库或工作流。
const maxLength = 300;
const invalid = /[<>\p{Cc}\p{Cf}\uFFFD]|\b(?:https?|javascript|data):|www\./iu;
const safe = text => typeof text === "string" && text.length > 0 && text.length <= maxLength &&
  text === text.trim() && !invalid.test(text);
const translatable = s => s && /[a-z]{2}/i.test(s) && !/\p{Script=Han}/u.test(s);
const terminology = /\b(?:React|Next\.js|Expo|Vue|Anthropic|Claude|Vercel|Slack|Playwright|TypeScript|Tailwind|shadcn|FastMCP|MCP|p5\.js|Nuxt|SvelteKit|Astro|ViewTransition)\b/gi;

// 产品名、协议名、框架名被误译为普通词时不发布该译文。
function validTranslation(source, text) {
  if (!safe(text) || !validZh(source,text)) return false;
  const normalized = s=>s.toLowerCase().replace(/\s+/gu,"");
  const value=normalized(text);
  const identifiers=source.match(/\b[a-z]+[A-Z][a-zA-Z]*\b/g)||[];
  return identifiers.every(term=>text.includes(term)) &&
    (source.match(terminology)||[]).every(term=>value.includes(normalized(term)));
}

export function validateProfile(p) {
  if (!p || typeof p.blob !== "string" || !/^[0-9a-f]{40}$/.test(p.blob) || !safe(p.summary) ||
      ("usage" in p && !safe(p.usage)) ||
      ("revised" in p && p.revised !== true) ||
      Object.keys(p).some(k => !["blob","summary","usage","summaryZh","usageZh","revised"].includes(k))) {
    throw new Error("Skill 简介格式不正确");
  }
  for (const k of ["summary","usage"]) {
    const zh = k + "Zh";
    if (zh in p && (!translatable(p[k]) || !validTranslation(p[k],p[zh]))) {
      throw new Error("Skill 译文格式不正确");
    }
  }
}

function excerpt(text) {
  const value = text.trim().replace(/^["']|["']$/g,"").replace(/\s+/gu," ")
    .replace(/<\/?([A-Z][A-Za-z0-9.]{1,60})\s*\/?>/g,"$1")
    .replace(/\[([^\]\n]{1,160})\]\([^)\n]{1,512}\)/g,"$1")
    .replace(/(?:https?:\/\/|www\.)\S+/gi,"").replace(/[*`]/g,"").trim();
  if (!value || invalid.test(value)) return "";
  if (value.length <= maxLength) return value;
  const start = value.slice(0, maxLength - 1);
  const cut = Math.max(start.lastIndexOf(", "), start.lastIndexOf("，"), start.lastIndexOf("、"));
  const part = cut >= 80 ? start.slice(0,cut) : start.replace(/\s\S{1,24}$/u,"");
  return part.replace(/[\ud800-\udbff]$/,"").trimEnd() + "…";
}

// 读取常见单行、折行与多行描述。无需 YAML 标签解析器，不展开引用或 Markdown 指令。
export function extractProfile(markdown) {
  const lines = markdown.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").split("\n");
  const end = lines[0]?.trim() === "---" ? lines.findIndex((s,i)=>i>0 && /^---\s*$/.test(s)) : -1;
  const meta = end > 0 ? lines.slice(1,end) : [];
  const content = lines.slice(end+1);
  const index = meta.findIndex(s=>/^description:\s*/i.test(s));
  let desc = "";
  if (index >= 0) {
    desc = meta[index].replace(/^description:\s*(?:[|>][+-]?\s*$)?/i,"");
    for (const line of meta.slice(index+1)) {
      if (/^\S/.test(line)) break;
      desc += " " + line.trim();
      if (desc.length > 2048) break;
    }
  }
  let fence = "";
  const body = content.slice(0,300).filter(line=>{
    const delimiter = line.trimStart().match(/^(?:`{3,}|~{3,})/)?.[0];
    if (delimiter && !fence) fence = delimiter;
    else if (fence && delimiter?.startsWith(fence)) fence = "";
    return !delimiter && !fence && !/^(?:    |\t)/.test(line);
  }).map(x=>x.trim());
  const fallback = body.find(s=>/^[\p{L}\p{N}]/u.test(s) && s.length>=12 && s.length<1500);
  const text = (desc.trim() || fallback || "").slice(0,2048).replace(/\s+/gu," ");
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z])|(?<=[。！？])\s*/u);
  const summary = excerpt(sentences[0]) || excerpt(fallback || "");
  if (!summary) return null;
  const heading = body.findIndex(s=>/^#{1,5}\s+(?:when to use\b|use cases\b|适用场景|使用场景)/i.test(s));
  const when = heading < 0 ? "" : body.slice(heading+1,heading+6).find(s=>s && !s.startsWith("#"));
  const trigger = sentences.slice(1).find(s=>/^(?:use\b|when\b|trigger\b|ideal\b|best\b|适用|适合|当)/i.test(s));
  const usage = excerpt((trigger || when || sentences[1] || "").replace(/^[-+*]\s+/,""));
  return {summary,...(usage && usage!==summary ? {usage} : {})};
}

export async function refreshProfiles(sources, previous, entries, get) {
  const before = new Map(previous.map(s=>[s.repo+"/"+s.path,s.profile]));
  let changed = 0;
  for (const source of sources) {
    const key = source.repo+"/"+source.path;
    const blob = entries.get(key);
    if (typeof blob !== "string" || !/^[0-9a-f]{40}$/.test(blob)) throw new Error("缺少说明文件版本");
    const old = before.get(key);
    if (old?.blob === blob) {
      source.profile = old;
      continue;
    }
    const obj = await get(source.repo+"/git/blobs/"+blob,512*1024);
    if (obj?.sha !== blob || obj.encoding !== "base64" || typeof obj.content !== "string" ||
        !Number.isInteger(obj.size) || obj.size < 1 || obj.size > 256*1024) throw new Error("说明文件响应异常");
    const bytes = Buffer.from(obj.content,"base64");
    const hash = createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
    if (hash !== blob || obj.size !== bytes.length) throw new Error("说明文件内容与版本不一致");
    const fields = extractProfile(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    if (!fields) {
      if (old) throw new Error("无法提取已有简介，保留上一版 " + key);
      console.warn("::warning::缺少可展示的说明 " + key);
      continue;
    }
    const profile = {blob,...fields};
    if (old && (old.revised || old.summary!==profile.summary || old.usage!==profile.usage)) {
      profile.revised = true;
    }
    for (const k of ["summary","usage"]) {
      if (old?.[k+"Zh"] && old[k]===profile[k]) profile[k+"Zh"] = old[k+"Zh"];
    }
    validateProfile(profile);
    source.profile = profile;
    changed++;
  }
  return changed;
}

export function translationQueueForSkills(sources) {
  const queue = [];
  for (const {profile} of sources) {
    if (!profile) continue;
    for (const k of ["summary","usage"]) {
      if (translatable(profile[k]) && !profile[k+"Zh"]) queue.push([profile,k]);
    }
  }
  return queue;
}

export async function translateProfiles(sources, model = localModel) {
  const queue = translationQueueForSkills(sources);
  if (!queue.length) return 0;
  const texts = [...new Set(queue.map(([p,k])=>p[k]))];
  const results = await model(texts);
  if (!Array.isArray(results) || results.length !== texts.length) throw new Error("简介译文数量不匹配");
  const translations = new Map(texts.map((s,i)=>[s,results[i]]));
  let done = 0;
  for (const [p,k] of queue) {
    const zh = translations.get(p[k]);
    if (validTranslation(p[k],zh)) {
      p[k+"Zh"] = zh;
      done++;
    }
  }
  return done;
}
