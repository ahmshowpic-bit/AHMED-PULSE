// إشعارات العملاء: قايمة صغيرة بتتقرا من RTDB وبتتخزن على الجهاز عشان تشتغل من غير نت.
// «مقروء» بتتحسب على الجهاز: آخر وقت شاف فيه العميل الإشعارات (lastSeenNotificationsAt).
import { useEffect, useMemo, useRef, useState } from 'react';
import { db, ref, onValue, query, orderByChild, limitToLast } from './firebase';

const CACHE_KEY = 'notifs:v1';
const SEEN_KEY = 'notifs:seen';
const MAX = 30;

// الإشعار ممكن يكون موجّه لعميل واحد (target = visitorId) زي «طلبك جاهز»،
// أو عام لكل العملاء (من غير target) زي إشعارات العروض.
const norm = (v, visitorId) => Object.entries(v || {})
  .map(([id, n]) => ({ id, ...n }))
  .filter((n) => n && (n.title || n.body) && (!n.target || n.target === visitorId))
  .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
  .slice(0, MAX);

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const o = JSON.parse(raw);
    return Array.isArray(o.list) ? o.list : [];
  } catch (e) { return []; }
}

function writeCache(list) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ v: 1, at: Date.now(), list })); } catch (e) { /* المساحة مليانة */ }
}

export function readSeen() {
  try { return Number(localStorage.getItem(SEEN_KEY)) || 0; } catch (e) { return 0; }
}

export function writeSeen(ts) {
  try { localStorage.setItem(SEEN_KEY, String(ts)); } catch (e) { /* تجاهل */ }
}

export function useNotifications(visitorId = '') {
  const [items, setItems] = useState(readCache);
  const [seen, setSeen] = useState(readSeen);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    let alive = true;
    let unsub = null;
    try {
      const q = query(ref(db, 'notifications'), orderByChild('createdAt'), limitToLast(MAX));
      unsub = onValue(q, (snap) => {
        if (!alive) return;
        const rows = norm(snap.val(), visitorId);
        setItems(rows);
        if (rows.length) writeCache(rows);
      }, () => { /* نت أو قواعد: بنكمل بالمتخزن */ });
    } catch (e) { /* تجاهل */ }
    return () => { alive = false; try { if (unsub) unsub(); } catch (e) { /* تجاهل */ } };
  }, [visitorId]);

  // غير المقروء = اللي createdAt بتاعه أحدث من آخر مرة فتح القايمة، ومحدود بعدد اللي في القايمة نفسها
  const unread = useMemo(() => items.filter((n) => (Number(n.createdAt) || 0) > seen).length, [items, seen]);

  const markRead = () => {
    const newest = itemsRef.current.reduce((m, n) => Math.max(m, Number(n.createdAt) || 0), 0);
    const ts = Math.max(Date.now(), newest);
    writeSeen(ts);
    setSeen(ts);
  };

  return { items, unread, markRead };
}

export function notifTime(ts) {
  try {
    const d = new Date(Number(ts) || 0);
    if (!Number(ts)) return '';
    return d.toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  } catch (e) { return ''; }
}
