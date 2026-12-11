import { useEffect, useRef, useState } from 'react';
import { db, ref, set, onValue, query, orderByChild, equalTo } from './firebase';
import { setVideoResolver, setPosterResolver } from './anim-renderer';
import { BUNDLED_AD } from './bundled-anime';
import { idbGet, idbSet, idbClear, loadReady, videoReady, ensureVideo, cachedVideoUrl, metaGet, metaSet, videoId, posterOf, ensurePoster } from './anim-cache';
const CACHE_KEY = 'ad:v2';
const FADE_MS = 460;
const DEVICE_KEY = 'ad:device';
setVideoResolver(cachedVideoUrl);
setPosterResolver(posterOf);
const norm = v => {
  const rows = Object.entries(v || {}).map(([id, a]) => ({
    id,
    ...a
  }));
  rows.sort((a, b) => (Number(a.placement && a.placement.order) || 99) - (Number(b.placement && b.placement.order) || 99) || (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  return rows;
};
export const adVideoUrl = a => {
  const v = a && a.video || {};
  return v.playSrc || v.src || '';
};
const isLocal = u => !!u && !/^https?:/i.test(u);
const usable = a => !!(a && a.video && adVideoUrl(a));
function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    return Array.isArray(o && o.list) ? o.list : null;
  } catch (e) {
    return null;
  }
}
function writeCache(list) {
  try {
    if (Array.isArray(list) && list.length) localStorage.setItem(CACHE_KEY, JSON.stringify({
      at: Date.now(),
      list
    }));else localStorage.removeItem(CACHE_KEY);
  } catch (e) {}
}
const deviceId = () => {
  try {
    let d = localStorage.getItem(DEVICE_KEY);
    if (!d) {
      d = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(DEVICE_KEY, d);
    }
    return d;
  } catch (e) {
    return '';
  }
};
const sameVideo = (a, b) => {
  const u = x => x && x.video && (x.video.src || x.video.playSrc) || '';
  return !!u(a) && u(a) === u(b);
};
const withFreshLook = (cached, fresh) => {
  if (!cached) return fresh || null;
  if (!fresh || !sameVideo(cached, fresh)) return cached;
  return {
    ...cached,
    ...fresh,
    video: cached.video
  };
};
const DL_KEY = 'ad:dl';
const dlCount = () => {
  try {
    return Number(localStorage.getItem(DL_KEY)) || 0;
  } catch (e) {
    return 0;
  }
};
const bumpDl = () => {
  const n = dlCount() + 1;
  try {
    localStorage.setItem(DL_KEY, String(n));
  } catch (e) {}
  return n;
};
const persistState = () => {
  try {
    return localStorage.getItem('ad:persist') === '1';
  } catch (e) {
    return false;
  }
};
const reportCached = (ad, bytes) => {
  try {
    const d = deviceId();
    if (!d || !ad || !ad.id) return;
    const payload = {
      at: Date.now(),
      bytes: Number(bytes) || 0,
      n: dlCount(),
      key: videoId(ad.video && (ad.video.playSrc || ad.video.src) || ''),
      persisted: persistState()
    };
    set(ref(db, `adCache/${ad.id}/${d}`), payload).catch(() => {});
  } catch (e) {}
};
export function useLiveAnimations() {
  const cachedRef = useRef(readCache());
  const [state, setState] = useState({
    list: [],
    prev: null,
    fading: false,
    progress: 0
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const fadeRef = useRef(null);
  const busyRef = useRef(false);
  const sigOf = a => {
    if (!a) return '';
    const v = a.video || {};
    return [a.id || '', a.updatedAt || 0, a.bannerH || '', a.cropX, a.cropY, a.cropScale, a.cropRotate, v.src || v.playSrc || '', JSON.stringify(a.overlay || {}), a.status || ''].join('|');
  };
  const show = (ad, force = false) => {
    const cur = stateRef.current.list[0] || null;
    if (!force && sigOf(ad) === sigOf(cur)) return;
    setState(s => ({
      list: ad ? [ad] : [],
      prev: cur,
      fading: !!cur,
      progress: s.progress
    }));
    clearTimeout(fadeRef.current);
    fadeRef.current = setTimeout(() => setState(s => s.prev ? {
      ...s,
      prev: null,
      fading: false
    } : s), FADE_MS);
    writeCache(ad ? [ad] : []);
  };
  const prepare = async rows => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await loadReady();
      const first = (rows || []).find(usable) || null;
      if (!first) {
        show(null);
        return;
      }
      const url = adVideoUrl(first);
      if (isLocal(url) || videoReady(url)) {
        if (!isLocal(url)) ensurePoster(url).catch(() => {});
        show(first);
        metaSet('lastGood2', first).catch(() => {});
        return;
      }
      const last = await metaGet('lastGood2').catch(() => null);
      if (last && usable(last) && videoReady(adVideoUrl(last))) show(withFreshLook(last, first));else if (first.video && typeof first.video.poster === 'string' && /^https?:/i.test(first.video.poster)) {
        show(first);
      } else show(BUNDLED_AD);
      const ok = await ensureVideo(url, f => setState(s => ({
        ...s,
        progress: f
      })));
      if (ok) {
        bumpDl();
        show(first, true);
        metaSet('lastGood2', first).catch(() => {});
        reportCached(first, first.video && first.video.bytes);
      }
    } finally {
      busyRef.current = false;
    }
  };
  const prepareRef = useRef(prepare);
  prepareRef.current = prepare;
  useEffect(() => {
    const onOnline = () => {
      const ad = stateRef.current.list[0];
      if (ad && !videoReady(adVideoUrl(ad))) prepareRef.current([ad]);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);
  useEffect(() => {
    let alive = true;
    let unsub = null;
    const apply = raw => {
      if (!alive) return;
      const rows = norm(raw).filter(usable);
      if (!rows.length) {
        idbClear();
        writeCache([]);
        if (stateRef.current.list.length) show(null);
        return;
      }
      idbSet(rows).catch(() => {});
      prepareRef.current(rows);
    };
    try {
      const q = query(ref(db, 'animations'), orderByChild('status'), equalTo('live'));
      unsub = onValue(q, snap => apply(snap.val()), () => {});
    } catch (e) {}
    (async () => {
      const cached = cachedRef.current || (await idbGet());
      if (alive && cached && cached.length) prepareRef.current(cached);
    })();
    return () => {
      alive = false;
      clearTimeout(fadeRef.current);
      try {
        if (unsub) unsub();
      } catch (e) {}
    };
  }, []);
  return {
    list: state.list,
    prev: state.prev,
    fading: state.fading,
    progress: state.progress,
    onCycle: () => {}
  };
}
export const cardAnimOf = list => (list || [])[0] || null;
export function isDarkColor(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return true;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140;
}
