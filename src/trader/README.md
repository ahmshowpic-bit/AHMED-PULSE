# سعّرها — واجهة الموظف داخل المتخصص (3.0 / versionCode 78)

التطبيق اتحوّل من داخله: نفس الحزمة `app.vercel.ahmed_pulse.twa`، نفس
اسم اللانشر «المتخصص»، نفس المحدّث الداخلي (`update/version.json` +
باتشات، `src/updater.js` + `UpdateGate` من غير تغيير)، نفس إعدادات
Firebase في `src/firebase.js` (اتضافت مساعدات Google Auth بس، ومنع
الدخول المجهول من الكتابة فوق جلسة Google المحفوظة).

## الوضع الحالي: تجريبي معلّم
من غير `VITE_TRADER_LIVE=1` التطبيق بيشتغل ببيانات مثال محلية
(`demo-data.js`) وبانر واضح «وضع تجريبي». لا لمس لبيانات حية ولا قواعد.
`update/version.json` لسه على 77 عمدًا: النشر محتاج APK موقّع بمفتاح
أحمد + باتش 77→78 بـ `tools/release.sh` (المفتاح مش موجود هنا).

## التفعيل الحي (بعد اعتماد أحمد)
1. اختبار `rules-trader-draft.json` بمحاكي Firebase ثم نشرها مدمجة مع
   القواعد الحية (ممنوع نشر `merged-rules-v3.json` نهائيًا).
2. تفعيل Google كمزود دخول في Firebase Auth + بصمة SHA-1 لمفتاح
   التوقيع في إعدادات تطبيق أندرويد (لدخول Google الأصلي).
3. بناء بـ `VITE_TRADER_LIVE=1` ثم `cap sync` ثم إصدار موقّع.

## ملحوظات تنفيذ
- الموظف لا يشترك أبدًا في `productsPrivate`/`productsHidden`/
  `purchasesPrivate`: المخفي والتكلفة والمكسب ما بيوصلوا للجهاز.
  تكلفة مشترياته هو بس (`purchasesPrivateByBuyer`) لو معاه `viewCost`.
- دخول Google أصليًا عبر `@capacitor-firebase/authentication@6.3.1`
  (متوافق Capacitor 6؛ peer الـ firebase JS اختياري واتثبت
  `--legacy-peer-deps` لأننا بناخد ID token بس لSDK الحالي 12).
  في الويب: `signInWithPopup`.
- مسح السيريال أصليًا ML Kit (`@capacitor-mlkit/barcode-scanning@6.2.0`)
  وبديل ويب ZXing/BarcodeDetector، مع فحص تكرار قبل الإرسال.
- إشعارات المحل: نفس تسجيل push الحالي، التوكن في
  `shops/{shopId}/pushTokens/{uid}` (`enableTraderPush` في `src/push.js`).
- أقسام الزبون القديمة لسه في `src/components/` لكن مش مستوردة،
  فمش داخلة البناء؛ حذفها خطوة تنضيف لاحقة بقرار أحمد.
