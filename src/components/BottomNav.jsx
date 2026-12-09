import React from 'react';
import { Icon } from '../icons';

// ترتيب الشريط (من اليمين لليسار): الرئيسية، خدماتي، صيانة، تواصل، طلباتي
// لكل قسم لون خاص بيظهر وهو مفتوح بس
export const TABS = [
  { id: 'home', label: 'الرئيسية', icon: 'home', color: '#D64F0A' },
  { id: 'services', label: 'خدماتي', icon: 'services', color: '#7C3AED' },
  { id: 'fix', label: 'صيانة', icon: 'fix', color: '#0D9488' },
  { id: 'contact', label: 'تواصل', icon: 'contact', color: '#2563EB' },
  { id: 'requests', label: 'طلباتي', icon: 'requests', color: '#B45309' },
];

export default function BottomNav({ active, onChange }) {
  const grp = { cats: 'home', acc: 'services', product: 'home' }[active] || active;
  return (
    <div className="navwrap"><nav className="bottomnav">
      {TABS.map((t) => {
        const on = grp === t.id;
        return (
          <button
            key={t.id}
            className={`nitem ${on ? 'on' : ''}`}
            style={on ? { '--c': t.color, '--tint': `${t.color}1F` } : undefined}
            onClick={() => onChange(t.id)}
            aria-current={on ? 'page' : undefined}
          >
            <Icon name={t.icon} size={22} />
            {t.label}
          </button>
        );
      })}
    </nav></div>
  );
}
