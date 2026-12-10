import React, { useCallback, useEffect, useRef, useState } from 'react';
import { checkForUpdate, downloadApk, downloadStatus, installApk, openInstallSettings, canInstallNow, updaterAvailable, openInBrowser, apkUrl } from '../updater';

// شاشة التحديث الإجباري (من غير أي زرار تخطي): بتفتح فوق كل حاجة لو فيه إصدار أحدث.
// من غير نت أو لو الفحص فشل: مفيش قفل (التطبيق يفتح عادي).
const MSG = {
  stale: 'التحديث لسه بيتجهّز. استنى دقيقة وجرّب تاني.',
  'bad-apk': 'التحديث اتنزل ناقص. جرّب تاني.',
  'wrong-package': 'التحديث مش جاهز دلوقتي. جرّب تاني بعد شوية.',
  'sha-mismatch': 'التحديث اتنزل غلط. جرّب تاني بعد شوية.',
  incomplete: 'التنزيل اتقطع. تأكد من النت وجرّب تاني.',
};
function errText(e) {
  const m = String((e && (e.message || e)) || '');
  for (const k of Object.keys(MSG)) if (m.indexOf(k) === 0 || m.indexOf(k) > -1) return MSG[k];
  return 'مقدرناش ننزل التحديث. تأكد من النت وجرّب تاني.';
}

export default function UpdateGate() {
  const [u, setU] = useState(null);
  const [phase, setPhase] = useState('ready'); // ready | perm | down | installing | error
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState('');
  const busy = useRef(false);
  const snoozed = useRef(0);
  const [fails, setFails] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [stuck, setStuck] = useState(false); // التنزيل واقف أكتر من دقيقة
  const [why, setWhy] = useState('');
  const lastCheck = useRef(0);
  const uRef = useRef(null);
  uRef.current = u;

  const check = useCallback(async (force) => {
    if (!updaterAvailable() || busy.current) return;
    if (uRef.current) return;
    const now = Date.now();
    if (!force && now - lastCheck.current < 3 * 60 * 1000) return;
    lastCheck.current = now;
    const r = await checkForUpdate();
    if (r && r.versionCode !== snoozed.current) {
      let f = 0; try { f = Number(localStorage.getItem('upd_fail_' + r.versionCode) || 0); } catch (e) { /* تجاهل */ }
      setFails(f); setU(r); setPhase(r.canInstall ? 'ready' : 'perm'); setErr('');
    }
  }, []);

  useEffect(() => {
    if (!updaterAvailable()) return undefined;
    check(true);
    const onVis = async () => {
      if (document.visibilityState !== 'visible') return;
      if (uRef.current) {
        // رجع من إعدادات السماح بالتثبيت أو من شاشة التثبيت
        if (!busy.current && (await canInstallNow())) setPhase((p) => (p === 'perm' ? 'ready' : p));
      } else check(false);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [check]);

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // التنزيل بيتم بمدير تنزيل أندرويد: بيكمل لو التطبيق راح الخلفية. هنا بنتابع الحالة بس.
  const follow = async (info) => {
    busy.current = true; setPhase('down');
    try {
      let pausedFrom = 0;
      for (;;) {
        const st = await downloadStatus();
        if (!st || st.state === 'none') throw new Error('net');
        if (st.state === 'error') throw new Error(st.error || 'net');
        if (st.pct >= 0) setPct(st.pct);
        if (st.state === 'paused') {
          if (!pausedFrom) pausedFrom = Date.now();
          setWaiting(true);
          setWhy(st.reason || '');
          // واقف أكتر من دقيقة: منسيبوش واقف — نعرض إعادة المحاولة وفتح اللينك في المتصفح
          if (Date.now() - pausedFrom > 60000) setStuck(true);
        } else {
          pausedFrom = 0; setWaiting(false); setWhy(''); setStuck(false);
        }
        if (st.state === 'ready') break;
        await sleep(1000);
      }
      setPct(100); setWaiting(false);
      setPhase('installing');
      if (document.visibilityState === 'visible') await installApk();
    } catch (e) {
      setErr(errText(e)); setPhase('error'); setWaiting(false);
      // عداد فشل لكل إصدار (للتشخيص فقط، مفيش تخطي)
      setFails((n) => { const v = n + 1; try { localStorage.setItem('upd_fail_' + info.versionCode, String(v)); } catch (x) { /* تجاهل */ } return v; });
    } finally { busy.current = false; }
  };

  const go = async () => {
    if (!u || busy.current) return;
    setErr('');
    if (!(await canInstallNow())) { setPhase('perm'); try { await openInstallSettings(); } catch (e) { /* تجاهل */ } return; }
    busy.current = true; setPhase('down'); setPct(0);
    try { await downloadApk(u); } catch (e) { busy.current = false; setErr(errText(e)); setPhase('error'); return; }
    busy.current = false;
    follow(u);
  };

  // لو فيه تنزيل شغال أو خلص قبل كده لنفس الإصدار (التطبيق اتقفل واتفتح) نكمل منه
  useEffect(() => {
    if (!u || busy.current) return;
    (async () => {
      try {
        const st = await downloadStatus();
        if (st && Number(st.code) === Number(u.versionCode) && (st.state === 'running' || st.state === 'paused' || st.state === 'ready') && (await canInstallNow())) follow(u);
      } catch (e) { /* تجاهل */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [u]);

  if (!u) return null;
  const label = { ready: 'حدّث الآن', perm: 'السماح بالتثبيت', down: 'جاري التنزيل…', installing: 'كمّل التثبيت', error: 'جرّب تاني' }[phase];
  const onBtn = () => { if (phase === 'down') return; if (phase === 'installing') { installApk().catch(() => setPhase('ready')); return; } go(); };
  // إعادة المحاولة: بنلغي الطلب الواقف ونبدأ تنزيل جديد
  const retry = async () => {
    if (!u || busy.current) return;
    setStuck(false); setWaiting(false); setWhy(''); setErr(''); setPct(0);
    await go();
  };
  const openBrowser = () => { try { openInBrowser(apkUrl(u)); } catch (e) { setErr('مقدرناش نفتح المتصفح.'); } };
  const WAIT_TEXT = {
    'waiting-network': 'التنزيل مستني شبكة يسمح بيها الجهاز (ممكن Data Saver شغال أو النت فصل).',
    'queued-wifi': 'الجهاز مستني شبكة Wi-Fi عشان يكمل التنزيل.',
    retry: 'الشبكة قطعت والتنزيل بيحاول تاني.',
  };

  return (
    <div className="ug" dir="rtl" role="dialog">
      <div className="ug-top"><span className="wl-c1" /><span className="wl-c2" />
        <div className="ug-ic"><svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#D64F0A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11 M7 11l5 5 5-5 M5 20h14" /></svg></div>
      </div>
      <div className="ug-stage">
        <div className="ug-body">
          <h1>فيه تحديث جديد</h1>
          <p className="ug-ver">{u.current ? `من ${u.current} ` : ''}إلى {u.versionName || u.versionCode}</p>
          {u.notes && <div className="ug-notes">{u.notes}</div>}
          {phase === 'ready' && <p>لازم تحدّث التطبيق عشان تكمل. بياخد دقيقة.</p>}
          {phase === 'perm' && <p>أندرويد محتاج تسمح للتطبيق بالتثبيت مرة واحدة. دوس الزرار، وفعّل «السماح من هذا المصدر»، وارجع للتطبيق.</p>}
          {phase === 'down' && (<><p>{waiting ? (stuck ? 'التنزيل واقف. جرّب إعادة المحاولة، أو نزّل التحديث من المتصفح.' : (WAIT_TEXT[why] || 'في انتظار الإنترنت… التنزيل هيكمل لوحده.')) : 'جاري تنزيل التحديث… ' + (pct > 0 ? pct + '%' : '')}</p><div className="ug-bar"><i style={{ width: Math.max(4, pct) + '%' }} /></div></>)}
          {phase === 'installing' && <p>دوس «تثبيت» في الشاشة اللي ظهرت. لو اتقفلت، دوس الزرار تحت.</p>}
          {phase === 'error' && <p className="ug-err">{err}</p>}
        </div>
      </div>
      <div className="ug-foot">
        {phase === 'down' && stuck ? (
          <div style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
            <button className="wl-btn" onClick={retry}>إعادة المحاولة</button>
            <button className="wl-btn" style={{ background: '#0F1419', color: '#fff' }} onClick={openBrowser}>افتح اللينك في المتصفح</button>
          </div>
        ) : (
          <button className="wl-btn" disabled={phase === 'down'} onClick={onBtn}>{label}</button>
        )}
      </div>
    </div>
  );
}
