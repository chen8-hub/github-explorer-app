# GitHub 项目浏览

[打开网页版](https://chen8-hub.github.io/github-explorer-app/) · [查看同步进度](https://github.com/chen8-hub/github-explorer-app/actions/workflows/update-data.yml) · [已发布版本](https://github.com/chen8-hub/github-explorer-app/releases)

用中文浏览 GitHub 上超过 10,000 Stars 的公开项目。首页显示本次实际加载的仓库数、中文简介数和数据日期。首次同步完成前提供 60 条内置项目，数量会随每日快照变化。

## 使用

- **查项目**　在万星榜中可用中文、仓库名、语言和标签筛选，也可以切换「GitHub 全站」后按回车，搜索公开仓库，不限星数。全站模式只在提交搜索时向 GitHub 发送关键词，受 GitHub 搜索服务的结果上限和限流影响。
- **看热度**　总榜按 Star 总数排列。1 天、3 天、7 天榜按对应 UTC 日期快照的净增 Star 排列，只对有基线的仓库计算。暂无历史时会标注并展示期间有代码推送的项目。最新榜按代码推送时间排列。
- **看用途**　点击项目即可查看简介、标签对应的用途、原文和仓库信息。点击「阅读项目说明」可按需加载原始 README 文本，至多展示前 30,000 个字符。项目名始终保留原文。
- **下载**　无需登录即可访问公开源码 ZIP、TAR.GZ 和作者上传的最新 Release 文件。可按系统筛选、复制链接，也可打开原仓库。源码通常需要构建，发布附件也可能只是文档或校验文件。安装前请自行核实来源。
- **收藏**　书签与语言偏好仅保存在本机。浏览器清除站点数据或卸载应用可能导致收藏丢失。
- **手机安装**　用 Safari 打开网页版，点分享后选「添加到主屏幕」。Android 可用 Chrome 浏览器的安装选项。成功加载并缓存后可离线看榜单，实时搜索、原文说明与文件下载需要联网。iOS 使用网页应用。

## 自动更新与翻译

仓库 Settings → Pages → Build and deployment 的 Source 选择 GitHub Actions。提交到 main 会先测试并构建静态站点，部署内容只包含前端资源和展示数据。安装包通过独立的打包流程生成。

首次把更新工作流推到 main 时、此后每天北京时间 08:30 定时触发，也可在 Actions 中手动运行「每日更新项目数据」。任务按星数区间分页查询公开仓库（包含 fork），检查总数、可见性及重复项。抓取失败时不提交不完整的快照。GitHub 搜索索引和数据会实时变化，快照不代表无遗漏的实时总数。

更新任务在 GitHub Actions 运行器上执行英译中。优先处理新增及高排名项目，每次最多尝试 900 条。缓存与原文绑定，保留已校订译文。无法确认的翻译会留在队列，网页标记「待翻译」并保留原文。自动翻译可能出错，请对照原文。翻译步骤失败时保留抓取结果并等待下一轮补译。

- `data/repos.json` 存储公开项目信息和最近的涨星数据。
- `data/star-history.json` 存储最近 8 个自然日的可用 Star 快照。
- `data/translations.json` 以仓库全名索引原文和译文。机器翻译含 `machine: true`。
- `data/translation-queue.json` 列出仍需处理的项目。

模型使用 [Helsinki-NLP OPUS-MT en-zh](https://huggingface.co/Helsinki-NLP/opus-mt-en-zh)（Apache-2.0）及 [Sams200 转换版](https://huggingface.co/Sams200/opus-mt-en-zh)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)），通过 CTranslate2 在运行器上推理。模型参数不随网页或安装包分发。

## 开发

使用 Node.js 24，网页运行与测试无须安装 npm 依赖。

```sh
npm test
npm run dev
npm run build
```

开发地址为 http://127.0.0.1:5173/ ，生产目录为 `dist-web/`。服务默认仅监听本机。数据同步和翻译由 Actions 运行，无需配置个人令牌。

桌面端先安装 [Tauri 平台依赖](https://tauri.app/start/prerequisites/)，再运行以下命令。

```sh
npm ci --ignore-scripts
npm run desktop:dev
npm run desktop:build
```

## 安装包

Actions 中手动运行「构建桌面版与 Android 安装包」，测试产物保留 14 天。可单独运行「构建 Android APK」。Windows 目标为 EXE，macOS 为通用 DMG，Linux 为 DEB 和 AppImage。桌面包未做开发者签名或公证。原生客户端内置构建时数据，启动时会尝试读取本站新快照。

推送与 package.json、Cargo.toml 和 tauri.conf.json 版本一致的 `vX.Y.Z` 标签，所有平台通过后才生成一个 Release 草稿和 SHA256SUMS.txt。维护者核验后决定是否发布。仓库中存在打包流程不代表已有可下载版本。

需要正式 Android 签名时，请离线备份签名材料，并仅在 GitHub Actions Secrets 中设置 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS` 和 `ANDROID_KEY_PASSWORD`。手动构建或没有正式签名时使用临时测试签名，文件名包含 test，升级可能需先卸载，不能作为正式签名包分发。部分配置缺失时标签构建会停止。

[安全与隐私](SECURITY.md) · [MIT 许可](LICENSE)
