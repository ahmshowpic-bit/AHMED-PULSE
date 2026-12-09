import React from 'react';
import { optimizedImage, fmtPrice } from '../defaults';
import { Icon } from '../icons';
import { isSold } from '../productState';
import { useLazyBg } from '../progressive';

export const CAT_ICONS = { 'موبايلات جديدة': 'phoneNew', 'موبايلات مستعملة': 'recycle', 'إكسسوارات': 'shield', 'صيانة': 'fix' };

export function ProductCard({ p, onOrder, onOpen }) {
  const img = optimizedImage(p.image);
  const lazy = useLazyBg(img);
  const sold = isSold(p);
  // الحالة (جديد / مستعمل) بقت في سطر الوصف تحت الاسم — مش على الصورة عشان ما تغطّيهاش
  const meta = [p.condition === 'جديد' || p.condition === 'مستعمل' ? p.condition : '', String(p.specs || '').trim()]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className={`card${sold ? ' sold' : ''}`} onClick={() => onOpen && onOpen(p)} style={{ cursor: 'pointer' }}>
      <div className="img" ref={lazy.ref} style={lazy.style}>
        {!img && <Icon name={CAT_ICONS[p.category] || 'phoneNew'} size={40} style={{ color: '#C9CDD3' }} />}
        {sold && <span className="soldtag">تم البيع</span>}
      </div>
      <h5 dir="auto">{p.name}</h5>
      {meta ? <div className="spec" dir="auto">{meta}</div> : null}
      <div className="prow">
        <span className="price">{fmtPrice(p.price)} <small>ج.م</small></span>
        {sold
          ? <span className="soldlbl">تم البيع</span>
          : <button className="addbtn" aria-label="اطلب" onClick={(e) => { e.stopPropagation(); onOrder(p); }}>+</button>}
      </div>
    </div>
  );
}

export function ProductRow({ p, onOrder, onOpen }) {
  const img = optimizedImage(p.image);
  const lazy = useLazyBg(img);
  const sold = isSold(p);
  return (
    <div className={`row${sold ? ' sold' : ''}`} onClick={() => onOpen && onOpen(p)} style={{ cursor: 'pointer' }}>
      <div className="thumb" ref={lazy.ref} style={img ? lazy.style : { color: '#C9CDD3' }}>
        {!img && <Icon name={CAT_ICONS[p.category] || 'phoneNew'} size={26} />}
        {sold && <span className="soldtag">تم البيع</span>}
      </div>
      <div className="rinfo">
        <h5 dir="auto">{p.name}</h5>
        {p.specs && <div className="spec" dir="auto">{p.specs}</div>}
        <div className="rprice">{fmtPrice(p.price)} <small>ج.م</small></div>
      </div>
      {sold
        ? <span className="soldlbl">تم البيع</span>
        : <button className="orderbtn" onClick={(e) => { e.stopPropagation(); onOrder(p); }}>اطلب</button>}
    </div>
  );
}
