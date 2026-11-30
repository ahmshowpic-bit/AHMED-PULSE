// القيم الافتراضية اللي بتشتغل لو قاعدة البيانات فاضية.
// الأدمن يقدر يعدل كل ده من اللوحة (بتتخزن في settings و codes).

export const DEFAULT_SETTINGS = {
  storeName: 'المتخصص Store',
  welcome: 'كل اللي موبايلك محتاجه، في مكان واحد',
  heroBadge: 'عرض الأسبوع',
  heroTitle: 'صيانة في نفس اليوم',
  heroText: 'سِّلم موبايلك واستلمه في نفس اليوم، وخصم 20% على الشاشات',
  walletNumber: '', // رقم محفظة المحل — بيتحط من اللوحة
  whatsappNumber: '', // رقم واتساب المحل — بيتحط من اللوحة
};

// شبكات الموبايل
export const NETWORKS = ['فودافون', 'أورانج', 'اتصالات', 'وي'];

// مبالغ الشحن السريعة
export const AMOUNTS = [10, 20, 50, 100];

// طرق الدفع المعروضة للزبون
export const PAY_METHODS = [
  { id: 'wallet', title: 'محفظة إلكترونية', desc: 'تحويل فودافون كاش / أورانج موني على رقم المحل' },
  { id: 'instapay', title: 'انستاباي', desc: 'تحويل لحظي على رقم المحل' },
  { id: 'cash', title: 'كاش في المحل', desc: 'تدفع عند الاستلام أو التنفيذ' },
];

// قالب كود التحويل للمحل لكل شبكة: {wallet} بيتستبدل برقم المحفظة من اللوحة.
// لو القالب فاضي، التحويل بيتم من قائمة الشبكة (مفيش كود مباشر).
export const TRANSFER_TEMPLATES = {
  'فودافون': '*9*7*{wallet}*',
  'أورانج': '',
  'اتصالات': '',
  'وي': '',
};

// الأكواد الافتراضية لكل شبكة (متحققة من مصادر رسمية نوفمبر 2026).
// اللوحة فيها زر "استرجاع الأكواد الافتراضية" بيزرعها في قاعدة البيانات.
export const DEFAULT_CODES = {
  'فودافون': [
    { label: 'معرفة رصيدك', code: '*868*1#' },
    { label: 'رصيد فودافون كاش', code: '*9*13#' },
    { label: 'تحويل فودافون كاش', code: '*9*7#' },
    { label: 'شحن كارت', code: '*858#' },
    { label: 'معرفة رقمك', code: '*878#' },
  ],
  'أورانج': [
    { label: 'معرفة رصيدك', code: '#100#' },
    { label: 'أورانج كاش (القائمة)', code: '#7115#' },
    { label: 'باقات الإنترنت', code: '#222#' },
  ],
  'اتصالات': [
    { label: 'معرفة رصيدك', code: '*555#' },
    { label: 'شحن كارت', code: '*555#' },
    { label: 'تحويل رصيد', code: '*770#' },
    { label: 'اتصالات كاش — تحويل', code: '*777*1#' },
    { label: 'رصيد اتصالات كاش', code: '*777*4#' },
    { label: 'معرفة رقمك', code: '*947#' },
  ],
  'وي': [
    { label: 'معرفة رصيدك', code: '*550#' },
    { label: 'شحن كارت', code: '*555#' },
    { label: 'تحويل رصيد', code: '*551#' },
    { label: 'المتبقي من الباقة', code: '*414#' },
    { label: 'محفظة WE Pay (القائمة)', code: '*7#' },
    { label: 'معرفة رقمك', code: '*688#' },
  ],
};

// تحويل رابط Cloudinary لنسخة مضغوطة سريعة
export function optimizedImage(url) {
  if (!url) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/f_auto,q_auto,w_600/');
  }
  return url;
}

// روابط الاتصال بالأكواد: علامة # لازم تتعملها encode كـ %23
export function telLink(code) {
  return 'tel:' + String(code || '').replace(/#/g, '%23');
}

// تنسيق السعر بفاصلة الآلاف: 80000 ← 80,000 (يقبل رقم أو نص رقمي، وغير الرقمي يرجع زي ما هو)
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
