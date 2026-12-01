// تسجيل إشعارات العروض (FCM Web Push) — التوكن بيتخزن في pushTokens في قاعدة البيانات
// واللوحة بتبعت من خلال فانكشن على Vercel فيها سر الخدمة (مش في كود التطبيق).
import { db, ref, set, get, messaging, getToken } from './firebase';

// موقع الويب: مفيش تطبيق أصلي هنا (الأندرويد له كود منفصل)
export const isNative = () => false;

const PUSH_KEY = 'store_push_state'; // asked / on / off

export function pushState() {
  try { return localStorage.getItem(PUSH_KEY) || ''; } catch (e) { return ''; }
}

// هل الإشعارات شغالة على الجهاز ده؟
export function pushEnabled() {
  try { return localStorage.getItem(PUSH_KEY) === 'on'; } catch (e) { return false; }
}

// طلب الإذن وتسجيل التوكن — بيتنده لما العميل يدوس الجرس أو بعد أول طلب.
// الـ VAPID key بيتقري من settings/vapidKey (بيتسجل من اللوحة)، ومش محفوظ في الكود.
export async function enablePush(visitorId, name) {
  try {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
    const perm = await Notification.requestPermission();
    try { localStorage.setItem(PUSH_KEY, 'asked'); } catch (e) { /* تجاهل */ }
    if (perm !== 'granted') { try { localStorage.setItem(PUSH_KEY, 'off'); } catch (e) { /* تجاهل */ } return 'denied'; }

    const keySnap = await get(ref(db, 'settings/vapidKey'));
    const vapidKey = keySnap.exists() ? keySnap.val() : '';
    if (!vapidKey) return 'no-key';

    const msg = await messaging;
    if (!msg) return 'unsupported';
    const reg = await navigator.serviceWorker.getRegistration();
    const token = await getToken(msg, { vapidKey, serviceWorkerRegistration: reg });
    if (!token) return 'failed';

    // نفس طريقة الأندرويد: مفتاح ثابت لكل جهاز (visitorId) فالتسجيل التاني بيستبدل القديم
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const key = visitorId ? String(visitorId).replace(/[.#$\[\]/]/g, '_') : btoa(token).replace(/[+/=]/g, '');
    await set(ref(db, `pushTokens/${key}`), {
      token,
      visitorId: visitorId || '',
      name: name || '',
      platform: ios ? 'ios-web' : 'web',
      updatedAt: Date.now(),
    });
    try { localStorage.setItem(PUSH_KEY, 'on'); } catch (e) { /* تجاهل */ }
    return 'on';
  } catch (e) {
    return 'failed';
  }
}

// موجودة بس عشان أي استدعاء قديم ما يكسرش؛ الويب مش بيستخدمها
export function initNativeForeground() {}
export async function autoPush() {}
