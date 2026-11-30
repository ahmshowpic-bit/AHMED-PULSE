import React, { useMemo } from 'react';
import { useNode } from '../hooks';

const TYPE_LABELS = { 'طلب منتج': 'طلب منتج', 'شحن رصيد': 'شحن رصيد', 'تجديد باقة': 'تجديد باقة', 'رسالة': 'رسالة' };

function timeAgo(ts) {
  if (!ts) return '';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'الآن';
  const m = Math.floor(s / 60);
  if (m < 60) return `من ${m} دقيقة`;
  const h = Math.floor(m / 60);
  if (h < 24) return `من ${h} ساعة`;
  const d = Math.floor(h / 24);
  return `من ${d} يوم`;
}

export default function Requests({ visitorId }) {
  const data = useNode(`requests/${visitorId}`, null);

  const list = useMemo(() => {
    if (!data) return [];
    return Object.entries(data)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [data]);

  return (
    <>
      <div className="phead">
        <div className="backbtn" style={{ visibility: 'hidden' }}>‹</div>
        <h3>طلباتي</h3>
      </div>

      {list.length === 0 ? (
        <div className="empty">لسه مابعتش طلبات
          <br />اطلب منتج من الأقسام أو خدمة من خدماتي</div>
      ) : (
        <div style={{ paddingTop: 10 }}>
          {list.map((r) => (
            <div key={r.id} className="reqcard">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="rtype">{TYPE_LABELS[r.type] || r.type || 'طلب'}</span>
                <span className={`status ${r.status === 'done' ? 'done' : ''}`}>{r.status === 'done' ? 'اتنفذ ✓' : 'قيد التنفيذ'}</span>
              </div>
              <p style={{ marginTop: 8 }}>{r.details}</p>
              <div className="when">{timeAgo(r.createdAt)}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
