import React, { useEffect, useState } from 'react';
import { fullImage, fmtPrice, waLink } from '../defaults';
import { db, ref, get } from '../firebase';
import { Icon } from '../icons';
import { isSold } from '../productState';

function specRows(p) {
  const rows = [];
  if (p.storage) rows.push(['التخزين', p.storage]);
  if (p.ram) rows.push(['الرام', p.ram]);
  if (p.screen) rows.push(['الشاشة', p.screen]);
  if (p.chipset) rows.push(['المعالج', p.chipset]);
  if (p.color) rows.push(['اللون', p.color]);
  if (p.model) rows.push(['الموديل', p.model]);
  if (p.warranty) rows.push(['الضمان', p.warranty]);
  if (p.condition) rows.push(['الحالة', p.condition]);
  if (p.type) rows.push(['النوع', p.type]);
  return rows;
}

export default function ProductDetails({ p, settings, onBack, onOrder }) {
  // القايمة بقت فهرس خفيف، فالتفاصيل (الرام/الشاشة/المعالج/الوصف) بتتجاب وقت فتح المنتج بس
  const [full, setFull] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const pid = p && p.id;
  useEffect(() => {
    let alive = true;
    setFull(null); setLoadErr('');
    if (!pid) return undefined;
    get(ref(db, `products/${pid}`))
      .then((snap) => { if (alive && snap.exists()) setFull(snap.val()); })
      .catch((e) => {
        console.warn('[product]', pid, (e && e.message) || e);
        if (alive) setLoadErr('التفاصيل مش رجعت، اقفل الصفحة وافتحها تاني');
      });
    return () => { alive = false; };
  }, [pid]);
  if (!p) return null;
  const d = { ...p, ...(full || {}) };
  const img = fullImage(d.image);
  const battery = Number(String(d.battery || '').replace(/[^0-9]/g, ''));
  const rows = specRows(d);
  const wa = waLink(settings, `السلام عليكم، عايز أستفسر عن ${d.name}${d.price ? ` بسعر ${d.price} ج.م` : ''}`);
  const sold = isSold(d);

  return (
    <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>تفاصيل المنتج</h3></div>
      <div className="pdetail">
        <div className="pdimg" style={img ? { backgroundImage: `url(${img})` } : {}}>
          {!img && <Icon name="phoneNew" size={64} style={{ color: '#C9CDD3' }} />}
        </div>
        <h2 dir="auto">{d.name}</h2>
        {sold && <div className="soldband">المنتج ده تم بيعه</div>}
        <div className="pdprice">{fmtPrice(d.price)} <small>ج.م</small></div>
        {d.specs ? <p className="pddesc" dir="auto">{d.specs}</p> : null}
        {loadErr ? <p className="pddesc" dir="auto" style={{ color: '#9A3412' }}>{loadErr}</p> : null}

        {battery > 0 && (
          <div className="batt">
            <div className="battline"><span>صحة البطارية</span><b>{battery}%</b></div>
            <div className="battbar"><i style={{ width: `${Math.min(100, battery)}%`, background: battery >= 85 ? '#16A34A' : battery >= 70 ? '#D97706' : '#DC2626' }} /></div>
          </div>
        )}

        {rows.length > 0 && (
          <div className="specgrid">
            {rows.map(([k, v]) => (
              <div key={k} className="sprow"><span>{k}</span><b dir="auto">{v}</b></div>
            ))}
          </div>
        )}

        {d.details ? <p className="pddesc" dir="auto" style={{ whiteSpace: 'pre-line' }}>{d.details}</p> : null}
      </div>

      <div className="pdact">
        {sold
          ? <button className="btn" disabled>تم البيع</button>
          : <button className="btn" onClick={() => onOrder(d)}>اطلب الجهاز</button>}
        {wa ? <a className="ghostbtn pdwa" href={wa} target="_blank" rel="noopener noreferrer">اسأل</a> : null}
      </div>
      <div style={{ height: 20 }} />
    </>
  );
}
