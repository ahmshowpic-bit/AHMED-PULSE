import React, { useMemo, useState } from 'react';
import { db, ref, push } from '../firebase';
import { NETWORKS, AMOUNTS, PAY_METHODS, TRANSFER_TEMPLATES, DEFAULT_CODES, telLink } from '../defaults';

function sendRequest(visitorId, name, type, details) {
  if (!visitorId) return Promise.reject(new Error('no visitor id'));
  return push(ref(db, `requests/${visitorId}`), {
    type, name, details, createdAt: Date.now(), status: 'new',
  });
}

/* ─── نموذج شحن رصيد ─── */
function TopUp({ visitorId, name, settings, onBack, onDone }) {
  const [network, setNetwork] = useState(NETWORKS[0]);
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState(50);
  const [other, setOther] = useState(false);
  const [custom, setCustom] = useState('');
  const [pay, setPay] = useState('wallet');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!/^01[0-9]{9}$/.test(phone.trim())) return setErr('اكتب رقم الموبايل اللي هيتشحن (11 رقم يبدأ بـ 01)');
    const finalAmount = other ? parseInt(custom, 10) : amount;
    if (!finalAmount || finalAmount < 1 || finalAmount > 5000) return setErr('اكتب مبلغ صحيح من 1 لحد 5000 جنيه');
    setErr(''); setBusy(true);
    try {
      const payTitle = PAY_METHODS.find((m) => m.id === pay)?.title || pay;
      await sendRequest(visitorId, name, 'شحن رصيد',
        `الشبكة: ${network}\nالرقم: ${phone.trim()}\nالمبلغ: ${finalAmount} ج.م\nطريقة الدفع: ${payTitle}`);
      onDone();
    } catch (e) { setErr('حصل خطأ في الإرسال. اتأكد من النت وحاول تاني.'); }
    setBusy(false);
  };

  return (
    <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>شحن رصيد</h3></div>
      <div className="form">
        <div>
          <div className="flabel">الشبكة</div>
          <div className="chips" style={{ padding: 0 }}>
            {NETWORKS.map((n) => <button key={n} className={`chip ${network === n ? 'on' : ''}`} onClick={() => setNetwork(n)}>{n}</button>)}
          </div>
        </div>
        <div>
          <div className="flabel">رقم الموبايل اللي هيتشحن</div>
          <input className="finput" inputMode="numeric" maxLength={11} placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))} />
        </div>
        <div>
          <div className="flabel">المبلغ</div>
          <div className="amts">
            {AMOUNTS.map((a) => <button key={a} className={`amt ${!other && amount === a ? 'on' : ''}`} onClick={() => { setOther(false); setAmount(a); }}>{a}</button>)}
            <button className={`amt ${other ? 'on' : ''}`} onClick={() => setOther(true)}>أخرى</button>
          </div>
          {other && (
            <input className="finput" style={{ marginTop: 10 }} inputMode="numeric" maxLength={4} placeholder="اكتب المبلغ بالجنيه" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ''))} />
          )}
        </div>
        <div>
          <div className="flabel">طريقة الدفع</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PAY_METHODS.map((m) => (
              <button key={m.id} className={`radio ${pay === m.id ? 'on' : ''}`} onClick={() => setPay(m.id)}>
                <span className="rdot" />
                <span><b>{m.title}</b><small>{m.desc}</small></span>
              </button>
            ))}
          </div>
        </div>
        {settings.walletNumber ? (
          <div className="note"><span className="nic">!</span>رقم محفظة المحل للتحويل: <span className="paynum">{settings.walletNumber}</span> — بعد التحويل ابعت الطلب وهيتنفذ فورًا.</div>
        ) : null}
        {err && <div className="errmsg">{err}</div>}
      </div>
      <button className="btn big" disabled={busy} onClick={submit}>{busy ? 'بيتم الإرسال…' : 'ابعت طلب الشحن'}</button>
    </>
  );
}

/* ─── نموذج تجديد باقة ─── */
function Renew({ visitorId, name, settings, onBack, onDone }) {
  const [network, setNetwork] = useState(NETWORKS[0]);
  const [phone, setPhone] = useState('');
  const [plan, setPlan] = useState('');
  const [pay, setPay] = useState('wallet');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!/^01[0-9]{9}$/.test(phone.trim())) return setErr('اكتب رقم الموبايل (11 رقم يبدأ بـ 01)');
    setErr(''); setBusy(true);
    try {
      const payTitle = PAY_METHODS.find((m) => m.id === pay)?.title || pay;
      await sendRequest(visitorId, name, 'تجديد باقة',
        `الشبكة: ${network}\nالرقم: ${phone.trim()}\nالباقة: ${plan.trim() || 'الباقة الشهرية الحالية'}\nطريقة الدفع: ${payTitle}`);
      onDone();
    } catch (e) { setErr('حصل خطأ في الإرسال. اتأكد من النت وحاول تاني.'); }
    setBusy(false);
  };

  return (
    <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>تجديد باقة</h3></div>
      <div className="form">
        <div>
          <div className="flabel">الشبكة</div>
          <div className="chips" style={{ padding: 0 }}>
            {NETWORKS.map((n) => <button key={n} className={`chip ${network === n ? 'on' : ''}`} onClick={() => setNetwork(n)}>{n}</button>)}
          </div>
        </div>
        <div>
          <div className="flabel">رقم الموبايل</div>
          <input className="finput" inputMode="numeric" maxLength={11} placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))} />
        </div>
        <div>
          <div className="flabel">الباقة <small>(اختياري — لو سيبته فاضي هنجدد باقتك الحالية)</small></div>
          <input className="finput" placeholder="مثال: باقة 20 جيجا الشهرية" value={plan} onChange={(e) => setPlan(e.target.value)} />
        </div>
        <div>
          <div className="flabel">طريقة الدفع</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PAY_METHODS.map((m) => (
              <button key={m.id} className={`radio ${pay === m.id ? 'on' : ''}`} onClick={() => setPay(m.id)}>
                <span className="rdot" />
                <span><b>{m.title}</b><small>{m.desc}</small></span>
              </button>
            ))}
          </div>
        </div>
        {err && <div className="errmsg">{err}</div>}
      </div>
      <button className="btn big" disabled={busy} onClick={submit}>{busy ? 'بيتم الإرسال…' : 'ابعت طلب التجديد'}</button>
    </>
  );
}

/* ─── الأكواد الجاهزة ─── */
function Codes({ codesData, settings, onBack }) {
  const [network, setNetwork] = useState(NETWORKS[0]);

  const list = useMemo(() => {
    const fromDb = codesData && codesData[network];
    if (fromDb) return Object.entries(fromDb).map(([id, v]) => ({ id, ...v }));
    return (DEFAULT_CODES[network] || []).map((v, i) => ({ id: String(i), ...v }));
  }, [codesData, network]);

  // قالب التحويل: اللي الأدمن حفظه في اللوحة أولًا، وبعدين الافتراضي
  const dbTemplate = codesData && codesData.transferTemplates && codesData.transferTemplates[network];
  const template = dbTemplate || TRANSFER_TEMPLATES[network] || '';
  const wallet = (settings.walletNumber || '').trim();
  const shopCode = wallet && template ? template.replace('{wallet}', wallet) : '';

  return (
    <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>أكواد جاهزة</h3></div>
      <div className="greeting" style={{ paddingBottom: 10 }}>
        <p>اضغط على أي كود، يفتح الاتصال بالكود جاهز على طول</p>
      </div>

      <div className="chips" style={{ paddingTop: 0 }}>
        {NETWORKS.map((n) => <button key={n} className={`chip ${network === n ? 'on' : ''}`} onClick={() => setNetwork(n)}>{n}</button>)}
      </div>

      {shopCode ? (
        <div className="shopcard">
          <div className="cic">💳</div>
          <div style={{ flex: 1 }}>
            <h5>حوّل للمحل</h5>
            <p>رقم المحل جاهز، كمّل المبلغ واضغط اتصال</p>
            <span className="code">{shopCode}</span>
          </div>
          <a className="callbtn" href={telLink(shopCode)}>📞</a>
        </div>
      ) : null}

      <div className="codescard">
        {list.map((c) => (
          <div key={c.id} className="crow">
            <div className="ct">
              <b>{c.label}</b>
              <span className="code">{c.code}</span>
            </div>
            <a className="callbtn" href={telLink(c.code)}>📞</a>
          </div>
        ))}
      </div>
      <div style={{ height: 12 }} />
    </>
  );
}

/* ─── صفحة خدماتي ─── */
export default function Services({ visitorId, name, settings, codesData }) {
  const [view, setView] = useState('menu');
  const [sent, setSent] = useState('');

  const done = (what) => { setSent(what); setView('menu'); };

  if (view === 'topup') return <TopUp visitorId={visitorId} name={name} settings={settings} onBack={() => setView('menu')} onDone={() => done('طلب الشحن وصل للمحل')} />;
  if (view === 'renew') return <Renew visitorId={visitorId} name={name} settings={settings} onBack={() => setView('menu')} onDone={() => done('طلب التجديد وصل للمحل')} />;
  if (view === 'codes') return <Codes codesData={codesData} settings={settings} onBack={() => setView('menu')} />;

  return (
    <>
      <div className="phead">
        <div className="backbtn" style={{ visibility: 'hidden' }}>‹</div>
        <h3>خدماتي</h3>
      </div>
      <div className="greeting" style={{ paddingBottom: 10 }}>
        <p>اطلب الخدمة من التطبيق، والمحل ينفذها في الحال</p>
      </div>

      {sent && <div className="okmsg">{sent} ✓</div>}

      <button className="svc" onClick={() => setView('topup')}>
        <div className="sic" >📲</div>
        <div className="grow">
          <h5>شحن رصيد</h5>
          <p>اشحن لأي شبكة: فودافون، أورانج، اتصالات، وي</p>
        </div>
        <span className="orderbtn">اطلب</span>
      </button>

      <button className="svc" onClick={() => setView('renew')}>
        <div className="sic" >🔄</div>
        <div className="grow">
          <h5>تجديد باقة</h5>
          <p>جدّد باقتك الشهرية (نت أو مكالمات) من غير ما تروح الفرع</p>
        </div>
        <span className="orderbtn">اطلب</span>
      </button>

      <button className="svc" onClick={() => setView('codes')}>
        <div className="sic" >🔢</div>
        <div className="grow">
          <h5>أكواد جاهزة</h5>
          <p>استعلام عن الرصيد، رصيد المحفظة، وتحويل لكل الشبكات — ضغطة ويفتح الاتصال بالكود</p>
        </div>
        <span className="orderbtn">افتح</span>
      </button>

      <div className="sect" style={{ paddingTop: 8 }}><h4>طريقة الدفع</h4></div>
      <div className="paycard">
        {PAY_METHODS.map((m) => (
          <div key={m.id} className="payrow">
            <div className="pic">{m.id === 'cash' ? '💵' : m.id === 'wallet' ? '👛' : '⚡'}</div>
            <div>
              <b>{m.title}</b>
              <span>{m.desc}</span>
            </div>
          </div>
        ))}
        {settings.walletNumber ? (
          <div className="payrow">
            <div className="pic">📞</div>
            <div><b>رقم محفظة المحل</b><span className="paynum">{settings.walletNumber}</span></div>
          </div>
        ) : null}
      </div>

      <div className="form" style={{ paddingTop: 12, paddingBottom: 130 }}>
        <div className="note">
          <span className="nic">!</span>
          بعد ما تحول الفلوس، اكتب في تفاصيل الطلب إنك حولت واسمك والرقم اللي حولت منه، وابعت صورة التحويل للمحل على واتساب، والمحل هينفذ طلبك على طول. مش محتاج تسجل.
        </div>
      </div>
    </>
  );
}
