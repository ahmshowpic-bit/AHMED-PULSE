// تسجيل إشعارات العروض (FCM Web Push) — التوكن بيتخزن في pushTokens في قاعدة البيانات
// واللوحة بتبعت من خلال فانكشن على Vercel فيها سر الخدمة (مش في كود التطبيق).
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db, ref, set, get, messaging, getToken } from './firebase';

export const isNative = () => { try { return Capacitor.isNativePlatform(); } catch (e) { return false; } };

async function saveToken(token, visitorId, name, platform) {
  const key = btoa(token).replace(/[+/=]/g, '');
  await set(ref(db, `pushTokens/${key}`), { token, visitorId: visitorId || '', name: name || '', platform, updatedAt: Date.now() });
}

// إشعارات أصلية (FCM) جوه تطبيق الأندرويد نفسه
async function enableNative(visitorId, name) {
  const perm = await PushNotifications.requestPermissions();
  try { localStorage.setItem(PUSH_KEY, 'asked'); } catch (e) { /* تجاهل */ }
  if (perm.receive !== 'granted') { try { localStorage.setItem(PUSH_KEY, 'off'); } catch (e) { /* تجاهل */ } return 'denied'; }
  try { await PushNotifications.createChannel({ id: 'offers_v2', name: 'العروض', sound: 'store_chime', description: 'عروض وإشعارات المتخصص', importance: 5, visibility: 1, vibration: true, lights: true }); } catch (e) { /* تجاهل */ }
  const tokenP = new Promise((resolve) => {
    const t = setTimeout(() => resolve(''), 15000);
    PushNotifications.addListener('registration', (r) => { clearTimeout(t); resolve(r.value || ''); });
    PushNotifications.addListener('registrationError', () => { clearTimeout(t); resolve(''); });
  });
  await PushNotifications.register();
  const token = await tokenP;
  if (!token) return 'failed';
  await saveToken(token, visitorId, name, 'android-native');
  try { localStorage.setItem(PUSH_KEY, 'on'); } catch (e) { /* تجاهل */ }
  return 'on';
}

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
    if (isNative()) return await enableNative(visitorId, name);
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

// لما التطبيق مفتوح، أندرويد ما بيعرضش إشعار FCM لوحده — بنعرضه إحنا كإشعار محلي بنفس القناة والأيقونة
export function initNativeForeground() {
  if (!isNative()) return;
  try {
    PushNotifications.addListener('pushNotificationReceived', async (n) => {
      try {
        await LocalNotifications.schedule({
          notifications: [{
            id: Math.floor(Date.now() % 2147483000),
            title: n.title || 'المتخصص Store',
            body: n.body || '',
            channelId: 'offers_v2',
            smallIcon: 'ic_stat_notify',
            iconColor: '#D64F0A',
          }],
        });
      } catch (e) { /* تجاهل */ }
    });
  } catch (e) { /* تجاهل */ }
}

// طلب الإذن تلقائي في التطبيق الأصلي: بنسأل أندرويد نفسه (مش علامة مخزنة) ونكرر لما التطبيق يرجع للواجهة
let autoBusy = false;
export async function autoPush(visitorId, name) {
  if (!isNative() || !visitorId || autoBusy) return;
  autoBusy = true;
  try {
    const cur = await PushNotifications.checkPermissions();
    if (cur.receive === 'denied') return;
    const r = await enableNative(visitorId, name); // بيطلب الإذن لو لسه، وبيسجل التوكن بعد الموافقة
    if (r === 'on') { try { window.dispatchEvent(new Event('pushchange')); } catch (e) { /* تجاهل */ } }
  } catch (e) { /* تجاهل */ } finally { autoBusy = false; }
}
