import React, { useMemo } from 'react';
import { ProductCard, CAT_ICONS } from './Products';
import { optimizedImage } from '../defaults';

export default function Home({ settings, products, offers, name, goTab, onOrder }) {
  const latest = useMemo(() => products.slice(0, 4), [products]);
  // العرض اللي الأدمن علّمه "هيرو" بيظهر كبير، ولو مفيش بناخد أحدث عرض
  const offer = useMemo(() => offers.find((o) => o.hero) || offers[0], [offers]);
  const cats = Object.keys(CAT_ICONS);
  const firstName = (name || '').split(' ')[0];

  return (
    <>
      <div className="topbar">
        <div className="logo">{(settings.storeName || 'المتخصص').split(' ')[0]} <span className="store">{(settings.storeName || 'Store').split(' ').slice(1).join(' ') || 'Store'}</span></div>
      </div>

      <div className="greeting">
        <h2>أهلًا {firstName ? `يا ${firstName}` : 'بيك'}</h2>
        <p>{settings.welcome}</p>
      </div>

      <div className="hero">
        <span className="badge">{settings.heroBadge}</span>
        <h3>{offer ? offer.title : settings.heroTitle}</h3>
        <p>{offer ? offer.text : settings.heroText}</p>
        <button className="btn" onClick={() => goTab('services')}>اطلب صيانة</button>
      </div>

      <div className="sect"><h4>الأقسام</h4></div>
      <div className="cats">
        {cats.map((c) => (
          <button key={c} className="cat" onClick={() => goTab('cats', c)}>
            <div className="cic" style={{ background: 'linear-gradient(135deg,rgba(139,92,246,.22),rgba(59,130,246,.08))' }}>{CAT_ICONS[c]}</div>
            <span>{c.replace('موبايلات ', '')}</span>
          </button>
        ))}
      </div>

      <div className="sect"><h4>وصل حديثًا</h4><a href="#" onClick={(e) => { e.preventDefault(); goTab('cats'); }}>عرض الكل</a></div>
      {latest.length === 0 ? (
        <div className="empty">المنتجات بتضاف من لوحة التحكم
          <br />وهتظهر هنا فورًا</div>
      ) : (
        <div className="grid">
          {latest.map((p) => <ProductCard key={p.id} p={p} onOrder={onOrder} />)}
        </div>
      )}
    </>
  );
}
