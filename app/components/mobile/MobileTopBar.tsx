'use client';

import { memo } from 'react';
import {
  Info,
  Search,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import { type Locale, useLocale } from '../../i18n';
import type { MenuTab } from '../../types/geo';
import type {
  MobileSheetKind,
  ViewportHudMode,
} from '../../utils/viewportHud';
import PopFlowLogo from '../PopFlowLogo';
import { SegmentedPillSwitch } from '@/components/ui/segmented-pill-switch';

const TAB_ORDER: readonly MenuTab[] = ['density', 'travel', 'entry-exit'];

export interface MobileTopBarProps {
  hudMode: Extract<ViewportHudMode, 'mobile-portrait' | 'mobile-landscape'>;
  activeTab: MenuTab;
  onTabChange: (tab: MenuTab) => void;
  loadingRoutes?: boolean;
  selectedProvinceLabel: string;
  searchQuery: string;
  activeSheetKind: MobileSheetKind;
  hasActiveFilter: boolean;
  activeFilterCount: number;
  onOpenSearch: () => void;
  onToggleMobileFilter: () => void;
  onToggleRanking: () => void;
  onOpenAbout: () => void;
}

const MobileTopBar = memo(function MobileTopBar({
  hudMode,
  activeTab,
  onTabChange,
  loadingRoutes = false,
  selectedProvinceLabel,
  searchQuery,
  activeSheetKind,
  hasActiveFilter,
  activeFilterCount,
  onOpenSearch,
  onToggleMobileFilter,
  onToggleRanking,
  onOpenAbout,
}: MobileTopBarProps) {
  const { locale, setLocale, t } = useLocale();
  const isLandscape = hudMode === 'mobile-landscape';
  const isFiltersActive = activeSheetKind === 'filters';
  const isRankingActive = activeSheetKind === 'ranking';

  const langOptions = [
    { value: 'th', label: 'th' },
    { value: 'en', label: 'en' },
  ] as const satisfies ReadonlyArray<{ value: Locale; label: string }>;

  if (isLandscape) {
    const activeIndex = Math.max(0, TAB_ORDER.indexOf(activeTab));
    const tabs: ReadonlyArray<{ id: MenuTab; label: string }> = [
      { id: 'density', label: t.sidebar.tabs.densityShort },
      { id: 'travel', label: t.sidebar.tabs.travelShort },
      { id: 'entry-exit', label: t.sidebar.tabs.entryExitShort },
    ];

    return (
      <header
        data-slot="mobile-top-bar"
        className="pointer-events-auto fixed top-1.5 right-2 left-2 z-20 flex h-10 items-center justify-between gap-1.5 rounded-2xl border border-zinc-200/85 bg-white px-1.5 text-zinc-800 shadow-[0_6px_20px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03]"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <PopFlowLogo className="h-6 w-6 shrink-0 shadow-xs" />
          <nav
            aria-label="PopFlow Thailand"
            className="relative grid w-[15.5rem] grid-cols-3 rounded-xl bg-zinc-100 p-0.5 ring-1 ring-zinc-200/80"
          >
            <div className="relative col-span-3 grid grid-cols-3">
              <span
                aria-hidden="true"
                data-slot="sidebar-active-indicator"
                style={{
                  width: 'calc(100% / 3)',
                  transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
                }}
                className="pointer-events-none absolute inset-y-0 left-0 z-0 rounded-[10px] bg-zinc-900 shadow-xs transition-transform duration-[var(--duration-ui-slide)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none"
              />
              {tabs.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onTabChange(item.id)}
                    className={`relative z-10 flex h-7 cursor-pointer items-center justify-center rounded-[10px] px-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                      isActive
                        ? 'text-white'
                        : 'text-zinc-700 hover:text-zinc-950'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {item.id === 'travel' && loadingRoutes && (
                      <span
                        aria-label={t.sidebar.loadingRoutesAriaLabel}
                        className={`pointer-events-none absolute right-1 h-2.5 w-2.5 shrink-0 motion-safe:animate-spin rounded-full border-2 ${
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
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onToggleMobileFilter}
            aria-expanded={isFiltersActive}
            aria-pressed={isFiltersActive}
            className={`relative flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
              isFiltersActive
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.sidebar.filterToggle}</span>
            {activeFilterCount > 0 ? (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-600 px-1 text-[9px] font-bold text-white tabular-nums">
                {activeFilterCount}
              </span>
            ) : (
              hasActiveFilter && (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-violet-600"
                />
              )
            )}
          </button>

          <button
            type="button"
            onClick={onToggleRanking}
            aria-pressed={isRankingActive}
            aria-label={t.sidebar.top10Ranking}
            title={t.sidebar.top10Ranking}
            className={`flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
              isRankingActive
                ? 'border-violet-300 bg-violet-50 text-violet-900 ring-1 ring-violet-300/60'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Top 10</span>
          </button>

          <SegmentedPillSwitch
            value={locale}
            onChange={setLocale}
            size="xs"
            ariaLabel={t.sidebar.languageSwitchAriaLabel}
            className="shrink-0"
            itemClassName="min-w-[1.65rem] px-1.5 py-0.5 uppercase"
            options={langOptions}
          />

          <button
            type="button"
            onClick={onOpenAbout}
            aria-label={t.sidebar.aboutAriaLabel}
            title={t.sidebar.aboutTooltip}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
          >
            <Info className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>
    );
  }

  return (
    <header
      data-slot="mobile-top-bar"
      className="pointer-events-auto fixed top-2.5 right-2.5 left-2.5 z-20 flex h-12 items-center gap-1.5 rounded-2xl border border-zinc-200/85 bg-white px-2 text-zinc-800 shadow-[0_8px_24px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03]"
    >
      <button
        type="button"
        onClick={onOpenSearch}
        aria-label={`${t.filters.searchPlaceholder} (${selectedProvinceLabel})`}
        className="flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-100/90 px-2.5 text-left text-xs text-zinc-700 ring-1 ring-zinc-200/80 transition-colors hover:bg-zinc-200/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
        <span className="truncate font-semibold text-zinc-900">
          {searchQuery.trim() || selectedProvinceLabel}
        </span>
      </button>

      <button
        type="button"
        onClick={onToggleMobileFilter}
        aria-expanded={isFiltersActive}
        aria-pressed={isFiltersActive}
        className={`relative flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
          isFiltersActive
            ? 'bg-zinc-900 text-white'
            : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t.sidebar.filterToggle}</span>
        {activeFilterCount > 0 ? (
          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-600 px-1 text-[9px] font-bold text-white tabular-nums">
            {activeFilterCount}
          </span>
        ) : (
          hasActiveFilter && (
            <>
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-violet-600"
              />
              <span className="sr-only">
                {t.filters.demographicsFiltering}
              </span>
            </>
          )
        )}
      </button>

      <SegmentedPillSwitch
        value={locale}
        onChange={setLocale}
        size="xs"
        ariaLabel={t.sidebar.languageSwitchAriaLabel}
        className="shrink-0"
        itemClassName="min-w-[1.75rem] px-1.5 py-1 uppercase"
        options={langOptions}
      />

      <button
        type="button"
        onClick={onOpenAbout}
        aria-label={t.sidebar.aboutAriaLabel}
        title={t.sidebar.aboutTooltip}
        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
      >
        <Info className="h-4 w-4" aria-hidden="true" />
      </button>
    </header>
  );
});

export default MobileTopBar;
