export const SOLD_MS = 72 * 60 * 60 * 1000;
export const isSold = p => !!(p && p.sold);
export function soldExpired(p, now = Date.now()) {
  if (!isSold(p)) return false;
  const t = Number(p.soldAt);
  if (!t) return false;
  return now - t > SOLD_MS;
}
export const visibleProducts = (list, now = Date.now()) => (list || []).filter(p => !soldExpired(p, now));
export const soldDaysLeft = (p, now = Date.now()) => {
  const t = Number(p && p.soldAt);
  if (!t) return 3;
  return Math.max(0, Math.ceil((t + SOLD_MS - now) / (24 * 60 * 60 * 1000)));
};
