// Работа без интернета. Страница берётся из сети, если она есть (так обновления видны сразу),
// иначе из сохранённой копии. При обновлении файлов поменяйте номер версии.
const CACHE="racion-v65";
// Фото рецептов — в своём кэше: он не зависит от версии, и после обновления фото не скачиваются заново (то же имя в index.html)
const IMG="racion-img-v2";
const SHELL=["./","./index.html","./manifest.webmanifest","./icon-192.png","./icon-512.png","./apple-touch-icon.png","./html5-qrcode.min.js","./menu.js","./products.js","./recipes.js","./stock.js","./prep.js","./library.js","./planner.js","./week.js",
  "./new.html","./v2/app.css","./v2/engine.js","./v2/mealprep.js","./v2/photos.js","./v2/core.js","./v2/motion.js","./v2/ui.js","./v2/app.js"];
// Cloudflare отдаёт new.html по адресу /new, а index.html — по обычному. Ответ с таким переходом браузер не примет для страницы, поэтому храним его без следа перехода
const plain=async r=>r.redirected?new Response(await r.blob(),{status:r.status,headers:r.headers}):r;
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(u=>fetch(new Request(u,{cache:"reload"})).then(async r=>{if(!r.ok) throw new Error(u+": "+r.status); await c.put(u,await plain(r))}))))); self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==IMG).map(k=>caches.delete(k))))); self.clients.claim()});
function timeout(ms){return new Promise((_,rej)=>setTimeout(()=>rej(new Error("timeout")),ms))}
self.addEventListener("fetch",e=>{
  const req=e.request; if(req.method!=="GET") return;
  if(new URL(req.url).hostname.includes("openfoodfacts")) return; // база продуктов: всегда из сети
  const path=new URL(req.url).pathname, v2=path.match(/\/(new(?:\.html)?|v2\/[a-z]+\.(?:js|css))$/), isPage=req.mode==="navigate"||/\/(index\.html)?$/.test(path);
  // Страница, база блюд (menu.js), продукты (products.js), рецепты (recipes.js) и запасы (stock.js), готовка (prep.js), библиотека (library.js), планировщик (planner.js), неделя (week.js) — сначала из сети, чтобы новая страница не встретилась со старыми файлами
  const jsNet=path.match(/\/(menu|products|recipes|stock|prep|library|planner|week)\.js$/);
  // Новая версия (new.html и v2/) хранится под своими именами: её страница не должна заменить сохранённую прежнюю
  if(v2||isPage||jsNet){
    e.respondWith((async()=>{
      const c=await caches.open(CACHE), key=v2?"./"+(v2[1]==="new"?"new.html":v2[1]):isPage?"./":"./"+jsNet[1]+".js";
      try{const r=await Promise.race([fetch(req,{cache:"no-store"}),timeout(4000)]); if(r&&r.ok){const k=r.clone(); e.waitUntil(plain(k).then(x=>c.put(key,x)))} return r}
      catch(err){return (await c.match(key))||(await c.match(req,{ignoreSearch:true}))||Response.error()}
    })());
    return;
  }
  if(/\/img\/[rd]\/[^/]+\.webp$/.test(path)){
    e.respondWith(caches.open(IMG).then(async c=>(await c.match(req,{ignoreSearch:true}))||fetch(req).then(r=>{if(r&&r.ok) c.put(req,r.clone()); return r})));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c=>{
    const hit=await c.match(req,{ignoreSearch:true});
    const net=fetch(req).then(r=>{ if(r&&(r.ok||r.type==="opaque")) c.put(req,r.clone()); return r }).catch(()=>hit);
    return hit||net;
  }));
});

// Напоминания с сервера (push/). На iPhone каждое push-сообщение обязано показать уведомление.
self.addEventListener("push",e=>{
  let d={}; try{d=e.data?e.data.json():{}}catch(err){d={body:e.data?e.data.text():""}}
  e.waitUntil(self.registration.showNotification(d.title||"RATIO",{body:d.body||"",tag:d.tag||"racion",icon:"icon-192.png",badge:"icon-192.png",data:{url:d.url||"./"}}));
});
self.addEventListener("notificationclick",e=>{
  e.notification.close();
  const url=new URL((e.notification.data&&e.notification.data.url)||"./",self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    const c=list.find(x=>x.url.startsWith(self.registration.scope));
    if(c) return c.navigate(url).then(w=>(w||c).focus()).catch(()=>c.focus());
    return self.clients.openWindow(url);
  }));
});