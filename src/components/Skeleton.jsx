import React from 'react';

// سكلتون الإقلاع: بلكات رمادية بنفس شكل الكروت الحقيقية، بتظهر لحد ما الداتا توصل.
// الهدف إن العميل ميشوفش شاشة فاضية ولا يقفل التطبيق قبل ما يفتح.
export function SkelCard() {
  return (
    <div className="skelcard" aria-hidden="true">
      <div className="skelbox" />
      <div className="skelline w70" />
      <div className="skelline w40" />
    </div>
  );
}

export default function HomeSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="carwrap">
        <div className="car"><div className="slide skelbanner" /></div>
      </div>
      <div className="sect"><h4>وصل حديثًا</h4></div>
      <div className="grid">
        <SkelCard /><SkelCard /><SkelCard /><SkelCard />
      </div>
    </div>
  );
}
