// تسجيل إشعارات العروض (FCM Web Push) — التوكن بيتخزن في pushTokens في قاعدة البيانات
// واللوحة بتبعت من خلال فانكشن على Vercel فيها سر الخدمة (مش في كود التطبيق).
import { Capacitor, registerPlugin } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db, ref, set, get, messaging, getToken } from './firebase';
import { getDeviceModel } from './deviceInfo';

export const isNative = () => { try { return Capacitor.isNativePlatform(); } catch (e) { return false; } };

async function saveToken(token, visitorId, name, platform) {
  // مفتاح ثابت لكل تثبيت (visitorId): التسجيل التاني بيستبدل القديم بدل ما يضيف جهاز جديد
  const key = visitorId ? String(visitorId).replace(/[.#$\[\]/]/g, '_') : btoa(token).replace(/[+/=]/g, '');
  let deviceModel = '';
  try { deviceModel = await getDeviceModel(); } catch (e) { /* تجاهل */ }
  await set(ref(db, `pushTokens/${key}`), { token, visitorId: visitorId || '', name: name || '', platform, updatedAt: Date.now(), ...(deviceModel ? { deviceModel } : {}) });
}

// إشعارات أصلية (FCM) جوه تطبيق الأندرويد نفسه
async function enableNative(visitorId, name) {
  const perm = await PushNotifications.requestPermissions();
  try { localStorage.setItem(PUSH_KEY, 'asked'); } catch (e) { /* تجاهل */ }
  if (perm.receive !== 'granted') { try { localStorage.setItem(PUSH_KEY, 'off'); } catch (e) { /* تجاهل */ } return 'denied'; }
  try { await PushNotifications.createChannel({ id: 'offers_v3', name: 'العروض', sound: 'store_ding', description: 'عروض وإشعارات المتخصص', importance: 5, visibility: 1, vibration: true, lights: true }); } catch (e) { /* تجاهل */ }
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

    // التوكن نفسه هو المفتاح — مفيش تكرار، وأي تحديث بيكتب فوق القديم
    const key = btoa(token).replace(/[+/=]/g, '');
    let deviceModel = '';
    try { deviceModel = await getDeviceModel(); } catch (e) { /* تجاهل */ }
    await set(ref(db, `pushTokens/${key}`), {
      token,
      visitorId: visitorId || '',
      name: name || '',
      platform: 'twa',
      updatedAt: Date.now(),
      ...(deviceModel ? { deviceModel } : {}),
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
            channelId: 'offers_v3',
            smallIcon: 'ic_stat_notify',
            iconColor: '#D64F0A',
            extra: { dest: (n.data && n.data.dest) || '' },
          }],
        });
      } catch (e) { /* تجاهل */ }
    });
  } catch (e) { /* تجاهل */ }
}

let autoBusy = false;
let registeredThisSession = false;
function markOn() { registeredThisSession = true; try { window.dispatchEvent(new Event('pushchange')); } catch (e) { /* تجاهل */ } }

// تسجيل التوكن لو الإذن متاح — من غير أي سؤال. بتتنده لما التطبيق يرجع من الخلفية
// (يعني العميل راح فعّل الإشعارات من إعدادات الموبايل ورجع).
async function registerIfGranted(visitorId, name) {
  if (registeredThisSession) return;
  const cur = await PushNotifications.checkPermissions();
  if (!cur || cur.receive !== 'granted') return;
  const r = await enableNative(visitorId, name);
  if (r === 'on') markOn();
}

// أول ما المتجر يظهر بعد الترحيب: نسأل مرة واحدة بس. لو العميل رفض أو تخطى، مش بنسأل
// تاني من نفسنا (أندرويد بيقفل الحوار بعد مرتين) — السؤال التاني بيبقى الكارت بتاعنا
// اللي بيفتح إعدادات الإشعارات، وبيظهر بعد أول طلب أو رسالة.
export async function autoPush(visitorId, name) {
  if (!isNative() || !visitorId || autoBusy) return;
  autoBusy = true;
  try {
    if (pushState() === 'off') { await registerIfGranted(visitorId, name); return; }
    const cur = await PushNotifications.checkPermissions();
    if (!cur) return;
    if (cur.receive === 'denied') { try { localStorage.setItem(PUSH_KEY, 'off'); } catch (e) { /* تجاهل */ } return; }
    if (cur.receive === 'granted') { await registerIfGranted(visitorId, name); return; }
    const r = await enableNative(visitorId, name);
    if (r === 'on') markOn();
  } catch (e) { /* تجاهل */ } finally { autoBusy = false; }
}

// نفس الحاجة بس من غير أي سؤال — بتتنده لما التطبيق يرجع للواجهة
// (يعني العميل راح فعّل الإشعارات من إعدادات الموبايل ورجع).
export async function syncPush(visitorId, name) {
  if (!isNative() || !visitorId || autoBusy) return;
  autoBusy = true;
  try { await registerIfGranted(visitorId, name); } catch (e) { /* تجاهل */ } finally { autoBusy = false; }
}

// بعد أول طلب أو رسالة: لو الإذن مش شغال، بنعرض كارت بتاعنا مرة واحدة بس
// (أندرويد مش هيعرض حوار النظام تاني بعد رفضين).
const NUDGE_KEY = 'store_push_nudge';
export function noteSendForPush() {
  if (!isNative()) return;
  try { if (localStorage.getItem(NUDGE_KEY) === 'done') return; } catch (e) { return; }
  if (pushEnabled()) return;
  try { localStorage.setItem(NUDGE_KEY, 'done'); } catch (e) { /* تجاهل */ }
  try { window.dispatchEvent(new Event('pushnudge')); } catch (e) { /* تجاهل */ }
}

// لما العميل يدوس على إشعار (من FCM أو الإشعار المحلي): نوصله للصفحة المطلوبة (dest) لو موجودة
export function initNotificationTap(cb) {
  if (!isNative()) return;
  try {
    PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
      try { const d = a && a.notification && a.notification.data && a.notification.data.dest; if (d) cb(String(d)); } catch (e) { /* تجاهل */ }
    });
  } catch (e) { /* تجاهل */ }
  try {
    LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      try { const d = a && a.notification && a.notification.extra && a.notification.extra.dest; if (d) cb(String(d)); } catch (e) { /* تجاهل */ }
    });
  } catch (e) { /* تجاهل */ }
  // التطبيق كان مقفول: البلجن مابيشوفش الـlaunch intent، فبناخد الوجهة من الأب دوت نت
  try {
    const Updater = registerPlugin('Updater');
    Promise.resolve(Updater.launchDest()).then((r) => { const d = r && r.dest; if (d) cb(String(d)); }).catch(() => {});
  } catch (e) { /* تجاهل */ }
}
