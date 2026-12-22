# GitHub 项目浏览 · GitHub Explorer

浏览 GitHub 上 **star 过万**的热门项目（2026-12-22 已收录 5,917 个），带中文翻译切换。网页版 + 桌面版（Tauri）+ Android APK，同一套代码。


## 功能

- **榜单**：总榜 / 1天 / 3天 / 7天（近期活跃）/ 最新
- **分类**：AI、前端、后端、数据、开发工具、移动、游戏、安全、系统、学习资源
- **搜索**：无全量数据时直连 GitHub Search API 检索 star 过万项目；有全量数据（data/repos.json）时本地过滤
- **项目详情页**：点任意项目进入详细介绍——干什么用的（中文）、适合场景、怎么用/安装（通用命令，以原项目 README 为准）、关键信息
- **直接下载（不用 GitHub 账号）**：详情页直接给源码包 ZIP/TAR 直链与最新 Release 安装包直链（文件名/大小/下载次数），可复制下载地址；跳转原仓库为可选入口，两者都有
- **自动更新**：每日自动抓取新晋 star 过万项目、去重录入、更新数据并重新部署网页版；未译项目进入翻译队列并标注「未译」；打开应用时若有新项目会提示刷新（不强制）
- **收藏**：保存在本机浏览器/桌面应用本地，不上传
- **中文翻译切换**：项目名保留原文，描述可在中文译文与原文间一键切换；未译项目显示原文并标注「未译」
- **离线种子数据**：内置总榜前 60 个项目（含中文译文），API 限流时也能看
- **全量数据**：运行抓取脚本生成 5,917 个项目全量数据后，榜单/分类/搜索全部本地过滤

## 网页版运行

零依赖，任意静态服务器即可：

```bash
npm run dev          # 组装 dist-web 后在 5173 端口启动
# 打开 http://localhost:5173
```

或直接部署到 GitHub Pages：仓库已带 `.github/workflows/pages.yml`，推送到 `main` 后自动部署（需在仓库 Settings → Pages 里选 GitHub Actions）。

## 桌面版（Tauri）

需要本机安装 Rust 与各平台依赖（见 [Tauri 官方文档](https://tauri.app/start/prerequisites/)）：

```bash
npm install
npm run desktop:dev     # 开发运行
npm run desktop:build   # 打包当前平台安装包
```

不想本地装环境：推送 `v*` 标签（如 `v0.1.0`）后，`.github/workflows/release.yml` 会在 GitHub Actions 上自动打包 **Windows / macOS / Linux** 安装包并生成 Release 草稿，检查无误后发布即可。注意：桌面安装包未做代码签名/公证，Windows 可能弹 SmartScreen、macOS 可能提示无法验证开发者，请确认来源为本仓库 Release 后再决定是否运行。

## 全量数据更新

```bash
npm run fetch-data
```

按 star 区间切分抓取全部 star>10000 项目写入 `data/repos.json`（GitHub Search API 单查询上限 1000 条，切分绕过）。未登录限额约 10 次/分钟，脚本会自动等待重试；设置环境变量 `GITHUB_TOKEN` 可提高限额（**切勿把 token 提交进仓库**）。仓库已带每日自动更新 workflow（`.github/workflows/update-data.yml`）。

中文译文缓存放在 `data/translations.json`（`仓库全名 → 中文描述`），欢迎补充提交；抓取脚本会自动合并，并把未译项目写入 `data/translation-queue.json` 排队补译。下载链接只放行 GitHub 官方域名（github.com / codeload.github.com / objects.githubusercontent.com / release-assets.githubusercontent.com），公开仓库无需登录即可下载。

## 测试

```bash
npm test
```

## 目录结构

```
index.html              网页入口
src/app.js              应用逻辑（榜单/分类/搜索/收藏/翻译切换）
src/lib.js              查询构造、分类、格式化（纯函数，带测试）
src/styles.css          深色主题样式
data/seed.json          总榜前 60 种子数据（含中文，2026-12-22 导出）
data/translations.json  中文译文缓存
scripts/fetch-data.mjs  全量数据抓取
scripts/prepare-web.mjs 组装 dist-web（Pages/桌面打包用）
src-tauri/              Tauri 桌面版配置与入口
.github/workflows/      Pages 部署 / 桌面打包 / Android 打包 / 每日数据更新
manifest.webmanifest    PWA 配置（添加到主屏幕）
sw.js                   Service Worker（仅缓存本站外壳）
SECURITY.md            安全政策
```

## 安全与隐私

- 只读 GitHub 公开 API，不登录账号、不收集用户数据；收藏仅存本机本地存储，不上传。
- 不包含任何密钥、token 或私人数据；`GITHUB_TOKEN` 只通过环境变量/CI 密钥注入，切勿提交进仓库。
- 页面启用 CSP，外部文本转义展示，外链只放行 `https://github.com/`；GitHub Actions 最小权限、第三方 action 固定 commit SHA，外部 fork 的 PR 不触发写权限。详见 [SECURITY.md](SECURITY.md)。
- 数据来自 GitHub 公开 API，项目版权、star 数与描述准确性以原仓库为准；中文描述为翻译缓存，可能与原文有出入。跳转第三方仓库后请自行判断安全性，不要盲目运行陌生代码。
- 桌面版 identifier 为 `app.githubexplorer.desktop`；二进制图标不提交进仓库，打包前由 `npm run generate-icon` 生成（CI 自动执行）。

## License

[MIT](LICENSE)

## 手机版

### Android APK（可下载安装）

推送 `v*` 标签后，`.github/workflows/release-android.yml` 会自动打包 APK 并附加到 Release 草稿（附 `SHA256SUMS.txt` 校验和），在手机上下载 `.apk` 即可安装（需允许「安装未知应用」）。

- **未配置正式签名时**：自动生成 **debug 签名** APK——能装、能用，但每次构建签名不同，升级新版前需先卸载旧版；也不适合正式对外分发，手机可能提示来源未知。
- **正式签名**：在本机生成 keystore（`keytool -genkeypair -v -keystore release.jks -alias github-explorer -keyalg RSA -keysize 2048 -validity 10000`），把文件 base64 后存入仓库 Settings → Secrets 的 `ANDROID_KEYSTORE_BASE64`，并设置 `ANDROID_KEYSTORE_PASSWORD` / `ANDROID_KEY_ALIAS` / `ANDROID_KEY_PASSWORD`。**密钥文件和密码永不提交进仓库**；请离线备份，丢失后将无法以同一身份升级应用。
- 未签名的 release APK 无法安装，所以本项目不会发布未签名包。

### iOS

iOS 不允许像 Android 那样自由下载安装：正式分发需 Apple 开发者账号（付费）+ 签名审核上架 App Store，或 TestFlight。本项目不提供 iOS 安装包。

**替代方案 PWA**：用 Safari 打开网页版 → 分享 →「添加到主屏幕」，即可像软件一样从桌面图标打开（全屏、离线外壳缓存）。Android 浏览器同样支持「添加到主屏幕」。
