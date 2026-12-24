import {before, after, test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp, readFile, readdir, rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {buildPacks} from "../scripts/pack-skills.mjs";
import {getSkills, skillSearch, sourceEntry} from "../src/skill-data.js";
import {zipSkills} from "../src/skill-zip.js";
import {skillCover} from "../src/cover.js";

let outDir, index, sources, rows, originals;
const keys = items => items.map(x=>x.key);
const upstream = {
  repo:"vercel-labs/agent-skills", id:"web-design-guidelines", path:"skills/web-design-guidelines",
  ref:"ab".repeat(20), files:8, hasScripts:true, hasZip:true
};
before(async ()=>{
  outDir = await mkdtemp(join(tmpdir(),"skill-catalog-"));
  await buildPacks({outDir});
  index = JSON.parse(await readFile(join(outDir,"index.json"),"utf8"));
  sources = JSON.parse(await readFile(new URL("../data/skill-sources.json",import.meta.url),"utf8"));
  rows = getSkills(index,sources);
  originals = rows.filter(x=>x.pack);
});
after(async ()=>{ if(outDir) await rm(outDir,{recursive:true,force:true}); });

test("项目的每个原创目录都能从实际打包清单还原成完整卡片",async ()=>{
  const ids = await readdir(new URL("../skills/",import.meta.url));
  assert.ok(ids.length);
  assert.deepEqual(keys(originals).sort(),ids.sort());
  assert.equal(new Set(keys(rows)).size,rows.length);
  for (const item of originals) {
    assert.equal(item.key,item.pack.id);
    for (const field of ["title","desc","tags","art","group","prompt","example"]) {
      assert.ok(item[field].trim(),item.key+" 缺少 "+field);
    }
    const file = await readFile(join(outDir,item.key+".zip"));
    assert.equal(file.length,item.pack.size);
    assert.equal(createHash("sha256").update(file).digest("hex"),item.pack.sha256);
    assert.deepEqual(Buffer.from(zipSkills([item.pack])),file);
  }
});

test("工具箱重新合并全体原创包，所有路径与正文都属于所选目录",()=>{
  const wanted = new Map();
  for (const {id,pack} of originals) {
    for (const [file,text] of Object.entries(pack.files)) wanted.set(id+"/"+file,text);
  }
  const zip = Buffer.from(zipSkills(originals.map(x=>x.pack)));
  let p = 0;
  while (zip.readUInt32LE(p)===0x04034b50) {
    assert.equal(zip.readUInt16LE(p+8),0);
    const nameEnd = p+30+zip.readUInt16LE(p+26);
    const start = nameEnd+zip.readUInt16LE(p+28);
    const end = start+zip.readUInt32LE(p+18);
    const name = zip.toString("utf8",p+30,nameEnd);
    assert.equal(zip.toString("utf8",start,end),wanted.get(name),name);
    assert.ok(wanted.delete(name));
    p = end;
  }
  assert.equal(wanted.size,0);
  assert.equal(zip.readUInt32LE(p),0x02014b50);
});

test("输入日常需求、混合中英文或全角字符时优先显示对应 Skill",()=>{
  const queries = [
    ["给产品拍宣传片","video-storyboard"],
    ["帮我写一个 30 秒视频脚本","video-storyboard"],
    ["视频 Skill","video-storyboard"],
    ["把录音整理成会议纪要","meeting-actions"],
    ["给我做 ＰＰＴ 大纲","slides-outline"],
    ["检查 Excel 表格","spreadsheet-check"],
    ["商品卖点文案","product-copy"],
    ["整理一份工作周报","weekly-report"],
    ["优化简历","resume-polish"],
    ["把两个方案进行对比","research-compare"],
    ["视频字幕校对","subtitle-polish"],
    ["想做个旅行攻略","travel-planner"]
  ];
  const originalOrder = keys(rows);
  for (const [phrase,key] of queries) {
    assert.equal(skillSearch(rows,phrase)[0]?.key,key,phrase);
  }
  assert.deepEqual(skillSearch(rows,"zqx99nomatch987"),[]);
  for (const phrase of ["","  ","Ｓｋｉｌｌｓ","技能","全部"]) {
    assert.deepEqual(keys(skillSearch(rows,phrase)),originalOrder);
  }
  assert.deepEqual(keys(rows),originalOrder);
});

test("按类别查找不会漏掉该类，按作者查找可覆盖动态目录",()=>{
  const groups = new Set(rows.map(x=>x.group));
  for (const category of ["办公效率","内容创作","数据分析","生活成长"]) assert.ok(groups.has(category));
  for (const field of ["group","author"]) {
    for (const value of new Set(rows.map(x=>x[field]))) {
      const group = rows.filter(x=>x[field]===value);
      const results = skillSearch(rows,value);
      for (const item of group) assert.ok(results.includes(item),value+" / "+item.id);
    }
  }
});

test("已有讲解包含真实场景、材料、结果、边界和可复制的提问，完整场景能搜回该技能",()=>{
  for(const item of rows){
    const guide=item.guide;
    assert.ok(guide?.ability && item.prompt,item.key);
    if(guide.auto) continue;
    assert.equal(new Set(guide.scenes).size,3,item.key);
    for(const field of ["ability","input","output","limit","keywords"]){
      assert.ok(guide[field].trim().length>=8,item.key+" 的 "+field);
    }
    for(const scene of guide.scenes){
      assert.equal(skillSearch(rows,scene)[0]?.key,item.key,scene);
    }
  }
  for (const [q,k] of [["群聊里反复改期，谁负责交接","meeting-actions"],["想给扫描件做文字识别","anthropic-pdf"],
    ["供应商报价比价","research-compare"],["月底对账","spreadsheet-check"]]){
    if(rows.some(x=>x.key===k))assert.equal(skillSearch(rows,q)[0]?.key,k,q);
  }
});

test("未收录过的 Skill 从作者说明生成卡片，译文和场景可搜索，保留原文",()=>{
  const profile={summary:"Review invoice totals.",usage:"Use before reimbursement.",
    summaryZh:"核对发票金额。",usageZh:"报销前复查明细。"};
  const raw={...upstream,id:"invoice-review",path:"skills/invoice-review",profile};
  const entry=sourceEntry(raw);
  assert.equal(entry.desc,profile.summaryZh);
  assert.equal(entry.group,"办公效率");
  assert.equal(entry.guide.auto,true);
  assert.deepEqual(entry.guide.scenes,[profile.usageZh]);
  for(const q of ["复查明细","reimbursement"])assert.equal(skillSearch([entry],q)[0],entry);
  assert.equal(sourceEntry({...raw,profile:{summary:profile.summary}}).desc,profile.summary);
  const updated=sourceEntry({...upstream,profile:{...profile,revised:true}});
  assert.equal(updated.desc,profile.summaryZh);
  assert.equal(updated.guide.scenes.length,3);
  const pack={...index.packs[0],id:"new-local",description:"整理出差报销发票。"};
  const [local]=getSkills({version:1,packs:[pack]},null);
  assert.equal(local.desc,pack.description);
  assert.equal(local.key,"new-local");
  assert.ok(local.guide.auto && local.prompt);
});

test("所有卡片及缺少本地简介的新条目都能生成封面，渐变引用独立",()=>{
  const seen = new Set();
  const unknown = sourceEntry({...upstream,id:"future-skill",path:"skills/future-skill",hasZip:false});
  for (const item of [...rows,unknown,rows[0]]) {
    const art = skillCover(item);
    assert.match(art,/^<svg\b/);
    assert.doesNotMatch(art,/undefined|NaN/);
    const ids = [...art.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
    for (const id of ids) {
      assert.ok(!seen.has(id),item.key+" 与其他卡片的封面 ID 重复");
      seen.add(id);
    }
    for (const [,target] of art.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(target));
  }
});

test("实际外部目录逐条映射到作者资源，整仓 ZIP 与独立包分开",()=>{
  const remote = rows.filter(x=>!x.pack);
  assert.equal(remote.length,sources.sources.length);
  for (const raw of sources.sources) {
    const item = remote.find(x=>x.repo===raw.repo && x.id===raw.id);
    assert.ok(item,raw.path);
    assert.equal(item.url,"https://github.com/"+raw.repo+"/tree/"+raw.ref+"/"+raw.path);
    assert.equal(item.repoZip,"https://codeload.github.com/"+raw.repo+"/zip/"+raw.ref);
    const zip = raw.hasZip ? "https://github.com/"+raw.repo+"/raw/"+raw.ref+"/"+raw.path+".zip" : null;
    assert.equal(item.zip,zip);
  }
});

test("来源、路径和版本受限，伪造的 URL、包字段和非布尔标记不起作用",()=>{
  for (const raw of [
    null,{}, {...upstream,repo:"other/agent-skills"}, {...upstream,repo:"anthropics/skills/../other"},
    {...upstream,id:"../tool",path:"skills/../tool"}, {...upstream,id:["tool"]},
    {...upstream,path:"skills/another"}, {...upstream,path:"skills/../skills/web-design-guidelines"},
    {...upstream,ref:"main/../bad"}, {...upstream,ref:"abc123"}, {...upstream,ref:"main?x=1"}
  ]) assert.equal(sourceEntry(raw),null);
  const item = sourceEntry({...upstream,url:"https://invalid.test",zip:"https://invalid.test",pack:{}});
  assert.equal(item.zip,"https://github.com/vercel-labs/agent-skills/raw/"+upstream.ref+"/skills/web-design-guidelines.zip");
  assert.equal(item.count,8);
  assert.equal(item.hasScripts,true);
  assert.equal(item.pack,undefined);
  assert.ok(!sourceEntry({...upstream,hasZip:"true"}).zip);
  assert.ok(!sourceEntry({...upstream,repo:"anthropics/skills"}).zip);
  const extra = sourceEntry({...upstream,id:"new-format",path:"skills/new-format",files:-2,hasZip:false});
  assert.equal(extra.group,"其他");
  assert.equal(extra.count,null);
  assert.ok(skillSearch([extra],"new format").length);
});

test("清单缺失、版本失配或个别条目缺失时仍可独立浏览另一类资源",()=>{
  const external = rows.filter(x=>!x.pack);
  for (const empty of [null,undefined,{}, {version:1,sources:{},packs:{}}, {version:0,packs:index.packs,sources:sources.sources}]) {
    assert.deepEqual(getSkills(empty,empty),[]);
    assert.deepEqual(getSkills(empty,sources),external);
    assert.deepEqual(getSkills(index,empty),originals);
  }
  const [first,second] = index.packs;
  const partial = {version:1,packs:[
    null,{}, {...first,files:{}}, {...first,sha256:null}, {...first,sha256:""}, {...first,size:0},
    {...first,files:{...first.files,"SKILL.md":123}}, {...first,files:{...first.files,LICENSE:" "}}, second
  ]};
  const partialRemote = {version:1,sources:[null,upstream,{},upstream]};
  const valid = getSkills(partial,partialRemote);
  assert.deepEqual(keys(valid),[second.id,sourceEntry(upstream).key]);
});
