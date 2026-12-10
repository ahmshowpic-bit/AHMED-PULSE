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
