import { cp, rm, mkdir, writeFile } from "node:fs/promises";
import { iconPng } from "./icon-png.mjs";
await rm(new URL("../dist-web", import.meta.url), { recursive: true, force: true });
await mkdir(new URL("../dist-web/icons", import.meta.url), { recursive: true });
for (const p of ["index.html", "src", "data", "manifest.webmanifest", "sw.js"]) {
  await cp(new URL(`../${p}`, import.meta.url), new URL(`../dist-web/${p}`, import.meta.url), { recursive: true });
}
for (const s of [192, 512]) await writeFile(new URL(`../dist-web/icons/icon-${s}.png`, import.meta.url), iconPng(s));
console.log("dist-web 已组装（含 PWA 图标）");
