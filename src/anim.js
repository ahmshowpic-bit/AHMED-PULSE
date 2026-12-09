// الحركات اللي في التطبيق: بنقرا بس اللي حالتها live، بنفس الاستعلام اللي القواعد بتسمح بيه.
// البيانات صغيرة (كام حركة) والاشتراك واحد للتطبيق كله.
// v43: النسخة الأخيرة بتتخزن على الجهاز، فتظهر على طول من غير نت، والتحديث بيتنقل
// في آخر لفة الحركة بتدريج (cross-fade) — مفيش قفزة ولا شاشة فاضية ولا إعادة layout.
import { useEffect, useRef, useState } from 'react';
import { db, ref, onValue, query, orderByChild, equalTo } from './firebase';

const CACHE_KEY = 'anim:v1';
const FADE_MS = 460;

const norm = (v) => {
  const rows = Object.entries(v || {}).map(([id, a]) => ({ id, ...a }));
  rows.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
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

function writeCache(list) {
  if (!Array.isArray(list) || !list.length) return; // عمرنا ما بنحفظ نسخة فاضية
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ v: 1, at: Date.now(), list })); } catch (e) { /* المساحة مليانة */ }
}

const imageUrls = (list) => {
  const out = [];
  (list || []).forEach((a) => (a.layers || []).forEach((l) => {
    if (l && l.type === 'image' && l.url) out.push(l.url);
  }));
  return out;
};

// نحمّل صور الحركة في كاش الـ WebView قبل ما نبدّلها، عشان مفيش إطار مكسور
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

const validAnim = (a) => !!a && Array.isArray(a.layers) && a.layers.length > 0;

export function useLiveAnimations() {
  const [state, setState] = useState(() => {
    const cached = readCache();
    return { list: cached || [], prev: null, fading: false };
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const pendingRef = useRef(null);
  const fallbackRef = useRef(null);
  const fadeRef = useRef(null);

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

  useEffect(() => {
    let alive = true;
    let unsub = null;
    const apply = (raw) => {
      if (!alive) return;
      const all = norm(raw);
      const rows = all.filter(validAnim);
      // بيانات بايظة أو ناقصة: نسيب النسخة اللي متخزنة شغالة زي ما هي
      if (all.length && !rows.length) return;
      if (hashOf(rows) === hashOf(stateRef.current.list)) return;
      pendingRef.current = rows;
      preload(imageUrls(rows)).then(() => {
        if (!alive || !pendingRef.current) return;
        // لو الحركة مش بتتكرر مفيش «آخر لفة» — نبدّل بعد مدة الحركة + هامش
        const d = Math.max(1200, ...rows.map((r) => Number(r.durationMs) || 0));
        clearTimeout(fallbackRef.current);
        fallbackRef.current = setTimeout(() => { if (alive && pendingRef.current) swapRef.current(); }, Math.min(d + 200, 20000));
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
