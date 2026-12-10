// كاش الأنمي على الجهاز: IndexedDB (مساحة أكبر من localStorage وبيفضل بعد قفل التطبيق).
// لو IndexedDB مش متاح، بنرجع لـlocalStorage في anim.js.
const DB = 'almotakhasess-anim';
const STORE = 'cache';
const KEY = 'list';

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no-idb')); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { try { req.result.createObjectStore(STORE); } catch (e) { /* موجود */ } };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('idb'));
  });
}

export async function idbGet() {
  try {
    const db = await open();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const rq = tx.objectStore(STORE).get(KEY);
      rq.onsuccess = () => resolve(Array.isArray(rq.result) && rq.result.length ? rq.result : null);
      rq.onerror = () => resolve(null);
    });
  } catch (e) { return null; }
}

export async function idbSet(list) {
  if (!Array.isArray(list) || !list.length) return false;
  try {
    const db = await open();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(list, KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (e) { return false; }
}

// فيديو البانر: تحميل مرة واحدة وتخزينه على الجهاز، وبعدها بيتقرأ من الكاش ويشتغل أوفلاين
const VSTORE = 'videos';
const urlCache = new Map();

function openV() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no-idb')); return; }
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) { try { db.createObjectStore(STORE); } catch (e) { /* موجود */ } }
      if (!db.objectStoreNames.contains(VSTORE)) { try { db.createObjectStore(VSTORE); } catch (e) { /* موجود */ } }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('idb'));
  });
}

async function blobGet(key) {
  try {
    const db = await openV();
    return await new Promise((resolve) => {
      const tx = db.transaction(VSTORE, 'readonly');
      const rq = tx.objectStore(VSTORE).get(key);
      rq.onsuccess = () => resolve(rq.result instanceof Blob ? rq.result : null);
      rq.onerror = () => resolve(null);
    });
  } catch (e) { return null; }
}

async function blobSet(key, blob) {
  try {
    const db = await openV();
    return await new Promise((resolve) => {
      const tx = db.transaction(VSTORE, 'readwrite');
      tx.objectStore(VSTORE).put(blob, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (e) { return false; }
}

// بترجّع رابط محلي جاهز للتشغيل: كاش ← تحميل ← الرابط الأصلي
export async function cachedVideoUrl(src) {
  if (!src) return '';
  if (!/^https?:/i.test(src)) return src; // ملف مدمج جوه التطبيق
  if (urlCache.has(src)) return urlCache.get(src);
  const key = `v:${src}`;
  const cached = await blobGet(key);
  if (cached) {
    const u = URL.createObjectURL(cached);
    urlCache.set(src, u);
    return u;
  }
  try {
    const res = await fetch(src, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const b = await res.blob();
    if (b && b.size) await blobSet(key, b);
    const u = URL.createObjectURL(b);
    urlCache.set(src, u);
    return u;
  } catch (e) {
    return src; // مفيش نت ومفيش كاش: بنجرب الرابط الأصلي
  }
}
