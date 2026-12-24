# Skill 集市 · GitHub 项目浏览

[项目网站](https://chen8-hub.github.io/github-explorer-app/) · [Skill 目录更新](.github/workflows/scan-skills.yml) · [热榜同步进度](https://github.com/chen8-hub/github-explorer-app/actions/workflows/update-data.yml) · [已发布版本](https://github.com/chen8-hub/github-explorer-app/releases)

首页可以按想做的事找 AI 技能，查看示例，把喜欢的 Skill 收进工具箱。原有的 GitHub 项目浏览保留在「万星热榜」。本页说明仓库当前版本的功能，网站内容以最近一次部署为准。

## 找到并下载 Skill

1. **发现或搜索**　试试「月底对账」「整理会议记录」「扫描件文字识别」。集市在本机匹配标题、简介、场景、材料、结果、作者和用途标签。也可以按类别筛选或勾选「只看可直接下载」。
2. **刷一刷**　手机上下滑动，电脑可用方向键、滚轮或「上一个」「下一个」。每张卡片展示具体需求和结果。点「详情」了解需要准备的材料、使用限制和获取方式，点「复制示例」后换成自己的任务。原创 Skill 还提供输出片段。
3. **收藏和打包**　点书签加入工具箱。勾选多个原创 Skill，点「打包下载」即可保存一个 ZIP，也能将选中项存为分组。删除分组会保留收藏。
4. **分享和记录**　「分享清单」分享当前分组或全部收藏。「我的」可分别查看和清空浏览记录、下载记录。下载记录只表示发起过下载，是否保存成功请看浏览器。

| 卡片按钮 | 可以获得什么 |
| --- | --- |
| 下载 Skill | 首批 10 个集市原创中文 Skill，按 MIT 许可提供。浏览器在本机生成独立 ZIP，含说明、参考示例和许可证。 |
| 作者 ZIP | 从作者的 GitHub 仓库获取独立压缩包，需要联网。第三方文件不参与合并打包。 |
| 查看目录 | 打开作者的 Skill 文件夹。若选择「下载整个仓库 ZIP」，解压后需自行找到对应目录，核对依赖和许可。 |

**下载后怎么用**　以「短视频分镜脚本」为例，解压 ZIP，把整个 `video-storyboard` 文件夹放入项目的 `.agents/skills/`，使入口为 `.agents/skills/video-storyboard/SKILL.md`。用 Codex 打开该项目，输入 `$video-storyboard 给读书应用写一份 30 秒的分镜脚本`。批量包解压后每项各有一个文件夹。集市不会自动安装或执行 Skill。

首批 10 个原创包解压后，在隔离的项目目录中通过了 Codex CLI 的 `skills/list` 识别检查。检查覆盖名称和目录识别，尚未逐项验证模型输出效果。

## 手机与离线使用

用 Safari 打开网站，点分享后选「添加到主屏幕」。Android 可用 Chrome 的安装选项。网页成功缓存后可离线浏览集市和热榜、搜索本地数据、打包原创 Skill。GitHub 全站搜索、原始 README、第三方文件和外部链接需要联网。本站不提供下载加速。

也可以用浏览器直接打开单文件版 `skill-market.html`。它使用构建时的快照，分享时会复制一段以 `skills:` 开头的清单码，粘贴到集市搜索框即可查看。网页版通过链接分享。两种方式都只传递技能标识，接收方能看到其当前目录中收录的项目。

## 万星热榜

这里可浏览 GitHub 上超过 10,000 Stars 的公开项目。榜单显示本次加载的仓库数、中文简介数和数据日期。首次同步前提供 60 条内置项目。

- **查项目**　在万星榜中可用中文、仓库名、语言和标签筛选。切换到「GitHub 全站」会用已有关键词搜索不限星数的公开仓库，新输入的词按回车提交。全站搜索受 GitHub 的结果上限和限流影响。
- **看热度**　总榜按 Star 总数排列。1 天、3 天、7 天榜按对应 UTC 日期快照的净增 Star 排列，只对有基线的仓库计算。暂无历史时会标注并展示期间有代码推送的项目。最新榜按代码推送时间排列。
- **看用途**　点击项目即可查看简介、标签对应的用途、原文和仓库信息。点击「阅读项目说明」可按需加载原始 README 文本，至多展示前 30,000 个字符。项目名始终保留原文。
- **下载**　无需登录即可访问公开源码 ZIP、TAR.GZ 和作者上传的最新 Release 文件。可按系统筛选、复制链接，也可打开原仓库。源码通常需要构建，发布附件也可能只是文档或校验文件。安装前请自行核实来源。
- **收藏**　项目收藏与 Skill 工具箱分开保存。收藏、分组、记录和语言偏好仅保存在本机。清除站点数据或卸载应用可能导致记录丢失。

## 自动更新与翻译

仓库 Settings → Pages → Build and deployment 的 Source 选择 GitHub Actions。提交到 main 会先测试并构建静态站点，部署内容包括前端资源、展示数据和原创 Skill 包。桌面版与 Android 安装包通过独立流程生成。

### Skill 来源

- 原创 Skill 存放在 [skills/](skills/)。构建时校验目录和引用，在 `dist-web/packs/` 生成各项 ZIP 和 `index.json`。详情中显示的 SHA-256 对应单个原创 ZIP。新增的合规原创包可直接使用文件标题和中文简介生成卡片。
- 外部目录来自 [Anthropic](https://github.com/anthropics/skills) 和 [Vercel](https://github.com/vercel-labs/agent-skills)。下载地址固定到扫描时的提交。Vercel 仓库同级同名的 ZIP 可从作者处单独获取。第三方文件不会混入原创包。

### 介绍自动更新

[更新 Skill 目录与中文介绍](.github/workflows/scan-skills.yml) 计划每天北京时间 10:17 运行，也支持手动触发。日常收录无需电脑开机、个人令牌或付费翻译服务。

1. [扫描程序](scripts/scan-skills.mjs) 在 GitHub Actions 中检查两个来源默认分支的 `skills/<名称>/SKILL.md`。仅在文件新增或内容标识变化时读取说明正文，核对版本与大小，不执行外部代码。
2. [介绍插件](scripts/skill-profiles.mjs) 提取描述和使用情境，复用相同片段的译文。有待译文本时才调用本流程的英译中模型。原文与译文保存在 `data/skill-sources.json`。扫描失败保留上一版，模型失败或译文未通过校验则保留原文，下次重试。
3. 独立任务复查目录，只在 main 上提交变化并部署网站。网页版重新打开时读最新数据。安装版先使用内置目录，再尝试联网更新外部目录。单文件离线版保留生成时的快照。

首批 38 项有逐条编写的中文讲解、三个场景、材料、结果、限制和提问示例。作者修改简介后，详情会展开最新同步的说明供核对，原有讲解和示例保留作参考。新增条目由 [展示模块](src/skill-guides.js) 根据作者摘要、用法和类别规则生成基础介绍与提问建议。作者未说明的用途和产物不作保证，机器翻译也可能有误。

### 万星项目同步

首次把更新工作流推到 main 时、此后每天北京时间 08:30 定时触发，也可在 Actions 中手动运行「每日更新项目数据」。任务按星数区间分页查询公开仓库（包含 fork），检查总数、可见性及重复项。抓取失败时不提交不完整的快照。GitHub 搜索索引和数据会实时变化，快照不代表无遗漏的实时总数。

更新任务在 GitHub Actions 运行器上执行英译中。优先处理新增及高排名项目，每次最多尝试 900 条。缓存与原文绑定，保留已校订译文。无法确认的翻译会留在队列，网页标记「待翻译」并保留原文。自动翻译可能出错，请对照原文。翻译步骤失败时保留抓取结果并等待下一轮补译。

- `data/repos.json` 存储公开项目信息和最近的涨星数据。
- `data/star-history.json` 存储最近 8 个自然日的可用 Star 快照。
- `data/translations.json` 以仓库全名索引原文和译文。机器翻译含 `machine: true`。
- `data/translation-queue.json` 列出仍需处理的项目。

模型使用 [Helsinki-NLP OPUS-MT en-zh](https://huggingface.co/Helsinki-NLP/opus-mt-en-zh)（Apache-2.0）及 [Sams200 转换版](https://huggingface.co/Sams200/opus-mt-en-zh)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)），通过 CTranslate2 在运行器上推理。模型参数不随网页或安装包分发。

## 开发

使用 Node.js 24，网页运行与测试无须安装 npm 依赖。下列命令可分别执行。

```sh
npm test          # 运行测试
npm run dev       # 构建并启动本地预览
npm run build     # 生成网站和独立 Skill 包
npm run portable  # 重新构建并生成 dist/skill-market.html
```

开发地址为 http://127.0.0.1:5173/ ，生产目录为 `dist-web/`。服务默认仅监听本机。单文件版无需启动服务器。数据同步和翻译由 Actions 运行，无需配置个人令牌。

桌面端先安装 [Tauri 平台依赖](https://tauri.app/start/prerequisites/)，再运行以下命令。

```sh
npm ci --ignore-scripts
npm run desktop:dev
npm run desktop:build
```

## 安装包

Actions 中手动运行「构建桌面版与 Android 安装包」，测试产物保留 14 天。可单独运行「构建 Android APK」。Windows 目标为 EXE，macOS 为通用 DMG，Linux 为 DEB 和 AppImage。桌面包未做开发者签名或公证。原生客户端内置构建时数据，首次打开万星热榜时会尝试读取本站新榜单。

推送与 package.json、Cargo.toml 和 tauri.conf.json 版本一致的 `vX.Y.Z` 标签，所有平台通过后才生成一个 Release 草稿和 SHA256SUMS.txt。维护者核验后决定是否发布。仓库中存在打包流程不代表已有可下载版本。

需要正式 Android 签名时，请离线备份签名材料，并仅在 GitHub Actions Secrets 中设置 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS` 和 `ANDROID_KEY_PASSWORD`。手动构建或没有正式签名时使用临时测试签名，文件名包含 test，升级可能需先卸载，不能作为正式签名包分发。部分配置缺失时标签构建会停止。

[安全与隐私](SECURITY.md) · [MIT 许可](LICENSE)
