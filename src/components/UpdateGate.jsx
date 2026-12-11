import React, { useCallback, useEffect, useRef, useState } from 'react';
import { checkForUpdate, downloadApk, downloadStatus, installApk, openInstallSettings, canInstallNow, updaterAvailable } from '../updater';
const SKIP_MS = 6 * 60 * 60 * 1000;
const skipKey = code => 'upd_skip_' + code;
const skipUntil = code => {
  try {
    return Number(localStorage.getItem(skipKey(code)) || 0) || 0;
  } catch (e) {
    return 0;
  }
};
const setSkip = code => {
  try {
    localStorage.setItem(skipKey(code), String(Date.now() + SKIP_MS));
  } catch (e) {}
};
const MSG = {
  stale: 'التحديث لسه بيتجهّز. استنى دقيقة وجرّب تاني.',
  'bad-apk': 'التحديث اتنزل ناقص. جرّب تاني.',
  'wrong-package': 'التحديث مش جاهز دلوقتي. جرّب تاني بعد شوية.',
  'sha-mismatch': 'التحديث اتنزل غلط. جرّب تاني بعد شوية.',
  incomplete: 'التنزيل اتقطع. تأكد من النت وجرّب تاني.'
};
function errText(e) {
  const m = String(e && (e.message || e) || '');
  for (const k of Object.keys(MSG)) if (m.indexOf(k) === 0 || m.indexOf(k) > -1) return MSG[k];
  return 'مقدرناش ننزل التحديث. تأكد من النت وجرّب تاني.';
}
export default function UpdateGate() {
  const [u, setU] = useState(null);
  const [skipped, setSkipped] = useState(false);
  const [phase, setPhase] = useState('ready');
  const [pct, setPct] = useState(0);
  const pctTarget = useRef(0);
  const [err, setErr] = useState('');
  const pctRef = useRef(0);
  pctRef.current = pct;
  const busy = useRef(false);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const step = t => {
      if (!last) last = t;
      const dt = Math.min(100, t - last);
      last = t;
      setPct(cur => {
        const goal = pctTarget.current;
        if (cur >= goal) return goal;
        const byTime = (goal - cur) * Math.min(1, dt / 450);
        return Math.min(goal, cur + Math.max(byTime, dt / 90));
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);
  const glideToFull = async () => {
    pctTarget.current = 100;
    for (let i = 0; i < 14; i++) {
      const cur = await new Promise(r => requestAnimationFrame(() => r(pctRef.current)));
      if (cur >= 99.5) return;
      await sleep(50);
    }
  };
  const snoozed = useRef(0);
  const [fails, setFails] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [why, setWhy] = useState('');
  const lastCheck = useRef(0);
  const uRef = useRef(null);
  uRef.current = u;
  const check = useCallback(async force => {
    if (!updaterAvailable() || busy.current) return;
    if (uRef.current) return;
    const now = Date.now();
    if (!force && now - lastCheck.current < 3 * 60 * 1000) return;
    lastCheck.current = now;
    const r = await checkForUpdate();
    if (r && r.versionCode !== snoozed.current) {
      let f = 0;
      try {
        f = Number(localStorage.getItem('upd_fail_' + r.versionCode) || 0);
      } catch (e) {}
      setFails(f);
      setU(r);
      setSkipped(skipUntil(r.versionCode) > Date.now());
      setPhase(r.canInstall ? 'ready' : 'perm');
      setErr('');
    }
  }, []);
  useEffect(() => {
    if (!updaterAvailable()) return undefined;
    check(true);
    const onVis = async () => {
      if (document.visibilityState !== 'visible') return;
      if (uRef.current) {
        if (!busy.current && (await canInstallNow())) setPhase(p => p === 'perm' ? 'ready' : p);
      } else check(false);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [check]);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const follow = async info => {
    busy.current = true;
    setPhase('down');
    try {
      let pausedFrom = 0;
      let lastPct = -2;
      let lastMove = Date.now();
      for (;;) {
        const st = await downloadStatus();
        if (!st || st.state === 'none') throw new Error('net');
        if (st.state === 'error') throw new Error(st.error || 'net');
        if (st.pct >= 0) {
          pctTarget.current = Math.max(pctTarget.current, st.pct);
          if (st.pct !== lastPct) {
            lastPct = st.pct;
            lastMove = Date.now();
          }
        }
        if (Date.now() - lastMove > 120000) setStuck(true);
        if (st.state === 'paused') {
          if (!pausedFrom) pausedFrom = Date.now();
          setWaiting(true);
          setWhy(st.reason || '');
          if (Date.now() - pausedFrom > 60000) setStuck(true);
        } else {
          pausedFrom = 0;
          setWaiting(false);
          setWhy('');
          if (Date.now() - lastMove < 120000) setStuck(false);
        }
        if (st.state === 'ready') break;
        await sleep(1000);
      }
      setWaiting(false);
      await glideToFull();
      setPhase('installing');
      if (document.visibilityState === 'visible') await installApk();
    } catch (e) {
      setErr(errText(e));
      setPhase('error');
      setWaiting(false);
      setFails(n => {
        const v = n + 1;
        try {
          localStorage.setItem('upd_fail_' + info.versionCode, String(v));
        } catch (x) {}
        return v;
      });
    } finally {
      busy.current = false;
    }
  };
  const go = async () => {
    if (!u || busy.current) return;
    setErr('');
    if (!(await canInstallNow())) {
      setPhase('perm');
      try {
        await openInstallSettings();
      } catch (e) {}
      return;
    }
    busy.current = true;
    setPhase('down');
    setPct(0);
    try {
      await downloadApk(u);
    } catch (e) {
      busy.current = false;
      setErr(errText(e));
      setPhase('error');
      return;
    }
    busy.current = false;
    follow(u);
  };
  useEffect(() => {
    if (!u || busy.current) return;
    (async () => {
      try {
        const st = await downloadStatus();
        if (st && Number(st.code) === Number(u.versionCode) && (st.state === 'running' || st.state === 'paused' || st.state === 'ready') && (await canInstallNow())) follow(u);
      } catch (e) {}
    })();
  }, [u]);
  if (!u) return null;
  const skipNow = () => {
    setSkip(u.versionCode);
    setSkipped(true);
  };
  if (skipped) return <div className="ug-remind" dir="rtl">
      <span>فيه تحديث جديد ({u.versionName || u.versionCode}) — التطبيق شغال بالنسخة الحالية.</span>
      <button onClick={() => setSkipped(false)}>حدّث الآن</button>
    </div>;
  const canSkip = fails >= 3;
  const label = {
    ready: 'حدّث الآن',
    perm: 'السماح بالتثبيت',
    down: 'جاري التنزيل…',
    installing: 'كمّل التثبيت',
    error: 'جرّب تاني'
  }[phase];
  const onBtn = () => {
    if (phase === 'down') return;
    if (phase === 'installing') {
      installApk().catch(() => setPhase('ready'));
      return;
    }
    go();
  };
  const retry = async () => {
    if (!u || busy.current) return;
    setStuck(false);
    setWaiting(false);
    setWhy('');
    setErr('');
    setPct(0);
    await go();
  };
  const WAIT_TEXT = {
    'waiting-network': 'التنزيل مستني شبكة يسمح بيها الجهاز (ممكن Data Saver شغال أو النت فصل).',
    'queued-wifi': 'الجهاز مستني شبكة Wi-Fi عشان يكمل التنزيل.',
    retry: 'الشبكة قطعت والتنزيل بيحاول تاني.'
  };
  return <div className="ug" dir="rtl" role="dialog">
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
          {phase === 'down' && <><p>{waiting ? stuck ? 'التنزيل واقف. دوس إعادة المحاولة.' : WAIT_TEXT[why] || 'في انتظار الإنترنت… التنزيل هيكمل لوحده.' : 'جاري تنزيل التحديث… ' + (pct >= 1 ? Math.round(pct) + '%' : '')}</p><div className="ug-bar"><i style={{
              width: Math.max(4, pct) + '%'
            }} /></div></>}
          {phase === 'installing' && <p>بيتثبت… دوس «تثبيت» في الشاشة اللي ظهرت. لو اتقفلت، دوس الزرار تحت.</p>}
          {phase === 'error' && <p className="ug-err">{err}</p>}
        </div>
      </div>
      <div className="ug-foot">
        {phase === 'down' && stuck ? <button className="wl-btn" onClick={retry}>إعادة المحاولة</button> : <button className="wl-btn" disabled={phase === 'down'} onClick={onBtn}>{label}</button>}
        {canSkip && phase !== 'down' ? <button className="wl-btn ghost" onClick={skipNow}>كمّل من غير تحديث</button> : null}
      </div>
    </div>;
}
