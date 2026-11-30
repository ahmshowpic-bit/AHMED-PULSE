import React from 'react';
import { optimizedImage, fmtPrice } from '../defaults';

export const CAT_ICONS = { 'موبايلات جديدة': '📱', 'موبايلات مستعملة': '♻️', 'جرابات': '🛡️', 'اسكرينات': '✨', 'صيانة': '🔧' };

export function ProductCard({ p, onOrder }) {
  const img = optimizedImage(p.image);
  return (
    <div className="card">
      <div className="img" style={img ? { backgroundImage: `url(${img})` } : {}}>
        {!img && <span style={{ fontSize: 34, color: '#6B7178' }}>{CAT_ICONS[p.category] || '📦'}</span>}
        {p.condition === 'جديد' && <span className="cond new">جديد</span>}
        {p.condition === 'مستعمل' && <span className="cond used">مستعمل</span>}
      </div>
      <h5 dir="auto">{p.name}</h5>
      {p.specs ? <div className="spec" dir="auto">{p.specs}</div> : null}
      <div className="prow">
        <span className="price">{fmtPrice(p.price)} <small>ج.م</small></span>
        <button className="addbtn" aria-label="اطلب" onClick={() => onOrder(p)}>+</button>
      </div>
    </div>
  );
}

export function ProductRow({ p, onOrder }) {
  const img = optimizedImage(p.image);
  return (
    <div className="row">
      <div className="thumb" style={img ? { backgroundImage: `url(${img})` } : {color: '#6B7178'}}>
        {!img && (CAT_ICONS[p.category] || '📦')}
      </div>
      <div className="rinfo">
        <h5 dir="auto">{p.name}</h5>
        {p.specs && <div className="spec" dir="auto">{p.specs}</div>}
        <div className="rprice">{fmtPrice(p.price)} <small>ج.م</small></div>
      </div>
      <button className="orderbtn" onClick={() => onOrder(p)}>اطلب</button>
    </div>
  );
}
