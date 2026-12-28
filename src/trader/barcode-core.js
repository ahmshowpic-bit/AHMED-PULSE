// منطق نقي لاستخراج السيريال/IMEI من نص الباركود وفحص التكرار.

// استخراج IMEI (15 رقم) أو سيريال من نص الباركود المفكوك.
// ملصقات العلب غالبًا فيها IMEI1/IMEI2 أو S/N جنب الرقم، فبنلتقط المسمى أولًا.
export function extractSerial(raw) {
  if (!raw) return null;
  const text = String(raw).trim();
  if (!text) return null;

  const digitsOnly = (s) => s.replace(/\D/g, '');

  // IMEI مسمى: IMEI1: 35xxxx... أو IMEI 35...
  const labeledImei = text.match(/IMEI\s*[12]?\s*[:#]?\s*([0-9][0-9\s-]{13,20}[0-9])/i);
  if (labeledImei && digitsOnly(labeledImei[1]).length === 15) {
    return { value: digitsOnly(labeledImei[1]), kind: 'imei' };
  }
  // سيريال مسمى: S/N: R5CX... أو SN ...
  const labeledSerial = text.match(/(?:S\/N|SN|Serial(?:\s*No\.?)?)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9-]{4,29})/i);
  if (labeledSerial) {
    const v = labeledSerial[1].replace(/-/g, '').toUpperCase();
    if (v.length >= 5) return { value: v, kind: 'serial' };
  }
  // IMEI صريح: 15 رقم متصلة أو مفصولة بمسافات/شرط
  const imei = text.match(/(?:^|\D)(\d{15})(?:\D|$)/) ||
    text.match(/(?:^|\D)(\d{2}[\s-]\d{6}[\s-]\d{6}[\s-]\d)(?:\D|$)/);
  if (imei) return { value: digitsOnly(imei[1]), kind: 'imei' };
  // نص قصير نظيف = سيريال كما هو (باركود العلبة غالبًا السيريال نفسه)
  const cleaned = text.replace(/[\s-]/g, '').toUpperCase();
  if (/^[A-Z0-9]{5,30}$/.test(cleaned)) {
    return { value: cleaned, kind: /^\d{15}$/.test(cleaned) ? 'imei' : 'serial' };
  }
  return null;
}

export function findDuplicateSerial(devices, purchases, value) {
  if (!value) return null;
  const v = String(value).trim().toUpperCase();
  for (const d of Object.values(devices || {})) {
    const existing = String(d.imei || d.serial || '').trim().toUpperCase();
    if (existing && existing === v && d.status !== 'rejected') return d;
  }
  for (const p of Object.values(purchases || {})) {
    const existing = String(p.imei || p.serial || '').trim().toUpperCase();
    if (existing && existing === v && p.status !== 'rejected') return p;
  }
  return null;
}

// التعرف على الموديل من TAC (أول 8 أرقام من IMEI) بمطابقته مع أجهزة
// مسجلة قبل كده في نفس المحل — من غير أي جدول خارجي أو تخمين.
export function modelFromTac(devices, purchases, value) {
  const v = String(value || '').replace(/\D/g, '');
  if (v.length !== 15) return null;
  const tac = v.slice(0, 8);
  for (const d of [...Object.values(devices || {}), ...Object.values(purchases || {})]) {
    const existing = String(d.imei || '').replace(/\D/g, '');
    if (existing.length === 15 && existing.slice(0, 8) === tac && d.model) {
      return { model: d.model, productId: d.productId || null };
    }
  }
  return null;
}
