const clean = s => String(s || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
export async function getDeviceModel() {
  try {
    const ua = navigator.userAgentData;
    if (ua && typeof ua.getHighEntropyValues === 'function') {
      const h = await ua.getHighEntropyValues(['model']);
      const m = clean(h && h.model);
      if (m) return m;
    }
  } catch (e) {}
  try {
    const m = /Android[^;)]*;\s*([^;)]+?)\s*(?:Build\/|\))/.exec(String(navigator.userAgent || ''));
    const v = clean(m && m[1]);
    if (v && v !== 'K' && v !== 'wv') return v;
  } catch (e) {}
  return '';
}
