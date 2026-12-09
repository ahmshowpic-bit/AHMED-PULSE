import React, { useMemo, useState } from 'react';

// ترحيب أول تثبيت: 7 شاشات جوه التطبيق نفسه (من غير سيرفر ولا مكتبات).
// الاسم والرقم بيتحفظوا في الآخر بس (onSave) عشان الشاشات تكمل لحد الآخر.
const COLORS = ['#D64F0A', '#F08A3C', '#FFC857', '#2E9E6B', '#3B82F6', '#E85D9A'];

// أيقونات خط واحد (stroke) زي الموك اب
const IC = {
  bag: 'M6.2 7.6h11.6l1 12.4H5.2z M9.1 7.6a2.9 2.9 0 0 1 5.8 0',
  phones: 'M4.6 3.8h5a1.6 1.6 0 0 1 1.6 1.6v13.2a1.6 1.6 0 0 1-1.6 1.6h-5a1.6 1.6 0 0 1-1.6-1.6V5.4a1.6 1.6 0 0 1 1.6-1.6z M14.4 7.2h4a1.6 1.6 0 0 1 1.6 1.6v9.8a1.6 1.6 0 0 1-1.6 1.6h-4a1.6 1.6 0 0 1-1.6-1.6V8.8a1.6 1.6 0 0 1 1.6-1.6z',
  hash: 'M9.2 3.6L7.4 20.4 M16.6 3.6l-1.8 16.8 M4.6 9h15.2 M3.6 15h15.2',
  brush: 'M15.4 4.2l4.4 4.4-9.4 9.4-5 .6.6-5z M12.6 7l4.4 4.4',
  gift: 'M4 10h16v10H4z M3 7h18v3H3z M12 7v13 M12 7C9 7 8 3 10 3s2 4 2 4 0-4 2-4 1 4-2 4',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4z M10 21h4',
  dial: 'M6.8 2.8h10.4a1.6 1.6 0 0 1 1.6 1.6v15.2a1.6 1.6 0 0 1-1.6 1.6H6.8a1.6 1.6 0 0 1-1.6-1.6V4.4a1.6 1.6 0 0 1 1.6-1.6z M9 8h.01 M12 8h.01 M15 8h.01 M9 11.5h.01 M12 11.5h.01 M15 11.5h.01 M9 15h.01 M12 15h.01 M15 15h.01',
  list: 'M6.2 4.4h11.6a1.6 1.6 0 0 1 1.6 1.6v13.4a1.6 1.6 0 0 1-1.6 1.6H6.2a1.6 1.6 0 0 1-1.6-1.6V6a1.6 1.6 0 0 1 1.6-1.6z M9.2 4.4V2.8h5.6v1.6 M8.6 10.4l1.6 1.6 2.6-2.6 M8.6 16l1.6 1.6 2.6-2.6',
  user: 'M12 11.6a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z M4.8 20.4c1-3.4 3.8-5.3 7.2-5.3s6.2 1.9 7.2 5.3',
  phonecheck: 'M7.4 2.6h9.2a1.6 1.6 0 0 1 1.6 1.6v15.6a1.6 1.6 0 0 1-1.6 1.6H7.4a1.6 1.6 0 0 1-1.6-1.6V4.2a1.6 1.6 0 0 1 1.6-1.6z M10 5.6h4 M9.6 13.6l1.8 1.8 3.2-3.4',
};

const Icon = ({ d, size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#D64F0A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 42 }, (_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 0.9,
    dur: 2.2 + Math.random() * 1.8,
    size: 7 + Math.random() * 7,
    color: COLORS[i % COLORS.length],
    rot: Math.random() * 360,
    round: i % 3 === 0,
  })), []);
  return (
    <div className="wl-conf" aria-hidden="true">
      {pieces.map((p, i) => (
        <i key={i} style={{
          left: p.left + '%', width: p.size, height: p.round ? p.size : p.size * 0.5, background: p.color,
          borderRadius: p.round ? '50%' : 2, animationDelay: p.delay + 's', animationDuration: p.dur + 's', '--r': p.rot + 'deg',
        }} />
      ))}
    </div>
  );
}

// وجهات الكروت: بتتطبق لما العميل يخلص الترحيب ويدخل المتجر
const GO = {
  devices: { tab: 'cats', cat: 'الكل' },
  fix: { tab: 'fix' },
  offers: { tab: 'home' },
  codes: { tab: 'services' },
  selffix: { tab: 'fix' },
  services: { tab: 'services' },
  price: { tab: 'cats', cat: 'موبايلات مستعملة' },
};

const STEPS = 7;
const LABELS = ['يلا نبدأ', 'التالي', 'التالي', 'التالي', 'كمّل', 'كمّل', 'ادخل المتجر'];

export default function Welcome({ onSave }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [cc, setCc] = useState(''); // رقم الموبايل من غير الصفر اللي بعد +20
  const [want, setWant] = useState(null);
  const first = name.trim().split(' ')[0];
  const phoneOk = /^1[0-9]{9}$/.test(cc);
  const canGo = (step !== 4 || name.trim().length > 0) && (step !== 5 || phoneOk);
  const onBtn = () => {
    if (!canGo) return;
    if (step === 6) onSave(name, '0' + cc, want ? GO[want] : null);
    else setStep((s) => Math.min(STEPS - 1, s + 1));
  };
  const pick = (k) => setWant((w) => (w === k ? null : k));

  const art = [null, IC.bag, IC.dial, IC.list, IC.user, IC.phonecheck, null][step];

  return (
    <div className="wl" dir="rtl">
      <div className="wl-top">
        <span className="wl-c1" /><span className="wl-c2" />
        {(step === 0 || step === 4) && <img className={'wl-logo' + (step === 0 ? ' pulse' : '')} src="/icon-192.png" alt="" key={'l' + step} />}
        {step > 0 && step < 6 && step !== 4 && <div className="wl-tile" key={'t' + step}><Icon d={art} /></div>}
        {step === 6 && <Confetti key="conf" />}
        {step === 6 && <div className="wl-party" key="p"><svg width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20l5-13 9 9z M14 4v3 M19 9h-3 M18 4l-2 2 M5 4v2 M3 5h4" /></svg></div>}
      </div>

      <div className="wl-stage" key={'s' + step}>
        {step === 0 && (
          <div className="wl-body">
            <h1 className="wl-in d1">أهلاً بيك في<br />المتخصص ستور</h1>
            <p className="wl-in d2">كل اللي محتاجه في مكان واحد، بأسعار واضحة وخدمة تثق فيها.</p>
          </div>
        )}

        {step === 1 && (
          <div className="wl-pane">
            <h2 className="wl-h wl-in d1">هتلاقي عندنا</h2>
            <button type="button" className={'wl-wide wl-in d2' + (want === 'devices' ? ' sel' : '')} onClick={() => pick('devices')}>
              <Icon d={IC.phones} size={44} />
              <span>أجهزة جديد ومستعمل</span>
            </button>
            <div className="wl-duo">
              <button type="button" className={'wl-sq wl-in d3' + (want === 'fix' ? ' sel' : '')} onClick={() => pick('fix')}>
                <Icon d={IC.brush} />
                <span>طلب صيانة</span>
              </button>
              <button type="button" className={'wl-sq wl-in d4' + (want === 'offers' ? ' sel' : '')} onClick={() => pick('offers')}>
                <Icon d={IC.gift} />
                <span>عروض متجددة</span>
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="wl-pane">
            <h2 className="wl-h wl-in d1">أدوات في إيدك</h2>
            <div className="wl-tools">
              <button type="button" className={'wl-sq wl-in d2' + (want === 'codes' ? ' sel' : '')} onClick={() => pick('codes')}>
                <Icon d={IC.hash} />
                <span>أكواد جاهزة</span>
              </button>
              <button type="button" className={'wl-sq wl-in d2' + (want === 'selffix' ? ' sel' : '')} onClick={() => pick('selffix')}>
                <Icon d={IC.brush} />
                <span>إصلاح تلفونك بنفسك</span>
              </button>
              <button type="button" className={'wl-sq wl-in d3' + (want === 'services' ? ' sel' : '')} onClick={() => pick('services')}>
                <Icon d={'M12 3.2l7.6 2.8v5.6c0 4.2-3 7.6-7.6 8.6-4.6-1-7.6-4.4-7.6-8.6V6z M8.8 12.2l2.2 2.2 4.2-4.4'} />
                <span>خدمات حقيقية</span>
              </button>
              <button type="button" className={'wl-sq wl-in d3' + (want === 'price' ? ' sel' : '')} onClick={() => pick('price')}>
                <Icon d={'M4 12.4V4.6h7.8l7.6 7.6-7.2 7.2z M8.4 8.4h.01'} />
                <span>اعرف سعر جهازك</span>
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="wl-body">
            <h1 className="wl-in d1">تابع طلبك خطوة بخطوة</h1>
            <p className="wl-in d2">اطلب الصيانة أو المنتج وتابع حالته من التطبيق مباشرة.</p>
            <div className="wl-chip wl-in d3"><Icon d={IC.bell} size={22} /> إشعارات بكل جديد</div>
          </div>
        )}

        {step === 4 && (
          <div className="wl-body">
            <h1 className="wl-in d1">اسمك إيه؟</h1>
            <p className="wl-in d2">عشان نناديك باسمك ونجهز طلباتك أسرع</p>
            <input
              className="wl-input wl-in d3"
              placeholder="اكتب اسمك"
              value={name}
              maxLength={40}
              autoFocus={false}
              onFocus={(e) => { const t = e.target; setTimeout(() => { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { /* تجاهل */ } }, 350); }}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') onBtn(); }}
            />
          </div>
        )}

        {step === 5 && (
          <div className="wl-body">
            <h1 className="wl-in d1">رقمك إيه؟</h1>
            <p className="wl-in d2">عشان نوصلك بأي خدمة أو طلب أسرع</p>
            <div className="wl-phone wl-in d3">
              <span className="wl-cc">+20</span>
              <i />
              <input
                inputMode="numeric"
                placeholder="1XX XXX XXXX"
                value={cc}
                onChange={(e) => {
                  let d = e.target.value.replace(/[^0-9]/g, '');
                  if (d.startsWith('20') && d.length > 10) d = d.slice(2);
                  if (d.startsWith('0')) d = d.slice(1);
                  setCc(d.slice(0, 10));
                }}
                onKeyDown={(e) => { if (e.key === 'Enter') onBtn(); }}
                aria-label="رقم الموبايل"
              />
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="wl-body">
            <h1 className="wl-in d1">أهلاً يا <bdi>{first}</bdi>!</h1>
            <p className="wl-in d2">كل حاجة جاهزة. ابدأ تصفح العروض والمنتجات.</p>
            <div className="wl-chip wl-in d3"><Icon d={IC.gift} size={22} /> عروض النهاردة في انتظارك</div>
          </div>
        )}
      </div>

      <div className="wl-foot">
        <div className="wl-dots">
          {Array.from({ length: STEPS }, (_, k) => <i key={k} className={k === step ? 'on' : ''} />)}
        </div>
        <button className="wl-btn" disabled={!canGo} onMouseDown={(e) => e.preventDefault()} onClick={onBtn}>{LABELS[step]}</button>
      </div>
    </div>
  );
}
