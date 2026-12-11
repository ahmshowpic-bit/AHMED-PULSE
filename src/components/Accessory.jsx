import React, { useState } from 'react';
import { submitRequest } from '../requests';
import { cleanText, checkLongText, LIMITS } from '../sanitize';
import { ORDER_RECEIVED } from '../copy';
const WHATS = ['جراب', 'اسكرينة', 'الاتنين'];
const KINDS = ['أصلي', 'كوبي درجة أولى', 'سيليكون', 'شيك', 'زجاج', 'نايلون', 'مغناطيسي', 'مش عارف'];
export default function Accessory({
  visitorId,
  name,
  savedPhone,
  onBack
}) {
  const [what, setWhat] = useState(WHATS[0]);
  const [model, setModel] = useState('');
  const [kind, setKind] = useState(KINDS[0]);
  const [details, setDetails] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const submit = async () => {
    if (!visitorId) return setErr('استنى ثانية وحاول تاني.');
    if (!model.trim()) return setErr('اكتب نوع الموبايل');
    const num = savedPhone || phone.trim();
    if (!savedPhone && num && !/^01[0-9]{9}$/.test(num)) return setErr('رقم الواتساب لازم يكون 11 رقم يبدأ بـ 01');
    const lenErr = checkLongText(details, LIMITS.notes);
    if (lenErr) return setErr(lenErr);
    setErr('');
    setBusy(true);
    try {
      const m = cleanText(model, LIMITS.model).replace(/\n/g, ' ');
      const d = cleanText(details, LIMITS.notes);
      await submitRequest(visitorId, {
        type: 'سؤال إكسسوار',
        name,
        phone: num,
        details: `المطلوب: ${what}\nالجهاز: ${m}\nالنوع: ${kind}${d ? `\nتفاصيل: ${d}` : ''}`
      });
      setSent(true);
      setModel('');
      setDetails('');
      setPhone('');
      setTimeout(() => setSent(false), 6000);
    } catch (e) {
      setErr(e.arabic || 'حصل خطأ في الإرسال. حاول تاني.');
    }
    setBusy(false);
  };
  return <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>جراب أو اسكرينة</h3></div>
      <div className="greeting" style={{
      paddingBottom: 8
    }}>
        <p>قولنا على الموبايل اللي معاك، وهنقولك المتاح والأسعار</p>
      </div>
      <div className="form">
        <div>
          <div className="flabel">عايز إيه؟</div>
          <div className="chips wrap" style={{
          padding: 0
        }}>
            {WHATS.map(w => <button key={w} className={`chip ${what === w ? 'on' : ''}`} onClick={() => setWhat(w)}>{w}</button>)}
          </div>
        </div>
        <div>
          <div className="flabel">نوع الموبايل</div>
          <input className="finput" maxLength={LIMITS.model} placeholder="مثال: iPhone 13 / Redmi Note 12" value={model} onChange={e => setModel(e.target.value)} />
        </div>
        <div>
          <div className="flabel">النوع المفضل <small>(اختياري)</small></div>
          <div className="chips wrap" style={{
          padding: 0
        }}>
            {KINDS.map(k => <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{k}</button>)}
          </div>
        </div>
        <div>
          <div className="flabel">تفاصيل <small>(اختياري)</small></div>
          <textarea className="finput" rows={3} maxLength={LIMITS.notes} placeholder="مثال: عايز جراب شفاف رفيع" value={details} onChange={e => setDetails(e.target.value)} />
        </div>
        <div>
          <div className="flabel">رقم الواتساب {savedPhone ? '' : <small>(اختياري)</small>}</div>
          {savedPhone ? <input className="finput" value={savedPhone} disabled /> : <input className="finput" inputMode="numeric" maxLength={11} placeholder="01xxxxxxxxx" value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ''))} />}
        </div>
        {sent && <div className="okmsg">وصل سؤالك، هنرد عليك في أقرب وقت ✓<span className="oksub">{ORDER_RECEIVED}</span></div>}
        {err && <div className="errmsg">{err}</div>}
      </div>
      <button className="btn big" disabled={busy} onClick={submit}>{busy ? 'بيتم الإرسال…' : 'ابعت السؤال'}</button>
      <div style={{
      height: 16
    }} />
    </>;
}
