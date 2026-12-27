// Live wiring for the trader EMPLOYEE app inside AHMED-PULSE.
// Reuses the existing Firebase connection from ../firebase.js untouched
// (same config/paths); only auth helpers were added there.
// Active only when VITE_TRADER_LIVE=1 — until the trader rules draft is
// reviewed, emulator-tested and published by Ahmed, the app runs in a
// clearly marked local demo mode and never touches live data.
import { Capacitor } from '@capacitor/core';
import {
  db, auth, googleProvider, ref, get, set, update, push, onValue,
  serverTimestamp, onAuthStateChanged, signInWithPopup,
  signInWithCredential, signOut, GoogleAuthProvider, TRADER_LIVE,
} from '../firebase.js';
import { createTraderApi } from './trader-firebase.js';
import { paths } from './trader-core.js';

export { TRADER_LIVE };
export const traderApi = createTraderApi({
  auth, googleProvider, signInWithPopup, db, ref, get, set, update, push,
  serverTimestamp,
});

// Google sign-in, identity tied to the Google account (reinstall +
// same account = same uid = membership, sales and target restored).
// Native Android: Capacitor Firebase Authentication plugin returns a
// Google ID token, exchanged into the JS SDK so RTDB rules see the uid.
// Web/preview: signInWithPopup with the existing provider.
export async function signInEmployeeWithGoogle() {
  if (Capacitor.isNativePlatform()) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    const result = await FirebaseAuthentication.signInWithGoogle();
    const idToken = result?.credential?.idToken;
    if (!idToken) throw new Error('ما وصلناش تأكيد حساب Google. جرّب تاني.');
    const cred = GoogleAuthProvider.credential(idToken);
    const res = await signInWithCredential(auth, cred);
    return res.user;
  }
  return traderApi.signInWithGoogle();
}

export async function signOutEmployee() {
  try {
    if (Capacitor.isNativePlatform()) {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      await FirebaseAuthentication.signOut().catch(() => {});
    }
  } catch { /* JS sign-out below still runs */ }
  await signOut(auth);
}

export { auth, onAuthStateChanged };

// Subscribe to everything an active employee may read. Deliberately
// NEVER subscribes to productsPrivate / productsHidden /
// purchasesPrivate: hidden products and cost/profit are server-hidden
// and must not reach the employee device at all. Own purchase costs
// are read only when the owner granted viewCost.
export function subscribeEmployee(shopId, uid, member, onData) {
  const subs = [];
  const watch = (path, key) => {
    subs.push(onValue(ref(db, path), (snap) => onData(key, snap.val()),
      () => onData(key, null)));
  };
  watch(paths.profile(shopId), 'profile');
  watch(paths.permissions(shopId), 'permissions');
  watch(paths.member(shopId, uid), 'member');
  watch(paths.products(shopId), 'products');
  watch(paths.devices(shopId), 'devices');
  watch(paths.salesBySeller(shopId, uid), 'mySales');
  watch(paths.purchasesByBuyer(shopId, uid), 'myPurchases');
  if (member?.permissions?.viewCost === true) {
    watch(`shops/${shopId}/purchasesPrivateByBuyer/${uid}`, 'myPurchaseCosts');
  }
  return () => subs.forEach((u) => { try { u(); } catch { /* gone */ } });
}

export async function readUserLink(uid) {
  return (await get(ref(db, paths.user(uid)))).val();
}
export async function readMember(shopId, uid) {
  return (await get(ref(db, paths.member(shopId, uid)))).val();
}
export function watchMember(shopId, uid, cb) {
  return onValue(ref(db, paths.member(shopId, uid)),
    (snap) => cb(snap.val()), () => cb(null));
}
