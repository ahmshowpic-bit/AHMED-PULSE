import React, { useMemo, useState } from 'react';
import { useLiveNode } from '../hooks';
import { db, ref, update } from '../firebase';

const SEEN_KEY = (id) => 'store_reply_seen_' + id;
const localSeen = (id) => { try { return Number(localStorage.getItem(SEEN_KEY(id)) || 0) || 0; } catch (e) { return 0; } };

function plural(n, one, two, few) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${one}`;
}

function timeAgo(ts) {
  if (!ts) return '';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'الآن';
  const m = Math.floor(s / 60);
  if (m < 60) return `قبل ${plural(m, 'دقيقة', 'دقيقتين', 'دقايق')}`;
  const h = Math.floor(m / 60);
  if (h < 24) return `قبل ${plural(h, 'ساعة', 'ساعتين', 'ساعات')}`;
  const d = Math.floor(h / 24);
  return `قبل ${plural(d, 'يوم', 'يومين', 'أيام')}`;
}

// سطر بسيط للعميل بدون تفاصيل الطلب: اسم المنتج أو الخدمة بس
function summary(r) {
  if (r.type === 'رسالة') return 'بعت رسالة للمحل';
  if (r.type === 'طلب صيانة') {
    const m = String(r.details || '').match(/^الجهاز:\s*(.+)$/m);
    return m ? `صيانة: ${m[1].trim()}` : 'طلب صيانة';
  }
  if (r.type === 'سؤال سعر') {
    const m = String(r.details || '').match(/^القطعة:\s*(.+)$/m);
    return m ? `سعر: ${m[1].trim()}` : 'سؤال عن سعر';
  }
  if (r.type === 'سؤال إكسسوار') {
    const m = String(r.details || '').match(/^المطلوب:\s*(.+)$/m);
    return m ? `إكسسوار: ${m[1].trim()}` : 'سؤال إكسسوار';
  }
  if (r.type === 'طلب منتج') {
    const m = String(r.details || '').match(/^المنتج:\s*(.+)$/m);
    return m ? `طلبت: ${m[1].trim()}` : 'طلبت منتج';
  }
  return `طلبت: ${r.type || 'خدمة'}`;
}

const STATUS_LABELS = { new: 'قيد المراجعة', accepted: 'تم قبول الطلب', working: 'جاري التنفيذ', done: 'اتنفذ ✓', sold: 'اتباع', waiting: 'بانتظارك في المحل' };
const statusLabel = (st) => STATUS_LABELS[st || 'new'] || STATUS_LABELS.new;

function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d;
}

/* وقت الرد: replyAt اللي بيكتبه المحل، ولو مش موجود (طلبات قديمة) بنستخدم updatedAt */
const replyAtOf = (r) => Number(r.replyAt || 0) || (r.reply ? Number(r.updatedAt || 0) || Number(r.createdAt || 0) : 0);

export default function Requests({ visitorId, name, settings }) {
  const wa = waDigits(settings && settings.whatsappNumber);
  // اشتراك حيّ: أول ما المحل يحفظ رد، الرد بيظهر في نفس اللحظة من غير ما العميل يقفل التطبيق
  const data = useLiveNode(visitorId ? `requests/${visitorId}` : '', null);
  const [openId, setOpenId] = useState('');
  const [seen, setSeen] = useState({}); // الردود اللي اتفتحت في الجلسة دي

  const list = useMemo(() => {
    if (!data) return [];
    return Object.entries(data)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [data]);

  const seenAtOf = (r) => Math.max(Number(r.replySeenAt || 0) || 0, Number(seen[r.id] || 0) || 0, localSeen(r.id));
  const isNewReply = (r) => !!r.reply && replyAtOf(r) > seenAtOf(r);

  // فتح الطلب = الرد اتقرأ: بنسجّل الوقت عند العميل فورًا (والمحل كمان لو القواعد سامحة)
  const markSeen = (r) => {
    const t = Date.now();
    setSeen((s) => ({ ...s, [r.id]: t }));
    try { localStorage.setItem(SEEN_KEY(r.id), String(t)); } catch (e) { /* تجاهل */ }
    if (!visitorId) return;
    try { update(ref(db, `requests/${visitorId}/${r.id}`), { replySeenAt: t }).catch(() => {}); } catch (e) { /* تجاهل */ }
  };

  const toggle = (r) => {
    const next = openId === r.id ? '' : r.id;
    setOpenId(next);
    if (next && isNewReply(r)) markSeen(r);
  };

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
          {list.map((r) => {
            const fresh = isNewReply(r);
            const open = openId === r.id;
            return (
              <div
                key={r.id}
                className={`reqcard${fresh ? ' fresh' : ''}${open ? ' open' : ''}`}
                onClick={() => toggle(r)}
                role="button"
                tabIndex={0}
              >
                <div className="reqhead">
                  <span className="rtype">{summary(r)}</span>
                  <span className={`status ${r.status === 'done' || r.status === 'sold' ? 'done' : ''}`}>{statusLabel(r.status)}</span>
                </div>

                {fresh ? <div className="newrow"><span className="newreply">رد جديد من المتخصص ستور</span></div> : null}

                {open && r.details ? <p className="reqdet">{r.details}</p> : null}

                {r.reply ? (
                  <div className="reply">
                    <span className="rlabel">رد المتخصص ستور{replyAtOf(r) ? ` · ${timeAgo(replyAtOf(r))}` : ''}</span>
                    {r.reply}
                  </div>
                ) : null}

                <div className="when">{timeAgo(r.createdAt)}</div>

                {open && wa && (
                  <a className="wabtn" target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
                    href={`https://wa.me/${wa}?text=${encodeURIComponent(`أهلًا، بسأل عن طلبي${name ? ` (باسم ${name})` : ''}: ${summary(r).replace(/^طلبت: /, '')}`)}`}>
                    تابع حالة الطلب على واتساب
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
