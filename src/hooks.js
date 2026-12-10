import { useEffect, useRef, useState } from 'react';
import { db, ref, onValue, get, set, update, authReady, query, orderByKey, limitToLast } from './firebase';
import { cleanName } from './sanitize';
import { getDeviceModel } from './deviceInfo';

const ID_KEY = 'store_visitor_id';
const NAME_KEY = 'store_customer_name';
const PHONE_KEY = 'store_customer_phone';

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
  const [phone, setPhoneState] = useState('');

  useEffect(() => {
    let id = '';
    try { id = localStorage.getItem(ID_KEY) || ''; } catch (e) { /* تجاهل */ }
    if (!id) {
      id = generateVisitorId();
      try { localStorage.setItem(ID_KEY, id); } catch (e) { /* تجاهل */ }
    }
    setVisitorId(id);

    try { setNameState(localStorage.getItem(NAME_KEY) || ''); } catch (e) { /* تجاهل */ }
    try { setPhoneState(localStorage.getItem(PHONE_KEY) || ''); } catch (e) { /* تجاهل */ }

    // بعد تسجيل الدخول المجهول: نسجّل الجهاز كصاحب هذا الـ id (مرة واحدة، والقواعد الصارمة بتمنع أي حد تاني)
    (async () => {
      const user = await authReady;
      const visitorRef = ref(db, `visitors/${id}`);
      try {
        const snap = await get(visitorRef);
        const v = snap.exists() ? snap.val() : null;
        const patch = { lastSeen: Date.now() };
        if (user && !(v && v.owner)) patch.owner = user.uid;
        if (v) patch.visits = (v.visits || 0) + 1;
        else { patch.firstSeen = Date.now(); patch.visits = 1; }
        // موديل الجهاز: نفس الكتابة، وأي فشل = الحقل مش هيتكتب والتطبيق بيفتح عادي
        try { const dm = await getDeviceModel(); if (dm) patch.deviceModel = dm; } catch (e) { /* تجاهل */ }
        await update(visitorRef, patch);
        // لو الاسم متسجل على الجهاز ومش على السيرفر (أول مرة بعد التحديث) نسجّله مرة واحدة
        let localName = '';
        try { localName = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* تجاهل */ }
        if (localName && !(v && v.name)) update(visitorRef, { name: cleanName(localName) }).catch(() => {});
      } catch (e) { /* تجاهل */ }
    })();
  }, []);

  // الاسم بيتكتب مرة واحدة بس وبعدها مقفول: لو فيه اسم متسجل مبنقبلش أي تعديل
  const saveName = (n) => {
    let existing = '';
    try { existing = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* تجاهل */ }
    if (existing) return;
    const clean = cleanName(n);
    if (clean.length < 2) return;
    try { localStorage.setItem(NAME_KEY, clean); } catch (e) { /* تجاهل */ }
    setNameState(clean);
    if (visitorId) {
      authReady.then(() => update(ref(db, `visitors/${visitorId}`), { name: clean, lastSeen: Date.now() })).catch(() => {});
    }
  };

  // الرقم كمان بيتكتب مرة واحدة بس وبعدها مقفول — بيتخزن على الجهاز زي الاسم بالظبط.
  // بنخزنه بصيغة 01xxxxxxxxx عشان كل الطلبات تستخدمه زي ما هي.
  const savePhone = (p) => {
    let existing = '';
    try { existing = localStorage.getItem(PHONE_KEY) || ''; } catch (e) { /* تجاهل */ }
    if (existing) return;
    let digits = String(p || '').replace(/[^0-9]/g, '');
    if (digits.startsWith('20') && digits.length > 11) digits = digits.slice(2);
    if (digits.length === 10) digits = '0' + digits;
    if (!/^01[0-9]{9}$/.test(digits)) return;
    try { localStorage.setItem(PHONE_KEY, digits); } catch (e) { /* تجاهل */ }
    setPhoneState(digits);
  };

  return { visitorId, name, phone, saveName, savePhone };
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

// نفس useNode بس بيرجّع كمان لو القراءة خلصت (نجحت أو فشلت).
// محتاجينها عشان نفرق بين «لسه بيحمّل» و«العقدة مش موجودة أصلًا» — الاتنين بيرجعوا fallback.
export function useNodeReady(path, fallback) {
  const cacheKey = `cache:${path}`;
  const [value, setValue] = useState(fallback);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      // كاش الجهاز ممكن يعلّق (IndexedDB مقفول) — بنستنى ثانية ونص بالكتير وبعدها نكمل قراءة عادية
      const cached = await Promise.race([
        idbGet(cacheKey),
        new Promise((r) => setTimeout(() => r(undefined), 1500)),
      ]);
      if (alive && cached !== undefined) { setValue(cached); setReady(true); }
      if (cached !== undefined && !path.startsWith('requests/') && Date.now() - (lastFetch.get(path) || 0) < FRESH_MS) return;
      try {
        lastFetch.set(path, Date.now());
        const snap = await get(ref(db, path));
        const v = snap.exists() ? snap.val() : fallback;
        if (alive) { setValue(v); setReady(true); }
        idbSet(cacheKey, v);
      } catch (e) { console.warn('[node]', path, (e && e.message) || e); if (alive) setReady(true); }
    })();
    return () => { alive = false; };
  }, [path]);
  return [value, ready];
}


// قراءة حيّة باشتراك — بتتفتح بس في شاشة «طلباتي» عشان رد المحل يظهر لحظيًا
// من غير ما نحمّل باقي التطبيق اشتراكات (خطة Spark). الاشتراك بيتقفل أول ما العميل يخرج من الشاشة.
export function useLiveNode(path, fallback) {
  const cacheKey = `cache:${path}`;
  const [value, setValue] = useState(fallback);
  const gotLive = useRef(false);
  useEffect(() => {
    if (!path) { setValue(fallback); return undefined; }
    let alive = true;
    let unsub = null;
    gotLive.current = false;
    // بنشترك على طول — الكاش بس بيسبق أول شكل، ومش بيأخر الاشتراك
    try {
      const off = onValue(
        ref(db, path),
        (snap) => {
          if (!alive) return;
          gotLive.current = true;
          const v = snap.exists() ? snap.val() : fallback;
          setValue(v);
          idbSet(cacheKey, v);
        },
        () => { /* لو القراءة فشلت نسيب آخر بيانات متخزنة */ }
      );
      if (alive) unsub = off; else off();
    } catch (e) { /* تجاهل */ }
    (async () => {
      const cached = await Promise.race([
        idbGet(cacheKey),
        new Promise((r) => setTimeout(() => r(undefined), 1500)),
      ]);
      if (alive && !gotLive.current && cached !== undefined) setValue(cached);
    })();
    return () => { alive = false; try { if (unsub) unsub(); } catch (e) { /* تجاهل */ } };
  }, [path]);
  return value;
}

// قراءة بتوفير في التحميل: بيسمع رقم نسخة الجدول من settings/versions (نود صغير جدًا متقروش أصلًا)
// ومبيسحبش الجدول كله غير لما النسخة تتغير — التبويبات الكبيرة بقت صفر تحميل لو مفيش جديد
export function useSyncedNode(path, version, fallback, nonce, limit, enabled = true, onLoaded = null) {
  const cacheKey = `cache:${path}`;
  const verKey = `ver:${path}`;
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    let off = null;
    (async () => {
      const [cached, cachedVer] = await Promise.all([idbGet(cacheKey), idbGet(verKey)]);
      if (alive && cached !== undefined) setValue(cached);
      if (cached !== undefined && cachedVer === version) { if (onLoaded) onLoaded(); return; } // مفيش تغيير — مفيش أي تحميل
      // limit: بنجيب آخر N مفتاح بس (orderByKey + limitToLast). مفاتيح Firebase بترتيب زمني،
      // فآخر N مفتاح = أحدث N عنصر، والداتا اللي بتتنزّل من السيرفر على قد اللي معروض.
      if (limit) {
        off = onValue(query(ref(db, path), orderByKey(), limitToLast(limit)), (snap) => {
          const v = snap.exists() ? snap.val() : fallback;
          if (alive) setValue(v);
          idbSet(cacheKey, v);
          idbSet(verKey, version ?? null);
          if (alive && onLoaded) onLoaded();
        });
        return;
      }
      const snap = await get(ref(db, path));
      const v = snap.exists() ? snap.val() : fallback;
      if (alive) setValue(v);
      idbSet(cacheKey, v);
      idbSet(verKey, version ?? null);
      if (alive && onLoaded) onLoaded();
    })().catch((e) => { console.warn('[sync]', path, (e && e.message) || e); });
    return () => { alive = false; if (off) off(); };
  }, [path, version, nonce, limit, enabled]);
  return value;
}
