// نفس ربط Firebase القديم بالظبط — مفيش أي تغيير في الإعدادات.
import { initializeApp } from 'firebase/app';
import {
  getDatabase, ref, onValue, push, set, update, remove,
  query, limitToLast, orderByKey, endBefore, get,
} from 'firebase/database';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';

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
export const messaging = isSupported().then((ok) => (ok ? getMessaging(app) : null)).catch(() => null);

export { ref, onValue, push, set, update, remove, query, limitToLast, orderByKey, endBefore, get, getToken };
