import { useEffect, useRef, useState } from 'react';

// تحميل تدريجي في الواجهة: بنعرض أول دفعة بس، وأول ما المستخدم يوصل لآخر القايمة
// بنزود الدفعة اللي بعدها. الـ listener بتاع Firebase بيفضل شغال زي ما هو (onValue)
// عشان التحديث الحي ميوقفش — اللي بيتأجل هو الرسم والصورة، مش الداتا.
export function usePaged(list, size = 12, resetKey = '') {
  const [n, setN] = useState(size);
  const sentinelRef = useRef(null);

  // لما القسم يتغير (أو القايمة تتفلتر) نرجع لأول دفعة
  useEffect(() => { setN(size); }, [resetKey, size]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setN(list.length); return undefined; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setN((v) => Math.min(v + size, list.length));
    }, { rootMargin: '240px' });
    io.observe(el);
    return () => io.disconnect();
  }, [list.length, size, n]);

  return { items: list.slice(0, n), hasMore: list.length > n, sentinelRef };
}

// صورة الكارت بتتحمّل لما تقرب من الشاشة بس (الصور هنا background-image مش <img>،
// فـ loading="lazy" مش هتنفع معاها).
export function useLazyBg(src) {
  const ref = useRef(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!src) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setShow(true); return undefined; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShow(true); io.disconnect(); }
    }, { rootMargin: '320px' });
    io.observe(el);
    return () => io.disconnect();
  }, [src]);

  const style = src && show
    ? { backgroundImage: `url(${src})`, transition: 'background-image .2s ease' }
    : {};
  return { ref, style };
}
