const CACHE='tradeboss-web-v20';
const SHELL=['/tradeboss','/tradeboss-manifest.json','/tradeboss-icon-192.png','/tradeboss-icon-512.png','/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2','/fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2','/fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/__/')||u.pathname.endsWith('.apk'))return; // never cache the APK
  // Page navigations are network-first: the Safari PWA kept serving a
  // stale cached login shell after deploys ("works in Chrome, dead in
  // Safari", 30 Dec 2026). Cache is only the offline fallback. Static
  // assets stay stale-while-revalidate for instant startup. Live shop
  // data never goes through here; it streams from Firebase directly.
  if(e.request.mode==='navigate'||u.pathname==='/tradeboss'||u.pathname==='/tradeboss.html'){
    // Bound the network wait: a hanging navigation fetch on a weak
    // iOS connection left the installed PWA on its splash (30 Dec
    // 2026). After 3.5s serve the cached shell; it refreshes in the
    // background for the next open.
    const net=fetch(e.request).then(r=>{
      const c=r.clone();caches.open(CACHE).then(x=>x.put('/tradeboss',c));return r;
    });
    e.respondWith(Promise.race([
      net.catch(()=>caches.match('/tradeboss')),
      new Promise(res=>setTimeout(()=>res(caches.match('/tradeboss')),3500))
    ]).then(r=>r||net));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit=>{
    const net=fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));return r}).catch(()=>hit);
    return hit||net;
  }));
});
