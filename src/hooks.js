import { useEffect, useState } from 'react';
import { db, ref, onValue, get, set, update } from './firebase';

const ID_KEY = 'store_visitor_id';
const NAME_KEY = 'store_customer_name';

function generateVisitorId() {
  const time = Date.now().toString(36).slice(-4).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `STORE-${time}${rand}`;
}

// هوية الزائر: رقم ثابت على الجهاز + اسمه اللي كتبه أول مرة.
// لو حذف التطبيق وثبّته، بيكتب اسمه من جديد (زي ما الاتفاق).
export function useVisitor() {
  const [visitorId, setVisitorId] = useState('');
  const [name, setNameState] = useState('');

  useEffect(() => {
    let id = '';
    try { id = localStorage.getItem(ID_KEY) || ''; } catch (e) { /* تجاهل */ }
    if (!id) {
      id = generateVisitorId();
      try { localStorage.setItem(ID_KEY, id); } catch (e) { /* تجاهل */ }
    }
    setVisitorId(id);

    try { setNameState(localStorage.getItem(NAME_KEY) || ''); } catch (e) { /* تجاهل */ }

    const visitorRef = ref(db, `visitors/${id}`);
    get(visitorRef).then((snap) => {
      if (snap.exists()) {
        update(visitorRef, { lastSeen: Date.now(), visits: (snap.val().visits || 0) + 1 }).catch(() => {});
      } else {
        set(visitorRef, { firstSeen: Date.now(), lastSeen: Date.now(), visits: 1 }).catch(() => {});
      }
    }).catch(() => {});
  }, []);

  const saveName = (n) => {
    const clean = String(n || '').trim();
    if (!clean) return;
    try { localStorage.setItem(NAME_KEY, clean); } catch (e) { /* تجاهل */ }
    setNameState(clean);
    if (visitorId) {
      update(ref(db, `visitors/${visitorId}`), { name: clean, lastSeen: Date.now() }).catch(() => {});
    }
  };

  return { visitorId, name, saveName };
}

// كاش دائم في IndexedDB — البيانات بتفضل محفوظة طويلًا زي فيسبوك، وبتتحدث في الخلفية أول ما النت يرجع
const IDB_NAME = 'almotakhasess-store';
function idbOpen() {
  return new Promise((res, rej) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
async function idbGet(key) {
  try {
    const db = await idbOpen();
    const v = await new Promise((res) => {
      const q = db.transaction('kv').objectStore('kv').get(key);
      q.onsuccess = () => res(q.result);
      q.onerror = () => res(undefined);
    });
    if (v !== undefined) return v;
  } catch (e) { /* تجاهل */ }
  try {
    const raw = localStorage.getItem(key); // توافق مع الكاش القديم
    if (raw != null) return JSON.parse(raw);
  } catch (e) { /* تجاهل */ }
  return undefined;
}
async function idbSet(key, val) {
  try {
    const db = await idbOpen();
    await new Promise((res) => {
      const q = db.transaction('kv', 'readwrite').objectStore('kv').put(val, key);
      q.onsuccess = q.onerror = () => res();
    });
  } catch (e) { /* تجاهل */ }
}

// هوك عام لقراءة نود من قاعدة البيانات بقراءة واحدة (من غير مستمع لحظي) —
// التطبيق مفيهوش ولا Listener عشان يفضل خفيف على خطة Spark المجانية مع آلاف المستخدمين.
// آخر بيانات متخزنة بتظهر فورًا وتفضل ظاهرة لو النت قطع، وبنجيب الجديد بقراءة واحدة.
// لو نفس المسار اتجاب من أقل من 20 ثانية (تنقل سريع بين الشاشات) منعيدش القراءة من السيرفر
const lastFetch = new Map();
const FRESH_MS = 20000;

export function useNode(path, fallback) {
  const cacheKey = `cache:${path}`;
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    let alive = true;
    (async () => {
      const cached = await idbGet(cacheKey);
      if (alive && cached !== undefined) setValue(cached);
      if (cached !== undefined && !path.startsWith('requests/') && Date.now() - (lastFetch.get(path) || 0) < FRESH_MS) return;
      try {
        lastFetch.set(path, Date.now());
        const snap = await get(ref(db, path));
        const v = snap.exists() ? snap.val() : fallback;
        if (alive) setValue(v);
        idbSet(cacheKey, v);
      } catch (e) { /* لو القراءة فشلت (مفيش نت) نسيب آخر بيانات متخزنة زي ما هي */ }
    })();
    return () => { alive = false; };
  }, [path]);
  return value;
}


// قراءة بتوفير في التحميل: بيسمع رقم نسخة الجدول من settings/versions (نود صغير جدًا متقروش أصلًا)
// ومبيسحبش الجدول كله غير لما النسخة تتغير — التبويبات الكبيرة بقت صفر تحميل لو مفيش جديد
export function useSyncedNode(path, version, fallback) {
  const cacheKey = `cache:${path}`;
  const verKey = `ver:${path}`;
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    let alive = true;
    (async () => {
      const [cached, cachedVer] = await Promise.all([idbGet(cacheKey), idbGet(verKey)]);
      if (alive && cached !== undefined) setValue(cached);
      if (cached !== undefined && cachedVer === version) return; // مفيش تغيير — مفيش أي تحميل
      const snap = await get(ref(db, path));
      const v = snap.exists() ? snap.val() : fallback;
      if (alive) setValue(v);
      idbSet(cacheKey, v);
      idbSet(verKey, version ?? null);
    })().catch(() => {});
    return () => { alive = false; };
  }, [path, version]);
  return value;
}
