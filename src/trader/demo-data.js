// بيانات تجريبية للعرض فقط — أسماء وأسعار مثال، ليست بيانات عملاء حقيقية.
export const demoShop = {
  shopName: 'محل مثال للتجربة', activity: 'موبايلات', joinCode: 'SAER42',
  plan: 'trial', activeUntil: null,
};
export const demoPermissions = {
  showPrice: true, showSpecs: true, showStock: true, showQty: true,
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
const P=(id,name,price,section,specs,warranty='سنة')=>({id,name:name+' (مثال)',price,section,category:section,specs,warranty,notes:'',visibleToSales:true});
export const demoProducts={
 p1:P('p1','Samsung Galaxy A55',18499,'جديد','256GB · 8GB RAM · أسود'),
 p2:P('p2','Samsung Galaxy A35',13999,'جديد','128GB · 8GB RAM · أزرق'),
 p3:P('p3','Xiaomi Redmi Note 13',9499,'جديد','256GB · 8GB RAM · أخضر'),
 p4:P('p4','Xiaomi Redmi 13C',6299,'جديد','128GB · 6GB RAM · أسود'),
 p5:P('p5','Realme 12 Pro',15999,'جديد','256GB · 8GB RAM · بيج'),
 p6:P('p6','Realme C67',8499,'جديد','256GB · 8GB RAM · ذهبي'),
 p7:P('p7','OPPO Reno 11',17499,'جديد','256GB · 12GB RAM · رمادي'),
 p8:P('p8','OPPO A58',7999,'جديد','128GB · 8GB RAM · أسود'),
 p9:P('p9','Honor X9b',15499,'جديد','256GB · 12GB RAM · برتقالي'),
 p10:P('p10','Infinix Hot 40i',5499,'جديد','128GB · 8GB RAM · أزرق'),
 p11:P('p11','iPhone 13',32999,'مستعمل','128GB · بطارية 89% · أبيض','ضمان محل'),
 p12:P('p12','Samsung Galaxy S23',28999,'مستعمل','256GB · 8GB RAM · كريمي','ضمان محل'),
 p13:{id:'p13',name:'جهاز مخفي (مثال)',price:15000,section:'جديد',category:'جديد',specs:'256GB',warranty:'سنة',notes:'مخفي عن السيلز',visibleToSales:false},
};
const D=(id,pid,cond='جديد')=>({id,model:demoProducts[pid].name,productId:pid,imei:'EXAMPLE-'+id.toUpperCase(),condition:cond,status:'available',addedBy:'owner1'});
export const demoDevices={
 d1:D('d1','p1'),d2:D('d2','p1'),d3:D('d3','p2'),d4:D('d4','p3'),d5:D('d5','p4'),
 d6:D('d6','p5'),d7:D('d7','p6'),d8:D('d8','p7'),d9:D('d9','p8'),d10:D('d10','p9'),
 d11:D('d11','p10'),d12:D('d12','p11','مستعمل - حالة ممتازة'),d13:D('d13','p12','مستعمل - حالة جيدة'),
};
export const demoPurchases={
 buy1:{id:'buy1',model:demoProducts.p8.name,productId:'p8',imei:'EXAMPLE-BUY1',condition:'مستعمل - حالة جيدة',supplierNote:'مورد مثال',buyerUid:'emp2',status:'pending',deviceId:'dx1',createdAt:Date.now()},
 buy2:{id:'buy2',model:demoProducts.p4.name,productId:'p4',imei:'EXAMPLE-BUY2',condition:'جديد',supplierNote:'مورد مثال',buyerUid:'emp2',status:'approved',deviceId:'dx2',createdAt:Date.now()},
};
const S=(id,pid,uid)=>({id,deviceId:'old-'+id,model:demoProducts[pid].name,priceAtSale:demoProducts[pid].price,sellerUid:uid});
export const demoSales={s1:S('s1','p3','emp2'),s2:S('s2','p6','emp2'),s3:S('s3','p8','emp2'),s4:S('s4','p10','emp2'),s5:S('s5','p2','emp1')};
