// الأنمي اللي في التطبيق: كاش الجهاز → السيرفر → الملف المدمج في التطبيق.
// - الكاش (IndexedDB + localStorage) بيظهر على طول من غير نت.
// - السيرفر بيحدّث لما يوصل، والتبديل بيحصل في آخر لفة الحركة بتدريج (cross-fade).
// - لو مفيش كاش ولا سيرفر (أول فتحة من غير إنترنت) بيظهر الأنمي المدمج في التطبيق.
import { useEffect, useRef, useState } from 'react';
import { db, ref, onValue, query, orderByChild, equalTo } from './firebase';
import { animeTotalMs, setVideoResolver } from './anim-renderer';
import { idbGet, idbSet, cachedVideoUrl } from './anim-cache';

const CACHE_KEY = 'anim:v4';

// فيديو البانر بيتقرا من كاش الجهاز الأول (وبيتحمل ويُحفظ أول مرة)
setVideoResolver(cachedVideoUrl);
const FADE_MS = 460;

const norm = (v) => {
  const rows = Object.entries(v || {}).map(([id, a]) => ({ id, ...a }));
  // ترتيب الظهور: placement.order الأول (1 بيظهر قبل 2)، وبعدين الأحدث تعديلًا
  rows.sort((a, b) => (Number(a.placement && a.placement.order) || 99) - (Number(b.placement && b.placement.order) || 99) || (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  return rows;
};

const hashOf = (list) => {
  const s = JSON.stringify(list || []);
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${s.length}:${h.toString(36)}`;
};

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || !Array.isArray(o.list) || !o.list.length) return null;
    return o.list;
  } catch (e) { return null; }
}

function clearCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* تجاهل */ }
  try { idbSet([]); } catch (e) { /* تجاهل */ }
}

function writeCache(list) {
  if (!Array.isArray(list) || !list.length) return; // عمرنا ما بنحفظ نسخة فاضية
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ v: 3, at: Date.now(), list })); } catch (e) { /* المساحة مليانة — IndexedDB هي اللي هتحفظ */ }
  idbSet(list);
}

// ملفات Lottie اللي بترجع من الشبكة (src) بنحمّلها قبل التبديل عشان مفيش إطار فاضي
const videoUrls = (list) => (list || [])
  .map((a) => (a && a.asset === 'video' && a.video && a.video.src ? a.video.src : null))
  .filter(Boolean);

const imageUrls = (list) => {
  const out = [];
  (list || []).forEach((a) => {
    const lt = a && a.lottie;
    if (lt && lt.src && !lt.data) out.push(lt.src);
  });
  return out;
};

function preload(urls) {
  return Promise.all((urls || []).map((u) => new Promise((resolve) => {
    let done = false;
    const fin = () => { if (!done) { done = true; resolve(true); } };
    try {
      const im = new Image();
      im.onload = fin;
      im.onerror = fin;
      im.src = u;
    } catch (e) { fin(); }
    setTimeout(fin, 4000);
  })));
}

// الأنمي الجديد لازم يكون معاه ملف Lottie. السجلات القديمة (طبقات) بتتجاهل — سجلاتها لسه في قاعدة البيانات
const validAnim = (a) => !!(a && (a.asset === 'video' ? (a.video && a.video.src) : (a.lottie && (a.lottie.data || a.lottie.src))));

export function useLiveAnimations() {
  const cached = useRef(readCache());
  const [state, setState] = useState(() => ({ list: cached.current || [], prev: null, fading: false }));
  const stateRef = useRef(state);
  stateRef.current = state;
  const pendingRef = useRef(null);
  const fallbackRef = useRef(null);
  const fadeRef = useRef(null);
  const serverRef = useRef(false);

  const swap = () => {
    const next = pendingRef.current;
    if (!next) return;
    pendingRef.current = null;
    clearTimeout(fallbackRef.current);
    const cur = stateRef.current.list;
    setState({ list: next, prev: cur.length ? cur : null, fading: true });
    writeCache(next);
    clearTimeout(fadeRef.current);
    fadeRef.current = setTimeout(() => {
      setState((s) => (s.prev ? { ...s, prev: null, fading: false } : s));
    }, FADE_MS);
  };
  const swapRef = useRef(swap);
  swapRef.current = swap;

  // بيتنادى في آخر لفة الحركة — مكان التبديل الصح
  const onCycle = () => { if (pendingRef.current) swapRef.current(); };

  // كاش الجهاز: لو مفيش كاش في localStorage (أول فتحة بعد تحديث الإصدار)، بنقرا IndexedDB
  useEffect(() => {
    let alive = true;
    if (cached.current) return undefined;
    idbGet().then((list) => {
      if (!alive || !list || serverRef.current) return;
      if (hashOf(list) === hashOf(stateRef.current.list)) return;
      pendingRef.current = list;
      swapRef.current();
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    let unsub = null;
    const apply = (raw) => {
      if (!alive) return;
      serverRef.current = true;
      const all = norm(raw);
      const live = all.filter(validAnim);
      // بيانات بايظة أو ناقصة: نسيب اللي شغال زي ما هو
      if (all.length && !live.length) return;
      // مفيش إعلان ظاهر على السيرفر: البانر بيتشال خالص والكاش يتمسح
      if (!live.length) {
        clearCache();
        if (stateRef.current.list.length) setState({ list: [], prev: null, fading: false });
        return;
      }
      const rows = live;
      if (hashOf(rows) === hashOf(stateRef.current.list)) return;
      pendingRef.current = rows;
      Promise.all([
        preload(imageUrls(rows)),
        // الفيديو بيتحمّل ويتحفظ في كاش الجهاز قبل التبديل عشان يشتغل من غير نت بعد كده
        Promise.all(videoUrls(rows).map((u) => cachedVideoUrl(u).catch(() => null))),
      ]).then(() => {
        if (!alive || !pendingRef.current) return;
        // لو الحركة مش بتتكرر مفيش «آخر لفة» — نبدّل بعد مدة الحركة + هامش
        const d = Math.max(1200, ...rows.map((r) => animeTotalMs(r) || 0));
        clearTimeout(fallbackRef.current);
        fallbackRef.current = setTimeout(() => { if (alive && pendingRef.current) swapRef.current(); }, Math.min(d + 200, 45000));
      });
    };
    try {
      const q = query(ref(db, 'animations'), orderByChild('status'), equalTo('live'));
      unsub = onValue(q, (snap) => apply(snap.val()), () => { /* نت / قواعد: نسيب المتخزن */ });
    } catch (e) { /* القواعد لسه متحدثتش: التطبيق بيكمل بالمخزن */ }
    return () => {
      alive = false;
      clearTimeout(fallbackRef.current);
      clearTimeout(fadeRef.current);
      try { if (unsub) unsub(); } catch (e) { /* تجاهل */ }
    };
  }, []);

  return { list: state.list, prev: state.prev, fading: state.fading, onCycle };
}

// الحركة دايمًا كارت في أول الرئيسية — خلفية الشاشة كلها بقت من العروض (صورة عرض)
export const cardAnimOf = (list) => (list || [])[0] || null;

// لون التعتيم فاتح ولا غامق — عشان نضبط لون النص اللي فوق الخلفية
export function isDarkColor(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return true;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 140;
}
