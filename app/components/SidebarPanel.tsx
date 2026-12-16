'use client';

import type { MenuTab } from '../types/geo';
import PopFlowLogo from './PopFlowLogo';

interface SidebarPanelProps {
  activeTab: MenuTab;
  onTabChange: (tab: MenuTab) => void;
  loadingRoutes?: boolean;
  mobileFilterOpen?: boolean;
  onToggleMobileFilter?: () => void;
  hasActiveFilter?: boolean;
}

const MENU_ITEMS: { id: MenuTab; label: string; shortLabel: string }[] = [
  { id: 'density', label: '1. จำนวนประชากร', shortLabel: '1. ประชากร' },
  { id: 'travel', label: '2. การเดินทาง', shortLabel: '2. เดินทาง' },
  { id: 'entry-exit', label: '3. เข้า-ออกเขต', shortLabel: '3. เข้า-ออก' },
];

export default function SidebarPanel({
  activeTab,
  onTabChange,
  loadingRoutes = false,
  mobileFilterOpen = false,
  onToggleMobileFilter,
  hasActiveFilter = false,
}: SidebarPanelProps) {
  return (
    <div className="w-full rounded-xl bg-white/95 p-2.5 text-sm text-zinc-800 shadow-lg md:p-3">
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-zinc-200 px-1 pb-2 md:mb-2.5 md:px-1.5 md:pb-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <PopFlowLogo className="h-8 w-8 shrink-0 shadow-sm md:h-9 md:w-9" />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold tracking-tight text-zinc-900 md:text-base">
              PopFlow Thailand
            </div>
            <div className="hidden text-xs text-zinc-500 md:mt-0.5 md:block">
              แผนที่ประชากรและการเดินทาง
            </div>
          </div>
        </div>

        {onToggleMobileFilter && (
          <button
            type="button"
            onClick={onToggleMobileFilter}
            aria-expanded={mobileFilterOpen}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors md:hidden ${mobileFilterOpen
              ? 'bg-zinc-900 text-white'
              : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-3.5 w-3.5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 6h18M7 12h10m-7 6h4"
              />
            </svg>
            <span>ตัวกรอง</span>
            {hasActiveFilter && (
              <span className="h-2 w-2 rounded-full bg-blue-500" />
            )}
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1 md:flex md:flex-col md:gap-1.5">
        {MENU_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onTabChange(item.id)}
            className={`flex items-center justify-center rounded-lg px-2 py-2 text-center text-xs font-semibold transition-colors md:w-full md:justify-between md:px-3.5 md:py-2.5 md:text-left md:text-sm ${activeTab === item.id
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
          >
            <span className="md:hidden">{item.shortLabel}</span>
            <span className="hidden md:inline">{item.label}</span>
            {item.id === 'travel' && loadingRoutes && (
              <span
                aria-label="กำลังโหลดเส้นทาง"
                className={`ml-1.5 h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 ${activeTab === item.id
                    ? 'border-white/30 border-t-white'
                    : 'border-zinc-300 border-t-zinc-700'
                  }`}
              />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}