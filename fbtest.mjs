import { initializeApp } from 'firebase/app';
import { getDatabase, ref, query, orderByKey, limitToLast, get, onValue } from 'firebase/database';
const app = initializeApp({
  apiKey: 'AIzaSyAl_avgEZHML9vilLBwzaproNGhn-skpdo',
  databaseURL: 'https://ahmedpluse-e0454-default-rtdb.firebaseio.com',
  projectId: 'ahmedpluse-e0454'
});
const db = getDatabase(app);
const q = query(ref(db, 'products'), orderByKey(), limitToLast(12));
const snap = await get(q);
const val = snap.exists() ? snap.val() : null;
const items = val ? Object.entries(val).map(([id, v]) => ({
  id,
  ...v
})) : [];
console.log('count:', items.length);
const cats = {};
for (const p of items) cats[p.category] = (cats[p.category] || 0) + 1;
console.log('categories:', JSON.stringify(cats, null, 0));
console.log('names:', items.map(p => p.name).join(' | '));
process.exit(0);
