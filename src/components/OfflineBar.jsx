import React, { useEffect, useState } from 'react';
export default function OfflineBar() {
  const [off, setOff] = useState(() => typeof navigator !== 'undefined' ? navigator.onLine === false : false);
  useEffect(() => {
    const on = () => setOff(false);
    const offf = () => setOff(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', offf);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', offf);
    };
  }, []);
  if (!off) return null;
  return <div className="offbar" role="status" aria-live="polite">
      <span className="offdot" />
      مفيش اتصال — بتشوف آخر نسخة محفوظة
    </div>;
}
