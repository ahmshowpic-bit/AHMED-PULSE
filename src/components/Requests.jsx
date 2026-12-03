import React, { useEffect, useMemo, useState } from 'react';
import { ref, onValue, update } from 'firebase/database';
import { db } from '../firebase';

const SEEN_KEY = (id) => 'store_reply_seen_' + id;
const CACHE_KEY = (vid) => 'store_req_cache_' + vid;

function readSeen(id) {
  try { return Number(localStorage.getItem(SEEN_KEY(id)) || 0) || 0; } catch (e) { return 0; }
}
function writeSeen(id, t) {
  try { localStorage.setItem(SEEN_KEY(id), String(t)); } catch (e) { /* تجاهل */ }
}
// آخر نسخة من الطلبات على الجهاز: أول شكل بيظهر بسرعة ولو النت قطع
function readCache(vid) {
  try {
    const raw = localStorage.getItem(CACHE_KEY(vid));
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function writeCache(vid, v) {
  try { localStorage.setItem(CACHE_KEY(vid), JSON.stringify(v || null)); } catch (e) { /* تجاهل */ }
}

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

// وقت الرد: replyAt اللي بيكتبه المحل، ولو مش موجود (ردود قديمة) بنستخدم updatedAt
const replyAtOf = (r) => Number(r.replyAt || 0) || (r.reply ? Number(r.updatedAt || 0) || Number(r.createdAt || 0) : 0);

export default function Requests({ visitorId, name, settings }) {
  const wa = waDigits(settings && settings.whatsappNumber);
  const [data, setData] = useState(() => (visitorId ? readCache(visitorId) : null));
  const [openId, setOpenId] = useState('');
  const [seen, setSeen] = useState({}); // الردود اللي اتفتحت في الجلسة دي

  // اشتراك حيّ على طلبات العميل: أول ما المحل يحفظ رد، الرد بيظهر في نفس اللحظة.
  // الاشتراك بيتقفل أول ما العميل يخرج من الشاشة.
  useEffect(() => {
    if (!visitorId) return undefined;
    let alive = true;
    const off = onValue(
      ref(db, `requests/${visitorId}`),
      (snap) => {
        if (!alive) return;
        const v = snap.exists() ? snap.val() : null;
        setData(v);
        writeCache(visitorId, v);
      },
      () => { /* لو القراءة فشلت (مفيش نت) بنسيب اللي عندنا من الكاش */ }
    );
    return () => { alive = false; try { off(); } catch (e) { /* تجاهل */ } };
  }, [visitorId]);

  const list = useMemo(() => {
    if (!data) return [];
    return Object.entries(data)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [data]);

  const seenAtOf = (r) => Math.max(Number(r.replySeenAt || 0) || 0, Number(seen[r.id] || 0) || 0, readSeen(r.id));
  const isNewReply = (r) => !!r.reply && replyAtOf(r) > seenAtOf(r);

  // فتح الطلب = الرد اتقرأ: بنسجّل الوقت عند العميل فورًا (والمحل كمان لو القواعد سامحة)
  const markSeen = (r) => {
    const t = Date.now();
    setSeen((s) => ({ ...s, [r.id]: t }));
    writeSeen(r.id, t);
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
                className="reqcard"
                onClick={() => toggle(r)}
                style={{
                  cursor: 'pointer',
                  boxShadow: fresh ? '0 0 0 1.5px #0D9488, 0 2px 8px rgba(20,22,25,.08)' : undefined,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="rtype" style={{ maxWidth: '66%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary(r)}</span>
                  <span className={`status ${r.status === 'done' || r.status === 'sold' ? 'done' : ''}`}>{statusLabel(r.status)}</span>
                </div>

                {fresh ? (
                  <div style={{ marginTop: 9 }}>
                    <span style={{ display: 'inline-block', fontSize: 10.5, fontWeight: 800, padding: '4px 11px', borderRadius: 99, background: '#EA580C', color: '#fff', whiteSpace: 'nowrap' }}>
                      رد جديد من المتخصص ستور
                    </span>
                  </div>
                ) : null}

                {open && r.details ? (
                  <p style={{ background: 'rgba(20,22,25,.04)', borderRadius: 12, padding: '9px 12px', marginTop: 10 }}>{r.details}</p>
                ) : null}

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
