#!/usr/bin/env node
// 生成桌面/移动版图标 src-tauri/icons/icon.png（二进制不提交，本地/CI 打包前生成）。
import { mkdir, writeFile } from "node:fs/promises";
import { iconPng } from "./icon-png.mjs";
await mkdir(new URL("../src-tauri/icons", import.meta.url), { recursive: true });
await writeFile(new URL("../src-tauri/icons/icon.png", import.meta.url), iconPng(512));
console.log("已生成 src-tauri/icons/icon.png");
