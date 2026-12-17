'use client';

import { useEffect, useState } from 'react';
import type { MenuTab } from '../types/geo';
import DataDictionaryModal from './DataDictionaryModal';
import PopFlowLogo from './PopFlowLogo';

interface SidebarPanelProps {
  activeTab: MenuTab;
  onTabChange: (tab: MenuTab) => void;
  loadingRoutes?: boolean;
  mobileFilterOpen?: boolean;
  onToggleMobileFilter?: () => void;
  hasActiveFilter?: boolean;
  showRanking?: boolean;
  onToggleRanking?: () => void;
  onExportCsv?: () => void;
  onExportPng?: () => void;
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
  showRanking = false,
  onToggleRanking,
  onExportCsv,
  onExportPng,
}: SidebarPanelProps) {
  const [showAbout, setShowAbout] = useState(false);

  useEffect(() => {
    if (!showAbout) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAbout(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAbout]);

  return (
    <div className="w-full rounded-2xl border border-zinc-200/85 bg-white p-2.5 text-sm text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:p-3">
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-zinc-200 px-1 pb-2 md:mb-2.5 md:px-1.5 md:pb-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <PopFlowLogo className="h-8 w-8 shrink-0 shadow-sm md:h-9 md:w-9" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-bold tracking-tight text-zinc-900 md:text-base">
                PopFlow Thailand
              </span>
              <button
                type="button"
                onClick={() => setShowAbout(true)}
                aria-label="เกี่ยวกับข้อมูลและแหล่งที่มา"
                title="แหล่งที่มาและคำอธิบายข้อมูล"
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-zinc-300 text-[10px] font-bold text-zinc-500 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-600"
              >
                i
              </button>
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
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-center text-xs font-semibold transition-all md:w-full md:justify-between md:px-3 md:py-2 md:text-left md:text-sm ${activeTab === item.id
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
          >
            <span className="flex items-center gap-2 truncate">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="hidden h-4 w-4 shrink-0 md:block"
              >
                {item.id === 'density' ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
                  />
                ) : item.id === 'travel' ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 19h16M5 14l4-6 5 4 5-7"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7 16V4m0 0-4 4m4-4 4 4m6 0v12m0 0 4-4m-4 4-4-4"
                  />
                )}
              </svg>
              <span className="md:hidden">{item.shortLabel}</span>
              <span className="hidden md:inline">{item.label}</span>
            </span>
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

      {(onToggleRanking || onExportCsv || onExportPng) && (
        <div className="mt-2 flex items-center gap-1.5 border-t border-zinc-200/80 pt-2">
          {onToggleRanking && (
            <button
              type="button"
              onClick={onToggleRanking}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-colors ${showRanking
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-3.5 w-3.5 shrink-0"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8 21h8m-4-4v4M6 4h12v5a6 6 0 0 1-12 0V4Z"
                />
              </svg>
              <span>Top 10 อันดับ</span>
            </button>
          )}
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              title="ส่งออกข้อมูลปัจจุบันเป็น CSV"
              aria-label="ส่งออก CSV"
              className="flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 transition-colors hover:bg-zinc-100"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-3 w-3 shrink-0"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
                />
              </svg>
              <span>CSV</span>
            </button>
          )}
          {onExportPng && (
            <button
              type="button"
              onClick={onExportPng}
              title="บันทึกภาพแผนที่เป็น PNG"
              aria-label="บันทึกภาพ PNG"
              className="flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 transition-colors hover:bg-zinc-100"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-3 w-3 shrink-0"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 7h3l2-2h6l2 2h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm8 9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
                />
              </svg>
              <span>PNG</span>
            </button>
          )}
        </div>
      )}

      {showAbout && <DataDictionaryModal onClose={() => setShowAbout(false)} />}
    </div>
  );
}