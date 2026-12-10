import React, { useEffect, useMemo, useState } from 'react';
import { ref, onValue, update, push, set } from 'firebase/database';
import { db } from '../firebase';
import { usePaged } from '../progressive';
import { ORDER_RECEIVED } from '../copy';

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
  if (typeof window !== 'undefined' && window.__RQKEEP) return; // TEST-ONLY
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

// نفس حالات اللوحة: جديد ← بيتصلح ← خلص. أي حالة تانية بتظهر باسمها الافتراضي.
// الحالات حسب القسم: صيانة (جديد/بيتصلح/خلص)، اكسسوار وجهاز (جديد/متجهّز)، خدمات (جديد/خلص)
// «delivered» اتشالت: أي طلب قديم متخزن بيها بيظهر «متجهّز» من غير migration
const STATUS_LABELS = {
  new: 'جديد', preparing: 'متجهّز', working: 'بيتصلح', done: 'خلص ✓', delivered: 'متجهّز',
  accepted: 'اتقبل', sold: 'اتباع', waiting: 'بانتظارك في المحل',
};
const statusLabel = (st) => STATUS_LABELS[st || 'new'] || STATUS_LABELS.new;

function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d;
}

// محادثة الطلب: رسايل العميل والمحل متخزنة في requests/<visitorId>/<id>/msgs
// كل رسالة {from:'c'|'s', text, at} — ورد المحل القديم (reply) بيتحسب أول رسالة في المحادثة
const msgsOf = (r) => Object.entries((r && r.msgs) || {})
  .map(([id, v]) => ({ id, ...v }))
  .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));
const storeMsgsCount = (r) => msgsOf(r).filter((m) => m.from === 's').length;
const custMsgsCount = (r) => msgsOf(r).filter((m) => m.from === 'c').length;
const MAX_CUST = 5;
const orderNo = (id) => String(id || '').slice(-5).toUpperCase();

// وقت الرد: replyAt اللي بيكتبه المحل، ولو مش موجود (ردود قديمة) بنستخدم updatedAt
const replyAtOf = (r) => Number(r.replyAt || 0) || (r.reply ? Number(r.updatedAt || 0) || Number(r.createdAt || 0) : 0);

export default function Requests({ visitorId, name, settings }) {
  const wa = waDigits(settings && settings.whatsappNumber);
  const [data, setData] = useState(() => (typeof window !== 'undefined' && window.__RQD ? window.__RQD : (visitorId ? readCache(visitorId) : null)));
  const [openId, setOpenId] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatErr, setChatErr] = useState('');
  const [seen, setSeen] = useState({}); // الردود اللي اتفتحت في الجلسة دي
  const [loaded, setLoaded] = useState(false);   // وصل رد من السيرفر مرة واحدة على الأقل
  const [failed, setFailed] = useState(false);   // القراءة فشلت (نت أو قواعد)
  const [tries, setTries] = useState(0);         // زرار «جرّب تاني» بيزوّد الرقم فيعيد الاشتراك

  // اشتراك حيّ على طلبات العميل: أول ما المحل يحفظ رد، الرد بيظهر في نفس اللحظة.
  // الاشتراك بيتقفل أول ما العميل يخرج من الشاشة.
  useEffect(() => {
    if (!visitorId) return undefined;
    let alive = true;
    setFailed(false);
    // مهلة: لو مفيش رد خالص في ٨ ثواني بنطلع للعميل إن فيه مشكلة وزرار «جرّب تاني»
    const t = setTimeout(() => { if (alive) setFailed(true); }, 8000);
    const off = onValue(
      ref(db, `requests/${visitorId}`),
      (snap) => {
        if (!alive) return;
        clearTimeout(t);
        const v = snap.exists() ? snap.val() : null;
        if (!(typeof window !== 'undefined' && window.__RQD)) setData(v); // TEST-ONLY
        setLoaded(true);
        setFailed(false);
        writeCache(visitorId, v);
      },
      () => {
        if (!alive) return;
        clearTimeout(t);
        // لو القراءة فشلت (مفيش نت) بنسيب اللي عندنا من الكاش ونعرض زرار المحاولة
        setFailed(true);
      }
    );
    return () => { alive = false; clearTimeout(t); try { off(); } catch (e) { /* تجاهل */ } };
  }, [visitorId, tries]);

  const retry = () => { setFailed(false); setLoaded(false); setTries((n) => n + 1); };

  const list = useMemo(() => {
    if (!data) return [];
    return Object.entries(data)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [data]);

  // تحميل تدريجي: ١٠ طلبات أول مرة، والباقي بينزل لما العميل يوصل لآخر القايمة
  const paged = usePaged(list, 10, visitorId);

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
    setDraft('');
    setChatErr('');
    if (next && isNewReply(r)) markSeen(r);
  };

  // رد العميل جوه الطلب: بحد أقصى ٥ ردود من العميل لكل طلب
  const sendMsg = async (r) => {
    const text = draft.trim().slice(0, 300);
    if (!text || sending || !visitorId) return;
    if (custMsgsCount(r) >= MAX_CUST) return;
    setSending(true);
    setChatErr('');
    try {
      const key = push(ref(db, `requests/${visitorId}/${r.id}/msgs`)).key;
      await set(ref(db, `requests/${visitorId}/${r.id}/msgs/${key}`), { from: 'c', text, at: Date.now() });
      setDraft('');
    } catch (e) {
      setChatErr('مش قادر أبعت دلوقتي، جرّب تاني');
    }
    setSending(false);
  };

  // رسالة واتساب جاهزة في سياق الطلب: النوع + الجهاز + رقم الطلب
  const waOrder = (r) => {
    const dev = summary(r).replace(/^طلبت: /, '');
    return `أهلًا، بخصوص طلبي (${r.type || 'خدمة'}) — ${dev} — رقم الطلب ${orderNo(r.id)}${name ? ` — باسم ${name}` : ''}`;
  };

  return (
    <>
      <div className="phead">
        <div className="backbtn" style={{ visibility: 'hidden' }}>‹</div>
        <h3>طلباتي</h3>
      </div>

      {!loaded && !data && !failed ? (
        <div style={{ paddingTop: 10 }} aria-busy="true">
          <div className="reqcard skelreq" aria-hidden="true">
            <div className="skelline w60" />
            <div className="skelline w30" />
          </div>
          <div className="reqcard skelreq" aria-hidden="true">
            <div className="skelline w50" />
            <div className="skelline w25" />
          </div>
          <div className="reqcard skelreq" aria-hidden="true">
            <div className="skelline w65" />
            <div className="skelline w35" />
          </div>
          <div className="loadingtxt">بنجيب طلباتك…</div>
        </div>
      ) : failed && list.length === 0 ? (
        <div className="empty">
          مقدرناش نجيب طلباتك دلوقتي
          <br />
          <button className="retrybtn" onClick={retry}>جرّب تاني</button>
        </div>
      ) : list.length === 0 ? (
        <div className="empty">لسه مابعتش طلبات
          <br />اطلب منتج من الأقسام أو خدمة من خدماتي</div>
      ) : (
        <div style={{ paddingTop: 10 }}>
          {paged.items.map((r) => {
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
                  <span className={`status ${r.status === 'done' || r.status === 'delivered' || r.status === 'sold' ? 'done' : ''}`}>{statusLabel(r.status)}</span>
                </div>

                {!r.reply ? <div className="reqwait">{ORDER_RECEIVED}</div> : null}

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

                {open && msgsOf(r).length ? (
                  <div className="chat">
                    {msgsOf(r).map((m) => (
                      <div key={m.id} className={`cmsg ${m.from === 's' ? 'them' : 'me'}`}>
                        <span>{m.text}</span>
                        <i>{timeAgo(m.at)}</i>
                      </div>
                    ))}
                  </div>
                ) : null}

                {open && custMsgsCount(r) < MAX_CUST ? (
                  <div className="chatbox" onClick={(e) => e.stopPropagation()}>
                    <textarea value={draft} maxLength={300} rows={2} placeholder="اكتب ردك هنا" onChange={(e) => setDraft(e.target.value)} />
                    <button className="chatbtn" disabled={sending || !draft.trim()} onClick={() => sendMsg(r)}>{sending ? 'بيتبعت…' : 'ابعت'}</button>
                  </div>
                ) : null}

                {open && custMsgsCount(r) >= MAX_CUST ? (
                  <div className="chatlimit">
                    <b>كمّل المتابعة على واتساب</b>
                    {wa ? (
                      <a className="wabtn" target="_blank" rel="noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent(waOrder(r))}`}>افتح واتساب</a>
                    ) : null}
                  </div>
                ) : null}

                {open && chatErr ? <div className="chaterr">{chatErr}</div> : null}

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
          <div ref={paged.sentinelRef} style={{ height: 1 }} />
          {paged.hasMore ? <div className="loadingtxt">بنحمّل اللي بعده…</div> : null}
        </div>
      )}
    </>
  );
}
