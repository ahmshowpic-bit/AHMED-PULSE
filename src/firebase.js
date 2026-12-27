import { initializeApp } from 'firebase/app';
import { getDatabase, ref, onValue, push, set, update, remove, query, limitToLast, orderByKey, orderByChild, equalTo, endBefore, get } from 'firebase/database';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { getAuth, signInAnonymously, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut } from 'firebase/auth';
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};
const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);
// Trader employee app (سعّرها): Google sign-in tied to the account, so
// reinstall + same Google account restores membership/sales/target.
// Connection settings above are untouched; only auth helpers are added.
export const googleProvider = new GoogleAuthProvider();
export const TRADER_LIVE = import.meta.env.VITE_TRADER_LIVE === '1';
export const authReady = new Promise(resolve => {
  let done = false;
  const fin = u => {
    if (!done) {
      done = true;
      resolve(u || null);
    }
  };
  // Wait for the persisted session first: a returning Google user must
  // never be overwritten by an anonymous sign-in.
  const unsub = onAuthStateChanged(auth, u => {
    unsub();
    if (u) { fin(u); return; }
    if (TRADER_LIVE) { fin(null); return; } // live: Google only, no anon race
    signInAnonymously(auth).then(c => fin(c.user)).catch(() => fin(null));
  });
  setTimeout(() => fin(auth.currentUser), 6000);
});
export const messaging = isSupported().then(ok => ok ? getMessaging(app) : null).catch(() => null);
import { serverTimestamp } from 'firebase/database';
export const ServerValue = {
  get TIMESTAMP() {
    return serverTimestamp();
  }
};
export { ref, onValue, push, set, update, remove, query, limitToLast, orderByKey, orderByChild, equalTo, endBefore, get, getToken, serverTimestamp, onAuthStateChanged, signInWithPopup, signInWithCredential, signOut, GoogleAuthProvider };
