import React, { useEffect, useMemo, useState } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../firebase';
import { usePaged } from '../progressive';
import { ORDER_RECEIVED } from '../copy';
const CACHE_KEY = vid => 'store_req_cache_' + vid;
function readCache(vid) {
  try {
    const raw = localStorage.getItem(CACHE_KEY(vid));
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}
function writeCache(vid, v) {
  try {
    localStorage.setItem(CACHE_KEY(vid), JSON.stringify(v || null));
  } catch (e) {}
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
const STATUS_LABELS = {
  new: 'في انتظار الرد',
  preparing: 'متجهّز',
  working: 'بيتصلح',
  done: 'تم الرد على طلبك',
  delivered: 'متجهّز',
  accepted: 'اتقبل',
  sold: 'اتباع',
  waiting: 'بانتظارك في المحل'
};
const statusLabel = st => STATUS_LABELS[st || 'new'] || STATUS_LABELS.new;
function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d;
}
const replyAtOf = r => Number(r.replyAt || 0) || (r.reply ? Number(r.updatedAt || 0) || Number(r.createdAt || 0) : 0);
export default function Requests({
  visitorId,
  name,
  settings
}) {
  const wa = waDigits(settings && settings.whatsappNumber);
  const [data, setData] = useState(() => visitorId ? readCache(visitorId) : null);
  const [openId, setOpenId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!visitorId) return undefined;
    let alive = true;
    setFailed(false);
    const t = setTimeout(() => {
      if (alive) setFailed(true);
    }, 8000);
    const off = onValue(ref(db, `requests/${visitorId}`), snap => {
      if (!alive) return;
      clearTimeout(t);
      const v = snap.exists() ? snap.val() : null;
      setData(v);
      setLoaded(true);
      setFailed(false);
      writeCache(visitorId, v);
    }, () => {
      if (!alive) return;
      clearTimeout(t);
      setFailed(true);
    });
    return () => {
      alive = false;
      clearTimeout(t);
      try {
        off();
      } catch (e) {}
    };
  }, [visitorId, tries]);
  const retry = () => {
    setFailed(false);
    setLoaded(false);
    setTries(n => n + 1);
  };
  const list = useMemo(() => {
    if (!data) return [];
    return Object.entries(data).map(([id, v]) => ({
      id,
      ...v
    })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [data]);
  const paged = usePaged(list, 10, visitorId);
  const toggle = r => {
    setOpenId(openId === r.id ? '' : r.id);
  };
  return <>
      <div className="phead">
        <div className="backbtn" style={{
        visibility: 'hidden'
      }}>‹</div>
        <h3>طلباتي</h3>
      </div>

      {!loaded && !data && !failed ? <div style={{
      paddingTop: 10
    }} aria-busy="true">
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
        </div> : failed && list.length === 0 ? <div className="empty">
          مقدرناش نجيب طلباتك دلوقتي
          <br />
          <button className="retrybtn" onClick={retry}>جرّب تاني</button>
        </div> : list.length === 0 ? <div className="empty">لسه مابعتش طلبات
          <br />اطلب منتج من الأقسام أو خدمة من خدماتي</div> : <div style={{
      paddingTop: 10
    }}>
          {paged.items.map(r => {
        const open = openId === r.id;
        return <div key={r.id} className="reqcard" onClick={() => toggle(r)} style={{
          cursor: 'pointer'
        }}>
                <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8
          }}>
                  <span className="rtype" style={{
              maxWidth: '66%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>{summary(r)}</span>
                  <span className={`status ${r.status === 'done' || r.status === 'delivered' || r.status === 'sold' ? 'done' : ''}`}>{statusLabel(r.status)}</span>
                </div>

                {!r.reply ? <div className="reqwait">{ORDER_RECEIVED}</div> : null}

                {open && r.details ? <p style={{
            background: 'rgba(20,22,25,.04)',
            borderRadius: 12,
            padding: '9px 12px',
            marginTop: 10
          }}>{r.details}</p> : null}

                {r.reply ? <div className="reply">
                    <span className="rlabel">رد المتخصص ستور{replyAtOf(r) ? ` · ${timeAgo(replyAtOf(r))}` : ''}</span>
                    {r.reply}
                  </div> : null}


                <div className="when">{timeAgo(r.createdAt)}</div>

                {wa && <a className="wabtn" target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} href={`https://wa.me/${wa}?text=${encodeURIComponent(`أهلًا، بسأل عن طلبي${name ? ` (باسم ${name})` : ''}: ${summary(r).replace(/^طلبت: /, '')}`)}`}>
                    تابع حالة الطلب على واتساب
                  </a>}
              </div>;
      })}
          <div ref={paged.sentinelRef} style={{
        height: 1
      }} />
          {paged.hasMore ? <div className="loadingtxt">بنحمّل اللي بعده…</div> : null}
        </div>}
    </>;
}
