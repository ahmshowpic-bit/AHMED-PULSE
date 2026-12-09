import React, { useEffect, useRef, useState } from 'react';

// السحب للتحديث زي فيسبوك: سهم بيدور، وبيلف لحد ما الداتا تيجي، وبعدها يرجع مكانه.
// بيشتغل جوه WebView على أندرويد من غير ما يتعارض مع السكرول الرأسي ولا السحب الأفقي.
const TRIGGER = 64;      // المسافة اللي بعدها بنطلق التحديث
const MAXPULL = 96;      // أقصى مسافة السحب
const RESIST = 0.55;     // مقاومة السحب

export default function PullToRefresh({ onRefresh, scrollRef, children, disabled }) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef(null);
  const lock = useRef('');   // '' | 'y' | 'x'
  const alive = useRef(true);

  useEffect(() => () => { alive.current = false; }, []);

  const el = () => scrollRef && scrollRef.current;

  useEffect(() => {
    const node = el();
    if (!node || disabled) return undefined;
    let sy = 0;
    let sx = 0;

    const down = (e) => {
      if (busy) return;
      if (node.scrollTop > 0) { start.current = null; return; }
      const t = e.touches ? e.touches[0] : e;
      sy = t.clientY; sx = t.clientX;
      start.current = sy;
      lock.current = '';
    };

    const move = (e) => {
      if (start.current === null || busy) return;
      const t = e.touches ? e.touches[0] : e;
      const dy = t.clientY - sy;
      const dx = t.clientX - sx;
      if (!lock.current) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        lock.current = Math.abs(dy) > Math.abs(dx) * 1.4 ? 'y' : 'x';
      }
      if (lock.current !== 'y') return;
      if (dy <= 0 || node.scrollTop > 0) { setPull(0); return; }
      if (e.cancelable) e.preventDefault();
      setPull(Math.min(MAXPULL, dy * RESIST));
    };

    const up = async () => {
      if (start.current === null) return;
      start.current = null;
      const dist = pull;
      setPull(0);
      if (lock.current !== 'y' || dist < TRIGGER || busy) return;
      setBusy(true);
      try { await onRefresh(); } catch (err) { /* الفشل بيظهر في الشاشة نفسها */ }
      if (alive.current) setBusy(false);
    };

    node.addEventListener('touchstart', down, { passive: true });
    node.addEventListener('touchmove', move, { passive: false });
    node.addEventListener('touchend', up);
    node.addEventListener('touchcancel', up);
    return () => {
      node.removeEventListener('touchstart', down);
      node.removeEventListener('touchmove', move);
      node.removeEventListener('touchend', up);
      node.removeEventListener('touchcancel', up);
    };
  }, [busy, onRefresh, pull, disabled]);

  const active = busy || pull > 0;
  const ready = pull >= TRIGGER;
  const h = busy ? 48 : pull;

  return (
    <>
      <div className={`ptr${active ? ' on' : ''}${busy ? ' busy' : ''}`} style={{ height: h }} aria-hidden={!active}>
        <span className={`ptr-ic${busy ? ' spin' : ''}${ready ? ' ready' : ''}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 4v12" /><path d="m7 12 5 5 5-5" />
          </svg>
        </span>
      </div>
      {children}
    </>
  );
}
