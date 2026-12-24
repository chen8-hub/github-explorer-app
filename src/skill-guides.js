import {originalGuides} from "./original-guides.js";
import {anthropicGuides} from "./anthropic-guides.js";
import {vercelGuides} from "./vercel-guides.js";

// 新条目只用作者的摘要描述能力。类别规则给出提问建议，不推断安装条件或承诺能生成某种文件。
const topics = [
  [/spreadsheet|workbook|\bxlsx?\b|\bcsv\b|analytics|data analysis|表格|数据分析/i,
    "数据分析","chart","表格 数据 分析","脱敏后的几行样本、字段含义，以及希望核对的问题。","请把结论、依据和需要我复查的行列分开列出。"],
  [/presentation|slides? deck|powerpoint|pptx|演示文稿|幻灯片/i,
    "办公效率","slides","演示 幻灯片 汇报","演讲主题、听众、时长和现有的演示稿或提纲。","请给出逐页建议，标明哪些页还缺事实或素材。"],
  [/video|subtitles?|storyboard|视频|字幕|分镜/i,
    "内容创作","film","视频 脚本 拍摄","观众、时长、目标和可以使用的素材。","请按时间顺序说明怎么做，列出需要补充的素材。"],
  [/document|pdf|docx|meeting|email|contract|invoice|文档|合同|发票|会议|邮件/i,
    "办公效率","notes","文档 办公","删去敏感信息的原文或文件样本、用途和格式要求。","请给出便于核对的结果，标出缺少依据的部分。"],
  [/writing|writer|copywriting|marketing|article|blog|newsletter|写作|营销|文章|文案/i,
    "内容创作","copy","写作 内容 文案","读者、发布平台、需要保留的事实和篇幅要求。","请给出一版样稿，列出需要我确认的信息。"],
  [/design|graphics?|image|illustration|photo|绘图|图像|设计|图片/i,
    "设计开发","map","设计 视觉","用途、尺寸、现有素材和风格参考。","请先给一个可预览的小样方案，标注尺寸和素材需求。"],
  [/\b(api|mcp|cli|react|code|developer|tests?|testing|web|app|server|sdk|database|deploy|deployment|debug|python|sql)\b|开发|代码|接口|应用|部署|测试/i,
    "设计开发","code","开发 编程","项目所用技术、脱敏后的代码片段、当前表现和预期结果。","请先给出可复现的步骤、预计影响和验证方法，等我确认后再修改。"],
  [/travel|routine|career|resume|learning|study|旅行|学习|简历|求职/i,
    "生活成长","map","生活 规划","个人目标、可用时间、偏好和必须遵守的限制。","请给出可执行的步骤，并说明哪些地方需要另行核实。"],
  [/.*/,"其他","code","","任务目标、一个已脱敏的样例和期望的格式。","请先说明这项需求能完成哪些部分，还缺哪些材料，再给一个最小示例。"]
];

function field(v) {
  return typeof v==="string" && v.trim() && v.length<=1024 ? v.trim() : "";
}

export function authorText(raw) {
  const summary=field(raw?.summary);
  if (!summary) return null;
  return {summary,usage:field(raw.usage),summaryZh:field(raw.summaryZh),usageZh:field(raw.usageZh),revised:raw.revised===true};
}

export function autoGuide(id,profile) {
  const summary=profile?.summaryZh || profile?.summary;
  const usage=profile?.usageZh || profile?.usage;
  const words=id.replaceAll("-"," ");
  const [,group,art,tags,input,output]=topics.find(([pattern])=>pattern.test(words+" "+(profile?.summary||"")));
  const desc=summary || "作者未提供可提取的简介，请先核对原始说明。";
  const guide={
    auto:true,ability:desc,scenes:usage?[usage]:[],input,output,
    limit:"根据作者说明自动整理。请先确认所用工具、依赖和权限，再处理实际材料。",
    prompt:"我想用 "+id+" 完成【填写具体目标】。"+output,keywords:tags
  };
  return {group,art,tags:words+" "+tags,desc,guide};
}

export function curatedGuide(key,origin) {
  const guides=origin==="local"?originalGuides:origin==="vercel"?vercelGuides:anthropicGuides;
  return Object.hasOwn(guides,key)?guides[key]:null;
}
