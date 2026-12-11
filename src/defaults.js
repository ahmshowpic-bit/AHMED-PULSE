export const DEFAULT_SETTINGS = {
  storeName: 'المتخصص Store',
  welcome: 'كل اللي موبايلك محتاجه، في مكان واحد',
  heroBadge: 'عرض الأسبوع',
  heroTitle: 'صيانة في نفس اليوم',
  heroText: 'سِّلم موبايلك واستلمه في نفس اليوم، وخصم 20% على الشاشات',
  walletNumber: '',
  whatsappNumber: '',
  callNumber: '',
  shopStatus: 'open',
  statusNote: '',
  contactWa: true,
  contactCall: true,
  contactMsg: true,
  fixBannerOn: true,
  fixTag: 'خبرة في الصيانة',
  fixTitle: 'عندك مشكلة في موبايلك أو موبايل حد تعرفه؟',
  fixStat1v: '',
  fixStat1l: '',
  fixStat2v: '',
  fixStat2l: '',
  fixStat3v: '',
  fixStat3l: '',
  fixLine: 'تقدر تستفسر على واتساب، والرد سريع.',
  fixWaMsg: 'السلام عليكم، عندي استفسار عن صيانة موبايل'
};
export const SHOP_STATUS = {
  open: {
    label: 'المحل متاح دلوقتي',
    sub: 'بنرد عليك في أقرب وقت',
    bg: '#E8F7EE',
    fg: '#14532D',
    dot: '#16A34A'
  },
  busy: {
    label: 'المحل مشغول شوية',
    sub: 'ممكن الرد يتأخر',
    bg: '#FEF3C7',
    fg: '#78350F',
    dot: '#D97706'
  },
  closed: {
    label: 'المحل خارج الخدمة دلوقتي',
    sub: 'ابعت طلبك وهنرد أول ما نرجع',
    bg: '#F1EFEA',
    fg: '#3A3F46',
    dot: '#6B7178'
  }
};
export const DEVICE_TYPES = ['iPhone', 'Android', 'أخرى'];
export function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d;
}
export function waLink(settings, text) {
  if (!settings || settings.contactWa === false) return '';
  const d = waDigits(settings.whatsappNumber);
  if (d.length < 10) return '';
  return `https://wa.me/${d}?text=${encodeURIComponent(text || '')}`;
}
export function callLink(settings) {
  if (!settings || settings.contactCall === false) return '';
  const n = String(settings.callNumber || settings.whatsappNumber || '').replace(/[^\d+]/g, '');
  return n.length >= 8 ? `tel:${n}` : '';
}
export function technicianList(settings) {
  const raw = settings && settings.technicians;
  const arr = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.values(raw) : [];
  return arr.filter(t => t && t.on !== false).map(t => ({
    name: String(t.name || '').trim(),
    role: String(t.role || '').trim(),
    phone: String(t.phone || '').replace(/[^\d+]/g, ''),
    wa: String(t.wa || t.phone || '').replace(/[^\d+]/g, '')
  })).filter(t => t.name && (t.phone.length >= 8 || t.wa.length >= 8));
}
export function techWaLink(t, text) {
  const d = waDigits(t.wa);
  return d.length >= 10 ? `https://wa.me/${d}?text=${encodeURIComponent(text || '')}` : '';
}
export const NETWORKS = ['فودافون', 'أورانج', 'اتصالات', 'وي'];
export const AMOUNTS = [10, 20, 50, 100];
export const PAY_METHODS = [{
  id: 'wallet',
  title: 'محفظة إلكترونية',
  desc: 'تحويل فودافون كاش / أورانج موني على رقم المحل'
}, {
  id: 'instapay',
  title: 'انستاباي',
  desc: 'تحويل لحظي على رقم المحل'
}, {
  id: 'cash',
  title: 'كاش في المحل',
  desc: 'تدفع عند الاستلام أو التنفيذ'
}];
export function optimizedImage(url) {
  if (!url) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/f_auto,q_auto,w_600/');
  }
  return url;
}
export function thumbImage(url) {
  if (!url) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/f_auto,q_auto,w_400/');
  }
  return url;
}
export function fullImage(url) {
  if (!url) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/f_auto,q_auto,w_1000/');
  }
  return url;
}
export function bannerImage(url) {
  if (!url) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/f_auto,q_auto,w_900/');
  }
  return url;
}
export function telLink(code) {
  return 'tel:' + String(code || '').replace(/#/g, '%23');
}
export function fillCode(code, vals) {
  let ok = true;
  const out = String(code || '').replace(/\{(\w+)\}/g, (m, k) => {
    const v = String(vals && vals[k] || '').replace(/\D/g, '');
    if (!v) ok = false;
    return v;
  });
  return ok ? out : '';
}
export const codeParams = code => [...String(code || '').matchAll(/\{(\w+)\}/g)].map(m => m[1]);
export function fmtPrice(v) {
  const s = String(v ?? '').trim();
  if (!/^[\d,٬\s.]+$/.test(s)) return s;
  const clean = s.replace(/[,٬\s]/g, '');
  const dot = clean.indexOf('.');
  const int = dot === -1 ? clean : clean.slice(0, dot);
  if (!int) return s;
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dot === -1 ? grouped : grouped + clean.slice(dot);
}
