// بيانات تجريبية للعرض فقط — ليست بيانات عملاء حقيقية.
export const demoShop = {
  shopName: 'محل مثال للتجربة',
  activity: 'موبايلات',
  joinCode: 'DEMO42',
  plan: 'trial',
  activeUntil: null,
};
export const demoPermissions = {
  showPrice: true, showSpecs: true, showStock: true, showQty: false,
  showCost: false, showProfit: false, sendQuote: true,
};
export const demoMembers = {
  owner1: { name: 'التاجر (مثال)', role: 'owner', active: true, targetMonthly: 0,
    permissions: { sales: true, purchasing: true, enterCost: true, viewCost: true } },
  emp1: { name: 'موظف بيع (مثال)', role: 'sales', active: true, targetMonthly: 50,
    permissions: { sales: true, purchasing: false, enterCost: false, viewCost: false } },
  emp2: { name: 'موظف بيع وشراء (مثال)', role: 'sales', active: true, targetMonthly: 40,
    permissions: { sales: true, purchasing: true, enterCost: true, viewCost: false } },
  emp3: { name: 'موظف جديد (مثال)', role: 'sales', active: false, targetMonthly: 0,
    permissions: { sales: true, purchasing: false, enterCost: false, viewCost: false } },
};
export const demoProducts = {
  p1: { id: 'p1', name: 'هاتف مثال A', price: 8500, section: 'جديد', category: 'متوسط',
    specs: '128GB / 8GB RAM', warranty: 'سنة', notes: '', visibleToSales: true },
  p2: { id: 'p2', name: 'هاتف مثال B', price: 6200, section: 'جديد', category: 'اقتصادي',
    specs: '64GB / 4GB RAM', warranty: 'سنة', notes: '', visibleToSales: true },
  p3: { id: 'p3', name: 'هاتف مثال مخفي', price: 15000, section: 'جديد', category: 'عالي',
    specs: '256GB / 12GB RAM', warranty: 'سنتين', notes: 'مخفي عن السيلز من السيرفر', visibleToSales: false },
};
export const demoDevices = {
  d1: { id: 'd1', model: 'هاتف مثال A', productId: 'p1', imei: 'EXAMPLE-001', condition: 'جديد', status: 'available', addedBy: 'owner1' },
  d2: { id: 'd2', model: 'هاتف مثال A', productId: 'p1', imei: 'EXAMPLE-002', condition: 'جديد', status: 'available', addedBy: 'owner1' },
  d3: { id: 'd3', model: 'هاتف مثال B', productId: 'p2', imei: 'EXAMPLE-003', condition: 'مستعمل - حالة ممتازة', status: 'available', addedBy: 'emp2' },
};
export const demoPurchases = {
  buy1: { id: 'buy1', model: 'هاتف مثال B', productId: 'p2', imei: 'EXAMPLE-004',
    condition: 'مستعمل - حالة جيدة', supplierNote: 'مورد مثال', buyerUid: 'emp2',
    status: 'pending', deviceId: 'd4', createdAt: Date.now() },
};
export const demoSales = {
  s1: { id: 's1', deviceId: 'old1', model: 'هاتف مثال A', priceAtSale: 8500, sellerUid: 'emp1' },
  s2: { id: 's2', deviceId: 'old2', model: 'هاتف مثال B', priceAtSale: 6200, sellerUid: 'emp1' },
  s3: { id: 's3', deviceId: 'old3', model: 'هاتف مثال A', priceAtSale: 8500, sellerUid: 'emp2' },
};
