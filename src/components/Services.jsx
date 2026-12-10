import React, { useEffect, useMemo, useState } from 'react';
import { submitRequest } from '../requests';
import { cleanText, cleanDigits } from '../sanitize';
import { NETWORKS, AMOUNTS, PAY_METHODS, telLink, fillCode, codeParams } from '../defaults';
import { db, ref, get } from '../firebase';
import { COMPANIES, CODES, WALLETS, TRANSFER_TEMPLATES } from '../codes';
import vfLogo from '../assets/logos/vodafone.svg';
import orangeLogo from '../assets/logos/orange.svg';
import etisalatLogo from '../assets/logos/etisalat.svg';
import weLogo from '../assets/logos/we.svg';

// لوجو كل شركة (ملفات محلية جوه التطبيق — بتشتغل من غير نت)
const LOGOS = { 'فودافون': vfLogo, 'أورانج': orangeLogo, 'اتصالات': etisalatLogo, 'وي': weLogo };
import { Icon, IconTile } from '../icons';
import { ORDER_RECEIVED } from '../copy';

function sendRequest(visitorId, name, type, details) {
  return submitRequest(visitorId, { type, name, details });
}

/* ─── نموذج شحن رصيد ─── */
function TopUp({ visitorId, name, settings, savedPhone, onBack, onDone }) {
  const [network, setNetwork] = useState(NETWORKS[0]);
  const [phone, setPhone] = useState(savedPhone || '');
  const [amount, setAmount] = useState(50);
  const [other, setOther] = useState(false);
  const [custom, setCustom] = useState('');
  const [pay, setPay] = useState('wallet');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!/^01[0-9]{9}$/.test(phone.trim())) return setErr('اكتب رقم الموبايل اللي هيتشحن (11 رقم يبدأ بـ 01)');
    const finalAmount = other ? parseInt(custom, 10) : amount;
    if (!finalAmount || finalAmount < 1) return setErr('اكتب مبلغ صحيح (١ جنيه أو أكتر)');
    setErr(''); setBusy(true);
    try {
      const payTitle = PAY_METHODS.find((m) => m.id === pay)?.title || pay;
      await sendRequest(visitorId, name, 'شحن رصيد',
        `الشبكة: ${network}\nالرقم: ${phone.trim()}\nالمبلغ: ${finalAmount} ج.م\nطريقة الدفع: ${payTitle}`);
      onDone();
    } catch (e) { setErr(e.arabic || 'حصل خطأ في الإرسال. اتأكد من النت وحاول تاني.'); }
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
            <input className="finput" style={{ marginTop: 10 }} inputMode="numeric" maxLength={6} placeholder="اكتب المبلغ بالجنيه" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))} />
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
function Renew({ visitorId, name, settings, savedPhone, onBack, onDone }) {
  const [network, setNetwork] = useState(NETWORKS[0]);
  const [phone, setPhone] = useState(savedPhone || '');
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
    } catch (e) { setErr(e.arabic || 'حصل خطأ في الإرسال. اتأكد من النت وحاول تاني.'); }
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
          <input className="finput" maxLength={80} placeholder="مثال: باقة 20 جيجا الشهرية" value={plan} onChange={(e) => setPlan(e.target.value)} />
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
// جملة الرقم السري بتتبع الصف نفسه: لو الكود فيه خانة {pin} بنقول إنه بيتكتب هنا،
// ولو مفيش خانة بنقول إن الشبكة بتطلبه بعد ما الاتصال يتفتح (زي فودافون كاش).
const PIN_IN_APP = 'الرقم السري بتكتبه هنا في التطبيق وبس — مش بيتخزن ولا بيتبعت لأي حد، وبيختفي من الشاشة.';
const PIN_AFTER_CALL = 'الرقم السري مش جزء من الكود: الشبكة بتطلبه بعد ما الاتصال يتفتح، فبتكتبه في المكالمة نفسها.';
const pinNote = (keys) => (keys.indexOf('pin') >= 0 ? PIN_IN_APP : PIN_AFTER_CALL);

// نسخ نص للحافظة (رقم المستلم اللي الشبكة بتطلبه بعد الاتصال).
// بنجرب clipboard الحديث، ولو مش متاح بنرجع للطريقة القديمة.
function copyText(t) {
  const legacy = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = t;
      ta.setAttribute('readonly', '');
      ta.setAttribute('inputmode', 'none');
      ta.setAttribute('aria-hidden', 'true');
      ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0;font-size:16px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      document.execCommand('copy');
      ta.blur();
      document.body.removeChild(ta);
    } catch (e) { /* تجاهل */ }
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).catch(() => { legacy(); });
    }
  } catch (e) { /* تجاهل */ }
  legacy();
  return Promise.resolve();
}

// الأكواد بتتعرض LTR معزولة، وإلا علامات النجمة و# بتتقلب في وسط النص العربي
const codeLine = { display: 'block', marginTop: 8, fontSize: 12.5, fontWeight: 700, color: '#0B5F58', letterSpacing: 0.4, direction: 'ltr', unicodeBidi: 'isolate', textAlign: 'right' };

// كل خانة في الكود: شكلها، طولها، وإمتى تعتبر صح
const FIELD_META = {
  card: { ph: 'رقم الكارت', max: 20, ok: (v) => String(v).length >= 6 },
  number: { ph: '01xxxxxxxxx', max: 11, ok: (v) => /^01[0-9]{9}$/.test(String(v)) },
  // المبلغ: أي رقم موجب. مفيش سقف من عندنا — الشبكة هي اللي بتحدد المسموح
  amount: { ph: 'المبلغ بالجنيه', max: 6, ok: (v) => parseInt(v, 10) >= 1 },
  pin: { ph: 'الرقم السري', max: 8, secret: true, ok: (v) => /^[0-9]{4,8}$/.test(String(v)) },
};

const FIELD_NAME = { card: 'رقم الكارت', number: 'الرقم', amount: 'المبلغ', pin: 'الرقم السري' };

const allOk = (keys, vals) => keys.every((k) => (FIELD_META[k] ? FIELD_META[k].ok(vals[k] || '') : !!vals[k]));

// «كمّل …» بالاسم اللي لسه ناقص أو مش صح
function missingText(keys, vals, names) {
  const k = keys.find((x) => !(FIELD_META[x] ? FIELD_META[x].ok(vals[x] || '') : vals[x]));
  if (!k) return '';
  return 'كمّل ' + ((names && names[k]) || FIELD_NAME[k] || k);
}

// الكود بيتعرض على الشاشة من غير الرقم السري (نقط مكانه)
function maskPin(code, vals) {
  const pin = String((vals && vals.pin) || '');
  if (!pin) return code;
  return String(code).split(pin).join('•'.repeat(pin.length));
}

// خانة إدخال واحدة (الرقم السري بتظهر نقط ومش بيتسجل في أي حاجة)
function Field({ k, vals, setVals }) {
  const m = FIELD_META[k] || { ph: k, max: 20, ok: () => true };
  return (
    <input className="finput" inputMode="numeric" autoComplete="off" maxLength={m.max}
      type={m.secret ? 'password' : 'text'} placeholder={m.ph}
      value={vals[k] || ''}
      onChange={(e) => setVals({ ...vals, [k]: cleanDigits(e.target.value, m.max) })} />
  );
}

// بطاقات المحافظ — أكوادها كلها في src/codes.js (تحويل + رصيد)
// الخانة بتبقى جوه الكود بس لو كود الـ USSD فيه فعلاً؛ اللي مش في الكود بيتنسخ
// والشبكة بتطلبه بعد ما الاتصال يتفتح.
function CashCards({ network }) {
  const w = WALLETS[network];
  // ⚠️ كل الـ hooks فوق خالص، والـ return بتاع «مفيش محفظة» بعدهم.
  // أي hook بعد return شرطي بيكسر الترتيب (React #300) ويسيب الشاشة بيضاء —
  // ده اللي كان بيحصل مع «وي» و«أورانج» لأنهم مش عندهم محافظ.
  const [tv, setTv] = useState({});
  const [bv, setBv] = useState({});
  const [note, setNote] = useState('');
  const clipKeys = (w && w.transfer && w.transfer.clipboard) || [];
  const clipVals = clipKeys.map((k) => tv[k] || '');
  const clipReady = clipKeys.length > 0 && clipKeys.every((k) => (FIELD_META[k] ? FIELD_META[k].ok(tv[k] || '') : !!tv[k]));
  const clipJoined = clipVals.join(' ');

  useEffect(() => { setTv({}); setBv({}); setNote(''); }, [network]);

  // رقم المستلم (اللي مش جوه الكود) بيتنسخ أول ما يبقى صح — قبل ما يدوس اتصال،
  // عشان التنبيه يبان وهو لسه بيكتب من غير سكرول.
  useEffect(() => {
    if (!clipKeys.length) return;
    if (!clipReady) { setNote(''); return; }
    copyText(clipJoined);
    setNote('رقم المستلم اتنسخ ✓ — الصقه لما الشبكة تطلبه في المكالمة');
  }, [clipReady, clipJoined]);

  if (!w) return null;

  const tCode = (w.transfer && w.transfer.code) || '';
  const bCode = (w.balance && w.balance.code) || '';
  const tKeys = codeParams(tCode);
  const bKeys = codeParams(bCode);
  // الخانات اللي بتتجمع: اللي بتتنسخ الأول، وبعدها اللي جوه الكود
  const tFields = clipKeys.concat(tKeys.filter((k) => clipKeys.indexOf(k) < 0));
  const tFinal = fillCode(tCode, tv);
  const bFinal = fillCode(bCode, bv);
  const names = { number: 'رقم المستلم', amount: 'المبلغ', pin: 'الرقم السري' };
  const tReady = !!tFinal && allOk(tFields, tv);
  const bReady = !!bFinal && allOk(bKeys, bv);

  const openDialer = (code) => { if (code) window.location.href = telLink(code); };
  const startTransfer = () => {
    if (!tReady) return;
    if (clipKeys.length) {
      copyText(clipKeys.map((k) => tv[k]).join(' '));
      setNote('رقم المستلم اتنسخ ✓ — الصقه لما الشبكة تطلبه في المكالمة');
      setTimeout(() => openDialer(tFinal), 120);
      return;
    }
    openDialer(tFinal);
  };

  // جملة التحويل بتتبني من الصف نفسه: إيه اللي جوه الكود وإيه اللي بعد الاتصال
  const tParts = [];
  if (tKeys.indexOf('number') >= 0) tParts.push('الكود بيفتح كامل برقم المستلم والمبلغ و# في آخره.');
  else if (tKeys.indexOf('pin') >= 0) tParts.push('الكود بيفتح كامل بالرقم السري والمبلغ و# في آخره.');
  else tParts.push('الكود بيفتح كامل و# في آخره.');
  if (clipKeys.indexOf('number') >= 0) tParts.push('رقم المستلم مش جزء من الكود: الشبكة بتطلبه بعد ما الاتصال يتفتح، وبيتنسخ تلقائي عشان تلصقه في المكالمة.');
  tParts.push(pinNote(tKeys));

  return (
    <div className="cashbox">
      <div className="cashhead">
        <div className="cashname">
          {LOGOS[network] ? <img className="cashlogo" src={LOGOS[network]} alt="" /> : null}
          <b>{w.name}</b>
        </div>
        <span>اتجرب على موبايل حقيقي</span>
      </div>

      <div className="cashrow">
        <h5>تحويل فلوس</h5>
        <div className="cashfields">
          {tFields.map((k) => <Field key={k} k={k} vals={tv} setVals={setTv} />)}
        </div>
        {note ? <p className="cashnote">{note}</p> : null}
        <button className="cashbtn" disabled={!tReady} onClick={startTransfer}>
          <Icon name="phone" size={16} /> {tReady ? 'افتح التحويل' : missingText(tFields, tv, names)}
        </button>
        {tReady ? <span style={codeLine}>{maskPin(tFinal, tv)}</span> : null}
        <p className="cashhint">{tParts.join(' ')}</p>
      </div>

      <div className="cashrow">
        <h5>رصيد المحفظة</h5>
        <div className="cashfields">
          {bKeys.map((k) => <Field key={k} k={k} vals={bv} setVals={setBv} />)}
        </div>
        <button className="cashbtn" disabled={!bReady} onClick={() => openDialer(bFinal)}>
          <Icon name="phone" size={16} /> {bReady ? 'افتح الاتصال' : missingText(bKeys, bv, names)}
        </button>
        {bReady ? <span style={codeLine}>{maskPin(bFinal, bv)}</span> : null}
        <p className="cashhint">{bKeys.indexOf('pin') >= 0 ? 'كود الرصيد بيفتح كامل بالرقم السري و#. ' : 'كود الرصيد بيفتح على طول. '}{pinNote(bKeys)}</p>
      </div>
    </div>
  );
}

// كود فيه أقواس (كارت / رقم / مبلغ / رقم سري): العميل يكتبهم هنا وبعدين نفتح الاتصال.
// مبيفتحش غير لما كل الأقواس تتملى وتكون قيمتها صح.
function ParamRow({ c }) {
  const keys = codeParams(c.code);
  const [open, setOpen] = useState(false);
  const [vals, setVals] = useState({});
  const final = fillCode(c.code, vals);
  const ready = !!final && allOk(keys, vals);
  const preview = c.code.replace(/\{card\}/g, '…').replace(/\{number\}/g, '…').replace(/\{amount\}/g, '…').replace(/\{pin\}/g, '••••');
  return (
    <div className="crow col">
      <div className="crow-top">
        <div className="ct">
          <b>{c.label}</b>
          <span className="code" dir="ltr">{preview}</span>
        </div>
        <button className="callbtn" onClick={() => setOpen(!open)}>{open ? '✕' : <Icon name="phone" size={18} />}</button>
      </div>
      {open ? (
        <div className="pfields">
          {keys.map((k) => <Field key={k} k={k} vals={vals} setVals={setVals} />)}
          <a className={`cashbtn ${ready ? '' : 'off'}`} href={ready ? telLink(final) : undefined} onClick={(e) => { if (!ready) e.preventDefault(); }}><Icon name="phone" size={16} /> {ready ? 'افتح الاتصال' : missingText(keys, vals)}</a>
          {ready ? <span style={codeLine}>{maskPin(final, vals)}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function Codes({ settings, onBack }) {
  // الأكواد كلها من src/codes.js — جوه التطبيق، مفيش أي قراءة من قاعدة البيانات
  const networks = COMPANIES;
  const [networkId, setNetworkId] = useState(null);
  const cur = networks.find((n) => n.id === networkId) || networks[0];
  const [shopAmt, setShopAmt] = useState('');
  useEffect(() => { setShopAmt(''); }, [cur.id]);

  const list = useMemo(() => (CODES[cur.name] || []).map((v, i) => ({ id: String(i), ...v })), [cur.name]);

  const template = TRANSFER_TEMPLATES[cur.name] || '';
  const wallet = (settings.walletNumber || '').trim();
  const shopBase = wallet && template ? template.replace('{wallet}', wallet) : '';
  const needsAmt = shopBase.endsWith('*');
  const shopAmtN = parseInt(shopAmt, 10) || 0;
  const shopOk = shopAmtN >= 1;
  const shopCode = needsAmt ? (shopOk ? `${shopBase}${shopAmtN}#` : '') : shopBase;
  const shopOpen = () => {};

  return (
    <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>أكواد جاهزة</h3></div>
      <div className="greeting" style={{ paddingBottom: 10 }}>
        <p>اضغط على أي كود، يفتح الاتصال بالكود جاهز على طول</p>
      </div>

      <div className="chips" style={{ paddingTop: 0 }}>
        {networks.map((n) => (
          <button key={n.id} className={`chip ${cur.id === n.id ? 'on' : ''}`} onClick={() => setNetworkId(n.id)}>
            {LOGOS[n.name] ? <img className="chiplogo" src={LOGOS[n.name]} alt="" /> : null}
            {n.name}
          </button>
        ))}
      </div>

      <CashCards network={cur.name} />

      {shopBase ? (
        <div className="shopcard col">
          <div className="shoprow">
            <div className="cic">💳</div>
            <div style={{ flex: 1 }}>
              <h5>حوّل للمحل</h5>
              <p>{needsAmt ? 'اكتب المبلغ واضغط اتصال' : 'رقم المحل جاهز، كمّل المبلغ واضغط اتصال'}</p>
              <span className="code" dir="ltr">{shopCode || shopBase}</span>
            </div>
            <a className={`callbtn ${shopCode ? '' : 'off'}`} href={shopCode ? telLink(shopCode) : undefined} onClick={(e) => { if (!shopCode) { e.preventDefault(); return; } shopOpen(); }}><Icon name="phone" size={18} /></a>
          </div>
          {needsAmt ? <input className="finput" inputMode="numeric" maxLength={6} placeholder="المبلغ بالجنيه" value={shopAmt} onChange={(e) => setShopAmt(cleanDigits(e.target.value, 5))} /> : null}
        </div>
      ) : null}

      <div className="codescard">
        {list.map((c) => (
          codeParams(c.code).length ? <ParamRow key={c.id} c={c} /> : (
            <div key={c.id} className="crow">
              <div className="ct">
                <b>{c.label}</b>
                <span className="code" dir="ltr">{c.code}</span>
              </div>
              <a className="callbtn" href={telLink(c.code)}><Icon name="phone" size={18} /></a>
            </div>
          )
        ))}
      </div>
      <div style={{ height: 12 }} />
    </>
  );
}

/* ─── أرقام الدفع: بتيجي من إعدادات اللوحة (settings/payNumbers) ─── */
// كل رقم مفعّل بيظهر كصف: الشركة + الرقم + «نسخ» + «حوّل».
// مفيش أي مبلغ جاهز في أي كود — العميل بيكتب المبلغ بنفسه (الرسوم بتختلف).
const PAY_BRANDS = [
  { id: 'vodafone', label: 'فودافون كاش', template: (n) => `*9*7*${n}*`, note: 'الكود بيفتح برقم المحل، اكتب المبلغ و# والرقم السري بيطلبه الخط.' },
  { id: 'etisalat', label: 'اتصالات كاش', template: null, note: 'اكتب الرقم السري والمبلغ، والكود يفتح جاهز.' },
  { id: 'orange', label: 'أورنج كاش', template: null, note: 'انسخ الرقم وحوّل من تطبيق محفظتك.' },
  { id: 'instapay', label: 'إنستاباي', template: null, note: 'انسخ الرقم وحوّل من تطبيق إنستاباي.' },
];
const PAY_CACHE = 'paynums:v1';
const payBrand = (id) => PAY_BRANDS.find((b) => b.id === id) || PAY_BRANDS[0];
function readPayCache() {
  try { const r = localStorage.getItem(PAY_CACHE); const o = r ? JSON.parse(r) : null; return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}

function PayNumbers() {
  const [rows, setRows] = useState(readPayCache);
  const [copied, setCopied] = useState('');
  const [fields, setFields] = useState({}); // {rowId: {pin, amount}} لاتصالات

  // كل مرة الشاشة تتفتح: قراءة من الداتابيز (تعديل/إضافة/إيقاف من اللوحة يظهر على طول)
  useEffect(() => {
    let alive = true;
    Promise.resolve(get(ref(db, 'settings/payNumbers')))
      .then((snap) => {
        if (!alive) return;
        const v = (snap && snap.exists && snap.exists()) ? (snap.val() || {}) : {};
        setRows(v);
        try { localStorage.setItem(PAY_CACHE, JSON.stringify(v)); } catch (e) { /* تجاهل */ }
      })
      .catch(() => { /* النت وقع: بنكمل بالكاش */ });
    return () => { alive = false; };
  }, []);

  const list = useMemo(() => Object.entries(rows || {})
    .map(([id, v]) => ({ id, ...v }))
    .filter((r) => r && r.number && r.on !== false)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)), [rows]);

  if (!list.length) return null;

  const copy = async (text, id) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(id);
      setTimeout(() => setCopied(''), 1800);
    } catch (e) { /* تجاهل */ }
  };

  return (
    <>
      <div className="sect" style={{ paddingTop: 8 }}><h4>أرقام الدفع</h4></div>
      <div className="paycard">
        {list.map((r) => {
          const b = payBrand(r.company);
          const f = fields[r.id] || {};
          const etiReady = String(f.pin || '').length >= 3 && Number(f.amount) > 0;
          const etiCode = etiReady ? `*777*1*${String(f.pin)}*${Number(f.amount)}#` : '';
          const code = b.template ? b.template(String(r.number)) : etiCode;
          return (
            <div key={r.id} className="payitem">
              <div className="paynumrow">
                <div className="grow">
                  <b>{b.label}</b>
                  <span className="paynum" dir="ltr">{r.number}</span>
                </div>
                <button className="paymini" onClick={() => copy(String(r.number), r.id)}>{copied === r.id ? 'اتنسخ' : 'نسخ'}</button>
                {b.template || r.company === 'etisalat' ? (
                  <a className={`paymini go${code ? '' : ' off'}`} href={code ? telLink(code) : undefined} onClick={(e) => { if (!code) e.preventDefault(); }}>حوّل</a>
                ) : (
                  <button className="paymini go" onClick={() => copy(String(r.number), r.id)}>حوّل</button>
                )}
              </div>
              {r.company === 'etisalat' ? (
                <div className="payeti">
                  <input className="finput" inputMode="numeric" maxLength={6} placeholder="الرقم السري" value={f.pin || ''} onChange={(e) => setFields({ ...fields, [r.id]: { ...f, pin: cleanDigits(e.target.value, 6) } })} />
                  <input className="finput" inputMode="numeric" maxLength={6} placeholder="المبلغ بالجنيه" value={f.amount || ''} onChange={(e) => setFields({ ...fields, [r.id]: { ...f, amount: cleanDigits(e.target.value, 6) } })} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ─── صفحة خدماتي ─── */
export default function Services({ visitorId, name, settings, goTab, savedPhone }) {
  const [view, setView] = useState('menu');
  const [sent, setSent] = useState('');

  const done = (what) => { setSent(what); setView('menu'); };

  if (view === 'topup') return <TopUp visitorId={visitorId} name={name} settings={settings} savedPhone={savedPhone} onBack={() => setView('menu')} onDone={() => done('طلب الشحن وصل للمحل')} />;
  if (view === 'renew') return <Renew visitorId={visitorId} name={name} settings={settings} savedPhone={savedPhone} onBack={() => setView('menu')} onDone={() => done('طلب التجديد وصل للمحل')} />;
  if (view === 'codes') return <Codes settings={settings} onBack={() => setView('menu')} />;

  return (
    <>
      <div className="phead">
        <div className="backbtn" style={{ visibility: 'hidden' }}>‹</div>
        <h3>خدماتي</h3>
      </div>
      <div className="greeting" style={{ paddingBottom: 10 }}>
        <p>اطلب الخدمة من التطبيق، والمحل ينفذها في الحال</p>
      </div>

      {sent && <div className="okmsg">{sent} ✓<span className="oksub">{ORDER_RECEIVED}</span></div>}

      <div className="svclist">
        <button className="svc" onClick={() => setView('codes')}>
          <IconTile name="codes" color="#0D9488" size={48} icon={26} />
          <div className="grow">
            <h5>أكواد جاهزة</h5>
            <p>استعلام عن الرصيد، رصيد المحفظة، وتحويل لكل الشبكات</p>
          </div>
          <span className="svcgo">افتح</span>
        </button>

        <button className="svc" onClick={() => setView('topup')}>
          <IconTile name="topup" color="#7C3AED" size={48} icon={26} />
          <div className="grow">
            <h5>شحن رصيد</h5>
            <p>اشحن لأي شبكة: فودافون، أورانج، اتصالات، وي</p>
          </div>
          <span className="svcgo">اطلب</span>
        </button>

        <button className="svc" onClick={() => setView('renew')}>
          <IconTile name="renew" color="#2563EB" size={48} icon={26} />
          <div className="grow">
            <h5>تجديد باقة</h5>
            <p>جدّد باقتك الشهرية (نت أو مكالمات) من غير ما تروح الفرع</p>
          </div>
          <span className="svcgo">اطلب</span>
        </button>

        {goTab ? (
          <button className="svc" onClick={() => goTab('acc')}>
            <IconTile name="shield" color="#DB2777" size={48} icon={26} />
            <div className="grow">
              <h5>جراب أو اسكرينة</h5>
              <p>قولنا على موديل موبايلك وهنجهزلك اللي يعجبك</p>
            </div>
            <span className="svcgo">اسأل</span>
          </button>
        ) : null}
      </div>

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
            <div className="pic"><Icon name="phone" size={24} /></div>
            <div><b>رقم محفظة المحل</b><span className="paynum">{settings.walletNumber}</span></div>
          </div>
        ) : null}
      </div>

      <PayNumbers />

      <div className="form" style={{ paddingTop: 12, paddingBottom: 130 }}>
        <div className="note">
          <span className="nic">!</span>
          بعد ما تحول الفلوس، اكتب في تفاصيل الطلب إنك حولت واسمك والرقم اللي حولت منه، وابعت صورة التحويل للمحل على واتساب، والمحل هينفذ طلبك على طول. مش محتاج تسجل.
        </div>
      </div>
    </>
  );
}
