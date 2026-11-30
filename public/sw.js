// كاش دائم زي فيسبوك: هيكل التطبيق + بيانات + صور Cloudinary بتفضل متخزنة طويلًا وتتحدث في الخلفية
const CACHE = 'almotakhasess-store-v5';
const SHELL = ['/', '/index.html', '/logo.png', '/manifest.json', '/icon-192.png', '/icon-512.png', '/badge-96.png', '/blank-96.png'];
const IMG_CACHE = 'almotakhasess-store-images-v1';
const IMG_CAP = 300; // حد أقصى تقريبي لعدد الصور المتخزنة

async function trimImages(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length > IMG_CAP) {
      for (const k of keys.slice(0, keys.length - IMG_CAP)) await cache.delete(k);
    }
  } catch (e) { /* تجاهل */ }
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![CACHE, IMG_CACHE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ─── إشعارات FCM (Web Push) ───
// الإشعار بيوصل هنا حتى لو التطبيق مقفول، وبنفتح التطبيق لما العميل يدوس عليه
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) { try { data = { notification: { title: 'المتخصص Store', body: e.data.text() } }; } catch (e2) { /* تجاهل */ } }
  const n = data.notification || data.data || {};
  const title = n.title || 'المتخصص Store';
  const options = {
    body: n.body || '',
    icon: '/blank-96.png',
    badge: '/badge-96.png',
    dir: 'rtl',
    lang: 'ar',
    data: { url: (data.fcmOptions && data.fcmOptions.link) || n.link || '/' },
  };
  e.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
      return clients.openWindow(url);
    })
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  // صور Cloudinary: stale-while-revalidate — بتظهر من الكاش فورًا (حتى بدون نت) وتتحدث في الخلفية
  if (url.hostname === 'res.cloudinary.com') {
    e.respondWith(
      caches.open(IMG_CACHE).then(async (cache) => {
        const hit = await cache.match(e.request);
        const network = fetch(e.request)
          .then((res) => {
            cache.put(e.request, res.clone()).then(() => trimImages(cache));
            return res;
          })
          .catch(() => hit);
        return hit || network;
      })
    );
    return;
  }

  if (url.origin !== location.origin) return;

  if (url.pathname.startsWith('/assets/')) {
    // ملفات التطبيق المهشمة: cache-first
    e.respondWith(
      caches.match(e.request).then(
        (hit) =>
          hit ||
          fetch(e.request).then((res) => {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, clone));
            return res;
          })
      )
    );
  } else {
    // الصفحات: network-first مع رجوع للكاش بدون نت
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
          return res;
        })
        .catch(() => caches.match(e.request).then((hit) => hit || caches.match('/index.html')))
    );
  }
});
