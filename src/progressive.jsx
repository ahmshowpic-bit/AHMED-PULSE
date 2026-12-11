import { useEffect, useRef, useState } from 'react';
export function usePaged(list, size = 12, resetKey = '') {
  const [n, setN] = useState(size);
  const sentinelRef = useRef(null);
  useEffect(() => {
    setN(size);
  }, [resetKey, size]);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setN(list.length);
      return undefined;
    }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setN(v => Math.min(v + size, list.length));
    }, {
      rootMargin: '240px'
    });
    io.observe(el);
    return () => io.disconnect();
  }, [list.length, size, n]);
  return {
    items: list.slice(0, n),
    hasMore: list.length > n,
    sentinelRef
  };
}
export function useLazyBg(src) {
  const ref = useRef(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!src) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setShow(true);
      return undefined;
    }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        setShow(true);
        io.disconnect();
      }
    }, {
      rootMargin: '320px'
    });
    io.observe(el);
    return () => io.disconnect();
  }, [src]);
  const style = src && show ? {
    backgroundImage: `url(${src})`,
    transition: 'background-image .2s ease'
  } : {};
  return {
    ref,
    style
  };
}
