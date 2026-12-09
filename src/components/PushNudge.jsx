import React, { useState } from 'react';
import { enablePush } from '../push';

// كارت الإشعارات: بيظهر بعد أول طلب أو رسالة لو الإشعارات مش شغالة.
// الزرار بيحاول يطلب إذن النظام تاني (لو لسه ممكن)، ومسار الإعدادات مكتوب تحته
// كلام عادي عشان لو أندرويد رفض يعرض الحوار العميل يفعّلها بنفسه. مفيش أي نداء أصلي.
const BELL = 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4z M10 21h4';

export default function PushNudge({ open, visitorId, name, onClose }) {
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const go = async () => {
    if (busy) return;
    setBusy(true);
    const res = await enablePush(visitorId, name);
    setBusy(false);
    if (res === 'on') onClose();
  };

  return (
    <div className="modal" onClick={onClose}>
      <div className="sheet pushn" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="pushn-ic">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#D64F0A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={BELL} /></svg>
        </div>
        <h3>فعّل الإشعارات عشان تطمن على طلبك</h3>
        <p>هنبلغك أول ما طلبك يبقى جاهز، وأول ما ينزل عرض جديد.</p>
        <button className="btn" style={{ width: '100%', justifyContent: 'center', padding: 14, fontSize: 15 }} disabled={busy} onClick={go}>
          {busy ? 'بيتم الفتح…' : 'فعّل الإشعارات'}
        </button>
        <p className="pushn-alt">أو فعّلها من إعدادات الموبايل:</p>
        <div className="pushn-path"><span>الإعدادات</span><i>·</i><span>الإشعارات</span><i>·</i><span>المتخصص</span></div>
        <button className="pushn-later" onClick={onClose}>مش دلوقتي</button>
      </div>
    </div>
  );
}
