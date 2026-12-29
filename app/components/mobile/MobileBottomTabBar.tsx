'use client';

import { memo } from 'react';
import { ArrowUpDown, TrendingUp, Users } from 'lucide-react';
import { useLocale } from '../../i18n';
import type { MenuTab } from '../../types/geo';

const TAB_ORDER: readonly MenuTab[] = ['density', 'travel', 'entry-exit'];

export interface MobileBottomTabBarProps {
  activeTab: MenuTab;
  onTabChange: (tab: MenuTab) => void;
  loadingRoutes?: boolean;
}

const MobileBottomTabBar = memo(function MobileBottomTabBar({
  activeTab,
  onTabChange,
  loadingRoutes = false,
}: MobileBottomTabBarProps) {
  const { t } = useLocale();
  const activeIndex = Math.max(0, TAB_ORDER.indexOf(activeTab));

  const tabs: ReadonlyArray<{ id: MenuTab; label: string }> = [
    { id: 'density', label: t.sidebar.tabs.densityShort },
    { id: 'travel', label: t.sidebar.tabs.travelShort },
    { id: 'entry-exit', label: t.sidebar.tabs.entryExitShort },
  ];

  return (
    <nav
      data-slot="mobile-bottom-tab-bar"
      aria-label="PopFlow Thailand"
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200/90 bg-white px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
    >
      <div className="relative grid grid-cols-3 rounded-xl bg-zinc-100/90 p-0.5 ring-1 ring-zinc-200/80">
        <div className="relative col-span-3 grid grid-cols-3">
          <span
            aria-hidden="true"
            data-slot="sidebar-active-indicator"
            style={{
              width: 'calc(100% / 3)',
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
            }}
            className="pointer-events-none absolute inset-y-0 left-0 z-0 rounded-[10px] bg-zinc-900 shadow-sm transition-transform duration-[var(--duration-ui-slide)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none"
          />
          {tabs.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onTabChange(item.id)}
                className={`relative z-10 flex min-h-[42px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[10px] px-1.5 py-1 text-[11px] font-semibold transition-colors duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                  isActive
                    ? 'text-white'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {item.id === 'density' ? (
                  <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : item.id === 'travel' ? (
                  <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ArrowUpDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate leading-tight">{item.label}</span>
                {item.id === 'travel' && loadingRoutes && (
                  <span
                    aria-label={t.sidebar.loadingRoutesAriaLabel}
                    className={`pointer-events-none absolute top-1.5 right-2 h-3 w-3 shrink-0 motion-safe:animate-spin rounded-full border-2 ${
                      isActive
                        ? 'border-white/30 border-t-white'
                        : 'border-zinc-300 border-t-zinc-700'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
});

export default MobileBottomTabBar;
