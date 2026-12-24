import {lstat, mkdir, readFile, readdir, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {assertSkillFile, assertSkillId, PACK_LIMITS, zipSkills} from "../src/skill-zip.js";

const pathOf = path => path instanceof URL ? fileURLToPath(path) : path;
const decoder = new TextDecoder("utf-8", {fatal:true});

async function checkDir(path) {
  if (!(await lstat(path)).isDirectory()) throw new Error("需要普通目录，不支持链接：" + path);
}

async function readText(path) {
  const stat = await lstat(path);
  if (!stat.isFile() || stat.nlink !== 1) throw new Error("拒绝链接或特殊文件：" + path);
  if (stat.size > PACK_LIMITS.file) throw new Error("文件过大：" + path);
  let text;
  const bytes = await readFile(path);
  try { text = decoder.decode(bytes).replace(/\r\n?/g,"\n"); }
  catch { throw new Error("文件不是 UTF-8 文本：" + path); }
  if (!text.trim() || /[\x00-\x08\x0b-\x1f\x7f]/.test(text)) {
    throw new Error("空文件或包含控制字符：" + path);
  }
  return text;
}

// 这里只接受内置目录约定的三个单行纯文本字段，不解释任意 YAML。
function validateSkill(id, files) {
  const doc = files["SKILL.md"];
  if (!doc) throw new Error(id + " 缺少 SKILL.md");
  const match = /^---\n([\s\S]+?)\n---\n([\s\S]+)$/.exec(doc);
  if (!match || !match[2].trim()) throw new Error(id + " 缺少有效的元数据或正文");
  const meta = Object.create(null);
  for (const line of match[1].split("\n")) {
    const field = /^(name|description|license): +(\S.*)$/.exec(line);
    if (!field || field[1] in meta) throw new Error(id + " 元数据格式错误或字段重复");
    meta[field[1]] = field[2].trim();
  }
  if (meta.name !== id) throw new Error(id + " 的 name 与目录不匹配");
  if (meta.license !== "MIT") throw new Error(id + " 需要明确声明 MIT 许可");
  const {description} = meta;
  if (!description || description.length > 1024 || !/\p{Script=Han}/u.test(description) ||
      !/^[\p{L}\p{N}]/u.test(description) || /[<>]|:\s|\s#|:$/.test(description)) {
    throw new Error(id + " 需要单行纯文本中文 description");
  }
  const used = new Set();
  function checkRef(path) {
    assertSkillFile(path);
    if (!Object.hasOwn(files,path)) throw new Error(id + " 缺少引用文件：" + path);
    used.add(path);
  }
  // 内置 Skill 的辅助文件通过相对路径引用，禁止指向文件夹外的文件。
  const body = match[2];
  for (const [,path] of body.matchAll(/\]\(([^()\n]+)\)/g)) checkRef(path);
  for (const ref of body.matchAll(/(?:assets|references)[\\/][\w./\\\p{Script=Han}-]+/gu)) {
    if (/[\\/:]/.test(body[ref.index-1] || "")) throw new Error(id + " 辅助文件路径必须从当前目录开始");
    checkRef(ref[0]);
  }
  for (const path of Object.keys(files)) {
    if (path !== "SKILL.md" && path !== "LICENSE" && !used.has(path)) {
      throw new Error(id + " 未在 SKILL.md 中引用：" + path);
    }
  }
  return description;
}

async function readSkill(dir,id,license,budget) {
  const files = {};
  function add(path,text) {
    budget.bytes += Buffer.byteLength(text);
    if (++budget.count > PACK_LIMITS.count || budget.bytes > PACK_LIMITS.total) {
      throw new Error("Skill 集合超出文件数量或大小限制");
    }
    files[path] = text;
  }
  add("LICENSE",license);
  await checkDir(dir);
  for (const name of (await readdir(dir)).sort()) {
    const path = join(dir,name);
    if (name === "SKILL.md") {
      add(name,await readText(path));
    } else if (name === "assets" || name === "references") {
      await checkDir(path);
      for (const child of (await readdir(path)).sort()) {
        const relative = name + "/" + child;
        assertSkillFile(relative);
        add(relative,await readText(join(path,child)));
      }
    } else {
      throw new Error(id + " 含有未允许的文件或目录：" + name);
    }
  }
  const description = validateSkill(id,files);
  const bytes = zipSkills([{id, files}]);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  return {pack:{id,description,files,sha256,size:bytes.length}, bytes};
}

/** 仅扫描受版本控制的自有文本 Skill，避免将抓取来的代码或外部仓库自动发布。 */
export async function buildPacks({
  srcDir = new URL("../skills/",import.meta.url),
  outDir = new URL("../dist-web/packs/",import.meta.url),
  licenseFile = new URL("../LICENSE",import.meta.url)
}={}) {
  const src = pathOf(srcDir), out = pathOf(outDir);
  await checkDir(src);
  const license = await readText(pathOf(licenseFile));
  if (!license.startsWith("MIT License\n") || !license.includes("Permission is hereby granted")) {
    throw new Error("缺少项目的 MIT 许可文件");
  }
  const budget = {count:0,bytes:0};
  const index = {version:1,packs:[]};
  const outputs = new Map();
  for (const id of (await readdir(src)).sort()) {
    assertSkillId(id);
    const {pack,bytes} = await readSkill(join(src,id),id,license,budget);
    index.packs.push(pack);
    outputs.set(id + ".zip",bytes);
  }
  if (!index.packs.length) throw new Error("没有可打包的 Skill");
  outputs.set("index.json",JSON.stringify(index) + "\n");
  await mkdir(out,{recursive:true});
  await checkDir(out);
  for (const [name, data] of outputs) {
    const path = join(out,name);
    const previous = await lstat(path).catch(e=>{
      if (e.code !== "ENOENT") throw e;
    });
    if (previous && (!previous.isFile() || previous.nlink !== 1)) throw new Error("拒绝覆盖链接：" + path);
    await writeFile(path,data);
  }
  return index;
}

if (import.meta.main) {
  const {packs} = await buildPacks();
  console.log("已生成 " + packs.length + " 个独立 Skill 下载包");
}
