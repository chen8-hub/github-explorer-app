// 构建器和浏览器共用同一份 ZIP 实现。只生成首批小型纯文本 Skill，使用
// STORE 和固定的 DOS 日期，使在线、离线及不同机器生成的文件逐字节一致。
export const PACK_LIMITS = Object.freeze({ file: 256 * 1024, total: 8 * 1024 * 1024, count: 1024 });
const encoder = new TextEncoder();
const deviceName = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

export function assertSkillId(id) {
  if (typeof id !== "string" || id.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)
      || deviceName.test(id)) throw new Error("无效的 Skill 目录名：" + id);
}

export function assertSkillFile(path) {
  if (path === "SKILL.md" || path === "LICENSE") return;
  // 限定一个辅助目录，避免 ZIP 路径穿越、Windows 设备名和可执行文件。
  if (!/^(assets|references)\/[a-zA-Z0-9\p{Script=Han}][a-zA-Z0-9\p{Script=Han}_-]{0,59}\.(?:md|txt)$/u.test(path)
      || deviceName.test(path.split("/")[1]) || path !== path.normalize("NFC")) {
    throw new Error("不支持的 Skill 文件路径：" + path);
  }
}

const table = Uint32Array.from({length:256}, (_,n)=>{
  for (let i=0;i<8;i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** 输入 [{id, files: {"SKILL.md": "...", "references/example.md": "..."}}]。 */
export function zipSkills(packs) {
  if (!Array.isArray(packs) || !packs.length || packs.length > PACK_LIMITS.count) {
    throw new Error("请选择 1 至 " + PACK_LIMITS.count + " 个 Skill");
  }
  const ids = new Set(), paths = new Set(), entries = [];
  let total = 0, size = 22; // 末尾的中央目录结束记录
  for (const {id,files} of packs) {
    assertSkillId(id);
    if (ids.has(id)) throw new Error("重复的 Skill：" + id);
    ids.add(id);
    if (!files || typeof files !== "object" || Array.isArray(files) ||
        !Object.prototype.propertyIsEnumerable.call(files,"SKILL.md")) {
      throw new Error(id + " 缺少 SKILL.md");
    }
    for (const path of Object.keys(files).sort()) {
      assertSkillFile(path);
      const key = id + "/" + path, lower = key.toLowerCase();
      if (paths.has(lower)) throw new Error("重复的文件路径：" + key);
      paths.add(lower);
      if (paths.size > PACK_LIMITS.count) throw new Error("Skill 文件数量超出限制");
      const text = files[path];
      if (typeof text !== "string" || !text.length || text.includes("\0")) {
        throw new Error(key + " 需要非空文本");
      }
      if (text.length > PACK_LIMITS.file) throw new Error(key + " 超出文件大小限制");
      const data = encoder.encode(text), name = encoder.encode(key);
      total += data.length;
      if (data.length > PACK_LIMITS.file || total > PACK_LIMITS.total) {
        throw new Error(key + " 超出打包大小限制");
      }
      entries.push({name,data,crc:crc32(data)});
      size += 30 + 46 + name.length * 2 + data.length;
    }
  }
  const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
  let pos = 0;
  function u16(n) { view.setUint16(pos,n,true); pos += 2; }
  function u32(n) { view.setUint32(pos,n,true); pos += 4; }
  function emit(buf) { bytes.set(buf,pos); pos += buf.length; }
  function header(entry,central) {
    u32(central ? 0x02014b50 : 0x04034b50);
    if (central) u16(20);
    u16(20); u16(0x0800); u16(0); // UTF-8，STORE
    u16(0); u16(33); // 1980-01-01
    u32(entry.crc);
    u32(entry.data.length); u32(entry.data.length);
    u16(entry.name.length); u16(0);
    if (central) {
      u16(0); u16(0); u16(0); u32(0);
      u32(entry.offset);
    }
    emit(entry.name);
  }
  for (const entry of entries) {
    entry.offset = pos;
    header(entry,false);
    emit(entry.data);
  }
  const start = pos;
  for (const entry of entries) header(entry,true);
  const length = pos - start;
  u32(0x06054b50); u16(0); u16(0);
  u16(entries.length); u16(entries.length);
  u32(length); u32(start); u16(0);
  return bytes;
}
