// Offline-ready PWA. Original imagery is served exclusively from this local app.
const VERSION='silent-dollz-assembly-v2';
const CORE=['./','./index.html','./styles.css','./app.js','./core.mjs','./zip.mjs','./storage.mjs','./assets/catalog.json','./icons/icon.svg','./icons/icon-192.png','./icons/icon-512.png','./manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(VERSION);await cache.addAll(CORE);
 // The entire historical image pack is only ~0.5MB; pre-cache in batches so
 // the wardrobe keeps working when the local Python server is stopped.
 const resp=await cache.match('./assets/catalog.json');
 const catalog=await resp.json();
 const paths=catalog.assets.map(x=>'./'+x.image);
 for(let i=0;i<paths.length;i+=25){
   await Promise.allSettled(paths.slice(i,i+25).map(path=>cache.add(path)));
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);if(url.origin!==self.location.origin||e.request.method!=='GET')return;
 e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(resp=>{
   if(resp.ok&&url.pathname.includes('/assets/')){const copy=resp.clone();caches.open(VERSION).then(c=>c.put(e.request,copy));}
   return resp;
 })));
});
