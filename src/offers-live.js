// العروض اللي بتظهر في التطبيق: قراءة حية من السيرفر، والكاش fallback للأوفلاين بس.
// مفيش رسم من الكاش عند الفتح: الكاروسيل بيستنى العروض الحية، وبعد ثانيتين بلوك داكن
// بمقاس الشريحة، ولما الداتا توصل بنحمّل الصورة الأول وبعدها fade للبانر الحقيقي.
import { useEffect, useRef, useState } from 'react';

export const CACHE_KEY = 'offers:v1';

const FIELDS = [
  'type', 'title', 'text', 'badge', 'btnLabel', 'image', 'caption', 'dest', 'hero',
  'active', 'createdAt', 'updatedAt',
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
  try {
    // قايمة فاضية = العروض اتشالت من اللوحة: بنمسح الكاش نفسه، مش بنسيب النسخة القديمة.
    if (!Array.isArray(list) || !list.length) { localStorage.removeItem(CACHE_KEY); return; }
    localStorage.setItem(CACHE_KEY, JSON.stringify({ v: 1, at: Date.now(), list }));
  } catch (e) { /* المساحة مليانة */ }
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
 * بيرجّع: list + pending (لسه مستنيين) + placeholder (عدّت ٢ ثانية) + offline (وصلنا من الكاش)
 *
 * مفيش رسم من الكاش عند الفتح: الكاروسيل بيستنى العروض الحية، وبعد ثانيتين بيعرض
 * بلوك داكن بمقاس الشريحة، ولما الداتا توصل بيعمل fade للبانر الحقيقي.
 * الكاش بقى fallback للأوفلاين بس (لو مفيش قراءة خلال ٦ ثواني).
 */
export function useLiveOffers(raw, loaded = false) {
  const [state, setState] = useState({ list: [], pending: true, placeholder: false, offline: false });
  // عشان نفرّق بين «لسه مستنيين» و«السيرفر قال مفيش عروض»
  const seenRef = useRef(false);

  // بعد ثانيتين من غير داتا: بلوك داكن هادي بمقاس الشريحة
  useEffect(() => {
    const t = setTimeout(() => {
      setState((s) => (s.pending ? { ...s, placeholder: true } : s));
    }, 2000);
    return () => clearTimeout(t);
  }, []);

  // أوفلاين: بعد ٦ ثواني من غير قراءة، نرجع للكاش (نسخة آخر قراءة ناجحة، مفيهاش المحذوف وقتها)
  useEffect(() => {
    const t = setTimeout(() => {
      setState((s) => {
        if (!s.pending) return s;
        const cached = readCache();
        return { list: Array.isArray(cached) ? cached : [], pending: false, placeholder: false, offline: true };
      });
    }, 6000);
    return () => clearTimeout(t);
  }, []);

  // السيرفر خلّص قراءة وقال «مفيش عروض» = قايمة فاضية، والكاش يتمسح (مش fallback)
  useEffect(() => {
    if (!loaded || raw) return;
    seenRef.current = false;
    setState({ list: [], pending: false, placeholder: false, offline: false });
    writeCache([]);
  }, [loaded, raw]);

  useEffect(() => {
    if (!raw) {
      // السيرفر رجّع فاضي بعد ما كانت فيه قراءة حقيقية = العروض اتشالت:
      // الشرائح تتشال فورًا والكاش يتمسح، مش تفضل ظاهرة من الكاش.
      if (seenRef.current) {
        seenRef.current = false;
        setState({ list: [], pending: false, placeholder: false, offline: false });
        writeCache([]);
      }
      return undefined;
    }
    let alive = true;
    const rows = normOffers(raw);
    seenRef.current = true;
    preload(imageUrls(rows)).then(() => {
      if (!alive) return;
      setState({ list: rows, pending: false, placeholder: false, offline: false });
      writeCache(rows); // الكاش دايمًا نسخة من آخر قراءة حية
    });
    return () => { alive = false; };
  }, [raw]);

  return { list: state.list, pending: state.pending, placeholder: state.placeholder, offline: state.offline };
}
