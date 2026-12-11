import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './fonts.css';
import './styles.css';
import { initNativeForeground } from './push';
createRoot(document.getElementById('root')).render(<React.StrictMode>
    <App />
  </React.StrictMode>);
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().then(ok => {
    try {
      localStorage.setItem('ad:persist', ok ? '1' : '0');
    } catch (e) {}
  }).catch(e => {
    console.warn('persist', e);
  });
}
initNativeForeground();
(function smoothLaunch() {
  const boot = document.getElementById('boot');
  const root = document.getElementById('root');
  if (!boot || !root) return;
  const START = Date.now();
  const MIN_MS = 1600;
  const MAX_MS = 6000;
  let hidden = false;
  let timer = null;
  const hideBoot = () => {
    if (hidden) return;
    const left = MIN_MS - (Date.now() - START);
    if (left > 0) {
      clearTimeout(timer);
      timer = setTimeout(hideBoot, left);
      return;
    }
    hidden = true;
    boot.classList.add('hide');
    root.classList.remove('app-in');
    void root.offsetWidth;
    root.classList.add('app-in');
    clearTimeout(timer);
    timer = setTimeout(() => boot.classList.add('gone'), 700);
  };
  window.__appPainted = hideBoot;
  setTimeout(hideBoot, MAX_MS);
})();
