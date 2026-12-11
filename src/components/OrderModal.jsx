import React, { useState } from 'react';
import { submitRequest } from '../requests';
import { cleanText, checkLongText, LIMITS } from '../sanitize';
import { optimizedImage, fmtPrice } from '../defaults';
export default function OrderModal({
  product,
  visitorId,
  name,
  savedPhone,
  onClose,
  onDone
}) {
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!product) return null;
  const img = optimizedImage(product.image);
  const submit = async () => {
    if (!visitorId) return setErr('استنى ثانية وحاول تاني.');
    const num = savedPhone || phone.trim();
    if (!savedPhone && num && !/^01[0-9]{9}$/.test(num)) return setErr('رقم الواتساب لازم يكون 11 رقم يبدأ بـ 01');
    const lenErr = checkLongText(notes, LIMITS.notes);
    if (lenErr) return setErr(lenErr);
    setErr('');
    setBusy(true);
    try {
      const n = cleanText(notes, LIMITS.notes);
      await submitRequest(visitorId, {
        type: 'طلب منتج',
        name,
        phone: num,
        productId: product.id,
        details: `المنتج: ${cleanText(product.name, 120).replace(/\n/g, ' ')}\nالسعر: ${fmtPrice(product.price)} ج.م${n ? `\nملاحظات: ${n}` : ''}`
      });
      onDone();
    } catch (e) {
      setErr(e.arabic || 'حصل خطأ في الإرسال. اتأكد من النت وحاول تاني.');
    }
    setBusy(false);
  };
  return <div className="modal" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()}>
        <div className="grab" />
        <div className="phead" style={{
        padding: '0 0 10px'
      }}>
          <button className="backbtn" onClick={onClose}>✕</button>
          <h3 style={{
          textAlign: 'center',
          flex: 1
        }}>إرسال طلب</h3>
        </div>

        <div className="sumcard">
          <div className="thumb" style={img ? {
          backgroundImage: `url(${img})`
        } : {}} />
          <div>
            <h5 dir="auto">{product.name}</h5>
            {product.specs && <div className="spec" dir="auto">{product.specs}</div>}
            <div className="p">{fmtPrice(product.price)} ج.م</div>
          </div>
        </div>

        <div className="form" style={{
        padding: 0
      }}>
          <div>
            <div className="flabel">اسمك</div>
            <input className="finput" value={name} disabled />
          </div>
          <div>
            <div className="flabel">رقم الواتساب {savedPhone ? '' : <small>(اختياري)</small>}</div>
            {savedPhone ? <input className="finput" value={savedPhone} disabled /> : <input className="finput" inputMode="numeric" maxLength={11} placeholder="01xxxxxxxxx" value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ''))} />}
          </div>
          <div>
            <div className="flabel">تفاصيل إضافية</div>
            <textarea className="finput" rows={3} maxLength={LIMITS.notes} placeholder="عايز تستلم من المحل ولا توصيل؟ اكتب أي ملاحظة…" value={notes} onChange={e => setNotes(e.target.value)} />
          </div>
          <div className="note">
            <span className="nic">!</span>
            طلبك بيوصل مباشرة للمحل وهيتم الرد عليك في أقرب وقت. مفيش حسابات ولا تسجيل.
          </div>
          {err && <div className="errmsg">{err}</div>}
          <button className="btn" style={{
          justifyContent: 'center',
          padding: 14,
          fontSize: 15
        }} disabled={busy} onClick={submit}>
            {busy ? 'بيتم الإرسال…' : 'ابعت الطلب'}
          </button>
        </div>
      </div>
    </div>;
}
