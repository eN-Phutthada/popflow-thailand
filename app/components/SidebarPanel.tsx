'use client';

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowUpDown,
  Info,
  SlidersHorizontal,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { type Locale, useLocale } from '../i18n';
import type { MenuTab } from '../types/geo';
import { isReducedMotionPreferred } from '../utils/animatedPresence';
import PopFlowLogo from './PopFlowLogo';
import { SegmentedPillSwitch } from '@/components/ui/segmented-pill-switch';

const DataDictionaryModal = dynamic(() => import('./DataDictionaryModal'), {
  ssr: false,
});

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface SidebarPanelProps {
  activeTab: MenuTab;
  onTabChange: (tab: MenuTab) => void;
  loadingRoutes?: boolean;
  mobileFilterOpen?: boolean;
  onToggleMobileFilter?: () => void;
  hasActiveFilter?: boolean;
  showRanking?: boolean;
  onToggleRanking?: () => void;
  onOpenAbout?: () => void;
}

const SidebarPanel = memo(function SidebarPanel({
  activeTab,
  onTabChange,
  loadingRoutes = false,
  mobileFilterOpen = false,
  onToggleMobileFilter,
  hasActiveFilter = false,
  showRanking = false,
  onToggleRanking,
  onOpenAbout,
}: SidebarPanelProps) {
  const [showAbout, setShowAbout] = useState(false);
  const { locale, setLocale, t } = useLocale();
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<MenuTab, HTMLButtonElement | null>>({
    density: null,
    travel: null,
    'entry-exit': null,
  });
  const hasMeasuredRef = useRef(false);
  const activeTabRef = useRef<MenuTab>(activeTab);
  const lastMeasuredTabRef = useRef<MenuTab>(activeTab);
  const [indicator, setIndicator] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    ready: boolean;
    animate: boolean;
  }>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    ready: false,
    animate: false,
  });

  const measureIndicator = useCallback(
    (targetTab: MenuTab, shouldAnimate: boolean) => {
      const btn = buttonRefs.current[targetTab];
      if (!btn) return;
      const nextX = btn.offsetLeft;
      const nextY = btn.offsetTop;
      const nextWidth = btn.offsetWidth;
      const nextHeight = btn.offsetHeight;
      if (nextWidth <= 0 || nextHeight <= 0) return;

      const allowMotion = shouldAnimate && !isReducedMotionPreferred();
      hasMeasuredRef.current = true;
      lastMeasuredTabRef.current = targetTab;
      setIndicator((prev) => {
        if (
          prev.ready &&
          prev.x === nextX &&
          prev.y === nextY &&
          prev.width === nextWidth &&
          prev.height === nextHeight
        ) {
          return prev;
        }
        return {
          x: nextX,
          y: nextY,
          width: nextWidth,
          height: nextHeight,
          ready: true,
          animate: allowMotion,
        };
      });
    },
    [],
  );

  // Single long-lived ResizeObserver (no teardown/recreation on tab or locale changes)
  useEffect(() => {
    const container = menuContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    let resizeRafId = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() =>
        measureIndicator(activeTabRef.current, false),
      );
    });

    observer.observe(container);
    for (const btn of Object.values(buttonRefs.current)) {
      if (btn) observer.observe(btn);
    }

    return () => {
      cancelAnimationFrame(resizeRafId);
      observer.disconnect();
    };
  }, [measureIndicator]);

  // Measure synchronously before paint when activeTab or locale changes
  useIsomorphicLayoutEffect(() => {
    activeTabRef.current = activeTab;
    const tabChanged =
      hasMeasuredRef.current && lastMeasuredTabRef.current !== activeTab;
    measureIndicator(activeTab, tabChanged);
  }, [activeTab, locale, measureIndicator]);

  const menuItems: { id: MenuTab; label: string; shortLabel: string }[] = [
    {
      id: 'density',
      label: t.sidebar.tabs.density,
      shortLabel: t.sidebar.tabs.densityShort,
    },
    {
      id: 'travel',
      label: t.sidebar.tabs.travel,
      shortLabel: t.sidebar.tabs.travelShort,
    },
    {
      id: 'entry-exit',
      label: t.sidebar.tabs.entryExit,
      shortLabel: t.sidebar.tabs.entryExitShort,
    },
  ];

  return (
    <div className="w-full rounded-2xl border border-zinc-200/85 bg-white p-2.5 text-sm text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:p-3 short:w-fit short:max-w-[calc(100vw-4rem)] short:p-1.5">
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-zinc-200 px-1 pb-2 md:mb-2.5 md:px-1.5 md:pb-2.5 short:mb-1 short:pb-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <PopFlowLogo className="h-8 w-8 shrink-0 shadow-sm md:h-9 md:w-9" />
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="truncate text-sm font-bold tracking-tight text-zinc-900 md:text-base">
                PopFlow Thailand
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenAbout) {
                        onOpenAbout();
                      } else {
                        setShowAbout(true);
                      }
                    }}
                    aria-label={t.sidebar.aboutAriaLabel}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
                  >
                    <Info className="h-4 w-4" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6}>
                  {t.sidebar.aboutTooltip}
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="hidden truncate text-xs text-zinc-600 md:mt-0.5 md:block short:hidden">
              {t.sidebar.subtitle}
            </div>
          </div>
        </div>

        {onToggleMobileFilter && (
          <button
            type="button"
            onClick={onToggleMobileFilter}
            aria-expanded={mobileFilterOpen}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 md:hidden short:flex short:px-2 short:py-1 short:text-[11px] ${mobileFilterOpen
              ? 'bg-zinc-900 text-white'
              : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.sidebar.filterToggle}</span>
            {hasActiveFilter && (
              <>
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-violet-600"
                />
                <span className="sr-only">
                  {t.filters.demographicsFiltering}
                </span>
              </>
            )}
          </button>
        )}
      </div>

      <div
        ref={menuContainerRef}
        className="relative grid grid-cols-3 gap-1 md:flex md:flex-col md:gap-1.5 short:grid short:grid-cols-3 short:gap-1"
      >
        {indicator.ready && (
          <span
            aria-hidden="true"
            data-slot="sidebar-active-indicator"
            style={{
              width: `${indicator.width}px`,
              height: `${indicator.height}px`,
              transform: `translate3d(${indicator.x}px, ${indicator.y}px, 0)`,
            }}
            className={`pointer-events-none absolute top-0 left-0 z-0 rounded-xl bg-zinc-900 shadow-sm ${
              indicator.animate
                ? 'transition-transform duration-[var(--duration-ui-slide)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none'
                : 'transition-none'
            }`}
          />
        )}
        {menuItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                buttonRefs.current[item.id] = el;
              }}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onTabChange(item.id)}
              className={`relative z-10 flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-center text-xs font-semibold transition-colors duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 md:w-full md:justify-between md:px-3 md:py-2 md:text-left md:text-sm short:w-auto short:justify-center short:px-2 short:py-1 short:text-[11px] ${
                isActive
                  ? indicator.ready
                    ? 'text-white'
                    : 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                {item.id === 'density' ? (
                  <Users
                    aria-hidden="true"
                    className="hidden h-4 w-4 shrink-0 md:block short:hidden"
                  />
                ) : item.id === 'travel' ? (
                  <TrendingUp
                    aria-hidden="true"
                    className="hidden h-4 w-4 shrink-0 md:block short:hidden"
                  />
                ) : (
                  <ArrowUpDown
                    aria-hidden="true"
                    className="hidden h-4 w-4 shrink-0 md:block short:hidden"
                  />
                )}
                <span className="md:hidden short:inline">{item.shortLabel}</span>
                <span className="hidden md:inline short:hidden">{item.label}</span>
              </span>
              {item.id === 'travel' && loadingRoutes && (
                <span
                  aria-label={t.sidebar.loadingRoutesAriaLabel}
                  className={`pointer-events-none absolute right-1.5 h-3 w-3 shrink-0 motion-safe:animate-spin rounded-full border-2 md:static md:ml-1.5 md:h-3.5 md:w-3.5 short:absolute short:right-1 short:ml-0 short:h-3 short:w-3 ${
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

      <div className="mt-2.5 flex items-center gap-1.5 border-t border-zinc-200/80 pt-2.5 short:mt-1.5 short:pt-1.5">
        {onToggleRanking && (
          <button
            type="button"
            onClick={onToggleRanking}
            aria-pressed={showRanking}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 short:py-1 ${showRanking
              ? 'border-violet-300 bg-violet-50 text-violet-900 shadow-xs ring-1 ring-violet-300/60'
              : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
              }`}
          >
            <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.sidebar.top10Ranking}</span>
          </button>
        )}
        <SegmentedPillSwitch
          value={locale}
          onChange={setLocale}
          size="sm"
          ariaLabel={t.sidebar.languageSwitchAriaLabel}
          className="shrink-0"
          itemClassName="min-w-[2rem] px-2 uppercase short:py-0.5"
          options={
            [
              { value: 'th', label: 'th' },
              { value: 'en', label: 'en' },
            ] as const satisfies ReadonlyArray<{ value: Locale; label: string }>
          }
        />
      </div>

      {!onOpenAbout && showAbout && (
        <DataDictionaryModal onClose={() => setShowAbout(false)} />
      )}
    </div>
  );
});

export default SidebarPanel;