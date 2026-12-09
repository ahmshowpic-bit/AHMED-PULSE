import React, { useEffect, useState } from 'react';

// أيفون: التطبيق بيشتغل كموقع على الشاشة الرئيسية. الإشعارات على الأيفون بتشتغل بس بعد الإضافة للشاشة الرئيسية.
export function isIos() {
  try {
    const ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  } catch (e) { return false; }
}
export function isStandalone() {
  try { return window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; }
}
export const iosNeedsInstall = () => isIos() && !isStandalone();

const KEY = 'store_ios_hint_closed';

export default function IosHint() {
  const [show, setShow] = useState(() => {
    if (!iosNeedsInstall()) return false;
    try { return localStorage.getItem(KEY) !== '1'; } catch (e) { return true; }
  });
  useEffect(() => {
    const open = () => { if (iosNeedsInstall()) setShow(true); };
    window.addEventListener('iosHint', open);
    return () => window.removeEventListener('iosHint', open);
  }, []);
  if (!show) return null;
  const close = () => { try { localStorage.setItem(KEY, '1'); } catch (e) { /* تجاهل */ } setShow(false); };
  return (
    <div className="ioshint" role="dialog">
      <div className="ioshint-box">
        <b>ضيف التطبيق على الشاشة الرئيسية</b>
        <p>عشان يشتغل زي التطبيق بالظبط وتوصلك الإشعارات على الأيفون:</p>
        <ol>
          <li>اضغط على زرار المشاركة <span className="ioshint-ic">⬆︎</span> اللي في شريط سفاري تحت.</li>
          <li>اختار «إضافة إلى الشاشة الرئيسية» وبعدين «إضافة».</li>
          <li>افتح التطبيق من الأيقونة الجديدة، وادوس على الجرس 🔔 وسمح بالإشعارات.</li>
        </ol>
        <button className="btn" onClick={close}>تمام</button>
      </div>
    </div>
  );
}
