import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_PERMISSIONS, productForSales, deviceForSales, memberPermissions,
  normalizeJoinCode, isValidJoinCode, canSell, canPurchase,
} from './trader-core.js';
import { demoShop, demoPermissions, demoMembers, demoProducts, demoDevices, demoPurchases, demoSales } from './demo-data.js';
import { BarcodeScanner, findDuplicateSerial, modelFromTac } from './barcode-scanner.jsx';
import { isNativeApp, scanSerialNative } from './native-scanner.js';
import {
  TRADER_LIVE, traderApi, signInEmployeeWithGoogle, signOutEmployee,
  auth, onAuthStateChanged, subscribeEmployee, readUserLink, watchMember,
} from './trader-live.js';
import { enableTraderPush } from '../push.js';
import './trader.css';

// «سعّرها | المتخصص» — واجهة الموظف/البياع داخل تطبيق المتخصص نفسه.
// دخول Google + كود محل، عضوية معلّقة لحد تفعيل التاجر، أجهزة/أسعار
// حسب الصلاحيات (المخفي والتكلفة ما بيوصلوا للجهاز من السيرفر أصلًا)،
// بيع جهاز بعينه، شراء جهاز واحد بصلاحية الشراء واعتماد التاجر، أدائي.
// نص وتفاصيل فقط، من غير صور. الوضع التجريبي افتراضي ومعلّم بوضوح لحد
// ما قواعد التجار تتنشر (VITE_TRADER_LIVE=1).

const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
const ERR_AR = [
  ['invalid join code', 'كود المحل مش مظبوط، راجعه مع التاجر.'],
  ['join code not found', 'الكود ده مش موجود، راجعه مع التاجر.'],
  ['owner cannot join', 'حساب التاجر نفسه ما ينفعش ينضم كموظف.'],
  ['sales permission', 'مفيش صلاحية بيع مفعّلة لحسابك.'],
  ['purchasing permission', 'مفيش صلاحية شراء مفعّلة لحسابك.'],
  ['enterCost permission', 'التاجر ما سمحش بإدخال سعر الشراء.'],
  ['already exists', 'السيريال ده مسجل قبل كده في المحل.'],
  ['device not available', 'الجهاز ده ما بقاش متاح للبيع.'],
  ['device not found', 'الجهاز ده مش موجود في المخزون.'],
  ['popup-closed', 'اتقفلت شاشة دخول Google قبل ما تكمل.'],
  ['network', 'مفيش اتصال بالإنترنت دلوقتي. جرّب تاني لما النت يرجع.'],
];
const errAr = (e) => {
  const m = String((e && e.message) || e || '');
  for (const [k, v] of ERR_AR) if (m.includes(k)) return v;
  return 'حصلت مشكلة، جرّب تاني. لو اتكررت بلّغ التاجر.';
};

export default function EmployeeApp() {
  const [phase, setPhase] = useState(TRADER_LIVE ? 'loading' : 'auth');
  const [tab, setTab] = useState('devices');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState(null);       // Google user (live)
  const [shopId, setShopId] = useState(null);
  const [profile, setProfile] = useState(null);
  const [permissions, setPermissions] = useState(DEFAULT_PERMISSIONS);
  const [member, setMember] = useState(null);
  const [products, setProducts] = useState({});
  const [devices, setDevices] = useState({});
  const [mySales, setMySales] = useState({});
  const [myPurchases, setMyPurchases] = useState({});
  const [myPurchaseCosts, setMyPurchaseCosts] = useState({});
  const [search, setSearch] = useState('');
  const [confirmSell, setConfirmSell] = useState(null);
  // progressive disclosure: unused controls stay collapsed until needed
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [condFilter, setCondFilter] = useState('all');
  const [openDevice, setOpenDevice] = useState(null);
  const [showPriceList, setShowPriceList] = useState(false);
  const [openPerf, setOpenPerf] = useState(null);
  const [showPerms, setShowPerms] = useState(false);
  // demo-only local state
  const [demoUid, setDemoUid] = useState('emp2');
  const [demoState, setDemoState] = useState(null);
  const unsubRef = useRef(null);

  const say = (msg) => { setNotice(msg); setTimeout(() => setNotice(''), 4000); };
  useEffect(() => { if (window.__appPainted) window.__appPainted(); }, []);

  const startDemo = () => {
    setDemoState({
      products: structuredClone(demoProducts), devices: structuredClone(demoDevices),
      purchases: structuredClone(demoPurchases), sales: structuredClone(demoSales),
    });
    setProfile(demoShop); setPermissions(demoPermissions);
  };

  // ---- live session: Google identity -> membership (restored after reinstall)
  useEffect(() => {
    if (!TRADER_LIVE) return undefined;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (unsubRef.current) { unsubRef.current(); unsubRef.current = null; }
      if (!u || u.isAnonymous) { setUser(null); setPhase('auth'); return; }
      setUser(u);
      try {
        const link = await readUserLink(u.uid);
        if (!link?.shopId) { setPhase('join'); return; }
        setShopId(link.shopId);
        unsubRef.current = watchMember(link.shopId, u.uid, (m) => {
          setMember(m);
          if (!m) setPhase('join');
          else setPhase(m.active === true ? 'app' : 'pending');
        });
      } catch (e) { setError(errAr(e)); setPhase('auth'); }
    });
    return () => { unsub(); if (unsubRef.current) unsubRef.current(); };
  }, []);

  // ---- live data subscriptions once active (never private/hidden nodes)
  useEffect(() => {
    if (!TRADER_LIVE || phase !== 'app' || !shopId || !user) return undefined;
    const setters = {
      profile: setProfile, permissions: (v) => setPermissions(v || DEFAULT_PERMISSIONS),
      member: setMember, products: (v) => setProducts(v || {}),
      devices: (v) => setDevices(v || {}), mySales: (v) => setMySales(v || {}),
      myPurchases: (v) => setMyPurchases(v || {}),
      myPurchaseCosts: (v) => setMyPurchaseCosts(v || {}),
    };
    const norm = (obj) => Object.fromEntries(Object.entries(obj || {})
      .map(([id, v]) => [id, { id, ...v }]));
    return subscribeEmployee(shopId, user.uid, member, (key, val) => {
      if (['products', 'devices', 'mySales', 'myPurchases'].includes(key)) setters[key](norm(val));
      else setters[key](val);
    });
    // member.viewCost decides the costs subscription; re-subscribe if granted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, shopId, user, member?.permissions?.viewCost]);

  // ---- demo data projection
  useEffect(() => {
    if (TRADER_LIVE || !demoState) return;
    setMember(demoMembers[demoUid]);
    setProducts(demoState.products); setDevices(demoState.devices);
    setMySales(Object.fromEntries(Object.entries(demoState.sales)
      .filter(([, s]) => s.sellerUid === demoUid)));
    setMyPurchases(Object.fromEntries(Object.entries(demoState.purchases)
      .filter(([, p]) => p.buyerUid === demoUid)));
    setMyPurchaseCosts({});
    if (phase === 'app' || phase === 'pending') {
      setPhase(demoMembers[demoUid].active ? 'app' : 'pending');
    }
  }, [demoState, demoUid]); // eslint-disable-line react-hooks/exhaustive-deps

  const myPerms = memberPermissions(member);
  const meUid = TRADER_LIVE ? user?.uid : demoUid;

  const doGoogle = async () => {
    setError(''); setBusy(true);
    try {
      if (TRADER_LIVE) await signInEmployeeWithGoogle(); // phase via auth listener
      else { startDemo(); setPhase('join'); }
    } catch (e) { setError(errAr(e)); } finally { setBusy(false); }
  };

  const doJoin = async (code) => {
    setError(''); setBusy(true);
    try {
      if (TRADER_LIVE) {
        const r = await traderApi.joinShopAsSales(user, code);
        setShopId(r.shopId); setMember(r.member);
        setPhase(r.member.active === true ? 'app' : 'pending');
        if (r.member.active !== true) say('وصل طلب انضمامك للتاجر، بانتظار التفعيل.');
      } else {
        if (normalizeJoinCode(code) !== demoShop.joinCode) throw new Error('join code not found');
        setPhase(demoMembers[demoUid].active ? 'app' : 'pending');
      }
    } catch (e) { setError(errAr(e)); } finally { setBusy(false); }
  };

  const doSignOut = async () => {
    if (TRADER_LIVE) { await signOutEmployee().catch(() => {}); }
    setPhase('auth'); setTab('devices'); setMember(null); setShopId(null);
  };

  const sellDevice = async (device) => {
    setConfirmSell(null); setBusy(true); setError('');
    const price = products[device.productId]?.price ?? 0;
    try {
      if (TRADER_LIVE) {
        await traderApi.recordSale(shopId, meUid, { deviceId: device.id, priceAtSale: price });
      } else {
        if (!canSell(member)) throw new Error('sales permission required');
        if (device.status !== 'available') throw new Error('device not available');
        const id = 's' + Date.now();
        setDemoState((st) => ({
          ...st,
          devices: { ...st.devices, [device.id]: { ...device, status: 'sold', soldBy: meUid } },
          sales: { ...st.sales, [id]: { id, deviceId: device.id, model: device.model, priceAtSale: price, sellerUid: meUid } },
        }));
      }
      say('اتسجل البيع، نقص من المخزون واتحسب في أدائك.');
    } catch (e) { setError(errAr(e)); } finally { setBusy(false); }
  };

  const submitPurchase = async (form) => {
    setBusy(true); setError('');
    try {
      const { purchasePrice, ...purchase } = form;
      const cost = purchasePrice != null ? { purchasePrice } : null;
      if (TRADER_LIVE) {
        await traderApi.recordPurchase(shopId, meUid, purchase, cost);
      } else {
        if (!canPurchase(member)) throw new Error('purchasing permission required');
        if (findDuplicateSerial(devices, myPurchases, purchase.imei)) {
          throw new Error('device with this IMEI/serial already exists');
        }
        const id = 'buy' + Date.now(); const deviceId = 'd' + Date.now();
        setDemoState((st) => ({
          ...st,
          purchases: { ...st.purchases, [id]: { id, ...purchase, buyerUid: meUid, status: 'pending', deviceId, createdAt: Date.now() } },
          devices: { ...st.devices, [deviceId]: { id: deviceId, model: purchase.model, productId: purchase.productId, imei: purchase.imei, condition: purchase.condition, notes: purchase.notes, status: 'pending', addedBy: meUid } },
        }));
      }
      say('اتسجل شراء الجهاز، وهيدخل المخزون بعد اعتماد التاجر.');
      setTab('myperf');
    } catch (e) { setError(errAr(e)); throw e; } finally { setBusy(false); }
  };

  const perf = useMemo(() => {
    const sales = Object.values(mySales);
    const units = sales.length;
    const value = sales.reduce((a, s) => a + (s.priceAtSale || 0), 0);
    const target = member?.targetMonthly || 0;
    return { units, value, target, pct: target > 0 ? Math.round((units / target) * 100) : null };
  }, [mySales, member]);

  const q = search.trim();
  const productViews = Object.values(products)
    .map((p) => productForSales(p, permissions, devices)).filter(Boolean)
    .filter((v) => !q || v.name.includes(q));
  const deviceViews = Object.values(devices)
    .map((d) => ({ raw: d, view: deviceForSales(d, products[d.productId], permissions) }))
    .filter((x) => x.view)
    .filter(({ view }) => !q || view.model.includes(q)
      || (view.imei || '').includes(q) || (view.serial || '').includes(q))
    .filter(({ view }) => condFilter === 'all'
      || (condFilter === 'new' ? (view.condition || 'جديد') === 'جديد'
        : (view.condition || '').startsWith('مستعمل')));

  const demoBadge = null;
  const demoSwitcher = !TRADER_LIVE && phase !== 'auth' && phase !== 'join' && (
    <label className="demo-switch">الموظف
      <select value={demoUid} onChange={(e) => setDemoUid(e.target.value)}>
        {Object.entries(demoMembers).filter(([, m]) => m.role === 'sales')
          .map(([uid, m]) => <option key={uid} value={uid}>{m.name}{m.active ? '' : ' (معلّق)'}</option>)}
      </select>
    </label>
  );

  if (phase === 'loading') {
    return <div className="trader-root"><div className="wrap narrow auth-wrap">
      <header className="brand"><h1 dir="ltr">Trade<span className="boss-word"><svg className="boss-crown" viewBox="0 0 30 18" aria-hidden="true"><path d="M2 16 L4 5 L10 11 L15 2 L20 11 L26 5 L28 16 Z" fill="currentColor"/><circle cx="4" cy="4" r="2.4" fill="currentColor"/><circle cx="15" cy="2.4" r="2.4" fill="currentColor"/><circle cx="26" cy="4" r="2.4" fill="currentColor"/></svg>Boss</span></h1><p>بنجهّز حسابك…</p></header>{demoBadge}
    </div></div>;
  }

  if (phase === 'auth' || phase === 'join' || phase === 'pending') {
    return <div className="trader-root"><div className="wrap narrow auth-wrap">
      <header className="brand"><h1 dir="ltr">Trade<span className="boss-word"><svg className="boss-crown" viewBox="0 0 30 18" aria-hidden="true"><path d="M2 16 L4 5 L10 11 L15 2 L20 11 L26 5 L28 16 Z" fill="currentColor"/><circle cx="4" cy="4" r="2.4" fill="currentColor"/><circle cx="15" cy="2.4" r="2.4" fill="currentColor"/><circle cx="26" cy="4" r="2.4" fill="currentColor"/></svg>Boss</span></h1>
        <p>أسعار محلك عندك لحظيًا</p></header>
      {demoBadge}
      {phase === 'auth' && (
        <section className="card">
          <h2>تسجيل الدخول</h2>
          <p>سجّل بحساب Google وبياناتك محفوظة على حسابك.</p>
          <button className="primary big-add" disabled={busy} onClick={doGoogle}>
            {busy ? 'بنفتح Google…' : 'الدخول بحساب Google'}</button>
        </section>
      )}
      {phase === 'join' && <JoinCard busy={busy} onJoin={doJoin} demo={!TRADER_LIVE} />}
      {phase === 'pending' && (
        <section className="card">
          <h2>عضويتك بانتظار تفعيل التاجر</h2>
          <p>وصل طلبك{profile?.shopName ? ` لمحل «${profile.shopName}»` : ''}، وهيتفعّل من لوحة التاجر.</p>
          <button className="ghost" onClick={doSignOut}>خروج</button>
        </section>
      )}
      {error && <p className="wizard-error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}
    </div></div>;
  }

  const tabs = [['devices', 'الأجهزة والأسعار', '▦'],
    ...(myPerms.purchasing ? [['buy', 'تسجيل شراء', '+']] : []),
    ['myperf', 'أدائي', '◔'], ['settings', 'حسابي', '○']];

  return <div className="trader-root employee-shell"><div className="wrap app-wrap">
    <header className="top app-top">
      <div className="top-text"><h1>{profile?.shopName || 'TradeBoss'}</h1></div>
    </header>
    {demoBadge}
    {error && <p className="wizard-error">{error}</p>}
    {notice && <p className="notice">{notice}</p>}

    {tab === 'devices' && (
      <main className="page section-page">
        <div className="section-head">
          <div><h2>الأجهزة والأسعار</h2><p>{deviceViews.length} جهاز متاح للبيع</p></div>
          <div className="head-actions">
            <button type="button" className={'icon-btn' + (searchOpen || search ? ' on' : '')}
              aria-label="بحث" onClick={() => { setSearchOpen(!searchOpen); if (searchOpen) setSearch(''); }}>⌕</button>
            <button type="button" className={'icon-btn' + (filterOpen || condFilter !== 'all' ? ' on' : '')}
              aria-label="فلترة" onClick={() => setFilterOpen(!filterOpen)}>⧩</button>
          </div>
        </div>
        {(searchOpen || search) && (
          <div className="search-box reveal">
            <span aria-hidden="true">⌕</span>
            <input autoFocus className="search" value={search} placeholder="اسم الجهاز أو السيريال…"
              onChange={(e) => setSearch(e.target.value)} />
            {search && <button type="button" className="clear-search" onClick={() => setSearch('')}>مسح</button>}
          </div>
        )}
        {filterOpen && (
          <div className="filter-row reveal">
            {[['all','الكل'],['new','جديد'],['used','مستعمل']].map(([id,label]) => (
              <button type="button" key={id} className={'chip' + (condFilter === id ? ' on' : '')}
                onClick={() => setCondFilter(id)}>{label}</button>
            ))}
          </div>
        )}
        {deviceViews.length === 0 && <div className="empty-box">مفيش أجهزة مطابقة دلوقتي.</div>}
        <div className="device-list">
        {deviceViews.map(({ raw, view }) => {
          const open = openDevice === view.id;
          return (
          <article className={'device-card' + (open ? ' open' : '')} key={view.id}>
            <button type="button" className="device-summary"
              onClick={() => { setOpenDevice(open ? null : view.id); setConfirmSell(null); }}
              aria-expanded={open}>
              <span className="device-summary-text">
                <b>{view.model}</b>
                {view.specs && <small>{view.specs}</small>}
              </span>
              <span className="device-summary-side">
                {view.price != null ? <b className="summary-price">{fmt(view.price)} <span>جنيه</span></b>
                  : <b className="summary-price">اسأل التاجر</b>}
                <span className="chev" aria-hidden="true">{open ? '⌃' : '⌄'}</span>
              </span>
            </button>
            {open && (
              <div className="device-detail reveal">
                <div className="meta-line">
                  <span className="pill">{view.condition || 'متاح'}</span>
                  {(view.imei || view.serial) && <span className="serial" dir="ltr">{view.imei || view.serial}</span>}
                </div>
                {view.notes && <p className="device-notes">{view.notes}</p>}
                <div className="device-foot">
                  {view.price != null
                    ? <div className="price-block"><small>سعر البيع</small><b>{fmt(view.price)} <span>جنيه</span></b></div>
                    : <div className="price-block"><small>السعر</small><b>اسأل التاجر</b></div>}
                  {confirmSell === view.id ? (
                    <div className="confirm-row">
                      <button className="primary sell-btn" disabled={busy} onClick={() => sellDevice(raw)}>تأكيد البيع</button>
                      <button className="cancel-btn" disabled={busy} onClick={() => setConfirmSell(null)}>إلغاء</button>
                    </div>
                  ) : myPerms.sales && member?.active
                    ? <button className="primary sell-btn" disabled={busy}
                        onClick={() => setConfirmSell(view.id)}>تسجيل بيع</button>
                    : <span className="no-perm">مفيش صلاحية بيع</span>}
                </div>
              </div>
            )}
          </article>
          );
        })}
        </div>
        {productViews.length > 0 && (
          <div className="accordion">
            <button type="button" className="accordion-head" aria-expanded={showPriceList}
              onClick={() => setShowPriceList(!showPriceList)}>
              <span>قائمة الأسعار</span><span className="chev">{showPriceList ? '⌃' : '⌄'}</span>
            </button>
            {showPriceList && (
              <div className="price-list reveal">
              {productViews.map((view) => (
                <div className="price-row" key={view.id}>
                  <div><b>{view.name}</b>{view.specs && <small>{view.specs}</small>}</div>
                  <div className="price-row-side">
                    {view.inStock != null && <span className={view.inStock ? 'stock ok' : 'stock out'}>
                      {view.inStock ? 'متوفر' : 'خلص'}{view.stockCount != null ? ` · ${view.stockCount}` : ''}</span>}
                    {view.price != null && <b>{fmt(view.price)} ج</b>}
                  </div>
                </div>
              ))}
              </div>
            )}
          </div>
        )}
      </main>
    )}

    {tab === 'buy' && myPerms.purchasing && (
      <main className="page">
        <BuyTab products={products} devices={devices} purchases={myPurchases}
          canEnterCost={myPerms.enterCost} onSubmit={submitPurchase} />
      </main>
    )}

    {tab === 'myperf' && (
      <main className="page">
        <div className="section-head"><div><h2>أدائي</h2><p>مبيعاتك وتارجيتك في مكان واحد</p></div></div>
        <div className="stats-grid">
          <div className="stat"><small>أجهزة بعتها</small><b>{perf.units}</b></div>
          <div className="stat"><small>قيمة مبيعاتي</small><b>{fmt(perf.value)} ج</b></div>
          <div className="stat"><small>التارجت الشهري</small><b>{perf.target || '—'}</b></div>
          <div className="stat"><small>نسبة التحقيق</small><b>{perf.pct != null ? perf.pct + '%' : '—'}</b></div>
        </div>
        {perf.pct != null && <div className="target-bar"><i style={{ width: Math.min(100, perf.pct) + '%' }} /></div>}
        <div className="accordion">
          <button type="button" className="accordion-head" aria-expanded={openPerf === 'sales'}
            onClick={() => setOpenPerf(openPerf === 'sales' ? null : 'sales')}>
            <span>مبيعاتي ({Object.values(mySales).length})</span>
            <span className="chev">{openPerf === 'sales' ? '⌃' : '⌄'}</span>
          </button>
        {openPerf === 'sales' && <>
        {Object.values(mySales).length === 0 && <div className="empty-box">لسه ما سجلتش مبيعات.</div>}
        <div className="price-list reveal">
        {Object.values(mySales).map((s) => (
          <div className="price-row" key={s.id}><div><b>{s.model}</b></div>
            <b className="orange">{fmt(s.priceAtSale)} ج</b></div>
        ))}
        </div></>}
        </div>
        <div className="accordion">
          <button type="button" className="accordion-head" aria-expanded={openPerf === 'purchases'}
            onClick={() => setOpenPerf(openPerf === 'purchases' ? null : 'purchases')}>
            <span>مشترياتي ({Object.values(myPurchases).length})</span>
            <span className="chev">{openPerf === 'purchases' ? '⌃' : '⌄'}</span>
          </button>
        {openPerf === 'purchases' && <>
        {Object.values(myPurchases).length === 0 && <div className="empty-box">لسه ما سجلتش مشتريات.</div>}
        <div className="device-list reveal">
        {Object.values(myPurchases).map((p) => (
          <article className="device-card compact" key={p.id}>
            <div className="device-main"><h3>{p.model}</h3>
              <div className="meta-line"><span className="pill">{p.condition || '—'}</span>
              {(p.imei || p.serial) && <span className="serial" dir="ltr">{p.imei || p.serial}</span>}</div>
              {p.supplierNote && <p className="device-notes">{p.supplierNote}</p>}
            </div>
            <div className="device-foot">
              <span className="status">{p.status === 'pending' ? 'بانتظار اعتماد التاجر'
                : p.status === 'approved' ? 'اتعتمد ودخل المخزون' : 'اترفض'}</span>
              {myPerms.viewCost && myPurchaseCosts[p.id]?.purchasePrice != null &&
                <b className="orange">{fmt(myPurchaseCosts[p.id].purchasePrice)} ج</b>}
            </div>
          </article>
        ))}
        </div></>}
        </div>
      </main>
    )}

    {tab === 'settings' && (
      <main className="page">
        <div className="section-head"><div><h2>حسابي</h2><p>بياناتك وصلاحياتك</p></div></div>
        <div className="hero-card identity-hero">
          <div className="avatar" aria-hidden="true">{(member?.name || 'م').trim().charAt(0)}</div>
          <b>{member?.name || user?.displayName || '—'}</b>
          <small>{profile?.shopName || ''}</small>
        </div>
        <section className="info-card">
          <div className="info-row"><small>الاسم</small><b>{member?.name || user?.displayName || '—'}</b></div>
          {user?.email && <div className="info-row"><small>الحساب</small><b dir="ltr">{user.email}</b></div>}
          <div className="info-row"><small>المحل</small><b>{profile?.shopName || '—'}</b></div>
          <button type="button" className="accordion-head inline" aria-expanded={showPerms}
            onClick={() => setShowPerms(!showPerms)}>
            <span>صلاحياتك</span><span className="chev">{showPerms ? '⌃' : '⌄'}</span>
          </button>
          {showPerms && <div className="perm-list reveal">
            {[['البيع', myPerms.sales], ['الشراء', myPerms.purchasing],
              ['إدخال سعر الشراء', myPerms.enterCost], ['رؤية سعر الشراء', myPerms.viewCost]]
              .map(([label, on]) => (
                <div className="info-row" key={label}><small>{label}</small>
                  <b className={on ? 'perm-on' : 'perm-off'}>{on ? 'مفعّلة' : 'مقفولة'}</b></div>
              ))}
          </div>}
          <div className="info-row"><small>نسخة التطبيق</small><b dir="ltr">3.6</b></div>
          
          {demoSwitcher}
          {TRADER_LIVE && <button className="primary full-btn" onClick={async () => {
            const r = await enableTraderPush(shopId, meUid, member?.name || '');
            say(r === 'on' ? 'اتفعّلت إشعارات المحل على جهازك.'
              : 'ما اتفعّلتش الإشعارات، راجع إذن الإشعارات في الجهاز.');
          }}>تفعيل إشعارات المحل</button>}
          <button className="ghost full-btn" onClick={doSignOut}>تسجيل الخروج</button>
        </section>
      </main>
    )}

    <nav className="bottom-nav" aria-label="التنقل الرئيسي">
      {tabs.map(([id, label, icon]) => (
        <button key={id} className={tab === id ? 'nav-btn active' : 'nav-btn'}
          onClick={() => { setTab(id); window.scrollTo({ top: 0 }); }}>
          <span className="nav-icon" aria-hidden="true">{icon}</span>
          <span>{label}</span>
        </button>
      ))}
    </nav>
  </div></div>;
}

function JoinCard({ busy, onJoin, demo }) {
  const [code, setCode] = useState(demo ? demoShop.joinCode : '');
  return (
    <section className="card">
      <h2>انضمام لمحل</h2>
      <p>اكتب كود المحل اللي التاجر اداهولك.</p>
      <label>كود المحل
        <input dir="ltr" value={code} placeholder="XXXXXX" maxLength={6}
          onChange={(e) => setCode(normalizeJoinCode(e.target.value))} /></label>
      {code.length > 0 && !isValidJoinCode(code) && (
        <p className="wizard-error">الكود 6 حروف وأرقام، من غير حرف O ولا رقم صفر ولا واحد، عشان ما يتلخبطوش. راجعه مع التاجر.</p>
      )}
      <button className="primary big-add" disabled={busy || !isValidJoinCode(code)}
        onClick={() => onJoin(code)}>{busy ? 'بنبعت الطلب…' : 'طلب الانضمام'}</button>
    </section>
  );
}

// ---- معالج شراء/إضافة جهاز: شاشة واحدة، سؤال واحد في كل خطوة، «1 من 6» ----

function WizardShell({ title, stepNames, step, onBack, onCancel, onNext, nextLabel, canNext, error, children }) {
  const bodyRef = useRef(null);
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = 0; }, [step]);
  return (
    <div className="wizard-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <form className="wizard" onSubmit={(e) => { e.preventDefault(); if (canNext) onNext(); }}>
        <header className="wizard-head">
          <div className="wizard-title-row">
            <button type="button" className="wizard-x" onClick={onCancel} aria-label="إلغاء وإغلاق">✕</button>
            <h2>{title}</h2>
            <span className="wizard-count">{step + 1} من {stepNames.length}</span>
          </div>
          <p className="wizard-step-name">{stepNames[step]}</p>
          <div className="wizard-segments" aria-hidden="true">
            {stepNames.map((_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}
          </div>
        </header>
        <main className="wizard-body" ref={bodyRef}>
          {children}
          {error && <p className="wizard-error">{error}</p>}
        </main>
        <footer className="wizard-foot">
          <button type="submit" className="primary" disabled={!canNext}>
            {nextLabel || 'التالي'} <span aria-hidden="true">‹</span>
          </button>
          {step > 0
            ? <button type="button" onClick={onBack}>رجوع</button>
            : <button type="button" onClick={onCancel}>إلغاء</button>}
        </footer>
      </form>
    </div>
  );
}

function PasteButton({ onPaste, setError }) {
  return (
    <button type="button" className="paste-btn" onClick={async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text) { onPaste(text.trim()); setError(''); }
        else setError('الحافظة فاضية، انسخ الأول وبعدين الصق');
      } catch { setError('المتصفح منع اللصق، الصق يدويًا'); }
    }}>⧉ لصق</button>
  );
}

function Chips({ options, selected, onPick, big }) {
  return (
    <div className={'chips' + (big ? ' big' : '')}>
      {options.map((o) => (
        <button type="button" key={o}
          className={'chip' + (selected.includes(o) ? ' on' : '')}
          onClick={() => onPick(o)}>{o}</button>
      ))}
    </div>
  );
}

function StepQuestion({ heading, helper, children }) {
  return (
    <div className="step-q">
      <h3>{heading}</h3>
      {helper && <p>{helper}</p>}
      {children}
    </div>
  );
}

const CONDITION_CHIPS = ['جديد', 'مستعمل - حالة ممتازة', 'مستعمل - حالة جيدة', 'مستعمل - فيه ملحوظات'];
const STORAGE_CHIPS = ['64GB', '128GB', '256GB', '512GB'];
const RAM_CHIPS = ['4GB RAM', '6GB RAM', '8GB RAM', '12GB RAM'];
const COLOR_CHIPS = ['أسود', 'أبيض', 'أزرق', 'فضي', 'ذهبي'];

function SerialStep({ imei, devices, purchases, onImei, setError, onScanned }) {
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState('');
  const dup = findDuplicateSerial(devices, purchases, imei);
  const handleScan = ({ value, kind }) => {
    setScanning(false);
    onImei(value);
    const existing = findDuplicateSerial(devices, purchases, value);
    if (existing) {
      setScanMsg('');
      setError(`تنبيه: السيريال ده مسجل قبل كده في المحل (${existing.model || 'جهاز موجود'}) — ما ينفعش يتسجل مرتين.`);
      return;
    }
    setScanMsg(kind === 'imei' ? `اتقرأ IMEI: ${value}` : `اتقرأ السيريال: ${value}`);
    setTimeout(() => { setScanMsg(''); onScanned(value); }, 700);
  };
  return (
    <StepQuestion heading="سيريال الجهاز"
      helper="امسح باركود السيريال اللي على العلبة، وباقي البيانات هتكمل خطوة خطوة.">
      <button type="button" className="primary scan-big" onClick={async () => {
        setError('');
        if (isNativeApp()) {
          const result = await scanSerialNative();
          if (result && result.value) { handleScan(result); return; }
          if (result && result.error) { setError(result.error); return; }
          return;
        }
        setScanning(true);
      }}>📷 مسح الباركود بالكاميرا</button>
      <p className="scan-or">أو اكتبه / الصقه</p>
      <div className="big-input-row">
        <input className="big-input" dir="ltr" value={imei} placeholder="IMEI / Serial"
          onChange={(e) => { setScanMsg(''); onImei(e.target.value); }} />
        <PasteButton setError={setError} onPaste={onImei} />
      </div>
      {scanMsg && <p className="notice" dir="auto">{scanMsg} ✓</p>}
      {dup && (
        <p className="wizard-error">
          تنبيه: السيريال ده مسجل قبل كده في المحل ({dup.model || 'جهاز موجود'}) — ما ينفعش يتسجل مرتين.
        </p>
      )}
      {scanning && <BarcodeScanner onResult={handleScan} onClose={() => setScanning(false)} />}
    </StepQuestion>
  );
}

function BuyTab({ products, devices, purchases, canEnterCost, onSubmit }) {
  const [wizard, setWizard] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
  const recent = Object.values(purchases);
  return (
    <section className="section-page">
      <div className="section-head"><div><h2>تسجيل شراء</h2>
        <p>جهاز واحد في كل مرة، بسعره المستقل</p></div></div>
      <div className="hero-card">
        <button className="primary big-add hero-btn" onClick={() => setWizard(true)}>+ تسجيل شراء جهاز</button>
        <button type="button" className="text-btn" aria-expanded={showHow}
          onClick={() => setShowHow(!showHow)}>إزاي بيشتغل؟ {showHow ? '⌃' : '⌄'}</button>
        {showHow && <p className="hero-note reveal">خطوات سريعة في شاشة واحدة، سؤال واحد في كل خطوة.
          الجهاز يدخل المخزون بعد اعتماد التاجر بس.</p>}
      </div>
      {recent.length > 0 && (
        <div className="accordion">
          <button type="button" className="accordion-head" aria-expanded={showRecent}
            onClick={() => setShowRecent(!showRecent)}>
            <span>مشترياتي الأخيرة ({recent.length})</span><span className="chev">{showRecent ? '⌃' : '⌄'}</span>
          </button>
          {showRecent && <div className="price-list reveal">{recent.map((x) => (
            <div className="price-row" key={x.id}><div><b>{x.model}</b></div>
              <span className="status">{x.status === 'pending' ? 'بانتظار الاعتماد'
                : x.status === 'approved' ? 'اتعتمد' : 'اترفض'}</span></div>
          ))}</div>}
        </div>
      )}
      {wizard && (
        <BuyWizard products={products} devices={devices} purchases={purchases}
          canEnterCost={canEnterCost} onClose={() => setWizard(false)}
          onSave={async (form) => { await onSubmit(form); setWizard(false); }} />
      )}
    </section>
  );
}

function BuyWizard({ products, devices, purchases, canEnterCost, onClose, onSave }) {
  // كل حاجة خطوة لوحدها سريعة: سيريال، موديل، مساحة، رام، لون، حالة،
  // مورد، سعر شراء (لو مسموح)، مراجعة. الاختيار بيكمل لوحده.
  const stepNames = ['السيريال', 'الموديل', 'المساحة', 'الرام', 'اللون', 'الحالة',
    'المورد', ...(canEnterCost ? ['سعر الشراء'] : []), 'المراجعة'];
  const last = stepNames.length - 1;
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [tacNote, setTacNote] = useState('');
  const [d, setD] = useState({ model: '', productId: '', storage: '', ram: '', color: '',
    detailsExtra: '', condition: '', imei: '', supplierNote: '', purchasePrice: '', notes: '' });
  const timer = useRef(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const set = (part) => { setD((x) => ({ ...x, ...part })); setError(''); };
  const details = [d.storage, d.ram, d.color, d.detailsExtra.trim()].filter(Boolean).join(' / ');
  const visibleProducts = Object.values(products).filter((p) => p.visibleToSales !== false);
  const dupDevice = findDuplicateSerial(devices, purchases, d.imei);
  const canNext = !saving && (step === 0 ? !dupDevice : step === 1 ? !!d.model.trim() : true);
  const go = (n) => { setStep(Math.max(0, Math.min(last, n))); setError(''); };
  // اختيار من الشرائح = حفظ + تقدم تلقائي بعد لحظة يبان فيها الاختيار
  const pick = (part) => {
    set(part);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go(step + 1), 220);
  };
  const next = async () => {
    if (step === 0 && !d.model) {
      const hit = modelFromTac(devices, purchases, d.imei);
      if (hit) {
        set({ model: hit.model, productId: hit.productId || '' });
        setTacNote(`اتعرفنا على الموديل من جهاز مسجل قبل كده: ${hit.model} — عدّله لو مش هو.`);
      }
    }
    if (step < last) { go(step + 1); return; }
    setSaving(true);
    try {
      await onSave({ model: d.model.trim(), productId: d.productId || null,
        imei: d.imei.trim(), condition: d.condition || 'جديد',
        notes: [details, d.notes.trim()].filter(Boolean).join(' — '),
        supplierNote: d.supplierNote.trim(),
        ...(canEnterCost && d.purchasePrice ? { purchasePrice: Number(d.purchasePrice) } : {}) });
    } catch (e) { setError(errAr(e)); setSaving(false); }
  };
  const attrStep = (heading, options, value, key) => (
    <StepQuestion heading={heading} helper="اختر واحدة وهتكمل لوحدها، أو تخطى لو مش عارف.">
      <Chips big options={options} selected={value ? [value] : []}
        onPick={(o) => pick({ [key]: o })} />
      <button type="button" className="skip-btn" onClick={() => { set({ [key]: '' }); go(step + 1); }}>
        تخطي</button>
    </StepQuestion>
  );

  return (
    <WizardShell title="تسجيل شراء جهاز" stepNames={stepNames} step={step}
      onBack={() => go(step - 1)} onCancel={onClose} onNext={next}
      nextLabel={step === last ? (saving ? 'بنبعت…' : 'إرسال للاعتماد') : 'التالي'}
      canNext={canNext} error={error}>
      {step === 0 && (
        <SerialStep imei={d.imei} devices={devices} purchases={purchases}
          onImei={(v) => set({ imei: v })} setError={setError}
          onScanned={(value) => {
            const hit = modelFromTac(devices, purchases, value);
            if (hit && !d.model) {
              set({ model: hit.model, productId: hit.productId || '' });
              setTacNote(`اتعرفنا على الموديل من جهاز مسجل قبل كده: ${hit.model} — عدّله لو مش هو.`);
            }
            go(1);
          }} />
      )}
      {step === 1 && (
        <StepQuestion heading="موديل الجهاز"
          helper={tacNote || 'اختر من منتجات المحل فيتربط بيها، أو اكتب موديل جديد.'}>
          <input autoFocus className="big-input" value={d.model} placeholder="اسم الموديل"
            onChange={(e) => set({ model: e.target.value, productId: '' })} />
          <Chips big options={visibleProducts.map((p) => p.name)} selected={[d.model]}
            onPick={(n) => {
              const p = visibleProducts.find((x) => x.name === n);
              pick({ model: n, productId: p ? p.id : '' });
            }} />
        </StepQuestion>
      )}
      {step === 2 && attrStep('مساحة الجهاز', STORAGE_CHIPS, d.storage, 'storage')}
      {step === 3 && attrStep('رام الجهاز', RAM_CHIPS, d.ram, 'ram')}
      {step === 4 && attrStep('لون الجهاز', COLOR_CHIPS, d.color, 'color')}
      {step === 5 && attrStep('حالة الجهاز', CONDITION_CHIPS, d.condition, 'condition')}
      {step === 6 && (
        <StepQuestion heading="اشتريته من مين؟"
          helper="ملحوظة مورد اختيارية، بتساعد التاجر وقت الاعتماد.">
          <div className="big-input-row">
            <input autoFocus className="big-input" value={d.supplierNote}
              placeholder="اسم المورد أو ملحوظة (اختياري)"
              onChange={(e) => set({ supplierNote: e.target.value })} />
            <PasteButton setError={setError} onPaste={(t) => set({ supplierNote: t })} />
          </div>
          <button type="button" className="skip-btn" onClick={() => go(step + 1)}>تخطي</button>
        </StepQuestion>
      )}
      {canEnterCost && step === 7 && (
        <StepQuestion heading="سعر شراء الجهاز"
          helper="التاجر سامح لك تدخل التكلفة. السعر ده للمالك بس ومش بيظهر لباقي الفريق.">
          <div className="big-input-row">
            <input autoFocus className="big-input price-input" type="number" inputMode="numeric"
              dir="ltr" value={d.purchasePrice} placeholder="0"
              onChange={(e) => set({ purchasePrice: e.target.value })} />
            <span className="currency">جنيه</span>
          </div>
          <button type="button" className="skip-btn" onClick={() => go(step + 1)}>تخطي</button>
        </StepQuestion>
      )}
      {step === last && (
        <StepQuestion heading="راجع قبل الإرسال"
          helper="الجهاز هيدخل المخزون بعد اعتماد التاجر بس.">
          <dl className="review">
            <div><dt>IMEI / سيريال</dt><dd dir="ltr">{d.imei || '—'}</dd></div>
            <div><dt>الموديل</dt><dd>{d.model}</dd></div>
            <div><dt>المساحة</dt><dd>{d.storage || '—'}</dd></div>
            <div><dt>الرام</dt><dd>{d.ram || '—'}</dd></div>
            <div><dt>اللون</dt><dd>{d.color || '—'}</dd></div>
            <div><dt>الحالة</dt><dd>{d.condition || 'جديد'}</dd></div>
            <div><dt>المورد</dt><dd>{d.supplierNote || '—'}</dd></div>
            {canEnterCost && <div><dt>سعر الشراء (للمالك بس)</dt>
              <dd>{d.purchasePrice ? fmt(Number(d.purchasePrice)) + ' جنيه' : '—'}</dd></div>}
          </dl>
          <input className="big-input" value={d.detailsExtra}
            placeholder="تفاصيل زيادة (اختياري)"
            onChange={(e) => set({ detailsExtra: e.target.value })} />
          <input className="big-input" value={d.notes} placeholder="ملحوظة للتاجر (اختياري)"
            onChange={(e) => set({ notes: e.target.value })} />
        </StepQuestion>
      )}
    </WizardShell>
  );
}
