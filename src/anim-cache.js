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

// هوية المحتوى: المفتاح هو ملف الفيديو نفسه مش الرابط بالحرف.
// Cloudinary: /video/upload/<تحويلات>/v<رقم النسخة>/<publicId>.<امتداد>
// المفتاح = <الاستضافة>/<publicId>@v<رقم النسخة> — رقم النسخة بيتغير بس لما الملف نفسه يترفع تاني.
// أي تحويل أو باراميتر في الرابط (f_mp4, w_800, ?v=…) مبيأثرش على المفتاح.
export function videoId(src) {
  if (!src) return '';
  if (!/^https?:/i.test(src)) return src;
  try {
    const u = new URL(src);
    const m = /\/video\/upload\/(?:[^/]+\/)*?(v\d+)\/(.+)$/.exec(u.pathname);
    if (m) {
      const pub = m[2].replace(/\.[a-z0-9]+$/i, '');
      return `${u.host}/${pub}@${m[1]}`;
    }
    const m2 = /\/video\/upload\/(?:[^/]+\/)*?(.+)$/.exec(u.pathname);
    if (m2) return `${u.host}/${m2[1].replace(/\.[a-z0-9]+$/i, '')}`;
  } catch (e) { /* مش رابط عادي: نستخدمه زي ما هو */ }
  return src;
}

const videoKey = (src) => `v:${videoId(src)}`;
const chunkKey = (src, i) => `c:${videoId(src)}#${i}`;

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
    // ترحيل: النسخ القديمة كانت متخزنة بالرابط الكامل. بننقلها للمفتاح الجديد
    // عشان الجهاز اللي عنده الفيديو ما ينزّلهوش تاني بعد التحديث.
    for (let i = 0; i < keys.length; i += 1) {
      const k = String(keys[i]);
      if (!k.startsWith('v:')) continue;
      const oldSrc = k.slice(2);
      if (!/^https?:/i.test(oldSrc)) continue;
      const nid = videoId(oldSrc);
      if (nid === oldSrc) continue;
      if (readySet.has(nid)) { await tx(VSTORE, 'readwrite', (st) => { st.delete(k); return true; }); continue; }
      const rec = await tx(VSTORE, 'readonly', (st) => reqOf(st.get(k)));
      if (rec && rec.ok && rec.blob) {
        await tx(VSTORE, 'readwrite', (st) => {
          st.put({ ...rec, id: nid, src: oldSrc }, `v:${nid}`);
          st.delete(k);
          return true;
        });
        readySet.add(nid);
      }
    }
    readyLoaded = true;
  } catch (e) { readyLoaded = true; }
  return readySet;
}

// متزامنة بعد loadReady: هل الفيديو ده متحفظ ومتأكد؟
export const videoReady = (src) => !!src && readySet.has(videoId(src));

async function metaOf(src) {
  const v = await tx(VSTORE, 'readonly', (s) => reqOf(s.get(videoKey(src))));
  return v && v.ok ? v : null;
}

export async function dropVideo(src) {
  const id = videoId(src);
  urlCache.forEach((u, k) => { if (k === id) { try { URL.revokeObjectURL(u); } catch (e) { /* تجاهل */ } urlCache.delete(k); } });
  readySet.delete(id);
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
        if (String(c.key).startsWith(`c:${videoId(src)}#`)) c.delete();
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
        const pre = `c:${videoId(src)}#`;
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
  const id = videoId(src);
  if (readySet.has(id)) return true;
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
  let sha = '';
  try {
    if (window.crypto && window.crypto.subtle && blob.arrayBuffer) {
      const buf = await blob.arrayBuffer();
      const h = await window.crypto.subtle.digest('SHA-256', buf);
      sha = Array.prototype.map.call(new Uint8Array(h), (b) => (`0${b.toString(16)}`).slice(-2)).join('');
    }
  } catch (e) { /* مش مشكلة: المفتاح مش معتمد على الهاش */ }
  await tx(VSTORE, 'readwrite', (st) => { st.put({ blob, bytes: total, at: Date.now(), ok: true, id, src, sha }, videoKey(src)); return true; });
  await clearChunks(src);
  readySet.add(id);
  if (onProgress) onProgress(1, total, total);
  // البوستر (أول فريم) بيتعمل بعد ما الفيديو يتحفظ، من غير ما يعطّل التشغيل
  makePoster(blob, id).catch(() => {});
  // بلّغ الكروت إن الفيديو بقى متحفظ: تعيد قراءة الرابط المحلي من غير إعادة تشغيل
  try { window.dispatchEvent(new CustomEvent('advideo-ready', { detail: { src } })); } catch (e) { /* مش مشكلة */ }
  return true;
}

// رابط تشغيل محلي: بس لو الملف متحفظ ومتأكد. مفيش تشغيل من السيرفر.
export async function cachedVideoUrl(src) {
  if (!src) return '';
  if (!/^https?:/i.test(src)) return src; // ملف مدمج جوه التطبيق
  const id = videoId(src);
  if (urlCache.has(id)) return urlCache.get(id);
  const meta = await metaOf(src);
  if (!meta) return '';
  const u = URL.createObjectURL(meta.blob);
  urlCache.set(id, u);
  readySet.add(id);
  return u;
}

/* ── بوستر محلي: أول فريم من الفيديو نفسه، بيتحفظ على الجهاز ──────
   عشان الكارت ما يفضلش أسود ولا يستنى صورة من النت قبل ما الفيديو يشتغل. */
async function makePoster(blob, id) {
  try {
    const u = URL.createObjectURL(blob);
    const vid = document.createElement('video');
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.src = u;
    await new Promise((res) => {
      let done = false;
      const fin = () => { if (!done) { done = true; res(true); } };
      vid.onloadeddata = fin;
      vid.onerror = fin;
      setTimeout(fin, 4000);
    });
    try { vid.currentTime = 0.12; } catch (e) { /* تجاهل */ }
    await new Promise((res) => {
      let done = false;
      const fin = () => { if (!done) { done = true; res(true); } };
      vid.onseeked = fin;
      setTimeout(fin, 900);
    });
    const w = vid.videoWidth || 0;
    const h = vid.videoHeight || 0;
    if (!w || !h) { URL.revokeObjectURL(u); return ''; }
    const k = Math.min(1, 720 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(w * k));
    c.height = Math.max(2, Math.round(h * k));
    const ctx = c.getContext('2d');
    ctx.drawImage(vid, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.72);
    URL.revokeObjectURL(u);
    if (!dataUrl || dataUrl.length < 1500) return '';
    await metaSet('poster:' + id, dataUrl);
    return dataUrl;
  } catch (e) { return ''; }
}

// الفيديو ممكن يكون متحفظ من إصدار قديم من غير بوستر: نعمله مرة واحدة من الملف المحلي
export async function ensurePoster(src) {
  try {
    if (!src || !/^https?:/i.test(src)) return '';
    const have = await posterOf(src);
    if (have) return have;
    await loadReady();
    const id = videoId(src);
    if (!readySet.has(id)) return '';
    const meta = await metaOf(src);
    if (!meta || !meta.blob) return '';
    return await makePoster(meta.blob, id);
  } catch (e) { return ''; }
}

export async function posterOf(src) {
  if (!src) return '';
  try {
    const v = await metaGet('poster:' + videoId(src));
    return typeof v === 'string' && v.startsWith('data:image') ? v : '';
  } catch (e) { return ''; }
}

/* ── آخر إعلان شغال (عشان القديم يفضل ظاهر لحد ما الجديد يكمل) ── */
export async function metaGet(k) { return tx(META, 'readonly', (s) => reqOf(s.get(k))); }
export async function metaSet(k, v) { await tx(META, 'readwrite', (s) => { s.put(v, k); return true; }); }
