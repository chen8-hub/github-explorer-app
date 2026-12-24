// npm run build 后运行 node scripts/portable.mjs。仅内嵌静态站点的固定公开资源。
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const input = new URL("../dist-web/", import.meta.url);
const output = new URL("../dist/skill-market.html", import.meta.url);
const modules = ["lib","catalog","icons","skill-zip","original-guides","anthropic-guides","vercel-guides",
  "skill-guides","skill-data","cover","market","app"];
const snapshots = ["data/seed.json","data/repos.json","data/translations.json","data/skill-sources.json","packs/index.json"];
const read = async path => (await readFile(new URL(path, input), "utf8")).replace(/\r\n?/g, "\n");
const base64 = async path => (await readFile(new URL(path, input))).toString("base64");
const hash = text => "'sha256-" + createHash("sha256").update(text).digest("base64") + "'";

// 为本项目的具名导入保留每个模块自己的作用域，避免不同页面的内部函数或变量重名。
async function bundleScripts() {
  const loaded = new Map(), chunks = [];
  for (const name of modules) {
    const exports = new Set();
    const body = (await read("src/" + name + ".js"))
      .replace(/^import\s*\{([^}]+)\}\s*from\s*["']\.\/([a-z0-9-]+)\.js["'];?/gm, (_, imports, from) => {
        const source = loaded.get(from);
        const bindings = imports.split(",").map(s => s.trim()).filter(Boolean).map(binding => {
          const [key, alias] = binding.split(/\s+as\s+/);
          if (!source?.exports.has(key)) throw new Error(name + " 引入了未知导出 " + from + "." + key);
          return alias ? key + ":" + alias : key;
        });
        return "const {" + bindings.join(",") + "}=" + source.variable + ";";
      })
      .replace(/^export\s+((?:async\s+)?function|const|let|class)\s+([a-zA-Z_$][\w$]*)/gm, (_, type, key) => {
        exports.add(key);
        return type + " " + key;
      });
    if (/^\s*(?:import|export)\b/m.test(body)) throw new Error(name + " 包含未支持的模块语法");
    const variable = "__module" + loaded.size;
    loaded.set(name, {exports, variable});
    chunks.push(name === "app" ? body :
      "const " + variable + "=(()=>{\n" + body + "\nreturn {" + [...exports].join(",") + "};\n})();");
  }
  const data = Object.create(null);
  for (const path of snapshots) {
    // 快照保留为 JSON 字符串，交给 Response 解析，数据中的属性不能变成 JS 语法。
    data[path] = JSON.stringify(JSON.parse(await read(path)));
  }
  const embedded = JSON.stringify(data).replaceAll("<","\\u003c").replaceAll("\u2028","\\u2028").replaceAll("\u2029","\\u2029");
  const js = [
    "const __assets=" + embedded + ";",
    "async function fetch(url,options) {",
    "  const key=String(url).replace(/^\\.\\//,'');",
    "  if (Object.hasOwn(__assets,key)) return new Response(__assets[key],{headers:{'Content-Type':'application/json'}});",
    "  if (key.startsWith('https://api.github.com/')) return globalThis.fetch(url,options);",
    "  return new Response(null,{status:404});",
    "}",
    ...chunks,
  ].join("\n");
  if (/<\/script\b/i.test(js)) throw new Error("脚本包含内联结束标记");
  const check = spawnSync(process.execPath, ["--input-type=module","--check"], {input:js, encoding:"utf8",windowsHide:true});
  if (check.error) throw check.error;
  if (check.status !== 0) throw new Error("内联脚本语法检查失败 " + check.stderr.slice(0, 320));
  return js;
}

export async function portableHtml() {
  const js = await bundleScripts();
  const skyline = "url(data:image/svg+xml;base64," + await base64("src/skyline.svg") + ")";
  const css = (await Promise.all(["src/styles.css","src/market.css"].map(read))).join("\n")
    .replace(/url\(["']?(?:\.\/)?skyline\.svg["']?\)/g, () => skyline);
  if (/<\/style\b/i.test(css)) throw new Error("样式包含内联结束标记");
  const icon = await base64("icons/icon-192.png");
  const html = (await read("index.html"))
    .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g, "")
    .replace('href="icons/icon-192.png"', 'href="data:image/png;base64,' + icon + '"')
    .replace("script-src 'self'; style-src 'self';", "script-src " + hash(js) + "; style-src " + hash(css) + ";")
    .replace('<link rel="stylesheet" href="src/styles.css">', () => "<style>" + css + "</style>")
    .replace('<link rel="stylesheet" href="src/market.css">', "")
    .replace('<script type="module" src="src/app.js"></script>', () => '<script type="module">' + js + "</script>");
  if (!html.includes("script-src " + hash(js)) || !html.includes("style-src " + hash(css)) ||
      !html.includes('<script type="module">') || !html.includes("<style>") ||
      /<link rel="stylesheet"|<script[^>]+src=/i.test(html)) {
    throw new Error("网页入口已变更，请检查单文件预览资源");
  }
  return html;
}

if (import.meta.main) {
  const html = await portableHtml();
  await mkdir(new URL("./", output), {recursive:true});
  await writeFile(output, html);
  console.log("已生成 " + fileURLToPath(output));
}
