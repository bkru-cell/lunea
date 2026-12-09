'use client';

import React from 'react';

export type NavTab = 'today' | 'relations' | 'tarot' | 'companion' | 'profile';

interface BottomNavProps {
  activeTab: NavTab;
  onChange: (tab: NavTab) => void;
}

const NAV_ITEMS: Array<{
  id: Exclude<NavTab, 'profile'>;
  label: string;
  icon: string;
}> = [
  { id: 'today', label: 'Сегодня', icon: '✨' },
  { id: 'relations', label: 'Отношения', icon: '💫' },
  { id: 'tarot', label: 'Таро/Астро', icon: '🔮' },
  { id: 'companion', label: 'Чат', icon: '🌙' },
];

export default function BottomNav({ activeTab, onChange }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#0B0D1E]/95 backdrop-blur-md border-t border-[#E6C27A]/15">
      <div className="max-w-md mx-auto grid grid-cols-4 py-2 px-2">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors ${
                isActive
                  ? 'text-[#E6C27A] bg-[#E6C27A]/10'
                  : 'text-[#9DA3C2] hover:text-[#F7F5F0]'
              }`}
            >
              <span className="text-lg leading-none mb-1">{item.icon}</span>
              <span className="text-[11px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
