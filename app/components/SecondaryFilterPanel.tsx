'use client';

import { memo, useMemo } from 'react';
import { useLocale } from '../i18n';
import type { DemographicFilter } from '../types/geo';
import DemographicFilters from './filters/DemographicFilters';

interface SecondaryFilterPanelProps {
  filter: DemographicFilter;
  onFilterChange: (next: DemographicFilter) => void;
  onClose: () => void;
  hasTimeControls?: boolean;
}

const SecondaryFilterPanel = memo(function SecondaryFilterPanel({
  filter,
  onFilterChange,
  onClose,
  hasTimeControls = false,
}: SecondaryFilterPanelProps) {
  const { t } = useLocale();
  const activeFilterGroups = useMemo(() => {
    let count = 0;
    if (!filter.male || !filter.female) count++;
    if (
      !filter.ageLessthan18 ||
      !filter.age18To25 ||
      !filter.age26To35 ||
      !filter.age36To45 ||
      !filter.age46To60 ||
      !filter.ageMorethan60
    ) {
      count++;
    }
    if (
      !filter.affVeryHigh ||
      !filter.affHigh ||
      !filter.affMedium ||
      !filter.affLow
    ) {
      count++;
    }
    return count;
  }, [filter]);

  return (
    <div
      className={`animate-panel-in motion-reduce:animate-none flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-zinc-200/85 bg-white text-sm text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:w-48 short:w-44 md:short:w-48 ${
        hasTimeControls
          ? 'max-h-[28dvh] md:max-h-[calc(100dvh-14rem)] short:max-h-[calc(100dvh-17.25rem)] md:short:max-h-[calc(100dvh-18.25rem)]'
          : 'max-h-[28dvh] md:max-h-[calc(100dvh-12rem)] short:max-h-[calc(100dvh-9.75rem)]'
      }`}
    >
      <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-zinc-100 px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-xs font-semibold text-zinc-900">
            {t.filters.secondaryTitle}
          </span>
          {activeFilterGroups > 0 && (
            <span className="shrink-0 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-800 tabular-nums">
              {activeFilterGroups}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-expanded
          aria-label={t.filters.secondaryCollapseAriaLabel}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m18 15-6-6-6 6"
            />
          </svg>
        </button>
      </div>

      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2.5 pt-2 pb-2.5">
        <DemographicFilters
          filter={filter}
          onFilterChange={onFilterChange}
          hideHeader
        />
      </div>
    </div>
  );
});

export default SecondaryFilterPanel;
