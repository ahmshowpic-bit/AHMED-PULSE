import React, { useEffect, useRef, useState } from 'react';
import { extractSerial } from './barcode-core.js';

export { extractSerial, findDuplicateSerial, modelFromTac } from './barcode-core.js';

// مسح باركود السيريال/IMEI بكاميرا الموبايل من المتصفح مباشرة.
// الأولوية لـ BarcodeDetector الأصلي (سريع على أندرويد/كروم)،
// ولو مش متاح بنرجع لمكتبة ZXing. الكاميرا الخلفية مفضلة دائمًا.

const FORMATS = ['code_128', 'code_39', 'code_93', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'qr_code', 'data_matrix'];

export function BarcodeScanner({ onResult, onClose }) {
  const videoRef = useRef(null);
  const [status, setStatus] = useState('بنفتح الكاميرا…');
  const [error, setError] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const trackRef = useRef(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    let cancelled = false;
    let stream = null;
    let timer = null;
    let zxingControls = null;
    let done = false;

    const finish = (raw) => {
      if (done || cancelled) return;
      const found = extractSerial(raw);
      if (!found) {
        setStatus('اتقرأ كود بس مش سيريال واضح — قرّب من باركود السيريال على العلبة');
        return;
      }
      done = true;
      try { navigator.vibrate && navigator.vibrate(120); } catch { /* لا اهتزاز */ }
      onResultRef.current(found);
    };

    const fail = (msg) => { if (!cancelled) { setError(msg); setStatus(''); } };

    async function start() {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        fail('الكاميرا محتاجة اتصال آمن (HTTPS) ومتصفح بيدعمها. اكتب السيريال أو الصقه يدويًا.');
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      try {
        if ('BarcodeDetector' in window) {
          let formats = FORMATS;
          try {
            const supported = await window.BarcodeDetector.getSupportedFormats();
            formats = FORMATS.filter((f) => supported.includes(f));
          } catch { /* نكمل بالافتراضي */ }
          const detector = new window.BarcodeDetector({ formats: formats.length ? formats : undefined });
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
            audio: false,
          });
          if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
          trackRef.current = stream.getVideoTracks()[0] || null;
          try {
            const caps = trackRef.current?.getCapabilities?.();
            if (caps && 'torch' in caps) setHasTorch(true);
          } catch { /* لا كشاف */ }
          video.srcObject = stream;
          await video.play().catch(() => {});
          setStatus('وجّه الكاميرا على باركود السيريال اللي على العلبة');
          const tick = async () => {
            if (cancelled || done) return;
            try {
              const codes = await detector.detect(video);
              if (codes && codes.length) finish(codes[0].rawValue);
            } catch { /* إطار غير صالح، نكمل */ }
            if (!cancelled && !done) timer = setTimeout(tick, 120);
          };
          tick();
        } else {
          // بديل ZXing للمتصفحات من غير BarcodeDetector
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          if (cancelled) return;
          const reader = new BrowserMultiFormatReader();
          setStatus('وجّه الكاميرا على باركود السيريال اللي على العلبة');
          zxingControls = await reader.decodeFromConstraints(
            { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
            video,
            (result) => { if (result) finish(result.getText()); },
          );
          if (cancelled) { zxingControls?.stop(); return; }
          const track = video.srcObject?.getVideoTracks?.()[0] || null;
          trackRef.current = track;
          try {
            const caps = track?.getCapabilities?.();
            if (caps && 'torch' in caps) setHasTorch(true);
          } catch { /* لا كشاف */ }
        }
      } catch (e) {
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) {
          fail('إذن الكاميرا اترفض. اسمح بالكاميرا من إعدادات المتصفح، أو اكتب السيريال أو الصقه يدويًا.');
        } else if (e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError')) {
          fail('مش لاقي كاميرا متاحة على الجهاز ده. اكتب السيريال أو الصقه يدويًا.');
        } else {
          fail('الكاميرا ما فتحتش. اكتب السيريال أو الصقه يدويًا.');
        }
      }
    }
    start();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      try { zxingControls?.stop(); } catch { /* تجاهل */ }
      if (stream) stream.getTracks().forEach((t) => t.stop());
      const v = videoRef.current;
      if (v && v.srcObject) {
        try { v.srcObject.getTracks().forEach((t) => t.stop()); } catch { /* تجاهل */ }
        v.srcObject = null;
      }
    };
  }, []);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
      setTorchOn(!torchOn);
    } catch { /* الكشاف غير متاح فعليًا */ }
  };

  return (
    <div className="scanner-overlay" role="dialog" aria-label="مسح باركود السيريال">
      <div className="scanner-box">
        <div className="wizard-title-row">
          <h2>مسح باركود السيريال</h2>
          <button type="button" className="wizard-x" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>
        <div className="scanner-view">
          <video ref={videoRef} playsInline muted />
          <div className="scanner-frame" aria-hidden="true" />
        </div>
        {status && <p className="scanner-status">{status}</p>}
        {error && <p className="wizard-error">{error}</p>}
        <div className="scanner-actions">
          {hasTorch && (
            <button type="button" onClick={toggleTorch}>{torchOn ? 'اطفي الكشاف' : 'شغّل الكشاف'}</button>
          )}
          <button type="button" className="primary" onClick={onClose}>إدخال يدوي بدل المسح</button>
        </div>
      </div>
    </div>
  );
}
