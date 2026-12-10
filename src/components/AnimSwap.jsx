// غلاف الأنمي: بيعرض الحركة الحالية، ولما الحركة تتغير بيبدّل بالتدريج (cross-fade)
// في نفس اللحظة اللي الحركة القديمة بتبدأ لفة جديدة — مش في نص إطار.
import React from 'react';
import AnimeCard from '../anim-renderer';

export default function AnimSwap({ anim, prev, fading, fill = false, className = '', onCycle = null, heightPx = null }) {
  return (
    <div className={`arswap${fill ? ' arswap-fill' : ''}${className ? ` ${className}` : ''}`}>
      {prev ? (
        <div className={`arswap-l out${fading ? ' on' : ''}`} aria-hidden="true">
          <AnimeCard anim={prev} heightPx={heightPx} playing={false} />
        </div>
      ) : null}
      <div className={`arswap-l in${prev ? ' fade' : ''}`}>
        <AnimeCard anim={anim} heightPx={heightPx} onCycle={onCycle} />
      </div>
    </div>
  );
}
