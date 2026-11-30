// تسجيل إشعارات العروض (FCM Web Push) — التوكن بيتخزن في pushTokens في قاعدة البيانات
// واللوحة بتبعت من خلال فانكشن على Vercel فيها سر الخدمة (مش في كود التطبيق).
import { db, ref, set, get, messaging, getToken } from './firebase';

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

    // التوكن نفسه هو المفتاح — مفيش تكرار، وأي تحديث بيكتب فوق القديم
    const key = btoa(token).replace(/[+/=]/g, '');
    await set(ref(db, `pushTokens/${key}`), {
      token,
      visitorId: visitorId || '',
      name: name || '',
      platform: 'twa',
      updatedAt: Date.now(),
    });
    try { localStorage.setItem(PUSH_KEY, 'on'); } catch (e) { /* تجاهل */ }
    return 'on';
  } catch (e) {
    return 'failed';
  }
}
