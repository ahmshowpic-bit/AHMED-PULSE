import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ProductCard } from './Products';
import { Icon } from '../icons';
import { optimizedImage, bannerImage } from '../defaults';
import { enablePush, pushEnabled, pushState, isNative } from '../push';
import AnimSwap from './AnimSwap';

export default function Home({ settings, products, offers, offersPrev = null, offersFading = false, name, visitorId, goTab, openDest, onOrder, onOpen, animCard, animCardPrev, animFading, animCycle, unread = 0, onBell = null }) {
  const [pushOn, setPushOn] = useState(pushEnabled());
  const [pushBusy, setPushBusy] = useState(false);
  useEffect(() => { const f = () => setPushOn(pushEnabled()); window.addEventListener('pushchange', f); return () => window.removeEventListener('pushchange', f); }, []);

  const askPush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    const res = await enablePush(visitorId, name);
    if (res === 'on') setPushOn(true);
    setPushBusy(false);
  };
  const latest = useMemo(() => products.slice(0, 4), [products]);
  // كل العروض اللي الأدمن علّمها "هيرو" بتظهر كشرائح بتتسحب. لو مفيش، أحدث عرض. لو مفيش عروض خالص، البطاقة الافتراضية من الإعدادات.
  const slides = useMemo(() => {
    const carousel = offers.filter((o) => !o.appBg); // عرض الخلفية مش شريحة
    const heroes = carousel.filter((o) => o.hero);
    const list = heroes.length ? heroes : carousel.slice(0, 1);
    if (list.length === 0) {
      return [{ id: 'default', badge: settings.heroBadge, title: settings.heroTitle, text: settings.heroText, btn: 'اطلب صيانة', dest: 'tab:fix' }];
    }
    return list.map((o) => ({
      id: o.id,
      type: o.type === 'image' ? 'image' : 'text',
      image: o.image || '',
      caption: o.caption || '',
      badge: o.badge || settings.heroBadge,
      title: o.title,
      text: o.text,
      btn: o.btnLabel || 'شوف العرض',
      dest: o.dest || '',
    }));
  }, [offers, settings]);
  // صورة البانر القديمة: بتتلاشى فوق الجديدة لما العرض يتغير (cross-fade، مفيش قفزة)
  const prevBanner = useMemo(() => {
    if (!offersFading || !offersPrev || !offersPrev.length) return '';
    const car = offersPrev.filter((o) => !o.appBg);
    const heroes = car.filter((o) => o.hero);
    const first = (heroes.length ? heroes : car.slice(0, 1))[0];
    return first && first.type === 'image' && first.image ? first.image : '';
  }, [offersPrev, offersFading]);

  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const carRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const holdRef = useRef(null);
  const step = () => {
    const el = carRef.current;
    if (!el || !el.firstChild) return 0;
    return el.firstChild.getBoundingClientRect().width + 12;
  };
  const goTo = (i) => {
    const el = carRef.current;
    if (!el) return;
    const w = step();
    if (!w) return;
    const rtl = getComputedStyle(el).direction === 'rtl';
    el.scrollTo({ left: (rtl ? -1 : 1) * i * w, behavior: 'smooth' });
  };
  const onScroll = () => {
    const el = carRef.current;
    if (!el || !el.firstChild) return;
    const w = step();
    if (!w) return;
    setIdx(Math.max(0, Math.min(slides.length - 1, Math.round(Math.abs(el.scrollLeft) / w))));
  };
  // إيقاف الدوران التلقائي وقت ما العميل بيلمس الشريط، وبيرجع لوحده بعد 6 ثواني سكون
  const hold = () => {
    setPaused(true);
    clearTimeout(holdRef.current);
    holdRef.current = setTimeout(() => setPaused(false), 6000);
  };
  useEffect(() => () => clearTimeout(holdRef.current), []);
  // الشريط العلوي: ظل خفيف بعد أول سكرول. والدوران التلقائي بيقف وقت سكرول الصفحة عشان ميتعارضش مع السحب.
  useEffect(() => {
    let sc = false; let tm = null;
    const onWin = () => {
      const scEl = document.getElementById('scroller'); const y = scEl ? scEl.scrollTop : (window.scrollY || 0);
      setScrolled((v) => (v === (y > 4) ? v : y > 4));
      if (!sc) { sc = true; setPaused(true); }
      clearTimeout(tm);
      tm = setTimeout(() => { sc = false; setPaused(false); }, 1500);
    };
    const tgt = document.getElementById('scroller') || window;
    tgt.addEventListener('scroll', onWin, { passive: true });
    return () => { tgt.removeEventListener('scroll', onWin); clearTimeout(tm); };
  }, []);
  // دوران تلقائي كل 4 ثواني ولفّ على الأول
  useEffect(() => {
    if (slides.length < 2 || paused) return undefined;
    const t = setInterval(() => {
      const el = carRef.current;
      if (!el || !el.firstChild) return;
      const w = step();
      if (!w) return;
      const cur = Math.max(0, Math.min(slides.length - 1, Math.round(Math.abs(el.scrollLeft) / w)));
      goTo((cur + 1) % slides.length);
    }, 4000);
    return () => clearInterval(t);
  }, [slides.length, paused, idx]);
  const COLORS = ['hs1', 'hs2', 'hs3', 'hs4'];
  const CATS = [
    { k: 'موبايلات جديدة', label: 'جديدة', icon: 'phoneNew', go: () => goTab('cats', 'موبايلات جديدة') },
    { k: 'موبايلات مستعملة', label: 'مستعملة', icon: 'recycle', go: () => goTab('cats', 'موبايلات مستعملة') },
    { k: 'acc', label: 'جراب أو اسكرينة؟', icon: 'shield', go: () => goTab('acc'), pink: true },
    { k: 'fix', label: 'صيانة', icon: 'fix', go: () => goTab('fix'), teal: true },
  ];
  const firstName = (name || '').split(' ')[0];

  return (
    <>
      <div className={`topbar${scrolled ? ' scrolled' : ''}`}>
        <div className="logo">{(settings.storeName || 'المتخصص').split(' ')[0]} <span className="store">{(settings.storeName || 'Store').split(' ').slice(1).join(' ') || 'Store'}</span></div>
        <button className="bellbtn" onClick={onBell || askPush} aria-label={unread > 0 ? `الإشعارات (${unread} غير مقروء)` : 'الإشعارات'} title="الإشعارات">
          🔔{!pushOn && <span className="doton" />}
          {unread > 0 && <span className="nbadge">{unread > 9 ? '9+' : unread}</span>}
        </button>
      </div>

      <div className="greeting">
        <h2>أهلًا {firstName ? `يا ${firstName}` : 'بيك'}</h2>
        <p>{settings.welcome}</p>
      </div>

      {animCard ? (
        <div className="animhero">
          <AnimSwap anim={animCard} prev={animCardPrev} fading={animFading} onCycle={animCycle} heightPx={Number(animCard.bannerH) || 220} />
        </div>
      ) : (
        <>
      <div className="carwrap">
      {prevBanner && <div className="banner-prev" style={{ backgroundImage: `url(${bannerImage(prevBanner)})` }} aria-hidden="true" />}
      <div className="car" ref={carRef} onScroll={onScroll}
        onTouchStart={hold} onTouchMove={hold} onPointerDown={hold}
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        {slides.map((sl, i) => (
          sl.type === 'image' && sl.image ? (
            <div key={sl.id} className="slide img" style={{ backgroundImage: `url(${bannerImage(sl.image)})` }}
              role="button" tabIndex={0} onClick={() => (sl.dest ? openDest(sl.dest) : goTab('cats'))}>
              {sl.caption ? <div className="scap"><span>{sl.caption}</span></div> : null}
            </div>
          ) : (
            <div key={sl.id} className={`slide ${COLORS[i % COLORS.length]}`}>
              {sl.badge ? <span className="sbadge">{sl.badge}</span> : null}
              <h3>{sl.title}</h3>
              <p>{sl.text}</p>
              <button className="sgo" onClick={() => (sl.dest ? openDest(sl.dest) : goTab('cats'))}>{sl.btn}</button>
            </div>
          )
        ))}
      </div>
      </div>
      {slides.length > 1 && (
        <div className="cdots">
          {slides.map((sl, i) => <i key={sl.id} className={i === idx ? 'on' : ''} onClick={() => { hold(); goTo(i); }} />)}
        </div>
      )}
        </>
      )}

      <div className="sect"><h4>الأقسام</h4></div>
      <div className="cats">
        {CATS.map((c) => (
          <button key={c.k} className={`cat ${c.pink ? 'pink' : ''} ${c.teal ? 'teal' : ''}`} onClick={c.go}>
            <div className="cic"><Icon name={c.icon} size={24} /></div>
            <span>{c.label}</span>
          </button>
        ))}
      </div>

      <div className="sect"><h4>وصل حديثًا</h4><a href="#" onClick={(e) => { e.preventDefault(); goTab('cats'); }}>عرض الكل</a></div>
      {latest.length === 0 ? (
        <div className="empty">مفيش منتجات جديدة دلوقتي
          <br />أي منتج جديد هيظهر هنا</div>
      ) : (
        <div className="grid">
          {latest.map((p) => <ProductCard key={p.id} p={p} onOrder={onOrder} onOpen={onOpen} />)}
        </div>
      )}
    </>
  );
}
