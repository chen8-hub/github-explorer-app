import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
const mime = {".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".zip":"application/zip",".webmanifest":"application/manifest+json"};
const base = new URL("../dist-web/",import.meta.url);
createServer(async(req,res)=>{
  try {
    const name = new URL(req.url,"http://127.0.0.1").pathname.slice(1) || "index.html";
    if (!/^[\w./-]+$/.test(name) || name.includes("..") || !mime[extname(name)]) throw Error();
    const file = new URL(name,base);
    if (!file.href.startsWith(base.href)) throw Error();
    const body=await readFile(file);
    res.writeHead(200,{"Content-Type":mime[extname(name)],"Cache-Control":"no-cache"});
    res.end(body);
  } catch { res.writeHead(404).end(); }
}).listen(5173,"127.0.0.1",()=>console.log("http://127.0.0.1:5173"));
