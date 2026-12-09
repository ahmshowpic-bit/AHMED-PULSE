// فحص الجهاز: جسر للإضافة الأصلية DeviceCheck (أندرويد) + قياس سرعة النت + تنسيق الأرقام.
import { Capacitor, registerPlugin } from '@capacitor/core';

let plugin = null;
try { plugin = registerPlugin('DeviceCheck'); } catch (e) { plugin = null; }

export const deviceCheckAvailable = () => {
  try { return Capacitor.isNativePlatform() || !!window.__DC_MOCK; } catch (e) { return !!window.__DC_MOCK; }
};
const P = () => window.__DC_MOCK || plugin;

export const dcInfo = () => P().info();
export const dcUsage = (days = 7) => P().usage({ days });
export const dcUsageAccess = () => P().usageAccess();
export const dcOpenUsageAccess = () => P().openUsageAccess();
export const dcOpenAppSettings = (pkg) => P().openAppSettings({ pkg });

// حجم بالعربي: ميجا / جيجا
export function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b >= 1073741824) return `${(b / 1073741824).toFixed(b >= 10737418240 ? 0 : 1)} جيجا`;
  if (b >= 1048576) return `${Math.round(b / 1048576)} ميجا`;
  if (b >= 1024) return `${Math.round(b / 1024)} كيلو`;
  return `${b} بايت`;
}
export const gb1 = (n) => (Number(n) / 1073741824).toFixed(1);

// قياس السرعة: تحميل ملف اختبار من Cloudflare (مجاني) وقياس الزمن، وlatency من طلب صغير.
export async function speedTest(bytes = 2000000, timeoutMs = 9000) {
  const base = 'https://speed.cloudflare.com/__down?bytes=';
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    let ping = 0;
    try {
      const p0 = performance.now();
      await fetch(`${base}0&r=${Math.random()}`, { cache: 'no-store', signal: ctl.signal });
      ping = Math.round(performance.now() - p0);
    } catch (e) { ping = 0; }
    const t0 = performance.now();
    const res = await fetch(`${base}${bytes}&r=${Math.random()}`, { cache: 'no-store', signal: ctl.signal });
    const buf = await res.arrayBuffer();
    const secs = Math.max(0.05, (performance.now() - t0) / 1000);
    const mbps = (buf.byteLength * 8) / secs / 1e6;
    return { ok: true, mbps: Math.round(mbps * 10) / 10, ping };
  } catch (e) {
    return { ok: false, mbps: 0, ping: 0 };
  } finally { clearTimeout(timer); }
}

export const HEALTH = { 2: ['سليمة', 'good'], 3: ['سخنة جدًا', 'bad'], 4: ['تالفة', 'bad'], 5: ['فولت زايد', 'bad'], 6: ['فيها مشكلة', 'bad'], 7: ['باردة جدًا', 'warn'], 1: ['غير معروفة', 'warn'] };

// تحليل النتيجة: درجة من 100 + نصايح لكل تطبيق تقيل
export function analyze(info, usage, speed, tab = 'mobile') {
  const issues = [];
  let score = 100;
  const bat = (info && info.battery) || {};
  if (bat.level >= 0 && bat.level < 20 && !bat.plugged) { score -= 6; issues.push('البطارية قربت تخلص'); }
  if (bat.tempC >= 42) { score -= 12; issues.push('البطارية سخنة'); }
  const hh = HEALTH[bat.health] || HEALTH[1];
  if (hh[1] === 'bad') { score -= 15; issues.push(`حالة البطارية: ${hh[0]}`); }
  const ram = (info && info.ram) || {};
  const ramFree = ram.total ? ram.avail / ram.total : 1;
  if (ramFree < 0.15) { score -= 8; issues.push('الرام مشغولة'); }
  const sto = (info && info.storage) || {};
  const stoFree = sto.total ? sto.free / sto.total : 1;
  if (stoFree < 0.1) { score -= 12; issues.push('التخزين شبه ممتلئ'); } else if (stoFree < 0.2) { score -= 5; issues.push('التخزين قليل'); }
  if (speed && speed.ok && speed.mbps < 2) { score -= 8; issues.push('النت بطيء'); }
  const rows = (usage && usage[tab]) || [];
  const heavy = [];
  rows.forEach((r, i) => {
    const bgShare = r.total ? r.bg / r.total : 0;
    const bgHeavy = r.hasSplit && r.bg >= 20 * 1048576 && bgShare >= 0.15;
    const top = i < 3 && r.total >= 50 * 1048576;
    if (bgHeavy || top) heavy.push({ ...r, bgHeavy, bgShare });
  });
  const bgCount = heavy.filter((h) => h.bgHeavy).length;
  score -= Math.min(15, bgCount * 5);
  if (bgCount) issues.push(`${bgCount} تطبيق بيستهلك نت في الخلفية`);
  score = Math.max(20, Math.min(100, Math.round(score)));
  const label = score >= 80 ? 'الجهاز في حالة جيدة' : score >= 60 ? 'الجهاز محتاج انتباه' : 'الجهاز محتاج صيانة أو تنضيف';
  return { score, label, issues, heavy };
}

export function buildReport({ name, info, usage, speed, tab, shopName }) {
  const a = analyze(info, usage, speed, tab);
  const bat = (info && info.battery) || {};
  const ram = (info && info.ram) || {};
  const sto = (info && info.storage) || {};
  const net = (info && info.network) || {};
  const dev = (info && info.device) || {};
  const rows = ((usage && usage[tab]) || []).slice(0, 5);
  const L = [];
  L.push(`تقرير فحص جهاز${name ? ` - ${name}` : ''}`);
  if (dev.model) L.push(`الجهاز: ${dev.model} (أندرويد ${dev.android})`);
  L.push(`الدرجة: ${a.score}/100 - ${a.label}`);
  if (bat.level >= 0) L.push(`البطارية: ${bat.level}% - ${Math.round(bat.tempC)}° - ${(HEALTH[bat.health] || HEALTH[1])[0]}`);
  if (ram.total) L.push(`الرام: ${gb1(ram.total - ram.avail)} / ${gb1(ram.total)} جيجا`);
  if (sto.total) L.push(`التخزين: ${gb1(sto.total - sto.free)} / ${gb1(sto.total)} جيجا`);
  if (speed && speed.ok) L.push(`النت: ${net.type === 'wifi' ? 'واي فاي' : 'بيانات موبايل'} - ${speed.mbps} ميجابت - ${speed.ping} مللي`);
  if (rows.length) {
    L.push(`أكتر تطبيقات بتستهلك نت (${usage.days || 7} أيام، ${tab === 'wifi' ? 'واي فاي' : 'موبايل'}):`);
    rows.forEach((r, i) => L.push(`${i + 1}. ${r.label}: ${fmtBytes(r.total)}${r.hasSplit && r.bg >= 20 * 1048576 ? ` (منها ${fmtBytes(r.bg)} في الخلفية)` : ''}`));
  }
  if (a.issues.length) L.push(`ملاحظات: ${a.issues.join('، ')}`);
  if (shopName) L.push(`- من تطبيق ${shopName}`);
  return L.join('\n');
}
