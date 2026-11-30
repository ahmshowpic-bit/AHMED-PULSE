import React from 'react';
import { optimizedImage, fmtPrice } from '../defaults';

export const CAT_ICONS = { 'موبايلات جديدة': '📱', 'موبايلات مستعملة': '♻️', 'جرابات': '🛡️', 'اسكرينات': '✨', 'صيانة': '🔧' };

export function ProductCard({ p, onOrder }) {
  const img = optimizedImage(p.image);
  return (
    <div className="card">
      <div className="img" style={img ? { backgroundImage: `url(${img})` } : {}}>
        {!img && <span style={{ fontSize: 34 }}>{CAT_ICONS[p.category] || '📦'}</span>}
        {p.condition === 'جديد' && <span className="cond new">جديد</span>}
        {p.condition === 'مستعمل' && <span className="cond used">مستعمل</span>}
      </div>
      <h5 dir="auto">{p.name}</h5>
      {p.specs ? <div className="spec" dir="auto" style={{ fontSize: 10, color: 'rgba(255,255,255,.4)', marginTop: 2 }}>{p.specs}</div> : null}
      <div className="price">{fmtPrice(p.price)} <small>ج.م</small></div>
      <button className="orderbtn" onClick={() => onOrder(p)}>اطلب</button>
    </div>
  );
}

export function ProductRow({ p, onOrder }) {
  const img = optimizedImage(p.image);
  return (
    <div className="row">
      <div className="thumb" style={img ? { backgroundImage: `url(${img})` } : {}}>
        {!img && (CAT_ICONS[p.category] || '📦')}
      </div>
      <div className="rinfo">
        <h5 dir="auto">{p.name}</h5>
        {p.specs && <div className="spec" dir="auto">{p.specs}</div>}
        <div className="rprice">{fmtPrice(p.price)} ج.م</div>
      </div>
      <button className="orderbtn" onClick={() => onOrder(p)}>اطلب</button>
    </div>
  );
}
