const prefix = "explorer@" + self.registration.scope + "-";
const version = prefix + "7";
const files = ["./","index.html","src/app.js","src/lib.js","src/icons.js","src/catalog.js","src/styles.css",
  "src/market.js","src/market.css","src/skill-zip.js","src/skill-data.js","src/cover.js","packs/index.json","data/skill-sources.json",
  "src/original-guides.js","src/anthropic-guides.js","src/vercel-guides.js","src/skill-guides.js",
  "src/skyline.svg","icons/icon-192.png","icons/icon-512.png","manifest.webmanifest","data/seed.json","data/translations.json","data/repos.json"];
const urls = new Set(files.map(file=>new URL(file,self.registration.scope).href));
self.addEventListener("install", e=>e.waitUntil(
  caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())
));
self.addEventListener("activate", e=>e.waitUntil((async()=>{
  const stale = (await caches.keys()).filter(k=>k.startsWith(prefix) && k!==version);
  await Promise.all(stale.map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener("fetch", e=>{
  if(e.request.method!=="GET" || !urls.has(e.request.url)) return;
  e.respondWith((async()=>{
    const cache=await caches.open(version);
    try {
      const res=await fetch(e.request);
      if(res.ok && !res.redirected) {
        try { await cache.put(e.request,res.clone()); } catch {}
        return res;
      }
      return (await cache.match(e.request)) || res;
    } catch {
      return (await cache.match(e.request)) || Response.error();
    }
  })());
});
