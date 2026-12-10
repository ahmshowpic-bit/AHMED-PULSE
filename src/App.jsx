import React, { useEffect, useMemo, useState } from 'react';
import { useVisitor, useNodeReady, useSyncedNode } from './hooks';
import { DEFAULT_SETTINGS } from './defaults';
import BottomNav from './components/BottomNav';
import PullToRefresh from './pullToRefresh';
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
import { pickForHour, normalizeSlots } from './anim-renderer';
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
  const [refreshNonce, setRefreshNonce] = useState(0);
  const scrollerRef = React.useRef(null);
  const doRefresh = React.useCallback(() => new Promise((res) => { setRefreshNonce((n) => n + 1); setTimeout(res, 700); }), []);
  const { items: notifs, unread, markRead } = useNotifications();
  // فتح قايمة الإشعارات = مقروءة على طول، والعداد يختفي ويفضل مخفي بعد قفل التطبيق
  const openNotifs = () => { setNotifOpen(true); markRead(); };

  const [settingsRaw, settingsReady] = useNodeReady('settings', null);
  const versions = (settingsRaw && settingsRaw.versions) || {};
  const [pLimit, setPLimit] = useState(12);
  const productsRaw = useSyncedNode('products', versions.products ?? null, null, refreshNonce, pLimit);
  const productsHasMore = productsRaw ? Object.keys(productsRaw).length >= pLimit : false;
  const loadMoreProducts = React.useCallback(() => setPLimit((n) => n + 12), []);
  const offersRaw = useSyncedNode('offers', versions.offers ?? null, null, refreshNonce);

  // الحركات: اللي حالتها live بس. واحدة كارت في أول الرئيسية، وواحدة (اختياري) خلفية الشاشة كلها.
  const { list: liveAnims, prev: animsPrev, fading: animsFading, onCycle: animCycle } = useLiveAnimations();
  // شخصية البانر بتحيا اليوم: الترحيب مرة واحدة كل فتحة تطبيق، وبعده لوب الوقت الحالي — كله من ساعة الجهاز
  const [hourNow, setHourNow] = useState(() => new Date().getHours());
  useEffect(() => {
    const tick = () => setHourNow(new Date().getHours());
    const t = setInterval(tick, 30000); // لو الساعة عدّت حدود الوقت والتطبيق مفتوح، الحركة بتتغير لوحدها
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, []);
  // جدول أوقات اليوم: من إعدادات المتجر (settings/animeSlots)، ولو مش موجود أو بايظ بيرجع للجدول المدمج
  const slots = useMemo(() => normalizeSlots(settingsRaw && settingsRaw.animeSlots).slots, [settingsRaw]);
  const greetingAnim = useMemo(() => pickForHour(liveAnims, 'greeting', hourNow, slots), [liveAnims, hourNow, slots]);
  const idleAnim = useMemo(() => pickForHour(liveAnims, 'idle', hourNow, slots), [liveAnims, hourNow, slots]);
  const [greeted, setGreeted] = useState(() => { try { return sessionStorage.getItem('anim:greeted') === '1'; } catch (e) { return false; } });
  const greetingOn = !!greetingAnim && !greeted;
  const animCardRaw = greetingOn ? greetingAnim : (idleAnim || greetingAnim);
  // الترحيب بيتشغّل مرة واحدة: بنقفل التكرار عليه في التطبيق حتى لو الملف متكرر
  const animCard = useMemo(() => (animCardRaw && animCardRaw.role === 'greeting' ? { ...animCardRaw, lottie: { ...(animCardRaw.lottie || {}), loop: false } } : animCardRaw), [animCardRaw]);
  const animCardPrev = useMemo(() => (greetingOn ? pickForHour(animsPrev, 'greeting', hourNow, slots) : (pickForHour(animsPrev, 'idle', hourNow, slots) || pickForHour(animsPrev, 'greeting', hourNow, slots))), [animsPrev, greetingOn, hourNow, slots]);
  // آخر لفة للترحيب = خلص: نقفل الفتحة دي ونكمّل على الـidle
  const onAnimCycle = () => {
    if (greetingOn) {
      setGreeted(true);
      try { sessionStorage.setItem('anim:greeted', '1'); } catch (e) { /* الويب فيو قافل التخزين */ }
      return;
    }
    animCycle();
  };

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
  const { list: offers, pending: offersPending, placeholder: offersPlaceholder } = useLiveOffers(offersRaw);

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
    <div className={`app shell${typing ? ' typing' : ''}`}>
      {orderSent && (
        <div className="apptoast" role="status" aria-live="polite">
          <span className="atic"><Icon name="check" size={14} /></span>
          طلبك وصل للمحل
        </div>
      )}

      <main className="scroll" id="scroller" ref={scrollerRef}>
      <PullToRefresh scrollRef={scrollerRef} onRefresh={doRefresh}>
      {openProduct && <ProductDetails p={openProduct} settings={settings} onBack={() => setOpenProduct(null)} onOrder={orderIfAvailable} />}
      {!openProduct && tab === 'home' && <Home settings={settings} products={products} offers={offers} name={name} visitorId={visitorId} goTab={goTab} openDest={openDest} onOrder={orderIfAvailable} onOpen={setOpenProduct} animCard={animCard} animCardPrev={animCardPrev} animFading={animsFading} animCycle={onAnimCycle} offersPending={offersPending} offersPlaceholder={offersPlaceholder} unread={unread} onBell={openNotifs} />}
      {!openProduct && tab === 'cats' && <Categories key={initialCat} products={products} initialCat={initialCat} onOrder={orderIfAvailable} onOpen={setOpenProduct} hasMore={productsHasMore} onLoadMore={loadMoreProducts} />}
      {!openProduct && tab === 'services' && <Services visitorId={visitorId} name={name} settings={settings} goTab={goTab} savedPhone={phone} />}
      {!openProduct && tab === 'fix' && <Fix settings={settings} visitorId={visitorId} name={name} savedPhone={phone} />}
      {!openProduct && tab === 'acc' && <Accessory visitorId={visitorId} name={name} savedPhone={phone} onBack={() => goTab('services')} />}
      {!openProduct && tab === 'requests' && <Requests visitorId={visitorId} name={name} settings={settings} />}
      {!openProduct && tab === 'contact' && <Contact visitorId={visitorId} name={name} settings={settings} />}
      </PullToRefresh>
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
