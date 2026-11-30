import React, { useState } from 'react';
import { db, ref, push } from '../firebase';

// رقم واتساب بصيغة دولية: 01xxxxxxxxx -> 201xxxxxxxxx
function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d;
}

export default function Contact({ visitorId, name, settings }) {
  const wa = waDigits(settings && settings.whatsappNumber);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!visitorId) return setErr('استنى ثانية وحاول تاني.');
    if (!msg.trim()) return;
    setErr(''); setBusy(true);
    try {
      await push(ref(db, `requests/${visitorId}`), {
        type: 'رسالة', name, details: msg.trim(), createdAt: Date.now(), status: 'new',
      });
      setMsg(''); setSent(true);
      setTimeout(() => setSent(false), 4000);
    } catch (e) { setErr('حصل خطأ في الإرسال. حاول تاني.'); }
    setBusy(false);
  };

  return (
    <>
      <div className="phead">
        <div className="backbtn" style={{ visibility: 'hidden' }}>‹</div>
        <h3>تواصل مع المحل</h3>
      </div>
      <div className="form" style={{ paddingTop: 14 }}>
        {wa.length >= 10 && (
          <a className="btn" style={{ justifyContent: 'center', padding: 14, fontSize: 15, textDecoration: 'none', background: '#1FA855' }}
            href={`https://wa.me/${wa}?text=${encodeURIComponent(name ? `أهلاً، أنا ${name}` : 'أهلاً')}`} target="_blank" rel="noopener noreferrer">
            تواصل واتساب
          </a>
        )}
        <div>
          <div className="flabel">رسالتك</div>
          <textarea className="finput" rows={5} placeholder="عايز تسأل عن حاجة؟ موبايل معين؟ خدمة؟" value={msg} onChange={(e) => setMsg(e.target.value)} />
        </div>
        {sent && <div className="okmsg">وصلت رسالتك للمحل ✓</div>}
        {err && <div className="errmsg">{err}</div>}
        <button className="btn" style={{ justifyContent: 'center', padding: 14, fontSize: 15 }} disabled={busy || !msg.trim()} onClick={submit}>
          {busy ? 'بيتم الإرسال…' : 'إرسال'}
        </button>
      </div>
    </>
  );
}
