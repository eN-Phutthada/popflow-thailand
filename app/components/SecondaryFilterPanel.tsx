'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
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
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const [showBottomFade, setShowBottomFade] = useState(false);

  const updateScrollFade = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setShowBottomFade(false);
      return;
    }
    const next = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setShowBottomFade((prev) => (prev === next ? prev : next));
  }, []);

  const scheduleScrollFadeUpdate = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      updateScrollFade();
    });
  }, [updateScrollFade]);

  useEffect(() => {
    const el = scrollRef.current;
    scheduleScrollFadeUpdate();
    window.addEventListener('resize', scheduleScrollFadeUpdate);
    const observer =
      el && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(scheduleScrollFadeUpdate)
        : null;
    if (observer && el) {
      observer.observe(el);
      if (el.firstElementChild) {
        observer.observe(el.firstElementChild);
      }
    }
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      window.removeEventListener('resize', scheduleScrollFadeUpdate);
      observer?.disconnect();
    };
  }, [scheduleScrollFadeUpdate, hasTimeControls]);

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
      className={`flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-zinc-200/85 bg-white text-sm text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:w-64 short:w-52 md:short:w-64 ${
        hasTimeControls
          ? 'max-h-[30dvh] md:max-h-[calc(100dvh-22rem)] short:max-h-[calc(100dvh-17.25rem)] md:short:max-h-[calc(100dvh-18.25rem)]'
          : 'max-h-[32dvh] md:max-h-[calc(100dvh-18.5rem)] short:max-h-[calc(100dvh-13.25rem)]'
      }`}
    >
      <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-zinc-100 px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-xs font-semibold text-zinc-900">
            {t.filters.secondaryTitle}
          </span>
          {activeFilterGroups > 0 && (
            <span className="animate-swap-in shrink-0 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-800 tabular-nums">
              {activeFilterGroups}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.filters.secondaryCollapseAriaLabel}
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-600 transition-[background-color,color,transform] duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] hover:bg-zinc-200 hover:text-zinc-900 active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          onScroll={scheduleScrollFadeUpdate}
          data-slot="secondary-scroll-container"
          className="ui-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2.5 py-2 short:px-2"
        >
          <DemographicFilters
            filter={filter}
            onFilterChange={onFilterChange}
            hideHeader
          />
        </div>
        <div
          aria-hidden="true"
          data-slot="secondary-scroll-fade"
          data-visible={showBottomFade ? 'true' : 'false'}
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-white via-white/75 to-transparent transition-opacity duration-150 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none short:h-4 ${
            showBottomFade ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    </div>
  );
});

export default SecondaryFilterPanel;
