// Trader system — pure core logic (no Firebase imports, unit-testable).
// Decision (Ahmed, 27 Dec 2026): trader registers with a Google account and
// his data is tied to that account, so deleting/reinstalling the app and
// signing in again with the same Google account restores everything.
// v1 model: shopId === trader's Google UID (one shop per trader account).
// This makes recovery deterministic and tenant isolation rules simple:
// the owner of shops/{shopId} is exactly the user whose uid === shopId.

export const DEFAULT_PERMISSIONS = Object.freeze({
  showPrice: true,
  showSpecs: true,
  showStock: true,   // متوفر/خلص
  showQty: false,    // الكمية بالرقم
  showCost: false,   // التكلفة — مقفولة افتراضيًا، وفي عقدة منفصلة أصلًا
  showProfit: false, // المكسب — مقفول افتراضيًا
  sendQuote: true,
});

// Join code: short, unambiguous alphabet (no 0/O/1/I) for dictation in shop.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function makeJoinCode(random = Math.random, length = 6) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  }
  return code;
}
export function normalizeJoinCode(input) {
  return String(input || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}
export function isValidJoinCode(input) {
  const code = normalizeJoinCode(input);
  return code.length === 6 && [...code].every((c) => CODE_ALPHABET.includes(c));
}

// Tenant paths. Every record lives under its shop; nothing is shared.
export const paths = {
  user: (uid) => `users/${uid}`,
  shop: (shopId) => `shops/${shopId}`,
  profile: (shopId) => `shops/${shopId}/profile`,
  permissions: (shopId) => `shops/${shopId}/permissions`,
  members: (shopId) => `shops/${shopId}/members`,
  member: (shopId, uid) => `shops/${shopId}/members/${uid}`,
  products: (shopId) => `shops/${shopId}/products`,
  product: (shopId, id) => `shops/${shopId}/products/${id}`,
  // Cost/profit live in a SEPARATE owner-only node: RTDB rules cannot hide
  // fields inside a node a user may read, so separation is the guarantee.
  productPrivate: (shopId, id) => `shops/${shopId}/productsPrivate/${id}`,
  // Server-level hide (Ahmed approved recommendation, 27 Dec 2026): hidden
  // products live in an owner-only node, so they never reach employee
  // devices at all — not merely hidden in the UI.
  productsHidden: (shopId) => `shops/${shopId}/productsHidden`,
  productHidden: (shopId, id) => `shops/${shopId}/productsHidden/${id}`,
  sales: (shopId) => `shops/${shopId}/sales`,
  salesBySeller: (shopId, uid) => `shops/${shopId}/salesBySeller/${uid}`,
  // Individual devices: stock is a COUNT of device records, never a qty
  // number. Each purchase adds exactly one device (Ahmed, 27 Dec 2026).
  devices: (shopId) => `shops/${shopId}/devices`,
  device: (shopId, id) => `shops/${shopId}/devices/${id}`,
  purchases: (shopId) => `shops/${shopId}/purchases`,
  purchase: (shopId, id) => `shops/${shopId}/purchases/${id}`,
  purchasesByBuyer: (shopId, uid) => `shops/${shopId}/purchasesByBuyer/${uid}`,
  // Purchase cost: separate owner-only node, same logic as productsPrivate.
  purchasePrivate: (shopId, id) => `shops/${shopId}/purchasesPrivate/${id}`,
  purchasePrivateByBuyer: (shopId, uid, id) =>
    `shops/${shopId}/purchasesPrivateByBuyer/${uid}/${id}`,
  joinCode: (code) => `joinCodes/${normalizeJoinCode(code)}`,
};

// What a sales employee may see of a product, per trader permissions.
// NOTE: this is UI shaping only. The hard guarantee is server rules:
// productsPrivate is owner-only, so cost/profit never reach the device.
// Stock = number of individual available devices of this model.
// devices: map/object of device records (or array). Pending-approval and
// sold/rejected devices never count.
export function countAvailableDevices(devices, productId) {
  return Object.values(devices || {}).filter(
    (d) => d && d.status === 'available' &&
      (productId == null || d.productId === productId)).length;
}
// Text + details only (Ahmed, 27 Dec 2026): NO photos anywhere in this
// system. Image fields are rejected, never stored or shown.
export const IMAGE_FIELDS = ['image', 'imagePublicId', 'photo', 'photoURL', 'imageUrl', 'images'];
export function findImageField(record) {
  return IMAGE_FIELDS.find((f) => record && record[f] != null) || null;
}
export function validateProduct(product) {
  if (!product || !String(product.name || '').trim()) return 'missing product name';
  const img = findImageField(product);
  if (img) return `no photos: ${img} is not allowed, text and details only`;
  for (const f of ['section', 'category', 'specs', 'warranty', 'notes']) {
    if (product[f] != null && typeof product[f] !== 'string') return `${f} must be text`;
  }
  return null;
}
export function productForSales(product, permissions = DEFAULT_PERMISSIONS, devices = {}) {
  if (!product || product.visibleToSales === false) return null;
  const view = { id: product.id, name: product.name,
    section: product.section || '', category: product.category || '' };
  if (permissions.showPrice) view.price = product.price;
  if (permissions.showSpecs) {
    view.specs = product.specs || ''; view.warranty = product.warranty || '';
    view.notes = product.notes || '';
  }
  const stockCount = countAvailableDevices(devices, product.id);
  if (permissions.showStock) view.inStock = stockCount > 0;
  if (permissions.showQty) view.stockCount = stockCount;
  view.canSendQuote = !!permissions.sendQuote;
  return view;
}

// Per-employee performance: units sold, value, target progress, ranking.
export function performanceBySeller(members = {}, sales = {}) {
  const rows = Object.entries(members)
    .filter(([, m]) => m && m.role === 'sales')
    .map(([uid, m]) => ({
      uid, name: m.name || '', active: m.active === true,
      targetMonthly: m.targetMonthly || 0, units: 0, value: 0,
    }));
  const byUid = new Map(rows.map((r) => [r.uid, r]));
  for (const sale of Object.values(sales || {})) {
    const row = sale && byUid.get(sale.sellerUid);
    if (!row) continue;
    row.units += 1; // each sale is one specific device
    row.value += sale.priceAtSale || 0;
  }
  for (const row of rows) {
    row.targetPct = row.targetMonthly > 0
      ? Math.round((row.units / row.targetMonthly) * 100) : null;
  }
  return rows.sort((a, b) => b.units - a.units || b.value - a.value);
}

// A sale sells ONE specific device (by deviceId), never a quantity.
export function validateSale(sale, sellerUid) {
  if (!sale || !sale.deviceId) return 'missing device';
  if (sale.qty != null) return 'no quantity: sell one specific device';
  if (!(sale.priceAtSale >= 0)) return 'priceAtSale required';
  if (sale.sellerUid !== sellerUid) return 'sale must be recorded under own uid';
  return null;
}

// --- Per-employee permissions (Ahmed, 27 Dec 2026) ---
// Owner grants/revokes per employee: sales, purchasing, or both.
// Cost entry/view are separate explicit grants, off by default.
export const DEFAULT_MEMBER_PERMISSIONS = Object.freeze({
  sales: true,        // sell + record sales
  purchasing: false,  // add purchases for the trader
  enterCost: false,   // may type purchase cost when recording a purchase
  viewCost: false,    // may see purchase costs afterwards
});
export function normalizeMemberPermissions(perms) {
  const p = { ...DEFAULT_MEMBER_PERMISSIONS, ...(perms || {}) };
  for (const k of Object.keys(DEFAULT_MEMBER_PERMISSIONS)) p[k] = p[k] === true;
  // Viewing/entering cost is meaningless without purchasing; keep grants
  // explicit but do not auto-enable purchasing from a cost grant.
  return p;
}
export function memberPermissions(member) {
  if (!member) return normalizeMemberPermissions({ sales: false });
  if (member.role === 'owner') {
    return { sales: true, purchasing: true, enterCost: true, viewCost: true };
  }
  // Legacy members (pre-permissions) keep selling, never gain purchasing.
  return normalizeMemberPermissions(member.permissions);
}
export const canSell = (member) => member?.active === true && memberPermissions(member).sales;
export const canPurchase = (member) =>
  member?.active === true && memberPermissions(member).purchasing;

// Purchase entry by a permitted employee (Ahmed, 27 Dec 2026): NO quantity,
// NO batch. Each purchase is ONE device at its OWN purchase price.
// Model name required; productId optional link to the catalog model;
// IMEI/serial and condition/notes optional. The purchase price is NOT part
// of the public purchase record; it goes to the owner-only
// purchasesPrivate node (enterCost/viewCost grants unchanged).
export function validatePurchase(purchase, buyerUid) {
  if (!purchase || !String(purchase.model || '').trim()) return 'missing model';
  if (purchase.qty != null) return 'no quantity: one device per purchase';
  const img = findImageField(purchase);
  if (img) return `no photos: ${img} is not allowed, text and details only`;
  if (purchase.buyerUid !== buyerUid) return 'purchase must be recorded under own uid';
  for (const f of ['imei', 'serial', 'condition', 'notes', 'supplierNote']) {
    if (purchase[f] != null && typeof purchase[f] !== 'string') return `${f} must be text`;
  }
  return null;
}
export function validatePurchaseCost(cost) {
  if (cost == null) return null;
  if (!(cost.purchasePrice >= 0)) return 'purchasePrice required';
  return null;
}
// Duplicate guard: same IMEI/serial already in this shop's devices.
export function findDeviceByImei(devices, imei) {
  const needle = String(imei || '').trim();
  if (!needle) return null;
  return Object.entries(devices || {}).find(
    ([, d]) => d && (String(d.imei || '').trim() === needle ||
      String(d.serial || '').trim() === needle))?.[0] || null;
}
// What the buying employee may see of a purchase afterwards: its purchase
// price only with an explicit viewCost grant (rules enforce same split).
export function purchaseForEmployee(purchase, cost, member) {
  if (!purchase) return null;
  const view = { ...purchase };
  delete view.purchasePrice;
  if (cost && memberPermissions(member).viewCost) {
    view.purchasePrice = cost.purchasePrice;
  }
  return view;
}
// Device lifecycle: pending (awaiting owner approval, not in stock) ->
// available (approved, counted in stock) -> sold; or rejected.
export const deviceStatusAfterReview = (approve) => (approve ? 'available' : 'rejected');

// What sales may see of an individual device: rich text details only
// (model, specs via catalog product, condition, IMEI/serial, notes),
// price per shop permissions. No photo field exists to show.
export function deviceForSales(device, product, permissions = DEFAULT_PERMISSIONS) {
  if (!device || device.status !== 'available') return null;
  const view = { id: device.id, model: device.model,
    imei: device.imei || '', serial: device.serial || '',
    condition: device.condition || '', notes: device.notes || '' };
  if (product) {
    view.section = product.section || ''; view.category = product.category || '';
    if (permissions.showPrice) view.price = product.price;
    if (permissions.showSpecs) {
      view.specs = product.specs || ''; view.warranty = product.warranty || '';
    }
  }
  view.canSendQuote = !!permissions.sendQuote;
  return view;
}
