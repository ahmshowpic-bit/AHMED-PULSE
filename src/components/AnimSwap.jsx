import React, { useEffect, useRef, useState } from 'react';
import AnimeCard from '../anim-renderer';

const SLOT_SWAP_MS = 320;

/* التبديل بيحصل بطريقتين:
   - تبديل من اللوحة/السيرفر: بتيجي prev + fading من anim.js، والفيد بيقفل آخر لفة الحركة.
   - تبديل الوقت: الساعة عدّت حد من أوقات اليوم والتطبيق مفتوح — مفيش prev، فبنحتفظ بالكارت القديم هنا
     ونعمله فيد ٣٠٠ms (مش قطع). */
export default function AnimSwap({ anim, prev, fading, fill = false, className = '', onCycle = null, heightPx = null, keepVisible = false }) {
  const [old, setOld] = useState(null);
  const [outOn, setOutOn] = useState(false);
  const lastRef = useRef(anim);
  const id = (anim && anim.id) || '';

  useEffect(() => {
    if (lastRef.current === anim) return undefined;
    const gone = lastRef.current;
    lastRef.current = anim;
    if (!gone) return undefined;
    setOld(gone);
    setOutOn(false);
    const raf = requestAnimationFrame(() => setOutOn(true));
    const t = setTimeout(() => setOld(null), SLOT_SWAP_MS);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); };
  }, [anim]);

  const out = prev || old;
  const on = prev ? !!fading : outOn;

  return (
    <div className={`arswap arswap-fast${fill ? ' arswap-fill' : ''}${className ? ` ${className}` : ''}`}>
      {out ? (
        <div className={`arswap-l out${on ? ' on' : ''}`} aria-hidden="true">
          <AnimeCard anim={out} heightPx={heightPx} playing={false} keepVisible={keepVisible} />
        </div>
      ) : null}
      <div className={`arswap-l in${out ? ' fade' : ''}`}>
        <AnimeCard anim={anim} heightPx={heightPx} onCycle={onCycle} keepVisible={keepVisible} />
      </div>
    </div>
  );
}
