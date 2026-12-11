import { useEffect, useRef, useState } from 'react';
import { db, ref, onValue, get, set, update, authReady, query, orderByKey, limitToLast } from './firebase';
import { cleanName } from './sanitize';
import { getDeviceModel } from './deviceInfo';
const ID_KEY = 'store_visitor_id';
const NAME_KEY = 'store_customer_name';
const PHONE_KEY = 'store_customer_phone';
function generateVisitorId() {
  const time = Date.now().toString(36).slice(-4).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `STORE-${time}${rand}`;
}
export function useVisitor() {
  const [visitorId, setVisitorId] = useState('');
  const [name, setNameState] = useState('');
  const [phone, setPhoneState] = useState('');
  useEffect(() => {
    let id = '';
    try {
      id = localStorage.getItem(ID_KEY) || '';
    } catch (e) {}
    if (!id) {
      id = generateVisitorId();
      try {
        localStorage.setItem(ID_KEY, id);
      } catch (e) {}
    }
    setVisitorId(id);
    try {
      setNameState(localStorage.getItem(NAME_KEY) || '');
    } catch (e) {}
    try {
      setPhoneState(localStorage.getItem(PHONE_KEY) || '');
    } catch (e) {}
    (async () => {
      const user = await authReady;
      const visitorRef = ref(db, `visitors/${id}`);
      try {
        const snap = await get(visitorRef);
        const v = snap.exists() ? snap.val() : null;
        const patch = {
          lastSeen: Date.now()
        };
        if (user && !(v && v.owner)) patch.owner = user.uid;
        if (v) patch.visits = (v.visits || 0) + 1;else {
          patch.firstSeen = Date.now();
          patch.visits = 1;
        }
        try {
          const dm = await getDeviceModel();
          if (dm) patch.deviceModel = dm;
        } catch (e) {}
        await update(visitorRef, patch);
        let localName = '';
        try {
          localName = localStorage.getItem(NAME_KEY) || '';
        } catch (e) {}
        if (localName && !(v && v.name)) update(visitorRef, {
          name: cleanName(localName)
        }).catch(() => {});
      } catch (e) {}
    })();
  }, []);
  const saveName = n => {
    let existing = '';
    try {
      existing = localStorage.getItem(NAME_KEY) || '';
    } catch (e) {}
    if (existing) return;
    const clean = cleanName(n);
    if (clean.length < 2) return;
    try {
      localStorage.setItem(NAME_KEY, clean);
    } catch (e) {}
    setNameState(clean);
    if (visitorId) {
      authReady.then(() => update(ref(db, `visitors/${visitorId}`), {
        name: clean,
        lastSeen: Date.now()
      })).catch(() => {});
    }
  };
  const savePhone = p => {
    let existing = '';
    try {
      existing = localStorage.getItem(PHONE_KEY) || '';
    } catch (e) {}
    if (existing) return;
    let digits = String(p || '').replace(/[^0-9]/g, '');
    if (digits.startsWith('20') && digits.length > 11) digits = digits.slice(2);
    if (digits.length === 10) digits = '0' + digits;
    if (!/^01[0-9]{9}$/.test(digits)) return;
    try {
      localStorage.setItem(PHONE_KEY, digits);
    } catch (e) {}
    setPhoneState(digits);
  };
  return {
    visitorId,
    name,
    phone,
    saveName,
    savePhone
  };
}
const IDB_NAME = 'almotakhasess-store';
function idbOpen() {
  return new Promise((res, rej) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
async function idbGet(key) {
  try {
    const db = await idbOpen();
    const v = await new Promise(res => {
      const q = db.transaction('kv').objectStore('kv').get(key);
      q.onsuccess = () => res(q.result);
      q.onerror = () => res(undefined);
    });
    if (v !== undefined) return v;
  } catch (e) {}
  try {
    const raw = localStorage.getItem(key);
    if (raw != null) return JSON.parse(raw);
  } catch (e) {}
  return undefined;
}
async function idbSet(key, val) {
  try {
    const db = await idbOpen();
    await new Promise(res => {
      const q = db.transaction('kv', 'readwrite').objectStore('kv').put(val, key);
      q.onsuccess = q.onerror = () => res();
    });
  } catch (e) {}
}
const lastFetch = new Map();
const FRESH_MS = 20000;
export function useNode(path, fallback) {
  const cacheKey = `cache:${path}`;
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    let alive = true;
    (async () => {
      const cached = await idbGet(cacheKey);
      if (alive && cached !== undefined) setValue(cached);
      if (cached !== undefined && !path.startsWith('requests/') && Date.now() - (lastFetch.get(path) || 0) < FRESH_MS) return;
      try {
        lastFetch.set(path, Date.now());
        const snap = await get(ref(db, path));
        const v = snap.exists() ? snap.val() : fallback;
        if (alive) setValue(v);
        idbSet(cacheKey, v);
      } catch (e) {}
    })();
    return () => {
      alive = false;
    };
  }, [path]);
  return value;
}
export function useNodeReady(path, fallback) {
  const cacheKey = `cache:${path}`;
  const [value, setValue] = useState(fallback);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const cached = await Promise.race([idbGet(cacheKey), new Promise(r => setTimeout(() => r(undefined), 1500))]);
      if (alive && cached !== undefined) {
        setValue(cached);
        setReady(true);
      }
      if (cached !== undefined && !path.startsWith('requests/') && Date.now() - (lastFetch.get(path) || 0) < FRESH_MS) return;
      try {
        lastFetch.set(path, Date.now());
        const snap = await get(ref(db, path));
        const v = snap.exists() ? snap.val() : fallback;
        if (alive) {
          setValue(v);
          setReady(true);
        }
        idbSet(cacheKey, v);
      } catch (e) {
        console.warn('[node]', path, e && e.message || e);
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [path]);
  return [value, ready];
}
export function useLiveNode(path, fallback) {
  const cacheKey = `cache:${path}`;
  const [value, setValue] = useState(fallback);
  const gotLive = useRef(false);
  useEffect(() => {
    if (!path) {
      setValue(fallback);
      return undefined;
    }
    let alive = true;
    let unsub = null;
    gotLive.current = false;
    try {
      const off = onValue(ref(db, path), snap => {
        if (!alive) return;
        gotLive.current = true;
        const v = snap.exists() ? snap.val() : fallback;
        setValue(v);
        idbSet(cacheKey, v);
      }, () => {});
      if (alive) unsub = off;else off();
    } catch (e) {}
    (async () => {
      const cached = await Promise.race([idbGet(cacheKey), new Promise(r => setTimeout(() => r(undefined), 1500))]);
      if (alive && !gotLive.current && cached !== undefined) setValue(cached);
    })();
    return () => {
      alive = false;
      try {
        if (unsub) unsub();
      } catch (e) {}
    };
  }, [path]);
  return value;
}
export function useSyncedNode(path, version, fallback, nonce, limit, enabled = true, onLoaded = null) {
  const cacheKey = `cache:${path}`;
  const verKey = `ver:${path}`;
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    let off = null;
    (async () => {
      const [cached, cachedVer] = await Promise.all([idbGet(cacheKey), idbGet(verKey)]);
      if (alive && cached !== undefined) setValue(cached);
      if (cached !== undefined && cachedVer === version) {
        if (onLoaded) onLoaded();
        return;
      }
      if (limit) {
        off = onValue(query(ref(db, path), orderByKey(), limitToLast(limit)), snap => {
          const v = snap.exists() ? snap.val() : fallback;
          if (alive) setValue(v);
          idbSet(cacheKey, v);
          idbSet(verKey, version ?? null);
          if (alive && onLoaded) onLoaded();
        });
        return;
      }
      const snap = await get(ref(db, path));
      const v = snap.exists() ? snap.val() : fallback;
      if (alive) setValue(v);
      idbSet(cacheKey, v);
      idbSet(verKey, version ?? null);
      if (alive && onLoaded) onLoaded();
    })().catch(e => {
      console.warn('[sync]', path, e && e.message || e);
    });
    return () => {
      alive = false;
      if (off) off();
    };
  }, [path, version, nonce, limit, enabled]);
  return value;
}
