import { cp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { iconPng } from "./icon-png.mjs";
import { skyline } from "./skyline.mjs";
import { buildPacks } from "./pack-skills.mjs";
const out = new URL("../dist-web/",import.meta.url);
const dst = path => new URL(path,out);
const src = path => new URL("../"+path,import.meta.url);
await rm(out,{recursive:true,force:true});
await mkdir(dst("icons/"),{recursive:true});
await buildPacks();
for (const file of ["src","manifest.webmanifest","sw.js","data/seed.json","data/translations.json","data/skill-sources.json"]) {
  await cp(src(file),dst(file),{recursive:true});
}
try {
  await cp(src("data/repos.json"),dst("data/repos.json"));
} catch (e) {
  if(e.code !== "ENOENT") throw e;
  await writeFile(dst("data/repos.json"),"null");
}
let html = await readFile(src("index.html"),"utf8");
if (process.argv.includes("--native")) {
  html=html.replace("connect-src 'self'", "connect-src 'self' ipc: http://ipc.localhost https://chen8-hub.github.io/github-explorer-app/data/");
}
await writeFile(dst("index.html"),html);
await writeFile(dst("src/skyline.svg"),skyline());
for(const size of [192,512]) await writeFile(dst("icons/icon-"+size+".png"),iconPng(size));
console.log("网页和离线资源已生成到 dist-web");
