import React, { useEffect, useMemo, useState } from 'react';
import { db, ref, get } from '../firebase';
import { telLink } from '../defaults';
import { Icon } from '../icons';
import { waDigits } from '../lib/wa';

const PAY_BRANDS = [{
  id: 'vodafone',
  label: 'فودافون كاش',
  template: n => `*9*7*${n}*`,
  note: 'الكود بيفتح برقم المحل، اكتب المبلغ و# والرقم السري بيطلبه الخط.'
}, {
  id: 'etisalat',
  label: 'اتصالات كاش',
  template: null,
  note: 'اكتب الرقم السري والمبلغ، والكود يفتح جاهز.'
}, {
  id: 'orange',
  label: 'أورنج كاش',
  template: null,
  note: 'انسخ الرقم وحوّل من تطبيق محفظتك.'
}, {
  id: 'instapay',
  label: 'إنستاباي',
  template: null,
  note: 'انسخ الرقم وحوّل من تطبيق إنستاباي.'
}];
const PAY_CACHE = 'paynums:v1';
const payBrand = id => PAY_BRANDS.find(b => b.id === id) || PAY_BRANDS[0];
function readPayCache() {
  try {
    const r = localStorage.getItem(PAY_CACHE);
    const o = r ? JSON.parse(r) : null;
    return o && typeof o === 'object' ? o : {};
  } catch (e) {
    return {};
  }
}
function PayNumbers() {
  const [rows, setRows] = useState(readPayCache);
  const [copied, setCopied] = useState('');
  const [fields, setFields] = useState({});
  useEffect(() => {
    let alive = true;
    Promise.resolve(get(ref(db, 'settings/payNumbers'))).then(snap => {
      if (!alive) return;
      const v = snap && snap.exists && snap.exists() ? snap.val() || {} : {};
      setRows(v);
      try {
        localStorage.setItem(PAY_CACHE, JSON.stringify(v));
      } catch (e) {}
    }).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const list = useMemo(() => Object.entries(rows || {}).map(([id, v]) => ({
    id,
    ...v
  })).filter(r => r && r.number && r.on !== false).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)), [rows]);
  if (!list.length) return null;
  const copy = async (text, id) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(text);else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(id);
      setTimeout(() => setCopied(''), 1800);
    } catch (e) {}
  };
  return <>
      <div className="sect" style={{
      paddingTop: 4,
      paddingBottom: 8
    }}><h4>أرقام الدفع</h4></div>
      <div className="paycard">
        {list.map(r => {
        const b = payBrand(r.company);
        const f = fields[r.id] || {};
        const etiReady = String(f.pin || '').length >= 3 && Number(f.amount) > 0;
        const etiCode = etiReady ? `*777*1*${String(f.pin)}*${Number(f.amount)}#` : '';
        const code = b.template ? b.template(String(r.number)) : etiCode;
        return <div key={r.id} className="payitem">
              <div className="paynumrow">
                <div className="grow">
                  <b>{b.label}</b>
                  <span className="paynum" dir="ltr">{r.number}</span>
                </div>
                <button className="paymini" onClick={() => copy(String(r.number), r.id)}>{copied === r.id ? 'اتنسخ' : 'نسخ'}</button>
                {b.template || r.company === 'etisalat' ? <a className={`paymini go${code ? '' : ' off'}`} href={code ? telLink(code) : undefined} onClick={e => {
              if (!code) e.preventDefault();
            }}>حوّل</a> : <button className="paymini go" onClick={() => copy(String(r.number), r.id)}>حوّل</button>}
              </div>
              {r.company === 'etisalat' ? <div className="payeti">
                  <input className="finput" inputMode="numeric" maxLength={6} placeholder="الرقم السري" value={f.pin || ''} onChange={e => setFields({
              ...fields,
              [r.id]: {
                ...f,
                pin: cleanDigits(e.target.value, 6)
              }
            })} />
                  <input className="finput" inputMode="numeric" maxLength={6} placeholder="المبلغ بالجنيه" value={f.amount || ''} onChange={e => setFields({
              ...fields,
              [r.id]: {
                ...f,
                amount: cleanDigits(e.target.value, 6)
              }
            })} />
                </div> : null}
            </div>;
      })}
      </div>
    </>;
}
function PayScreen({
  settings,
  goTab,
  onBack,
  onOpenCodes,
  type
}) {
  useEffect(() => {
    const sc = document.getElementById('scroller');
    if (sc) sc.scrollTop = 0;
    try {
      window.scrollTo(0, 0);
    } catch (e) {}
  }, []);
  const wa = waDigits(settings && settings.whatsappNumber);
  const waText = encodeURIComponent(`أهلًا، حوّلت مبلغ طلب ${type || 'الخدمة'}. رقم محفظتي: ... ووقت التحويل: ...`);
  return <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>الدفع</h3></div>
      <div style={{
      padding: '0 14px'
    }}>
        <div className="okmsg" style={{
        padding: '2px 8px 2px'
      }}>طلبك وصل ✓<span className="oksub">هننفذه أول ما نتأكد من التحويل</span></div>
      </div>

      <PayNumbers />

      <div className="form">
        <div className="note"><span className="nic">!</span>حوّل المبلغ على الرقم اللي فوق، وبعد التحويل اكتب في تفاصيل الطلب رقم محفظتك ووقت التحويل، وابعت صورة التحويل على واتساب.</div>
        {onOpenCodes ? <button className="btn ghost" onClick={onOpenCodes}>أكواد التحويل الجاهزة</button> : null}
        {wa ? <a className="btn ghost" target="_blank" rel="noreferrer" href={`https://wa.me/${wa}?text=${waText}`}>ابعت بيانات التحويل على واتساب</a> : null}
        <button className="btn big" onClick={() => goTab && goTab('requests')}>تابع طلبك</button>
      </div>
    </>;
}

export default PayScreen;
