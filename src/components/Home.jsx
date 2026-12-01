import React, { useEffect, useMemo, useState } from 'react';
import { ProductCard, CAT_ICONS } from './Products';
import { optimizedImage } from '../defaults';
import { iosNeedsInstall } from './IosHint';
import { enablePush, pushEnabled, pushState, isNative } from '../push';

export default function Home({ settings, products, offers, name, visitorId, goTab, onOrder }) {
  const [pushOn, setPushOn] = useState(pushEnabled());
  const [pushBusy, setPushBusy] = useState(false);
  // أول مرة بعد التثبيت: اطلب إذن الإشعارات بعد ما التطبيق يخلص تحميل
  useEffect(() => {
    if (!isNative() || !visitorId || pushState() !== '') return undefined;
    const t = setTimeout(async () => { const r = await enablePush(visitorId, name); if (r === 'on') setPushOn(true); }, 4000);
    return () => clearTimeout(t);
  }, [visitorId]); // eslint-disable-line react-hooks/exhaustive-deps

  const askPush = async () => {
    if (pushBusy) return;
    if (iosNeedsInstall()) { window.dispatchEvent(new Event('iosHint')); return; } // الأيفون: الإشعارات بعد الإضافة للشاشة الرئيسية
    setPushBusy(true);
    const res = await enablePush(visitorId, name);
    if (res === 'on') setPushOn(true);
    setPushBusy(false);
  };
  const latest = useMemo(() => products.slice(0, 4), [products]);
  // العرض اللي الأدمن علّمه "هيرو" بيظهر كبير، ولو مفيش بناخد أحدث عرض
  const offer = useMemo(() => offers.find((o) => o.hero) || offers[0], [offers]);
  const cats = Object.keys(CAT_ICONS);
  const firstName = (name || '').split(' ')[0];

  return (
    <>
      <div className="topbar">
        <div className="logo">{(settings.storeName || 'المتخصص').split(' ')[0]} <span className="store">{(settings.storeName || 'Store').split(' ').slice(1).join(' ') || 'Store'}</span></div>
        <button className="bellbtn" onClick={askPush} aria-label="إشعارات العروض" title="فعّل إشعارات العروض">
          🔔{!pushOn && <span className="doton" />}
        </button>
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
            <div className="cic">{CAT_ICONS[c]}</div>
            <span>{c.replace('موبايلات ', '')}</span>
          </button>
        ))}
      </div>

      <div className="sect"><h4>وصل حديثًا</h4><a href="#" onClick={(e) => { e.preventDefault(); goTab('cats'); }}>عرض الكل</a></div>
      {latest.length === 0 ? (
        <div className="empty">مفيش منتجات جديدة دلوقتي
          <br />أي منتج جديد هيظهر هنا</div>
      ) : (
        <div className="grid">
          {latest.map((p) => <ProductCard key={p.id} p={p} onOrder={onOrder} />)}
        </div>
      )}
    </>
  );
}
