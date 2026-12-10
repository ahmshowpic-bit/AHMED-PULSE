// كاش الإعلان على الجهاز: IndexedDB (مساحة أكبر من localStorage وبيفضل بعد قفل التطبيق).
// الفيديو بينزل بأجزاء (HTTP Range) ويتخزن جزء جزء، فلو النت قطع بيكمّل من مكانه في الفتحة اللي بعدها.
// مفيش تشغيل غير لما الملف يكتمل ويتأكد إن حجمه مطابق — وبعدها بس بيتشغل من الملف المحلي.
const DB = 'almotakhasess-anim';
const STORE = 'cache'; // قايمة الإعلانات
const VSTORE = 'videos'; // الفيديو الكامل بعد التأكد
const CSTORE = 'chunks'; // أجزاء الفيديو اللي لسه بتنزل
const META = 'meta'; // آخر إعلان شغال
const KEY = 'list';
const DB_VERSION = 3;

export const CHUNK_BYTES = 2 * 1024 * 1024;
const MAX_TRIES = 6;
const RETRY_BASE_MS = 1000;

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no-idb')); return; }
    const req = indexedDB.open(DB, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      [STORE, VSTORE, CSTORE, META].forEach((s) => {
        if (!db.objectStoreNames.contains(s)) { try { db.createObjectStore(s); } catch (e) { /* موجود */ } }
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('idb'));
  });
}

const tx = async (store, mode, fn) => {
  try {
    const db = await open();
    return await new Promise((resolve) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      let out = null;
      try { out = fn(s); } catch (e) { resolve(null); return; }
      t.oncomplete = () => resolve(out && out.__req ? out.__req.result : out);
      t.onerror = () => resolve(null);
      t.onabort = () => resolve(null);
    });
  } catch (e) { return null; }
};
const reqOf = (rq) => ({ __req: rq });

/* ── قايمة الإعلانات ───────────────────────────────────────────── */
export async function idbGet() {
  const v = await tx(STORE, 'readonly', (s) => reqOf(s.get(KEY)));
  return Array.isArray(v) && v.length ? v : null;
}
export async function idbSet(list) {
  if (!Array.isArray(list) || !list.length) return false;
  await tx(STORE, 'readwrite', (s) => { s.put(list, KEY); return true; });
  return true;
}
export async function idbClear() { await tx(STORE, 'readwrite', (s) => { s.delete(KEY); return true; }); }

/* ── الفيديو: أجزاء + تأكيد + استكمال ──────────────────────────── */
const urlCache = new Map(); // src → objectURL
const readySet = new Set(); // src متأكد إنه متحفظ
let readyLoaded = false;

const videoKey = (src) => `v:${src}`;
const chunkKey = (src, i) => `c:${src}#${i}`;

export async function loadReady() {
  if (readyLoaded) return readySet;
  try {
    const db = await open();
    const keys = await new Promise((resolve) => {
      const t = db.transaction(VSTORE, 'readonly');
      const rq = t.objectStore(VSTORE).getAllKeys();
      rq.onsuccess = () => resolve(rq.result || []);
      rq.onerror = () => resolve([]);
    });
    keys.forEach((k) => { if (String(k).startsWith('v:')) readySet.add(String(k).slice(2)); });
    readyLoaded = true;
  } catch (e) { readyLoaded = true; }
  return readySet;
}

// متزامنة بعد loadReady: هل الفيديو ده متحفظ ومتأكد؟
export const videoReady = (src) => !!src && readySet.has(src);

async function metaOf(src) {
  const v = await tx(VSTORE, 'readonly', (s) => reqOf(s.get(videoKey(src))));
  return v && v.ok ? v : null;
}

export async function dropVideo(src) {
  urlCache.forEach((u, k) => { if (k === src) { try { URL.revokeObjectURL(u); } catch (e) { /* تجاهل */ } urlCache.delete(k); } });
  readySet.delete(src);
  await tx(VSTORE, 'readwrite', (s) => { s.delete(videoKey(src)); return true; });
  await clearChunks(src);
}

async function clearChunks(src) {
  try {
    const db = await open();
    await new Promise((resolve) => {
      const t = db.transaction(CSTORE, 'readwrite');
      const s = t.objectStore(CSTORE);
      const rq = s.openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (!c) { resolve(true); return; }
        if (String(c.key).startsWith(`c:${src}#`)) c.delete();
        c.continue();
      };
      rq.onerror = () => resolve(false);
      t.oncomplete = () => resolve(true);
    });
  } catch (e) { /* تجاهل */ }
}

async function chunkIndex(src) {
  const out = new Set();
  try {
    const db = await open();
    await new Promise((resolve) => {
      const t = db.transaction(CSTORE, 'readonly');
      const rq = t.objectStore(CSTORE).openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (!c) { resolve(true); return; }
        const k = String(c.key);
        const pre = `c:${src}#`;
        if (k.startsWith(pre)) out.add(Number(k.slice(pre.length)));
        c.continue();
      };
      rq.onerror = () => resolve(false);
      t.oncomplete = () => resolve(true);
    });
  } catch (e) { /* تجاهل */ }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// حجم الملف من السيرفر (طلب بايت واحد بس)
async function totalBytesOf(src) {
  try {
    const res = await fetch(src, { headers: { Range: 'bytes=0-0' } });
    const cr = res.headers.get('content-range') || '';
    const m = /\/(\d+)\s*$/.exec(cr);
    if (m) { try { res.body && res.body.cancel && res.body.cancel(); } catch (e) { /* تجاهل */ } return Number(m[1]) || 0; }
    const len = Number(res.headers.get('content-length')) || 0;
    return len;
  } catch (e) { return 0; }
}

async function fetchRange(src, start, end) {
  let wait = RETRY_BASE_MS;
  for (let t = 0; t < MAX_TRIES; t += 1) {
    try {
      const res = await fetch(src, { headers: { Range: `bytes=${start}-${end}` } });
      if (res.status === 206 || res.status === 200) {
        const b = await res.blob();
        if (b && b.size) return b;
      }
    } catch (e) { /* الشبكة قطعت: نجرب تاني */ }
    await sleep(wait);
    wait = Math.min(wait * 2, 30000);
  }
  return null;
}

// تنزيل بأجزاء مع استكمال. onProgress(fraction 0..1, bytes, total)
export async function ensureVideo(src, onProgress) {
  if (!src || !/^https?:/i.test(src)) return !!src;
  await loadReady();
  if (readySet.has(src)) return true;
  const total = await totalBytesOf(src);
  if (!total) return false;
  const count = Math.ceil(total / CHUNK_BYTES);
  const have = await chunkIndex(src);
  let done = 0;
  have.forEach((i) => { done += Math.min(CHUNK_BYTES, total - i * CHUNK_BYTES); });
  if (onProgress) onProgress(Math.min(0.99, done / total), done, total);
  for (let i = 0; i < count; i += 1) {
    if (have.has(i)) continue;
    const start = i * CHUNK_BYTES;
    const end = Math.min(total - 1, start + CHUNK_BYTES - 1);
    const b = await fetchRange(src, start, end);
    if (!b) return false; // النت قطع: بنكمل المرة الجاية من نفس الجزء
    await tx(CSTORE, 'readwrite', (s) => { s.put({ src, i, blob: b, at: Date.now() }, chunkKey(src, i)); return true; });
    have.add(i);
    done += b.size;
    if (onProgress) onProgress(Math.min(0.99, done / total), done, total);
  }
  // التجميع والتأكد من الحجم
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    const c = await tx(CSTORE, 'readonly', (s) => reqOf(s.get(chunkKey(src, i))));
    if (!c || !c.blob) { await clearChunks(src); return false; }
    parts.push(c.blob);
  }
  const blob = new Blob(parts, { type: 'video/mp4' });
  if (blob.size !== total) { await clearChunks(src); return false; }
  await tx(VSTORE, 'readwrite', (s) => { s.put({ blob, bytes: total, at: Date.now(), ok: true }, videoKey(src)); return true; });
  await clearChunks(src);
  readySet.add(src);
  if (onProgress) onProgress(1, total, total);
  // بلّغ الكروت إن الفيديو بقى متحفظ: تعيد قراءة الرابط المحلي من غير إعادة تشغيل
  try { window.dispatchEvent(new CustomEvent('advideo-ready', { detail: { src } })); } catch (e) { /* مش مشكلة */ }
  return true;
}

// رابط تشغيل محلي: بس لو الملف متحفظ ومتأكد. مفيش تشغيل من السيرفر.
export async function cachedVideoUrl(src) {
  if (!src) return '';
  if (!/^https?:/i.test(src)) return src; // ملف مدمج جوه التطبيق
  if (urlCache.has(src)) return urlCache.get(src);
  const meta = await metaOf(src);
  if (!meta) return '';
  const u = URL.createObjectURL(meta.blob);
  urlCache.set(src, u);
  readySet.add(src);
  return u;
}

/* ── آخر إعلان شغال (عشان القديم يفضل ظاهر لحد ما الجديد يكمل) ── */
export async function metaGet(k) { return tx(META, 'readonly', (s) => reqOf(s.get(k))); }
export async function metaSet(k, v) { await tx(META, 'readwrite', (s) => { s.put(v, k); return true; }); }
