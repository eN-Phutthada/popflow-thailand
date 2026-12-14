'use client';

import type { MenuTab } from '../types/geo';

interface SidebarPanelProps {
  activeTab: MenuTab;
  onTabChange: (tab: MenuTab) => void;
  loadingRoutes?: boolean;
}

const MENU_ITEMS: { id: MenuTab; label: string }[] = [
  { id: 'density', label: '1. จำนวนประชากร' },
  { id: 'travel', label: '2. การเดินทาง' },
  { id: 'entry-exit', label: '3. เข้า-ออกเขต' },
];

export default function SidebarPanel({
  activeTab,
  onTabChange,
  loadingRoutes = false,
}: SidebarPanelProps) {
  return (
    <div className="w-full rounded-xl bg-white/95 p-3 text-sm text-zinc-800 shadow-lg backdrop-blur">
      <div className="mb-2.5 border-b border-zinc-200 px-1.5 pb-2.5">
        <div className="text-base font-bold tracking-tight text-zinc-900">
          PopFlow Thailand
        </div>
        <div className="mt-0.5 text-xs text-zinc-500">
          แผนที่ประชากรและการเดินทาง
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        {MENU_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onTabChange(item.id)}
            className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-sm font-semibold transition-colors ${activeTab === item.id
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
          >
            <span>{item.label}</span>
            {item.id === 'travel' && loadingRoutes && (
              <span className="text-xs font-normal opacity-80">
                กำลังโหลด...
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
