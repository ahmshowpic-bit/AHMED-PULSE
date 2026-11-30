import React, { useState } from 'react';

// شاشة الاسم: بتظهر أول مرة بس. الزبون يكتب اسمه وبيتحفظ على الجهاز.
// لو حذف التطبيق وثبّته بيكتبه من جديد (مفيش حسابات).
export default function NameGate({ onSave }) {
  const [value, setValue] = useState('');

  return (
    <div className="namegate">
      <div className="box">
        <h3>أهلًا بيك في المتخصص Store</h3>
        <p>اكتب اسمك مرة واحدة بس، عشان طلباتك توصل للمحل باسمك. مفيش حسابات ولا تسجيل.</p>
        <div className="form" style={{ padding: 0 }}>
          <input
            className="finput"
            style={{ textAlign: 'center' }}
            placeholder="اسمك الكريم"
            value={value}
            maxLength={40}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && value.trim()) onSave(value); }}
          />
          <button className="btn big" style={{ width: '100%', margin: '4px 0 0' }} disabled={!value.trim()} onClick={() => onSave(value)}>
            دخول
          </button>
        </div>
      </div>
    </div>
  );
}
