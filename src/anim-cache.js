const DB = 'almotakhasess-anim';
const STORE = 'cache';
const VSTORE = 'videos';
const CSTORE = 'chunks';
const META = 'meta';
const KEY = 'list';
const DB_VERSION = 3;
export const CHUNK_BYTES = 2 * 1024 * 1024;
export const MAX_CACHE_BYTES = 180 * 1024 * 1024;
const MAX_TRIES = 6;
const RETRY_BASE_MS = 1000;
function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no-idb'));
      return;
    }
    const req = indexedDB.open(DB, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      [STORE, VSTORE, CSTORE, META].forEach(s => {
        if (!db.objectStoreNames.contains(s)) {
          try {
            db.createObjectStore(s);
          } catch (e) {}
        }
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('idb'));
  });
}
const tx = async (store, mode, fn) => {
  try {
    const db = await open();
    return await new Promise(resolve => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      let out = null;
      try {
        out = fn(s);
      } catch (e) {
        resolve(null);
        return;
      }
      t.oncomplete = () => resolve(out && out.__req ? out.__req.result : out);
      t.onerror = () => resolve(null);
      t.onabort = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
};
const reqOf = rq => ({
  __req: rq
});
export async function idbGet() {
  const v = await tx(STORE, 'readonly', s => reqOf(s.get(KEY)));
  return Array.isArray(v) && v.length ? v : null;
}
export async function idbSet(list) {
  if (!Array.isArray(list) || !list.length) return false;
  await tx(STORE, 'readwrite', s => {
    s.put(list, KEY);
    return true;
  });
  return true;
}
export async function idbClear() {
  await tx(STORE, 'readwrite', s => {
    s.delete(KEY);
    return true;
  });
}
const urlCache = new Map();
const readySet = new Set();
let readyLoaded = false;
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
  } catch (e) {}
  return src;
}
const videoKey = src => `v:${videoId(src)}`;
const chunkKey = (src, i) => `c:${videoId(src)}#${i}`;
export async function loadReady() {
  if (readyLoaded) return readySet;
  try {
    const db = await open();
    const keys = await new Promise(resolve => {
      const t = db.transaction(VSTORE, 'readonly');
      const rq = t.objectStore(VSTORE).getAllKeys();
      rq.onsuccess = () => resolve(rq.result || []);
      rq.onerror = () => resolve([]);
    });
    keys.forEach(k => {
      if (String(k).startsWith('v:')) readySet.add(String(k).slice(2));
    });
    for (let i = 0; i < keys.length; i += 1) {
      const k = String(keys[i]);
      if (!k.startsWith('v:')) continue;
      const oldSrc = k.slice(2);
      if (!/^https?:/i.test(oldSrc)) continue;
      const nid = videoId(oldSrc);
      if (nid === oldSrc) continue;
      if (readySet.has(nid)) {
        await tx(VSTORE, 'readwrite', st => {
          st.delete(k);
          return true;
        });
        continue;
      }
      const rec = await tx(VSTORE, 'readonly', st => reqOf(st.get(k)));
      if (rec && rec.ok && rec.blob) {
        await tx(VSTORE, 'readwrite', st => {
          st.put({
            ...rec,
            id: nid,
            src: oldSrc
          }, `v:${nid}`);
          st.delete(k);
          return true;
        });
        readySet.add(nid);
      }
    }
    readyLoaded = true;
  } catch (e) {
    readyLoaded = true;
  }
  return readySet;
}
export const videoReady = src => !!src && readySet.has(videoId(src));
async function metaOf(src) {
  const v = await tx(VSTORE, 'readonly', s => reqOf(s.get(videoKey(src))));
  return v && v.ok ? v : null;
}
export async function dropVideo(src) {
  const id = videoId(src);
  urlCache.forEach((u, k) => {
    if (k === id) {
      try {
        URL.revokeObjectURL(u);
      } catch (e) {}
      urlCache.delete(k);
    }
  });
  readySet.delete(id);
  await tx(VSTORE, 'readwrite', s => {
    s.delete(videoKey(src));
    return true;
  });
  await clearChunks(src);
}
async function clearChunksForId(id) {
  try {
    const db = await open();
    await new Promise(resolve => {
      const t = db.transaction(CSTORE, 'readwrite');
      const s = t.objectStore(CSTORE);
      const rq = s.openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (!c) {
          resolve(true);
          return;
        }
        if (String(c.key).startsWith(`c:${id}#`)) c.delete();
        c.continue();
      };
      rq.onerror = () => resolve(false);
      t.oncomplete = () => resolve(true);
    });
  } catch (e) {}
}
async function clearChunks(src) {
  return clearChunksForId(videoId(src));
}
async function videoRows() {
  const rows = [];
  try {
    const db = await open();
    await new Promise(resolve => {
      const t = db.transaction(VSTORE, 'readonly');
      const rq = t.objectStore(VSTORE).openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (!c) {
          resolve(true);
          return;
        }
        const k = String(c.key);
        const v = c.value || {};
        if (k.startsWith('v:') && v.ok) {
          rows.push({
            key: k,
            id: k.slice(2),
            src: String(v.src || ''),
            bytes: Number(v.bytes) || 0,
            at: Number(v.at) || 0
          });
        }
        c.continue();
      };
      rq.onerror = () => resolve(false);
      t.oncomplete = () => resolve(true);
    });
  } catch (e) {}
  return rows;
}
export async function cacheStats() {
  const rows = await videoRows();
  return {
    count: rows.length,
    bytes: rows.reduce((a, r) => a + r.bytes, 0),
    cap: MAX_CACHE_BYTES
  };
}
export async function enforceCap(keepId) {
  const rows = await videoRows();
  let total = rows.reduce((a, r) => a + r.bytes, 0);
  if (total <= MAX_CACHE_BYTES) return {
    bytes: total,
    removed: 0
  };
  rows.sort((a, b) => (a.at || 0) - (b.at || 0));
  let removed = 0;
  for (let i = 0; i < rows.length; i += 1) {
    if (total <= MAX_CACHE_BYTES) break;
    const r = rows[i];
    if (keepId && r.id === keepId) continue;
    const cachedUrl = urlCache.get(r.id);
    if (cachedUrl) {
      try { URL.revokeObjectURL(cachedUrl); } catch (e) {}
      urlCache.delete(r.id);
    }
    readySet.delete(r.id);
    await tx(VSTORE, 'readwrite', st => {
      st.delete(r.key);
      return true;
    });
    await clearChunksForId(r.id);
    total -= r.bytes;
    removed += 1;
  }
  return {
    bytes: total,
    removed
  };
}
async function chunkIndex(src) {
  const out = new Set();
  try {
    const db = await open();
    await new Promise(resolve => {
      const t = db.transaction(CSTORE, 'readonly');
      const rq = t.objectStore(CSTORE).openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (!c) {
          resolve(true);
          return;
        }
        const k = String(c.key);
        const pre = `c:${videoId(src)}#`;
        if (k.startsWith(pre)) out.add(Number(k.slice(pre.length)));
        c.continue();
      };
      rq.onerror = () => resolve(false);
      t.oncomplete = () => resolve(true);
    });
  } catch (e) {}
  return out;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function totalBytesOf(src) {
  try {
    const res = await fetch(src, {
      headers: {
        Range: 'bytes=0-0'
      }
    });
    const cr = res.headers.get('content-range') || '';
    const m = /\/(\d+)\s*$/.exec(cr);
    if (m) {
      try {
        res.body && res.body.cancel && res.body.cancel();
      } catch (e) {}
      return Number(m[1]) || 0;
    }
    const len = Number(res.headers.get('content-length')) || 0;
    return len;
  } catch (e) {
    return 0;
  }
}
async function fetchRange(src, start, end) {
  let wait = RETRY_BASE_MS;
  for (let t = 0; t < MAX_TRIES; t += 1) {
    try {
      const res = await fetch(src, {
        headers: {
          Range: `bytes=${start}-${end}`
        }
      });
      if (res.status === 206 || res.status === 200) {
        const b = await res.blob();
        if (b && b.size) return b;
      }
    } catch (e) {}
    await sleep(wait);
    wait = Math.min(wait * 2, 30000);
  }
  return null;
}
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
  have.forEach(i => {
    done += Math.min(CHUNK_BYTES, total - i * CHUNK_BYTES);
  });
  if (onProgress) onProgress(Math.min(0.99, done / total), done, total);
  for (let i = 0; i < count; i += 1) {
    if (have.has(i)) continue;
    const start = i * CHUNK_BYTES;
    const end = Math.min(total - 1, start + CHUNK_BYTES - 1);
    const b = await fetchRange(src, start, end);
    if (!b) return false;
    await tx(CSTORE, 'readwrite', s => {
      s.put({
        src,
        i,
        blob: b,
        at: Date.now()
      }, chunkKey(src, i));
      return true;
    });
    have.add(i);
    done += b.size;
    if (onProgress) onProgress(Math.min(0.99, done / total), done, total);
  }
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    const c = await tx(CSTORE, 'readonly', s => reqOf(s.get(chunkKey(src, i))));
    if (!c || !c.blob) {
      await clearChunks(src);
      return false;
    }
    parts.push(c.blob);
  }
  const blob = new Blob(parts, {
    type: 'video/mp4'
  });
  if (blob.size !== total) {
    await clearChunks(src);
    return false;
  }
  let sha = '';
  try {
    if (window.crypto && window.crypto.subtle && blob.arrayBuffer) {
      const buf = await blob.arrayBuffer();
      const h = await window.crypto.subtle.digest('SHA-256', buf);
      sha = Array.prototype.map.call(new Uint8Array(h), b => `0${b.toString(16)}`.slice(-2)).join('');
    }
  } catch (e) {}
  await tx(VSTORE, 'readwrite', st => {
    st.put({
      blob,
      bytes: total,
      at: Date.now(),
      ok: true,
      id,
      src,
      sha
    }, videoKey(src));
    return true;
  });
  await clearChunks(src);
  readySet.add(id);
  enforceCap(id).catch(() => {});
  if (onProgress) onProgress(1, total, total);
  makePoster(blob, id).catch(() => {});
  try {
    window.dispatchEvent(new CustomEvent('advideo-ready', {
      detail: {
        src
      }
    }));
  } catch (e) {}
  return true;
}
export async function cachedVideoUrl(src) {
  if (!src) return '';
  if (!/^https?:/i.test(src)) return src;
  const id = videoId(src);
  if (urlCache.has(id)) return urlCache.get(id);
  const meta = await metaOf(src);
  if (!meta) return '';
  const u = URL.createObjectURL(meta.blob);
  urlCache.set(id, u);
  readySet.add(id);
  return u;
}
async function makePoster(blob, id) {
  try {
    const u = URL.createObjectURL(blob);
    const vid = document.createElement('video');
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.src = u;
    await new Promise(res => {
      let done = false;
      const fin = () => {
        if (!done) {
          done = true;
          res(true);
        }
      };
      vid.onloadeddata = fin;
      vid.onerror = fin;
      setTimeout(fin, 4000);
    });
    try {
      vid.currentTime = 0.12;
    } catch (e) {}
    await new Promise(res => {
      let done = false;
      const fin = () => {
        if (!done) {
          done = true;
          res(true);
        }
      };
      vid.onseeked = fin;
      setTimeout(fin, 900);
    });
    const w = vid.videoWidth || 0;
    const h = vid.videoHeight || 0;
    if (!w || !h) {
      URL.revokeObjectURL(u);
      return '';
    }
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
  } catch (e) {
    return '';
  }
}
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
  } catch (e) {
    return '';
  }
}
export async function posterOf(src) {
  if (!src) return '';
  try {
    const v = await metaGet('poster:' + videoId(src));
    return typeof v === 'string' && v.startsWith('data:image') ? v : '';
  } catch (e) {
    return '';
  }
}
export async function metaGet(k) {
  return tx(META, 'readonly', s => reqOf(s.get(k)));
}
export async function metaSet(k, v) {
  await tx(META, 'readwrite', s => {
    s.put(v, k);
    return true;
  });
}
