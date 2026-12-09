// نفس ربط Firebase القديم بالظبط — مفيش أي تغيير في الإعدادات.
import { initializeApp } from 'firebase/app';
import {
  getDatabase, ref, onValue, push, set, update, remove,
  query, limitToLast, orderByKey, orderByChild, equalTo, endBefore, get,
} from 'firebase/database';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);

// تسجيل دخول مجهول (من غير أي بيانات من العميل): بيدّي كل جهاز هوية من Firebase نفسه
// عشان قواعد الأمان تقدر تحدد "مين صاحب الطلب". لو الخدمة مش متفعّلة في Firebase
// التطبيق بيكمل شغال عادي (بنفس القواعد القديمة) ومفيش حاجة بتقف.
export const auth = getAuth(app);
export const authReady = new Promise((resolve) => {
  let done = false;
  const fin = (u) => { if (!done) { done = true; resolve(u || null); } };
  onAuthStateChanged(auth, (u) => { if (u) fin(u); });
  signInAnonymously(auth).then((c) => fin(c.user)).catch(() => fin(null));
  setTimeout(() => fin(auth.currentUser), 6000);
});
export const messaging = isSupported().then((ok) => (ok ? getMessaging(app) : null)).catch(() => null);

// ServerValue.TIMESTAMP في الـ compat SDK بس؛ في الـ modular بنستخدم serverTimestamp()
import { serverTimestamp } from 'firebase/database';
export const ServerValue = { get TIMESTAMP() { return serverTimestamp(); } };
export { ref, onValue, push, set, update, remove, query, limitToLast, orderByKey, orderByChild, equalTo, endBefore, get, getToken };
