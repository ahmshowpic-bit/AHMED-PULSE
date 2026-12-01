import React, { useMemo, useState } from 'react';
import { useVisitor, useNode, useSyncedNode } from './hooks';
import { DEFAULT_SETTINGS } from './defaults';
import BottomNav from './components/BottomNav';
import NameGate from './components/NameGate';
import Home from './components/Home';
import Categories from './components/Categories';
import Services from './components/Services';
import Requests from './components/Requests';
import Contact from './components/Contact';
import OrderModal from './components/OrderModal';
import IosHint from './components/IosHint';
import { enablePush, pushState } from './push';

export default function App() {
  const { visitorId, name, saveName } = useVisitor();
  const [tab, setTab] = useState('home');
  const [initialCat, setInitialCat] = useState('الكل');
  const [orderProduct, setOrderProduct] = useState(null);
  const [orderSent, setOrderSent] = useState(false);

  const settingsRaw = useNode('settings', null);
  const versions = (settingsRaw && settingsRaw.versions) || {};
  const productsRaw = useSyncedNode('products', versions.products ?? null, null);
  const offersRaw = useSyncedNode('offers', versions.offers ?? null, null);
  const codesData = useSyncedNode('codes', versions.codes ?? null, null);

  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(settingsRaw || {}) }), [settingsRaw]);

  const products = useMemo(() => {
    if (!productsRaw) return [];
    return Object.entries(productsRaw)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [productsRaw]);

  const offers = useMemo(() => {
    if (!offersRaw) return [];
    return Object.entries(offersRaw)
      .map(([id, v]) => ({ id, ...v }))
      .filter((o) => o.active !== false)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [offersRaw]);

  const goTab = (t, cat) => {
    if (cat) setInitialCat(cat);
    setTab(t);
    window.scrollTo({ top: 0 });
  };

  const onOrderDone = () => {
    setOrderProduct(null);
    setOrderSent(true);
    setTimeout(() => setOrderSent(false), 4000);
    // بعد أول طلب بنجاح: لو لسه ماطلبناش إذن الإشعارات، نطلبه (أحسن لحظة يوافق فيها العميل)
    if (pushState() === '') enablePush(visitorId, name).catch(() => {});
  };

  if (!name) {
    return (
      <div className="app">
        <NameGate onSave={saveName} />
      </div>
    );
  }

  return (
    <div className="app">
      <IosHint />
      {orderSent && <div className="okmsg" style={{ position: 'fixed', top: 10, left: 0, right: 0, zIndex: 60 }}>طلبك وصل للمحل ✓</div>}

      {tab === 'home' && <Home settings={settings} products={products} offers={offers} name={name} visitorId={visitorId} goTab={goTab} onOrder={setOrderProduct} />}
      {tab === 'cats' && <Categories key={initialCat} products={products} initialCat={initialCat} onOrder={setOrderProduct} />}
      {tab === 'services' && <Services visitorId={visitorId} name={name} settings={settings} codesData={codesData} />}
      {tab === 'requests' && <Requests visitorId={visitorId} name={name} settings={settings} />}
      {tab === 'contact' && <Contact visitorId={visitorId} name={name} settings={settings} />}

      {orderProduct && (
        <OrderModal product={orderProduct} visitorId={visitorId} name={name} onClose={() => setOrderProduct(null)} onDone={onOrderDone} />
      )}

      <BottomNav active={tab} onChange={(t) => goTab(t)} />
    </div>
  );
}
