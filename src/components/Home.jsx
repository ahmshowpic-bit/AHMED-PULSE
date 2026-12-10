import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ProductCard } from './Products';
import { Icon } from '../icons';
import { optimizedImage, bannerImage } from '../defaults';
import { enablePush, pushEnabled, pushState, isNative } from '../push';
import AnimSwap from './AnimSwap';
import { useLazyBg } from '../progressive';
import HomeSkeleton from './Skeleton';

// صورة الشريحة بتتحمّل لما تقرب من الشاشة، مش كل الشرائح مرة واحدة على نت ضعيف
function SlideImg({ src, children, onClick }) {
  const lazy = useLazyBg(src);
  // إطار الصورة بنسبة الصورة نفسها (مش نسبة ثابتة) عشان النص مايتقصّش أبدًا
  const [ar, setAr] = useState(0);
  useEffect(() => {
    if (!src) return undefined;
    let alive = true;
    const im = new Image();
    im.onload = () => {
      if (alive && im.naturalWidth > 0 && im.naturalHeight > 0) setAr(im.naturalWidth / im.naturalHeight);
    };
    im.src = src;
    return () => { alive = false; };
  }, [src]);
  const st = ar ? { ...(lazy.style || {}), aspectRatio: String(ar) } : lazy.style;
  return (
    <div ref={lazy.ref} className="slide img" style={st} role="button" tabIndex={0} onClick={onClick}>
      {children}
    </div>
  );
}

export default function Home({ settings, products, offers, offersPending = false, offersPlaceholder = false, name, visitorId, goTab, openDest, onOrder, onOpen, animCard, animCardPrev, animFading, animCycle, unread = 0, onBell = null, booting = false, visible = true, animKeep = false }) {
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
  // إعلان الفيديو بيقعد سلايد جوه نفس كاروسيل العروض (مكان صور العروض) مش كارت لوحده
  const adIsVideo = !!(animCard && animCard.video && animCard.video.src);
  const videoAd = adIsVideo ? animCard : null;
  const adSlideType = adIsVideo ? 'video' : '';
  // ارتفاع كارت الإعلان: اللي متحفظ في الإعلان نفسه (bannerH)، والافتراضي 240
  const adCardH = Math.max(120, Math.min(420, Number(videoAd && videoAd.bannerH) || 240));
  const slides = useMemo(() => {
    const carousel = offers; // مفيش خلفية كاملة خلاص — كل العروض شرائح
    const heroes = carousel.filter((o) => o.hero);
    const list = heroes.length ? heroes : carousel.slice(0, 1);
    const videoSlide = videoAd ? [{ id: `ad-${videoAd.id || 'ad'}`, type: adSlideType }] : [];
    if (list.length === 0) {
      return [...videoSlide, { id: 'default', badge: settings.heroBadge, title: settings.heroTitle, text: settings.heroText, btn: 'اطلب صيانة', dest: 'tab:fix' }];
    }
    return [...videoSlide, ...list.map((o) => ({
      id: o.id,
      type: o.type === 'image' ? 'image' : 'text',
      image: o.image || '',
      caption: o.caption || '',
      badge: o.badge || settings.heroBadge,
      title: o.title,
      text: o.text,
      btn: o.btnLabel || 'شوف العرض',
      dest: o.dest || '',
    }))];
  }, [offers, settings, videoAd, adSlideType]);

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
  // لو السلايد الظاهر فيديو: الدوران التلقائي بيقف خالص لحد ما المستخدم يسحب لسلايد تاني
  const videoOn = !!(slides[idx] && slides[idx].type === 'video');
  // دوران تلقائي كل 4 ثواني ولفّ على الأول
  useEffect(() => {
    if (!visible || slides.length < 2 || paused || videoOn) return undefined;
    const t = setInterval(() => {
      const el = carRef.current;
      if (!el || !el.firstChild) return;
      const w = step();
      if (!w) return;
      const cur = Math.max(0, Math.min(slides.length - 1, Math.round(Math.abs(el.scrollLeft) / w)));
      goTo((cur + 1) % slides.length);
    }, 4000);
    return () => clearInterval(t);
  }, [slides.length, paused, idx, videoOn, visible]);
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
          <Icon name="bell" size={20} />{!pushOn && <span className="doton" />}
          {unread > 0 && <span className="nbadge">{unread > 9 ? '9+' : unread}</span>}
        </button>
      </div>

      <div className="greeting">
        <h2>أهلًا {firstName ? `يا ${firstName}` : 'بيك'}</h2>
        <p>{settings.welcome}</p>
      </div>

      {booting ? <HomeSkeleton /> : (<>
      <div className="carwrap">
      {offersPending && (
        <div className="car" aria-hidden="true">
          <div className={`slide img banner-skel${offersPlaceholder ? ' on' : ''}`} />
        </div>
      )}
      <div className="car" ref={carRef} onScroll={onScroll} style={offersPending ? { visibility: 'hidden', position: 'absolute', inset: 0 } : undefined}
        onTouchStart={hold} onTouchMove={hold} onPointerDown={hold}
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        {slides.map((sl, i) => (
          sl.type === 'video' ? (
            <div key={sl.id} className="slide vid" style={{ height: `${adCardH}px`, aspectRatio: 'auto' }}>
              <AnimSwap anim={videoAd} prev={null} fading={false} onCycle={animCycle} heightPx={adCardH} keepVisible={animKeep} />
            </div>
          ) : sl.type === 'image' && sl.image ? (
            <SlideImg key={sl.id} src={bannerImage(sl.image)} onClick={() => (sl.dest ? openDest(sl.dest) : goTab('cats'))}>
              {sl.caption ? <div className="scap"><span>{sl.caption}</span></div> : null}
            </SlideImg>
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

      {animCard && !videoAd && animCard.video && animCard.video.src ? (
        <div className="animhero">
          <AnimSwap anim={animCard} prev={animCardPrev} fading={animFading} onCycle={animCycle} heightPx={Number(animCard.bannerH) || 220} keepVisible={animKeep} />
        </div>
      ) : null}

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
      </>)}
    </>
  );
}
