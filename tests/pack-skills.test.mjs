import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {crc32} from "node:zlib";
import {mkdir, mkdtemp, readFile, rm, symlink, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {buildPacks} from "../scripts/pack-skills.mjs";
import {PACK_LIMITS, zipSkills} from "../src/skill-zip.js";

// 从中央目录读取本地记录，通过 Node 自带的 CRC 核对字节与校验值。
function unpack(bytes) {
  const buf = Buffer.from(bytes), end = buf.length - 22;
  assert.equal(buf.readUInt32LE(end),0x06054b50);
  const count = buf.readUInt16LE(end+10);
  let p = buf.readUInt32LE(end+16), local = 0;
  const start = p, result = {};
  assert.equal(start + buf.readUInt32LE(end+12),end);
  for (let i=0;i<count;i++) {
    assert.equal(buf.readUInt32LE(p),0x02014b50);
    assert.equal(buf.readUInt32LE(p+42), local);
    assert.equal(buf.readUInt32LE(local),0x04034b50);
    assert.equal(buf.readUInt16LE(p+8),0x800);
    assert.equal(buf.readUInt16LE(p+10),0);
    const n = buf.readUInt16LE(p+28), size = buf.readUInt32LE(p+24);
    const file = buf.toString("utf8",p+46,p+46+n);
    assert.equal(file,buf.toString("utf8",local+30,local+30+n));
    assert.deepEqual(buf.subarray(p+6,p+32),buf.subarray(local+4,local+30));
    const offset = local+30+n, data = buf.subarray(offset,offset+size);
    assert.equal(crc32(data),buf.readUInt32LE(p+16));
    result[file] = data.toString("utf8");
    local = offset+size;
    p += 46+n;
  }
  assert.equal(local,start);
  assert.equal(p,end);
  return result;
}

const pack = (id="sample", extra={})=>({id,files:{"SKILL.md":"文档", ...extra}});
test("工具箱 ZIP 同时保留多个目录的同名文件和 UTF-8 路径",()=>{
  const a = pack("first",{"assets/预算表.txt":"金额 ¥125"}), b = pack("second");
  const zip = zipSkills([a,b]);
  assert.deepEqual(unpack(zip),{
    "first/SKILL.md":"文档", "first/assets/预算表.txt":"金额 ¥125", "second/SKILL.md":"文档"
  });
  assert.deepEqual(zip,zipSkills([a,b]));
});

test("拒绝路径穿越、Windows 设备名、可执行文件及大小写重名",()=>{
  for (const id of ["../x","foo:bar","aux","prn","com1","lpt9","nul","con","bad--name","-name","a".repeat(65)]) {
    assert.throws(()=>zipSkills([pack(id)]),/目录名/);
  }
  for (const path of ["../SKILL.md","/a.md","D:/a.md","assets/../a.md","references\\a.md",
    "assets/CON.md","assets/Com9.txt","assets/LPT1.md","assets/.hidden","assets/x.md:stream",
    "scripts/example.js","references/run.ps1","references/code.cmd","assets/photo.jpg.exe"]) {
    assert.throws(()=>zipSkills([pack("ok",{[path]:"x"})]),/路径/);
  }
  assert.throws(()=>zipSkills([pack(),pack()]),/重复/);
  assert.throws(()=>zipSkills([pack("ok",{"assets/A.md":"x","assets/a.md":"y"})]),/重复/);
  assert.throws(()=>zipSkills([]),/选择/);
  assert.throws(()=>zipSkills([{id:"ok",files:{}}]),/SKILL.md/);
  assert.throws(()=>zipSkills([pack("ok",{"SKILL.md":"\0text"})]),/文本/);
});

test("文件、合集大小均按编码后的字节数限制",()=>{
  const large = pack("ok",{"SKILL.md":"汉".repeat(PACK_LIMITS.file/2)});
  assert.throws(()=>zipSkills([large]),/大小/);
  const text = "x".repeat(PACK_LIMITS.file);
  const items = Array.from({length:PACK_LIMITS.total/PACK_LIMITS.file+1},(_,i)=>pack("p"+i,{"SKILL.md":text}));
  assert.throws(()=>zipSkills(items),/大小/);
});

const doc = "---\nname: demo\ndescription: 示例技能\nlicense: MIT\n---\n使用[示例](references/example.md)。\n";
async function fixture(t) {
  const base = await mkdtemp(join(tmpdir(),"skill-pack-"));
  t.after(()=>rm(base,{recursive:true,force:true}));
  const srcDir = join(base,"src"), outDir = join(base,"out");
  const skill = join(srcDir,"demo"), entry = join(skill,"SKILL.md");
  await mkdir(join(skill,"references"),{recursive:true});
  await writeFile(entry,doc.replaceAll("\n","\r\n"));
  await writeFile(join(skill,"references","example.md"),"一个示例\n");
  return {base,srcDir,outDir,skill,entry};
}

test("构建输出包含 MIT 许可，清单可逐字节还原同一 ZIP",async t=>{
  const f = await fixture(t);
  const index = await buildPacks(f);
  assert.equal(index.version,1);
  assert.deepEqual(JSON.parse(await readFile(join(f.outDir,"index.json"),"utf8")),index);
  const [item] = index.packs;
  assert.equal(item.id,"demo");
  assert.equal(item.description,"示例技能");
  const zip = await readFile(join(f.outDir,"demo.zip"));
  assert.equal(item.size,zip.length);
  assert.equal(item.sha256,createHash("sha256").update(zip).digest("hex"));
  assert.deepEqual(Buffer.from(zipSkills([item])),zip);
  const files = unpack(zip);
  assert.equal(files["demo/SKILL.md"],doc);
  assert.equal(files["demo/references/example.md"],"一个示例\n");
  assert.match(files["demo/LICENSE"],/^MIT License/);
  assert.deepEqual(await buildPacks(f),index);
});

test("元数据、引用和辅助文件有误时停止生成",async t=>{
  const f = await fixture(t);
  for (const [str,reason] of [
    [doc.replace("demo","other"),/name/],
    [doc.replace("demo","demo\nname: demo"),/重复/],
    [doc.replace("MIT","GPL"),/许可/],
    [doc.replace("示例技能",""),/元数据/],
    [doc.replace("example.md","missing.md"),/缺少引用/],
    [doc.replace("references/","../references/"),/路径/],
    [doc.replace("[示例](references/example.md)","示例"),/未在/]
  ]) {
    await writeFile(f.entry,str);
    await assert.rejects(buildPacks(f),reason);
  }
  await writeFile(f.entry,doc);
  await writeFile(join(f.skill,"references","code.js"),"x");
  await assert.rejects(buildPacks(f),/路径/);
  await assert.rejects(readFile(join(f.outDir,"index.json")),{code:"ENOENT"});
});

test("不跟随目录链接，不读取外部文件",async t=>{
  const f = await fixture(t);
  try {
    await symlink(join(f.skill,"references"),join(f.skill,"assets"),process.platform==="win32"?"junction":"dir");
  } catch (e) {
    if (e.code === "EPERM") return t.skip("当前文件系统不支持创建测试链接");
    throw e;
  }
  await assert.rejects(buildPacks(f),/链接/);
});
