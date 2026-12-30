const CACHE='tradeboss-web-v7';
const SHELL=['/tradeboss','/tradeboss-manifest.json','/tradeboss-icon-192.png','/tradeboss-icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/__/'))return;
  // Stale-while-revalidate: shell opens instantly from cache (iPhone PWA
  // startup), fresh copy lands in background for next open. Live shop
  // data never goes through here; it streams from Firebase directly.
  e.respondWith(caches.match(e.request).then(hit=>{
    const net=fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));return r}).catch(()=>hit);
    return hit||net;
  }));
});
