// شاشة الإشعارات اللي بتفتح من الجرس: قايمة إشعارات العروض، وفتحها بيعلمها مقروءة.
import React, { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { notifTime } from '../notifs';
import { enablePush, pushEnabled } from '../push';

export default function Notifications({ open, items, onClose, onOpenDest, visitorId, name }) {
  const [pushOn, setPushOn] = useState(pushEnabled());
  const [busy, setBusy] = useState(false);
  useEffect(() => { const f = () => setPushOn(pushEnabled()); window.addEventListener('pushchange', f); return () => window.removeEventListener('pushchange', f); }, []);
  useEffect(() => { if (open) setPushOn(pushEnabled()); }, [open]);

  if (!open) return null;

  const askPush = async () => {
    if (busy) return;
    setBusy(true);
    const res = await enablePush(visitorId, name);
    if (res === 'on') setPushOn(true);
    setBusy(false);
  };

  return (
    <div className="notifs" role="dialog" aria-modal="true" aria-label="الإشعارات">
      <div className="phead">
        <button className="backbtn" onClick={onClose} aria-label="رجوع">→</button>
        <h3>الإشعارات</h3>
      </div>

      {!pushOn && (
        <button className="notifpush" onClick={askPush} disabled={busy}>
          <span className="atic">🔔</span>
          {busy ? 'بنجهّز الإشعارات…' : 'فعّل إشعارات العروض توصلك أول ما تنزل'}
        </button>
      )}

      {items.length === 0 ? (
        <div className="empty">مفيش إشعارات لسه
          <br />أول ما ينزل عرض جديد هيوصلك هنا</div>
      ) : (
        <div className="notiflist">
          {items.map((n) => (
            <button
              key={n.id}
              className="notifrow"
              onClick={() => { onOpenDest(n.dest || (n.kind === 'order' ? 'tab:requests' : '')); onClose(); }}
            >
              <span className="notific"><Icon name="bell" size={16} /></span>
              <span className="notifbody">
                <b dir="auto">{n.title || 'إشعار'}</b>
                {n.body ? <span dir="auto">{n.body}</span> : null}
                <i>{notifTime(n.createdAt)}</i>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
