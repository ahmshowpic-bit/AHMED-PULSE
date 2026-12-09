// العروض اللي بتظهر في التطبيق: كاش على الجهاز + انتقال ناعم عند التغيير.
// نفس نمط الحركات: بنرسم النسخة المتخزنة على طول من غير نت، ولما الداتا الحية تختلف
// بنحمّل الصورة الجديدة الأول، وبعدها بنعمل cross-fade بمدة واحدة ثابتة — مفيش قفزة ولا شاشة فاضية.
import { useEffect, useRef, useState } from 'react';

export const CACHE_KEY = 'offers:v1';
export const FADE_MS = 460; // نفس مدة انتقال الحركات — توقيت واحد لكل حاجة

const FIELDS = [
  'type', 'title', 'text', 'badge', 'btnLabel', 'image', 'caption', 'dest', 'hero',
  'appBg', 'bgOverlayColor', 'bgOverlayOpacity', 'bgTextColor', 'active', 'createdAt', 'updatedAt',
];

// ترتيب وتنضيف: العروض الشغالة بس، والأحدث الأول، وبس الحقول اللي التطبيق بيستخدمها
export function normOffers(raw) {
  if (!raw || typeof raw !== 'object') return [];
  return Object.entries(raw)
    .map(([id, v]) => {
      const o = { id };
      FIELDS.forEach((k) => { if (v && v[k] !== undefined) o[k] = v[k]; });
      return o;
    })
    .filter((o) => o.type === 'image' || o.type === 'text')
    .filter((o) => o.active !== false)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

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

function writeCache(list) {
  if (!Array.isArray(list) || !list.length) return; // عمرنا ما بنحفظ نسخة فاضية
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ v: 1, at: Date.now(), list })); } catch (e) { /* المساحة مليانة */ }
}

const imageUrls = (list) => (list || []).filter((o) => o.type === 'image' && o.image).map((o) => o.image);

// نحمّل الصور في كاش الـ WebView قبل أي تبديل، عشان مفيش إطار نص-محمل ولا فاضي
export function preload(urls) {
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

/**
 * raw = العروض الخام من الريل تايم (أو null لسه)
 * بيرجّع: list (الحالية) + prev (اللي بتتلاشى) + fading
 */
export function useLiveOffers(raw) {
  const [state, setState] = useState(() => {
    const cached = readCache();
    return { list: cached || [], prev: null, fading: false };
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const pendingRef = useRef(null);
  const fadeRef = useRef(null);
  const aliveRef = useRef(true);

  const swap = () => {
    const next = pendingRef.current;
    if (!next) return;
    pendingRef.current = null;
    const cur = stateRef.current.list;
    setState({ list: next, prev: cur.length ? cur : null, fading: true });
    writeCache(next);
    clearTimeout(fadeRef.current);
    fadeRef.current = setTimeout(() => {
      if (!aliveRef.current) return;
      setState((s) => (s.prev ? { ...s, prev: null, fading: false } : s));
    }, FADE_MS);
  };
  const swapRef = useRef(swap);
  swapRef.current = swap;

  useEffect(() => {
    aliveRef.current = true;
    if (!raw) return undefined; // لسه مفيش داتا: بنكمل بالمتخزن
    const rows = normOffers(raw);
    // بيانات بايظة أو فاضية: نسيب آخر نسخة سليمة شغالة
    if (!rows.length) return undefined;
    if (hashOf(rows) === hashOf(stateRef.current.list)) return undefined;
    pendingRef.current = rows;
    preload(imageUrls(rows)).then(() => {
      if (!aliveRef.current || !pendingRef.current) return;
      swapRef.current();
    });
    return undefined;
  }, [raw]);

  useEffect(() => () => {
    aliveRef.current = false;
    clearTimeout(fadeRef.current);
  }, []);

  return { list: state.list, prev: state.prev, fading: state.fading };
}
