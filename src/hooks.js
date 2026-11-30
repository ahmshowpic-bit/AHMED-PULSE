import { useEffect, useState } from 'react';
import { db, ref, onValue, get, set, update } from './firebase';

const ID_KEY = 'store_visitor_id';
const NAME_KEY = 'store_customer_name';

function generateVisitorId() {
  const time = Date.now().toString(36).slice(-4).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `STORE-${time}${rand}`;
}

// هوية الزائر: رقم ثابت على الجهاز + اسمه اللي كتبه أول مرة.
// لو حذف التطبيق وثبّته، بيكتب اسمه من جديد (زي ما الاتفاق).
export function useVisitor() {
  const [visitorId, setVisitorId] = useState('');
  const [name, setNameState] = useState('');

  useEffect(() => {
    let id = '';
    try { id = localStorage.getItem(ID_KEY) || ''; } catch (e) { /* تجاهل */ }
    if (!id) {
      id = generateVisitorId();
      try { localStorage.setItem(ID_KEY, id); } catch (e) { /* تجاهل */ }
    }
    setVisitorId(id);

    try { setNameState(localStorage.getItem(NAME_KEY) || ''); } catch (e) { /* تجاهل */ }

    const visitorRef = ref(db, `visitors/${id}`);
    get(visitorRef).then((snap) => {
      if (snap.exists()) {
        update(visitorRef, { lastSeen: Date.now(), visits: (snap.val().visits || 0) + 1 }).catch(() => {});
      } else {
        set(visitorRef, { firstSeen: Date.now(), lastSeen: Date.now(), visits: 1 }).catch(() => {});
      }
    }).catch(() => {});
  }, []);

  const saveName = (n) => {
    const clean = String(n || '').trim();
    if (!clean) return;
    try { localStorage.setItem(NAME_KEY, clean); } catch (e) { /* تجاهل */ }
    setNameState(clean);
    if (visitorId) {
      update(ref(db, `visitors/${visitorId}`), { name: clean, lastSeen: Date.now() }).catch(() => {});
    }
  };

  return { visitorId, name, saveName };
}

// هوك عام لقراءة نود من قاعدة البيانات لحظيًا
export function useNode(path, fallback) {
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    const unsub = onValue(
      ref(db, path),
      (snap) => setValue(snap.exists() ? snap.val() : fallback),
      () => setValue(fallback)
    );
    return () => unsub();
  }, [path]);
  return value;
}
