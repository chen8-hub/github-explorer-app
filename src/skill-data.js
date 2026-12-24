import {authorText,autoGuide,curatedGuide} from "./skill-guides.js";

// 编辑精选的任务说明与示例。任务词用于本地检索，不向网络发送。
const originals = [
  ["video-storyboard","短视频分镜脚本","内容创作","film","把一句创意写成逐秒分镜，画面、旁白和转场一起安排。","视频 短片 拍宣传片 产品宣传片 宣传片 分镜 脚本 剪辑 拍摄 口播 抖音 旁白 广告 电影 storyboard vlog","给一款读书 App 拍 30 秒宣传片。第一帧是一个黑点，突出每天坚持读十分钟。","0–3 秒　黑点变成时钟指针。\n3–8 秒　地铁进站，乘客翻开手机里的书。\n旁白　等一班车，够读完两页。"],
  ["meeting-actions","会议纪要转待办","办公效率","notes","从聊天记录里找出已定事项、负责人和截止时间。","会议 纪要 待办 记录 整理 转写 聊天 开会 录音 总结 任务 跟进 todo","周五发测试版，小陈周三交图。文案还没定谁负责。","周三交图 → 小陈\n周五发测试版 → 负责人待确认\n待讨论 → 文案分工"],
  ["slides-outline","PPT 逐页大纲","办公效率","slides","按听众和演讲时长，排好每页结论、图表和讲稿。","ppt 幻灯 演示 汇报 提案 路演 讲稿 演讲 大纲 powerpoint","给新同事做 5 分钟产品入门分享，重点是为什么要做收藏。","第 1 页　好工具刷到就忘，怎么办？\n画面　对比浏览记录和收藏夹。\n讲述　用一段通勤途中发现工具的故事开场。"],
  ["spreadsheet-check","表格数据体检","数据分析","chart","标出重复值、缺失项和数字异常，给出核对清单。","表格 数据 统计 分析 清洗 检查 去重 重复 异常 excel csv xlsx 账单 核对","第 1 行表头为订单号、金额，数据为 A01,25 / A01,25 / A02,空。","第 2、3 行订单号与金额相同，核对是否重复入账。\n第 4 行金额缺失，暂不计作零元。"],
  ["product-copy","商品卖点文案","内容创作","copy","把产品参数转成顾客看得懂的标题、卖点和详情。","产品 商品 卖点 文案 宣传 推广 电商 营销 带货 淘宝 小红书 种草 标题","给 280 克、可折叠的通勤雨伞写一句主标题。","280 克折叠伞，给通勤包留点空间。"],
  ["subtitle-polish","字幕校对","内容创作","film","保留 SRT 时间码，修正错别字、标点和断句。","视频 字幕 断句 校对 时间轴 时间码 剪辑 错别字 srt","帮我校对这段 SRT，保持编号和时间轴不变。\n12\n00:00:05,000 --> 00:00:07,000\n从一个黑点开使。","12\n00:00:05,000 --> 00:00:07,000\n从一个黑点开始。"],
  ["weekly-report","一周工作复盘","办公效率","notes","把零散进度整理成周报，列出成果、风险和下周计划。","汇报 工作周报 周报 周总结 总结 周会 复盘 进展 计划 日报","这周发布了搜索，修掉 3 个问题，导出还在等样例。","成果　上线搜索功能，修复 3 个问题。\n待协调　补充导出所需的样例。\n下周　拿到样例后验证导出。"],
  ["research-compare","资料对比分析","数据分析","chart","并排对照多份资料，区分证据、差异和待验证的问题。","资料 研究 调研 分析 方案 对比 比较 选型 竞品 信息 整理 论文","A 每人月付 20 元，B 每年 600 元包 5 人，为 3 人团队比较。","按全年使用计算，A 为 720 元，B 为 600 元。\n还需核对功能差异及中途退款条件。"],
  ["resume-polish","简历针对性优化","生活成长","copy","对照岗位要求改写项目经历，保留事实和数字。","简历 招聘 工作 求职 面试 实习 岗位 优化 润色 cv resume","应聘内容运营。原经历是参与公众号运营并撰写 8 篇推文。","参与公众号内容运营，完成 8 篇推文撰写。\n可补充　选题职责、阅读量和统计周期。"],
  ["travel-planner","旅行路线规划","生活成长","map","根据天数、节奏和偏好安排路线，留出交通和备选时间。","旅行 出行 旅游 计划 规划 行程 路线 攻略 周末 亲子 度假 景点","上海周末半天，想散步看建筑，带老人，尽量少走路。","上午　外滩选一小段慢走，安排中途休息。\n雨天　改为附近室内展馆，出发前确认预约情况。"]
];

const thirdParty = {
  "academy-guide":["Claude 学习指南","生活成长","notes","按你的使用问题推荐 Claude Academy 的课程、教程和案例。","入门 学习 课程 教程 claude"],
  "claude-api":["Claude API 开发指南","设计开发","code","查询 SDK 用法、工具调用、缓存与模型迁移说明。","编程 开发 接口 claude sdk"],
  "discernment-nudge":["关键假设复核","数据分析","chart","针对一份建议或分析提出复核问题，检查事实、假设和遗漏。","决策 建议 分析 推理 复核 假设"],
  "deploy-to-vercel":["发布网站到 Vercel","设计开发","code","为网站或应用创建部署和预览链接，需要相应的项目权限。","部署 应用 网站 发布 上线 vercel"],
  "vercel-cli-with-tokens":["Vercel 命令行部署","设计开发","code","通过已授权的命令行环境管理部署、项目配置和环境变量。","部署 网站 发布 命令行 运维 vercel"],
  "vercel-optimize":["Vercel 成本与性能分析","设计开发","chart","结合用量指标和项目配置，找出值得优先处理的性能与费用问题。","成本 费用 性能 优化 vercel"],
  "pdf":["PDF 处理","办公效率","notes","读取、合并或拆分 PDF，提取表格与文字。","文档 提取 转换 扫描 合并"],
  "docx":["Word 文档编辑","办公效率","notes","制作与调整 Word 文档、批注和修订。","文档 排版 报告"],
  "pptx":["制作 PowerPoint 演示文稿","办公效率","slides","创建、修改和检查演示文稿文件。","幻灯 演示 汇报 课件 ppt"],
  "xlsx":["Excel 工作簿处理","数据分析","chart","处理工作簿、公式和表格格式。","表格 统计 数据 excel"],
  "algorithmic-art":["生成式艺术","设计开发","map","用代码创作可调参数的几何和粒子图案。","图案 生成艺术 视觉 绘画"],
  "brand-guidelines":["品牌视觉规范","设计开发","copy","将 Anthropic 的品牌颜色和字体应用到设计稿。","配色 字体 品牌"],
  "canvas-design":["海报与平面设计","设计开发","map","用视觉构图制作静态海报和图形作品。","海报 设计 图片 封面 平面"],
  "doc-coauthoring":["文档协作写作","办公效率","notes","从需求访谈到初稿和读者反馈，分阶段撰写文档。","协作 方案 提案"],
  "frontend-design":["前端界面设计","设计开发","code","设计网站、落地页和交互组件。","网页 网站 前端 界面 ui html 设计"],
  "internal-comms":["内部沟通写作","办公效率","notes","组织团队消息、项目更新和内部公告。","报告 通知 沟通"],
  "mcp-builder":["搭建 MCP 服务","设计开发","code","将外部服务封装成 AI 可以调用的工具。","开发 接口 mcp"],
  "skill-creator":["制作和评估 Skill","设计开发","code","起草新的技能说明，为触发条件和效果设计测试。","创建 制作 skill 技能 测试"],
  "slack-gif-creator":["制作 Slack 动图","内容创作","film","为团队聊天制作适合在 Slack 发送的动图。","动图 gif 表情包 动画"],
  "theme-factory":["演示与文档配色","设计开发","slides","为幻灯和报告搭配统一的字体与颜色。","主题 颜色 配色"],
  "web-artifacts-builder":["交互网页组件","设计开发","code","构建包含多个组件和交互状态的网页作品。","网页 搭建 网站"],
  "webapp-testing":["网页应用测试","设计开发","code","用浏览器验证页面交互、收集截图和日志。","网站 页面 测试 自动化"],
  "react-best-practices":["React 性能优化","设计开发","code","检查 React 和 Next.js 页面加载与渲染效率。","性能 网站 前端 react"],
  "react-view-transitions":["React 页面转场","设计开发","map","为组件和页面切换设计自然的过渡动画。","动画 转场 前端 react"],
  "react-native-skills":["React Native 开发","设计开发","code","构建移动端界面并改善列表与动画性能。","移动 手机 性能 开发"],
  "composition-patterns":["React 组件组合","设计开发","code","梳理可复用组件与状态共享方式。","组件 架构 开发"],
  "web-design-guidelines":["网页设计检查","设计开发","slides","检查界面的可访问性、排版和交互细节。","网页 视觉 网站 设计 检查"],
  "writing-guidelines":["文档与文案审阅","内容创作","copy","对照写作指南检查文章、帮助文档和网页说明的表达与语气。","写作 文案 文档 审稿 语气 风格"],
};

export function sourceEntry(s) {
  const vercel=s?.repo==="vercel-labs/agent-skills";
  if(!s || (!vercel && s.repo!=="anthropics/skills") || typeof s.id!=="string" ||
    s.id.length>64 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id) || s.path!=="skills/"+s.id ||
    typeof s.ref!=="string" || !/^(main|[0-9a-f]{40})$/.test(s.ref)) return null;
  const key=(vercel?"vercel-":"anthropic-")+s.id;
  const profile=authorText(s.profile);
  const known=curatedGuide(key,vercel?"vercel":"anthropic");
  const auto=autoGuide(s.id,profile);
  const guide=known || auto.guide;
  const [title,group,art,desc,tags]=known && Object.hasOwn(thirdParty,s.id) ? thirdParty[s.id] :
    [s.id,auto.group,auto.art,auto.desc,auto.tags];
  const url="https://github.com/"+s.repo+"/tree/"+s.ref+"/"+s.path;
  return {
    key,id:s.id,title,group,art,desc:profile?.revised && profile.summaryZh || desc,tags,guide,profile,prompt:guide.prompt,
    author:vercel?"Vercel":"Anthropic",repo:s.repo,ref:s.ref,url,
    count:Number.isSafeInteger(s.files)&&s.files>0?s.files:null,hasScripts:s.hasScripts===true,
    repoZip:"https://codeload.github.com/"+s.repo+"/zip/"+s.ref,
    zip:vercel && s.hasZip===true ? "https://github.com/"+s.repo+"/raw/"+s.ref+"/"+s.path+".zip" : null
  };
}

export function getSkills(index,sources) {
  const packs=new Map((index?.version===1&&Array.isArray(index.packs)?index.packs:[]).filter(p=>typeof p?.files?.["SKILL.md"]==="string" && p.files["SKILL.md"].trim() && typeof p.files.LICENSE==="string" && p.files.LICENSE.trim() && /^[a-f0-9]{64}$/.test(p.sha256) && Number.isInteger(p.size) && p.size>0).map(p=>[p.id,p]));
  const items=new Map();
  for(const [id,title,group,art,desc,tags,prompt,example] of originals) {
    if(!packs.has(id))continue;
    const pack=packs.get(id);
    const guide=curatedGuide(id,"local") || autoGuide(id,authorText({summary:pack.description})).guide;
    items.set(id,{key:id,id,title,group,art,desc,tags,prompt,example,guide,author:"集市原创",pack});
  }
  for(const [id,pack] of packs) {
    if(items.has(id)||typeof id!=="string"||id.length>64||!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id))continue;
    const profile=authorText({summary:pack.description});
    if(!profile)continue;
    const auto=autoGuide(id,profile);
    const heading=pack.files["SKILL.md"].match(/^#\s+(.{1,60})$/m)?.[1];
    items.set(id,{key:id,id,title:heading||id,...auto,prompt:auto.guide.prompt,author:"集市原创",pack});
  }
  if(sources?.version===1 && Array.isArray(sources.sources)) for(const raw of sources.sources){
    const x=sourceEntry(raw);if(x)items.set(x.key,x);
  }
  return [...items.values()];
}

const cleanSkillText = v=>v.normalize("NFKC").toLowerCase().replace(/[\s，。？!、,.?！]/gu,"");
export function skillSearch(rows,raw) {
  const plain=raw.normalize("NFKC").toLowerCase().replace(/skills?|技能/g,"").trim();
  const q=cleanSkillText(plain || raw);
  if(!q || ["skill","skills","技能","全部"].includes(q))return rows;
  const words=plain.split(/[\s，。？!、,.?！]+/u).filter(Boolean).map(cleanSkillText);
  return rows.map(item=>{
    const text=cleanSkillText([item.id,item.title,item.desc,item.author,item.group,item.tags,item.repo].join(" "));
    const g=item.guide, p=item.profile;
    const details=cleanSkillText([g?.keywords,g?.scenes?.join(" "),g?.input,g?.output,g?.ability,
      item.pack?.description,p?.summary,p?.summaryZh,p?.usage,p?.usageZh].join(" "));
    let score=text.includes(q)?100:0;
    if(details.includes(q))score+=16;
    if(g?.scenes.some(s=>cleanSkillText(s)===q))score+=120;
    if(words.length>1 && words.every(word=>text.includes(word)))score+=30;
    else if(words.length>1 && words.every(word=>text.includes(word)||details.includes(word)))score+=14;
    if(cleanSkillText(item.title).includes(q))score+=50;
    for(const tag of new Set(item.tags.split(" "))){
      if(tag.length>=2 && q.includes(tag)) score+=tag.length*3;
    }
    for(const tag of new Set((g?.keywords||"").toLowerCase().split(" "))){
      if(tag.length>=2 && q.includes(tag))score+=tag.length*2;
    }
    return {item,score};
  }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score).map(r=>r.item);
}
