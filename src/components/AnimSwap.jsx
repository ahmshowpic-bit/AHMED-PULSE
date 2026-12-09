// غلاف الحركة: بيعرض الحركة الحالية، ولما الحركة تتغير بيبدّل بالتدريج (cross-fade)
// في نفس اللحظة اللي الحركة القديمة بتبدأ لفة جديدة — مش في نص إطار.
import React from 'react';
import AnimScene from '../anim-renderer';

export default function AnimSwap({ anim, prev, fading, fill = false, className = '', onCycle = null, heightPx = null }) {
  return (
    <div className={`arswap${fill ? ' arswap-fill' : ''}${className ? ` ${className}` : ''}`}>
      {prev ? (
        <div className={`arswap-l out${fading ? ' on' : ''}`} aria-hidden="true">
          <AnimScene anim={prev} fill={fill} heightPx={heightPx} />
        </div>
      ) : null}
      <div className={`arswap-l in${prev ? ' fade' : ''}`}>
        <AnimScene anim={anim} fill={fill} heightPx={heightPx} onCycle={onCycle} />
      </div>
    </div>
  );
}
