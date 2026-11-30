# المتخصص Store — تطبيق العملاء

تطبيق الويب بتاع المحل: الرئيسية، الأقسام، خدماتي (شحن رصيد/تجديد باقة/أكواد الشبكات)، طلباتي، وتواصل.

## التشغيل على Vercel

1. ارفع المجلد ده على GitHub.
2. في Vercel اعمل مشروع جديد من الريبو، واختار الفريمورك Vite (Vercel بيتعرف عليه لوحده).
3. حط متغيرات البيئة دي (نفس القيم اللي في الموقع القديم بالظبط):
   - VITE_FIREBASE_API_KEY
   - VITE_FIREBASE_AUTH_DOMAIN
   - VITE_FIREBASE_DATABASE_URL
   - VITE_FIREBASE_PROJECT_ID
   - VITE_FIREBASE_STORAGE_BUCKET
   - VITE_FIREBASE_MESSAGING_SENDER_ID
   - VITE_FIREBASE_APP_ID
   - VITE_FIREBASE_MEASUREMENT_ID
4. Deploy.

## تجربة محلية

```
npm install
cp .env.example .env   # وحط القيم
npm run dev
```

## ملاحظات

- نفس قاعدة بيانات Firebase القديمة. التطبيق بيضيف عقد جديدة (products, offers, requests, codes) جنب القديمة، ومش بيلمس أي حاجة قديمة.
- العميل بيكتب اسمه مرة واحدة أول ما يفتح، وبيتخزن على جهازه. لو شال التطبيق ورجعه هيكتبه تاني.
- صور المنتجات لينكات (من Cloudinary عن طريق اللوحة).
