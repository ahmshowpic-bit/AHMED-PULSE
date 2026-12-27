import { Capacitor, registerPlugin } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db, ref, set, get, messaging, getToken } from './firebase';
import { getDeviceModel } from './deviceInfo';
export const isNative = () => {
  try {
    return Capacitor.isNativePlatform();
  } catch (e) {
    return false;
  }
};
async function saveToken(token, visitorId, name, platform) {
  const key = visitorId ? String(visitorId).replace(/[.#$\[\]/]/g, '_') : btoa(token).replace(/[+/=]/g, '');
  let deviceModel = '';
  try {
    deviceModel = await getDeviceModel();
  } catch (e) {}
  await set(ref(db, `pushTokens/${key}`), {
    token,
    visitorId: visitorId || '',
    name: name || '',
    platform,
    updatedAt: Date.now(),
    ...(deviceModel ? {
      deviceModel
    } : {})
  });
}
async function enableNative(visitorId, name, savePath) {
  const perm = await PushNotifications.requestPermissions();
  try {
    localStorage.setItem(PUSH_KEY, 'asked');
  } catch (e) {}
  if (perm.receive !== 'granted') {
    try {
      localStorage.setItem(PUSH_KEY, 'off');
    } catch (e) {}
    return 'denied';
  }
  try {
    await PushNotifications.createChannel({
      id: 'offers_v3',
      name: 'العروض',
      sound: 'store_ding',
      description: 'عروض وإشعارات المتخصص',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true
    });
  } catch (e) {}
  const tokenP = new Promise(resolve => {
    const t = setTimeout(() => resolve(''), 15000);
    PushNotifications.addListener('registration', r => {
      clearTimeout(t);
      resolve(r.value || '');
    });
    PushNotifications.addListener('registrationError', () => {
      clearTimeout(t);
      resolve('');
    });
  });
  await PushNotifications.register();
  const token = await tokenP;
  if (!token) return 'failed';
  await saveToken(token, visitorId, name, 'android-native');
  try {
    localStorage.setItem(PUSH_KEY, 'on');
  } catch (e) {}
  return 'on';
}
const PUSH_KEY = 'store_push_state';
export function pushState() {
  try {
    return localStorage.getItem(PUSH_KEY) || '';
  } catch (e) {
    return '';
  }
}
export function pushEnabled() {
  try {
    return localStorage.getItem(PUSH_KEY) === 'on';
  } catch (e) {
    return false;
  }
}
export async function enablePush(visitorId, name) {
  try {
    if (isNative()) return await enableNative(visitorId, name);
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
    const perm = await Notification.requestPermission();
    try {
      localStorage.setItem(PUSH_KEY, 'asked');
    } catch (e) {}
    if (perm !== 'granted') {
      try {
        localStorage.setItem(PUSH_KEY, 'off');
      } catch (e) {}
      return 'denied';
    }
    const keySnap = await get(ref(db, 'settings/vapidKey'));
    const vapidKey = keySnap.exists() ? keySnap.val() : '';
    if (!vapidKey) return 'no-key';
    const msg = await messaging;
    if (!msg) return 'unsupported';
    const reg = await navigator.serviceWorker.getRegistration();
    const token = await getToken(msg, {
      vapidKey,
      serviceWorkerRegistration: reg
    });
    if (!token) return 'failed';
    const key = btoa(token).replace(/[+/=]/g, '');
    let deviceModel = '';
    try {
      deviceModel = await getDeviceModel();
    } catch (e) {}
    await set(ref(db, `pushTokens/${key}`), {
      token,
      visitorId: visitorId || '',
      name: name || '',
      platform: 'twa',
      updatedAt: Date.now(),
      ...(deviceModel ? {
        deviceModel
      } : {})
    });
    try {
      localStorage.setItem(PUSH_KEY, 'on');
    } catch (e) {}
    return 'on';
  } catch (e) {
    return 'failed';
  }
}
export function initNativeForeground() {
  if (!isNative()) return;
  try {
    PushNotifications.addListener('pushNotificationReceived', async n => {
      try {
        await LocalNotifications.schedule({
          notifications: [{
            id: Math.floor(Date.now() % 2147483000),
            title: n.title || 'المتخصص Store',
            body: n.body || '',
            channelId: 'offers_v3',
            smallIcon: 'ic_stat_notify',
            iconColor: '#D64F0A',
            extra: {
              dest: n.data && n.data.dest || ''
            }
          }]
        });
      } catch (e) {}
    });
  } catch (e) {}
}
let autoBusy = false;
let registeredThisSession = false;
function markOn() {
  registeredThisSession = true;
  try {
    window.dispatchEvent(new Event('pushchange'));
  } catch (e) {}
}
async function registerIfGranted(visitorId, name) {
  if (registeredThisSession) return;
  const cur = await PushNotifications.checkPermissions();
  if (!cur || cur.receive !== 'granted') return;
  const r = await enableNative(visitorId, name);
  if (r === 'on') markOn();
}
export async function autoPush(visitorId, name) {
  if (!isNative() || !visitorId || autoBusy) return;
  autoBusy = true;
  try {
    if (pushState() === 'off') {
      await registerIfGranted(visitorId, name);
      return;
    }
    const cur = await PushNotifications.checkPermissions();
    if (!cur) return;
    if (cur.receive === 'denied') {
      try {
        localStorage.setItem(PUSH_KEY, 'off');
      } catch (e) {}
      return;
    }
    if (cur.receive === 'granted') {
      await registerIfGranted(visitorId, name);
      return;
    }
    const r = await enableNative(visitorId, name);
    if (r === 'on') markOn();
  } catch (e) {} finally {
    autoBusy = false;
  }
}
export async function syncPush(visitorId, name) {
  if (!isNative() || !visitorId || autoBusy) return;
  autoBusy = true;
  try {
    await registerIfGranted(visitorId, name);
  } catch (e) {} finally {
    autoBusy = false;
  }
}
const NUDGE_KEY = 'store_push_nudge';
export function noteSendForPush() {
  if (!isNative()) return;
  try {
    if (localStorage.getItem(NUDGE_KEY) === 'done') return;
  } catch (e) {
    return;
  }
  if (pushEnabled()) return;
  try {
    localStorage.setItem(NUDGE_KEY, 'done');
  } catch (e) {}
  try {
    window.dispatchEvent(new Event('pushnudge'));
  } catch (e) {}
}
export function initNotificationTap(cb) {
  if (!isNative()) return;
  try {
    PushNotifications.addListener('pushNotificationActionPerformed', a => {
      try {
        const d = a && a.notification && a.notification.data && a.notification.data.dest;
        if (d) cb(String(d));
      } catch (e) {}
    });
  } catch (e) {}
  try {
    LocalNotifications.addListener('localNotificationActionPerformed', a => {
      try {
        const d = a && a.notification && a.notification.extra && a.notification.extra.dest;
        if (d) cb(String(d));
      } catch (e) {}
    });
  } catch (e) {}
  try {
    const Updater = registerPlugin('Updater');
    Promise.resolve(Updater.launchDest()).then(r => {
      const d = r && r.dest;
      if (d) cb(String(d));
    }).catch(() => {});
  } catch (e) {}
}

// Trader employee push: same native registration/channel, token stored
// under the shop so the owner can notify his team (price changes etc.).
export async function enableTraderPush(shopId, uid, name) {
  if (!isNative() || !shopId || !uid) return 'unsupported';
  try {
    const key = String(uid).replace(/[.#$[\]/]/g, '_');
    return await enableNative(uid, name, `shops/${shopId}/pushTokens/${key}`);
  } catch (e) { return 'failed'; }
}
