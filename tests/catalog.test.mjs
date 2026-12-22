import test from "node:test";
import assert from "node:assert/strict";
import {readRepo, rankRepos, inspectSnapshot, platform} from "../src/catalog.js";
import {safeGithubUrl, safeDownloadUrl, normalizeRelease, searchUrl} from "../src/lib.js";

const item = (i, n=null)=>readRepo({fullName:"a/p"+i, stars:10001+i, description:"test", descriptionZh:"工具"+i,topics:["cli"],language:"Go",starDelta:{"1d":n},pushedAt:"2026-02-01T12:00:00Z"});

test("本地榜单超过 1000 条仍可筛选最后的项目",()=>{
  const rows=Array.from({length:1600},(_,i)=>item(i));
  const {matches}=rankRepos(rows,{keyword:"工具0 Go",category:"devtools",language:"Go"});
  assert.equal(matches.length,1);
  assert.equal(matches[0].fullName,"a/p0");
  assert.equal(rankRepos(rows,{}).matches.length,1600);
});
test("净增榜只使用真实涨跌，历史不足时只看近期推送",()=>{
  const rows=[item(1,23),item(2,0),item(3,-4),item(4)];
  const {matches,delta}=rankRepos(rows,{tab:"1d"});
  assert.equal(delta,true);
  assert.deepEqual(matches.map(r=>r.stars),[10002,10003,10004]);
  const recent=rankRepos(rows,{tab:"3d"},Date.parse("2026-02-02"));
  assert.equal(recent.delta,false);
  assert.equal(recent.matches.length,4);
});
test("拒绝错误数量、重复和非法仓库，不能通过 htmlUrl 冒充其他仓库",()=>{
  const data={generatedAt:"2026-02-01",totalCollected:2,repos:[item(1),item(2)]};
  assert.ok(inspectSnapshot(data));
  assert.equal(inspectSnapshot({...data,totalCollected:3}),null);
  assert.equal(inspectSnapshot({...data,repos:[item(1),item(1)]}),null);
  assert.equal(readRepo({fullName:"../oops"}),null);
  assert.equal(readRepo({...item(1),htmlUrl:"https://github.com/b/other"}).htmlUrl,"https://github.com/a/p1");
});
test("原文改变的在线结果不复用过期翻译",()=>{
  const entry={"a/p1":{source:"test",zh:"工具"}};
  assert.equal(readRepo({...item(1),description:"new description",descriptionZh:null},entry).descriptionZh,null);
  assert.equal(readRepo(item(1),entry).descriptionZh,"工具");
});
test("拒绝含登录信息、额外端口及跨仓库下载地址",()=>{
  for(const url of ["https://eve@github.com/a/b","https://github.com:444/a/b"]) {
    assert.equal(safeDownloadUrl(url),"#"); assert.equal(safeGithubUrl(url),"#");
  }
  const release=normalizeRelease({assets:[{name:"a.exe",browser_download_url:"https://github.com/b/c/releases/download/v1/a.exe"}]},"a/b");
  assert.equal(release.assets.length,0);
  assert.equal(platform("x.arm64.dmg"),"macOS");
  assert.equal(platform("x.apk"),"Android");
  assert.equal(platform("x.EXE"),"Windows");
});
test("全站搜索仅查询公开仓库且没有星数门槛",()=>{
  const q=new URL(searchUrl({global:true,keyword:"sqlite"})).searchParams.get("q");
  assert.match(q,/is:public/);assert.doesNotMatch(q,/stars:/);
});
