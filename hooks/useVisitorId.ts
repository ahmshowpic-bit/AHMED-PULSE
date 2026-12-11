import { useEffect, useState } from 'react';
import { db, ref, get, set, update } from '../firebase';
const STORAGE_KEY = 'pulse_visitor_id';
function generateVisitorId(): string {
  const time = Date.now().toString(36).slice(-4).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `PULSE-${time}${rand}`;
}
export function useVisitorId(): string {
  const [visitorId, setVisitorId] = useState('');
  useEffect(() => {
    let id = '';
    try {
      id = localStorage.getItem(STORAGE_KEY) || '';
    } catch (e) {}
    if (!id) {
      id = generateVisitorId();
      try {
        localStorage.setItem(STORAGE_KEY, id);
      } catch (e) {}
    }
    setVisitorId(id);
    const visitorRef = ref(db, `visitors/${id}`);
    get(visitorRef).then(snap => {
      if (snap.exists()) {
        const current = snap.val();
        update(visitorRef, {
          lastSeen: Date.now(),
          visits: (current.visits || 0) + 1
        }).catch(() => {});
      } else {
        set(visitorRef, {
          firstSeen: Date.now(),
          lastSeen: Date.now(),
          visits: 1,
          userAgent: navigator.userAgent
        }).catch(() => {});
      }
    }).catch(() => {});
  }, []);
  return visitorId;
}
