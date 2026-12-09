// المنتج اللي بيتباع: مبيتمسحش من الداتابيز على طول. بياخد sold + soldAt،
// ويفضل ظاهر في التطبيق بشعار «تم البيع» ٣ أيام من soldAt، وبعدها يختفي من كل القوايم.
// الفلترة على العميل عشان تشتغل كمان مع الداتا المتخزنة من غير نت.
export const SOLD_MS = 72 * 60 * 60 * 1000;

export const isSold = (p) => !!(p && p.sold);

// انتهت مدة العرض؟ لو soldAt لسه موصلش بنسيبه ظاهر (أحسن من إنه يختفي غلط)
export function soldExpired(p, now = Date.now()) {
  if (!isSold(p)) return false;
  const t = Number(p.soldAt);
  if (!t) return false;
  return now - t > SOLD_MS;
}

// القوايم كلها (الرئيسية، الأقسام، البحث) بتاخد المنتجات من هنا
export const visibleProducts = (list, now = Date.now()) => (list || []).filter((p) => !soldExpired(p, now));

// الأيام الفاضلة من مدة الـ ٣ أيام (للعرض في اللوحة)
export const soldDaysLeft = (p, now = Date.now()) => {
  const t = Number(p && p.soldAt);
  if (!t) return 3;
  return Math.max(0, Math.ceil((t + SOLD_MS - now) / (24 * 60 * 60 * 1000)));
};
