import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './fonts.css';
import './styles.css';
import { initNativeForeground } from './push';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// طلب تخزين دائم: يخلي المتصفح ميمسحش الكاش ولا الصور تلقائيًا (زي فيسبوك).
// بنسجّل النتيجة (ad:persist) عشان التقرير يوضح إذا كان التخزين محمي فعلاً على الجهاز.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().then((ok) => {
    try { localStorage.setItem('ad:persist', ok ? '1' : '0'); } catch (e) { /* تجاهل */ }
  }).catch((e) => { console.warn('persist', e); });
}

initNativeForeground();

// دخول ناعم: شاشة البداية بتختفي لما التطبيق يرسم أول شاشة فعلاً (App بينده window.__appPainted)،
// مش بعد وقت ثابت. ولما التطبيق يرجع من الخلفية مبنتعادش الشاشة كلها.
(function smoothLaunch() {
  const boot = document.getElementById('boot');
  const root = document.getElementById('root');
  if (!boot || !root) return;
  const START = Date.now();
  const MIN_MS = 1600; // أقل مدة تظهر فيها شاشة البداية: تاخد راحتها ومتغمزش
  const MAX_MS = 6000; // أمان: مهما حصل الشاشة متفضلش مفتوحة
  let hidden = false;
  let timer = null;
  const hideBoot = () => {
    if (hidden) return;
    const left = MIN_MS - (Date.now() - START);
    if (left > 0) { clearTimeout(timer); timer = setTimeout(hideBoot, left); return; }
    hidden = true;
    boot.classList.add('hide');
    root.classList.remove('app-in'); void root.offsetWidth; root.classList.add('app-in');
    clearTimeout(timer);
    timer = setTimeout(() => boot.classList.add('gone'), 700);
  };
  window.__appPainted = hideBoot;
  setTimeout(hideBoot, MAX_MS); // أمان: مهما حصل الشاشة متتقفلش
})();
