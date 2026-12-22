# 安全政策

## 设计原则

- 本项目是只读展示工具：只请求 GitHub 公开 API（`https://api.github.com`），不登录任何账号、不收集用户数据、不上传收藏（收藏仅存本机浏览器/应用本地存储）。
- 不包含任何密钥、token 或私人数据。`scripts/fetch-data.mjs` 可选读取环境变量 `GITHUB_TOKEN` 提高 API 限额——请只在本机/CI 密钥管理中设置，**切勿提交进仓库或写进代码**。
- 页面启用内容安全策略（CSP），只允许本站脚本与 `api.github.com` 连接；项目描述等外部文本一律转义后展示，外链只放行 `https://github.com/`，下载直链只放行 GitHub 官方域名（`codeload.github.com`、`objects.githubusercontent.com`、`release-assets.githubusercontent.com`），均带 `noopener noreferrer`；下载的是第三方项目文件，运行前请自行核查。
- GitHub Actions 遵循最小权限：默认 `contents: read`，仅部署/打包/数据更新的单个 job 获得所需写权限；所有第三方 action 固定到完整 commit SHA。带写权限的 workflow 只由推送到 `main`、推送版本标签、定时或仓库维护者手动触发，外部 fork 的 Pull Request 不会触发写权限。
- 桌面版（Tauri）不申请 shell、文件系统等权限，能力清单为空。

## 报告漏洞

发现安全问题请通过 GitHub 仓库的 Security → Report a vulnerability 私下报告（若已启用），或开 issue 时不要贴出任何密钥/个人信息。请勿公开利用细节直至修复。

## 数据说明

项目名、star 数、描述等来自 GitHub 公开 API，版权与准确性以原仓库为准；中文描述为翻译缓存，可能与原文有出入，请以原文为准。点击项目链接将跳转到 github.com，请自行判断第三方仓库的安全性，不要盲目运行陌生代码。

## 移动端签名

- Android 正式签名密钥只存放在 GitHub Secrets（`ANDROID_KEYSTORE_BASE64` 等）或维护者本机，永不进仓库；`.gitignore` 已屏蔽 `*.jks` / `*.keystore` / `keystore.properties`。
- 未配置正式密钥时 CI 生成 debug 签名 APK 并在文件名/Release 说明中标注：可安装，但签名每次不同、升级需卸载，且不应作为正式分发包信任。
- Release 附 `SHA256SUMS.txt`，下载后请核对校验和与来源仓库。
- iOS 无自由安装包；PWA「添加到主屏幕」仅缓存本站外壳，不收集数据。
