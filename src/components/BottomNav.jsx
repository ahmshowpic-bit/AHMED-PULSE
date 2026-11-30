import React from 'react';

const TABS = [
  {
    id: 'home', label: 'الرئيسية',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 10.5L12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" />
      </svg>
    ),
  },
  {
    id: 'cats', label: 'الأقسام',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
        <rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" />
      </svg>
    ),
  },
  {
    id: 'services', label: 'خدماتي',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 7.5H6a2.5 2.5 0 010-5h12.5v5" /><rect x="3" y="7.5" width="18" height="12.5" rx="2.5" />
        <circle cx="16.5" cy="13.7" r="1.1" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    id: 'requests', label: 'طلباتي',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="4" width="14" height="17" rx="2.5" /><path d="M9 4.5V3h6v1.5" />
        <path d="M9 10h6M9 14h6M9 18h3.5" />
      </svg>
    ),
  },
  {
    id: 'contact', label: 'تواصل',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 11.5a8.5 8.5 0 01-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1121 11.5z" />
      </svg>
    ),
  },
];

export default function BottomNav({ active, onChange }) {
  return (
    <nav className="bottomnav">
      {TABS.map((t) => (
        <button key={t.id} className={`nitem ${active === t.id ? 'on' : ''}`} onClick={() => onChange(t.id)}>
          {t.icon}
          {t.label}
          {active === t.id && <span className="nbar" />}
        </button>
      ))}
    </nav>
  );
}
