import React, { useEffect, useMemo, useState } from 'react';
import { useVisitor, useNodeReady, useSyncedNode } from './hooks';
import { DEFAULT_SETTINGS } from './defaults';
import BottomNav from './components/BottomNav';
import Welcome from './components/Welcome';
import UpdateGate from './components/UpdateGate';
import PushNudge from './components/PushNudge';
import Home from './components/Home';
import Categories from './components/Categories';
import Services from './components/Services';
import Requests from './components/Requests';
import Contact from './components/Contact';
import Fix from './components/Fix';
import Accessory from './components/Accessory';
import ProductDetails from './components/ProductDetails';
import OrderModal from './components/OrderModal';
import { Icon } from './icons';
import { autoPush, syncPush, initNotificationTap } from './push';
import AnimSwap from './components/AnimSwap';
import { useLiveAnimations, cardAnimOf } from './anim';
import { useLiveOffers } from './offers-live';
import { bannerImage } from './defaults';
import { visibleProducts, isSold } from './productState';
import { useNotifications } from './notifs';
import Notifications from './components/Notifications';

export default function App() {
  const { visitorId, name, phone, saveName, savePhone } = useVisitor();
  const [tab, setTab] = useState('home');
  const [initialCat, setInitialCat] = useState('الكل');
  const [orderProduct, setOrderProduct] = useState(null);
  const [orderSent, setOrderSent] = useState(false);
  const [openProduct, setOpenProduct] = useState(null);
  const [want, setWant] = useState(null);      // وجهة اختارها العميل من الترحيب
  const [nudge, setNudge] = useState(false);   // كارت الإشعارات اللي بيظهر بعد أول طلب/رسالة
  const [notifOpen, setNotifOpen] = useState(false);
  const { items: notifs, unread, markRead } = useNotifications();
  // فتح قايمة الإشعارات = مقروءة على طول، والعداد يختفي ويفضل مخفي بعد قفل التطبيق
  const openNotifs = () => { setNotifOpen(true); markRead(); };

  const [settingsRaw, settingsReady] = useNodeReady('settings', null);
  const versions = (settingsRaw && settingsRaw.versions) || {};
  const productsRaw = useSyncedNode('products', versions.products ?? null, null);
  const offersRaw = useSyncedNode('offers', versions.offers ?? null, null);

  // الحركات: اللي حالتها live بس. واحدة كارت في أول الرئيسية، وواحدة (اختياري) خلفية الشاشة كلها.
  const { list: liveAnims, prev: animsPrev, fading: animsFading, onCycle: animCycle } = useLiveAnimations();
  const animCard = useMemo(() => cardAnimOf(liveAnims), [liveAnims]);
  const animCardPrev = useMemo(() => cardAnimOf(animsPrev), [animsPrev]);

  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(settingsRaw || {}) }), [settingsRaw]);

  // المنتجات اللي اتباعت بتفضل ظاهرة ٣ أيام بشعار «تم البيع» وبعدها بتختفي من كل القوايم
  const products = useMemo(() => {
    if (!productsRaw) return [];
    return visibleProducts(
      Object.entries(productsRaw)
        .map(([id, v]) => ({ id, ...v }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    );
  }, [productsRaw]);

  // منتج اتباع مينفعش يتطلب حتى لو الشاشة كانت مفتوحة من قبل ما الحالة تتحدث
  const orderIfAvailable = (p) => { if (!isSold(p)) setOrderProduct(p); };

  // العروض: بتترسم من الكاش فورًا، وأي تغيير بييجي cross-fade بنفس مدة الحركات
  const { list: offers, prev: offersPrev, fading: offersFading } = useLiveOffers(offersRaw);

  // خلفية الشاشة كلها: عرض صورة الأدمن علّم عليه «تظهر كخلفية للتطبيق»
  const bgOffer = useMemo(
    () => offers.find((o) => o.appBg && o.type === 'image' && o.image) || null,
    [offers]
  );
  const bgOfferPrev = useMemo(
    () => (offersPrev || []).find((o) => o.appBg && o.type === 'image' && o.image) || null,
    [offersPrev]
  );
  const bgOverlay = bgOffer
    ? {
        color: bgOffer.bgOverlayColor || '#0F1419',
        opacity: Math.min(1, Math.max(0, (Number(bgOffer.bgOverlayOpacity) === 0 || bgOffer.bgOverlayOpacity ? Number(bgOffer.bgOverlayOpacity) : 0) / 100)),
      }
    : null;

  // شاشة البداية بتتقفل لما بيانات المتجر توصل وأول شاشة تترسم فعلاً (مش بعد وقت ثابت)
  useEffect(() => {
    if (!settingsReady) return undefined;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => { if (typeof window.__appPainted === 'function') window.__appPainted(); });
    });
    return () => { cancelAnimationFrame(r1); if (r2) cancelAnimationFrame(r2); };
  }, [settingsReady]);

  // أول ما المتجر يظهر (بعد الترحيب على طول): نطلب إذن الإشعارات مرة واحدة بس
  useEffect(() => {
    if (!name || !visitorId) return undefined;
    const r = requestAnimationFrame(() => { autoPush(visitorId, name); });
    const onVis = () => { if (document.visibilityState === 'visible') syncPush(visitorId, name); };
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelAnimationFrame(r); document.removeEventListener('visibilitychange', onVis); };
  }, [name, visitorId]);

  // كارت الإشعارات: بيظهر من requests.js بعد أول طلب أو رسالة لو الإذن مش شغال
  useEffect(() => {
    const onNudge = () => setNudge(true);
    window.addEventListener('pushnudge', onNudge);
    return () => window.removeEventListener('pushnudge', onNudge);
  }, []);

  // لما الكيبورد يفتح (حقل كتابة متركز) الشريط السفلي يستخبى عشان ميطلعش فوق الكيبورد
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el) => !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
    const fin = (e) => { if (isField(e.target)) setTyping(true); };
    const fout = () => setTimeout(() => setTyping(isField(document.activeElement)), 60);
    document.addEventListener('focusin', fin);
    document.addEventListener('focusout', fout);
    return () => { document.removeEventListener('focusin', fin); document.removeEventListener('focusout', fout); };
  }, []);

  const goTab = (t, cat) => {
    if (cat) setInitialCat(cat);
    setOpenProduct(null);
    setTab(t);
    const sc = document.getElementById('scroller'); if (sc) sc.scrollTop = 0;
  };

  // وجهة الإشعار/العرض: tab:<اسم> أو cat:<قسم> أو offer:<id>
  const openDest = (dest) => {
    const d = String(dest || '');
    if (d.startsWith('tab:')) {
      const t = d.slice(4);
      goTab(['home', 'cats', 'services', 'fix', 'contact', 'requests', 'acc'].includes(t) ? t : 'home');
    } else if (d.startsWith('cat:')) goTab('cats', d.slice(4) || 'الكل');
    else goTab('home');
  };
  const openDestRef = React.useRef(openDest);
  openDestRef.current = openDest;
  useEffect(() => { initNotificationTap((d) => openDestRef.current(d)); }, []);

  // لو العميل اختار كارت من الترحيب: نفتحه أول ما المتجر يظهر
  useEffect(() => {
    if (!name || !want) return;
    goTab(want.tab, want.cat);
    setWant(null);
  }, [name, want]);

  const onOrderDone = () => {
    setOrderProduct(null);
    setOrderSent(true);
    setTimeout(() => setOrderSent(false), 4000);
  };

  if (!name) {
    return (
      <div className="app">
        <Welcome onSave={(n, ph, dest) => {
          saveName(n);
          if (ph) savePhone(ph);
          if (dest) setWant(dest);
        }} />
        <UpdateGate />
      </div>
    );
  }

  return (
    <div className={`app shell${typing ? ' typing' : ''}${bgOffer ? ' hasbg' : ''}${bgOffer && bgOffer.bgTextColor === 'light' ? ' bgtextlight' : ''}`}>
      {(bgOffer || bgOfferPrev) && (
        <div className="appbg" aria-hidden="true">
          {bgOfferPrev && (!bgOffer || bgOfferPrev.image !== bgOffer.image) && (
            <div
              className="appbg-img"
              style={{ backgroundImage: `url(${bannerImage(bgOfferPrev.image)})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
            />
          )}
          {bgOffer && (
            <div
              className={`appbg-img${offersFading && bgOfferPrev && bgOfferPrev.image !== bgOffer.image ? ' fadein' : ''}`}
              style={{ backgroundImage: `url(${bannerImage(bgOffer.image)})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
            />
          )}
          {bgOverlay && <div className="appbg-ov" style={{ background: bgOverlay.color, opacity: bgOverlay.opacity }} />}
        </div>
      )}
      {orderSent && (
        <div className="apptoast" role="status" aria-live="polite">
          <span className="atic"><Icon name="check" size={14} /></span>
          طلبك وصل للمحل
        </div>
      )}

      <main className="scroll" id="scroller">
      {openProduct && <ProductDetails p={openProduct} settings={settings} onBack={() => setOpenProduct(null)} onOrder={orderIfAvailable} />}
      {!openProduct && tab === 'home' && <Home settings={settings} products={products} offers={offers} name={name} visitorId={visitorId} goTab={goTab} openDest={openDest} onOrder={orderIfAvailable} onOpen={setOpenProduct} animCard={animCard} animCardPrev={animCardPrev} animFading={animsFading} animCycle={animCycle} offersPrev={offersPrev} offersFading={offersFading} unread={unread} onBell={openNotifs} />}
      {!openProduct && tab === 'cats' && <Categories key={initialCat} products={products} initialCat={initialCat} onOrder={orderIfAvailable} onOpen={setOpenProduct} />}
      {!openProduct && tab === 'services' && <Services visitorId={visitorId} name={name} settings={settings} goTab={goTab} savedPhone={phone} />}
      {!openProduct && tab === 'fix' && <Fix settings={settings} visitorId={visitorId} name={name} savedPhone={phone} />}
      {!openProduct && tab === 'acc' && <Accessory visitorId={visitorId} name={name} savedPhone={phone} onBack={() => goTab('services')} />}
      {!openProduct && tab === 'requests' && <Requests visitorId={visitorId} name={name} settings={settings} />}
      {!openProduct && tab === 'contact' && <Contact visitorId={visitorId} name={name} settings={settings} />}
      </main>

      {orderProduct && (
        <OrderModal product={orderProduct} visitorId={visitorId} name={name} savedPhone={phone} onClose={() => setOrderProduct(null)} onDone={onOrderDone} />
      )}

      <PushNudge open={nudge} visitorId={visitorId} name={name} onClose={() => setNudge(false)} />

      <Notifications
        open={notifOpen}
        items={notifs}
        visitorId={visitorId}
        name={name}
        onClose={() => setNotifOpen(false)}
        onOpenDest={(d) => { setNotifOpen(false); openDestRef.current(d); }}
      />

      <BottomNav active={tab} onChange={(t) => goTab(t)} />
      <UpdateGate />
    </div>
  );
}
