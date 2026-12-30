// TradeBoss PWA service worker v25 (30 Dec 2026).
// Ahmed's installed iPhone PWA stayed on the splash after v20: on a weak
// network the old worker answered navigations from its stale cached shell
// after 3.5s, and that shell's boot hung. v25 makes the update
// unavoidable: precache bypasses the HTTP cache, activation claims
// clients and reloads open pages once when replacing an older worker,
// navigations are network-first (no-store) with the cache only as a
// bounded-wait/offline fallback, and the page's inline guard clears
// everything and reloads if boot still does not complete.
const CACHE='tradeboss-web-v25';
const SHELL=['/tradeboss','/tradeboss-manifest.json?v=23','/tradeboss-icon-192.png?v=23','/tradeboss-icon-512.png?v=23','/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2?v=23','/fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2?v=23','/fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2?v=23'];
let replacingOld=false;
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const keys=await caches.keys();
    replacingOld=keys.some(k=>k!==CACHE);
    const c=await caches.open(CACHE);
    // cache:'reload' so precaching never stores a stale HTTP-cached shell.
    await Promise.all(SHELL.map(async u=>{
      try{const r=await fetch(new Request(u,{cache:'reload'}));if(r.ok)await c.put(u,r)}catch(_){}
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)));
    await self.clients.claim();
    if(replacingOld){
      // An older worker was serving these pages; reload them once so the
      // new shell actually runs instead of the stale cached one.
      const cs=await self.clients.matchAll({type:'window'});
      await Promise.all(cs.map(c=>{try{return c.navigate(c.url)}catch(_){return null}}));
    }
  })());
});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/__/')||u.pathname.endsWith('.apk'))return; // never cache the APK
  if(e.request.mode==='navigate'||u.pathname==='/tradeboss'||u.pathname==='/tradeboss.html'){
    // Network-first with no-store: the shell HTML is never served stale
    // when the network answers. Cache is only the fallback when the
    // network fails or takes over 6s on a weak connection; the network
    // response still refreshes the cache in the background.
    const net=fetch(new Request('/tradeboss',{cache:'no-store'})).then(r=>{
      if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put('/tradeboss',c))}
      return r;
    });
    e.respondWith(Promise.race([
      net.catch(()=>caches.match('/tradeboss')),
      new Promise(res=>setTimeout(()=>res(caches.match('/tradeboss')),6000))
    ]).then(r=>r||net));
    return;
  }
  if(u.pathname==='/tradeboss-sw.js'||u.pathname==='/tradeboss-manifest.json'){
    e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
    return;
  }
  // Versioned static assets: stale-while-revalidate for instant startup.
  e.respondWith(caches.match(e.request).then(hit=>{
    const net=fetch(e.request).then(r=>{
      if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c))}
      return r;
    }).catch(()=>hit);
    return hit||net;
  }));
});

// Web Push (Ahmed, 30 Dec 2026): every shop/panel change is pushed.
// Apple requires a visible notification; tapping opens TradeBoss and
// open windows refresh immediately without manual reopen.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    wins.forEach(w => w.postMessage({ type: 'tradeboss-push', event: d.type || 'change' }));
    await self.registration.showNotification(d.title || 'TradeBoss', {
      body: d.body || 'حدث تحديث جديد في المتجر.',
      icon: '/tradeboss-icon-512.png',
      badge: '/tradeboss-icon-512.png',
      tag: d.eventId || 'tradeboss-change',
      data: { url: '/tradeboss' }
    });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.includes('/tradeboss')) { w.postMessage({ type: 'tradeboss-push' }); return w.focus(); }
    }
    return clients.openWindow('/tradeboss');
  })());
});
