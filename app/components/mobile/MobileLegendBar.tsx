'use client';

import { memo } from 'react';
import { getEntryExitModeLabel, useLocale } from '../../i18n';
import type { EntryExitViewMode, MenuTab } from '../../types/geo';
import type { ViewportHudMode } from '../../utils/viewportHud';
import TimeLapseControls from '../legend/TimeLapseControls';
import { CollapsibleRegion } from '@/components/ui/collapsible-region';

export interface MobileLegendBarProps {
  hudMode: Extract<ViewportHudMode, 'mobile-portrait' | 'mobile-landscape'>;
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  entryExitMode?: EntryExitViewMode;
  legendStops: number[];
  hour: number;
  isTimelapsePlaying: boolean;
  timelapseSpeed: 1 | 2;
  isSyncingFrame?: boolean;
  hiddenBySheet?: boolean;
  onHourChange: (hour: number) => void;
  onToggleTimelapse: () => void;
  onTimelapseSpeedChange: (speed: 1 | 2) => void;
  onStopTimelapse: () => void;
}

const MobileLegendBar = memo(function MobileLegendBar({
  hudMode,
  activeTab,
  densityViewMode,
  entryExitMode = 'net',
  legendStops,
  hour,
  isTimelapsePlaying,
  timelapseSpeed,
  isSyncingFrame = false,
  hiddenBySheet = false,
  onHourChange,
  onToggleTimelapse,
  onTimelapseSpeedChange,
  onStopTimelapse,
}: MobileLegendBarProps) {
  const { locale, t } = useLocale();
  if (legendStops.length === 0) return null;

  const isLandscape = hudMode === 'mobile-landscape';
  const isNetFlow = activeTab === 'entry-exit' && entryExitMode === 'net';

  const titleText =
    activeTab === 'travel'
      ? t.legend.travelTitle
      : activeTab === 'entry-exit'
        ? isNetFlow
          ? t.legend.netFlowTitle
          : t.legend.entryExitTitle(getEntryExitModeLabel(entryExitMode, locale))
        : densityViewMode === 'circles'
          ? t.legend.gridTitle
          : t.legend.populationTitle;

  const showTimeControls =
    activeTab === 'travel' ||
    (activeTab === 'density' && densityViewMode === 'circles');

  const isHidden = !isLandscape && hiddenBySheet;

  return (
    <div
      data-slot="mobile-legend-bar"
      aria-hidden={isHidden || undefined}
      inert={isHidden || undefined}
      className={`fixed z-10 rounded-2xl border border-zinc-200/85 bg-white/95 text-zinc-800 shadow-[0_8px_24px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] transition-opacity duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${
        isLandscape
          ? 'right-2 bottom-1.5 w-[min(21.5rem,calc(100vw-1rem))] px-2 py-1'
          : 'right-2.5 bottom-[calc(4.125rem+env(safe-area-inset-bottom))] left-2.5 px-2.5 py-1.5'
      } ${
        isHidden
          ? 'pointer-events-none opacity-0'
          : showTimeControls
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-100'
      }`}
    >
      <CollapsibleRegion open={showTimeControls} slideOffset={false}>
        <TimeLapseControls
          hour={hour}
          isTimelapsePlaying={isTimelapsePlaying}
          timelapseSpeed={timelapseSpeed}
          isSyncingFrame={isSyncingFrame}
          onHourChange={onHourChange}
          onToggleTimelapse={onToggleTimelapse}
          onTimelapseSpeedChange={onTimelapseSpeedChange}
          onStopTimelapse={onStopTimelapse}
        />
      </CollapsibleRegion>

      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="truncate text-[11px] font-semibold text-zinc-800">
          {titleText}
        </span>
      </div>
      <div
        className="h-1.5 w-full rounded-full ring-1 ring-zinc-300/70"
        style={{
          backgroundImage:
            activeTab === 'travel'
              ? 'linear-gradient(90deg, rgba(56,189,248,0.94) 0%, rgba(59,130,246,0.94) 25%, rgba(168,85,247,0.95) 55%, rgba(244,63,94,0.96) 80%, rgba(225,29,72,0.98) 100%)'
              : isNetFlow
                ? 'linear-gradient(90deg, rgba(194,65,12,0.95) 0%, rgba(249,115,22,0.92) 17%, rgba(251,191,36,0.9) 34%, rgba(248,250,252,0.88) 50%, rgba(110,231,183,0.9) 67%, rgba(16,185,129,0.92) 84%, rgba(4,120,87,0.95) 100%)'
                : densityViewMode === 'circles' && activeTab === 'density'
                  ? 'linear-gradient(90deg, rgba(224,242,254,0.95) 0%, rgba(147,197,253,0.95) 16%, rgba(96,165,250,0.95) 32%, rgba(59,130,246,0.95) 48%, rgba(99,102,241,0.95) 64%, rgba(109,40,217,0.95) 80%, rgba(76,29,149,0.96) 100%)'
                  : 'linear-gradient(90deg, rgba(240,249,255,0.92) 0%, rgba(186,230,253,0.95) 14%, rgba(125,211,252,0.95) 29%, rgba(56,189,248,0.95) 43%, rgba(37,99,235,0.95) 57%, rgba(79,70,229,0.95) 71%, rgba(109,40,217,0.95) 86%, rgba(76,29,149,0.96) 100%)',
        }}
      />
      <div className="mt-1 flex items-center justify-between text-[11px] font-semibold text-zinc-700 tabular-nums">
        {legendStops.map((stop, idx) => {
          const prefix = isNetFlow && stop > 0 ? '+' : '';
          const suffix =
            idx === legendStops.length - 1 || (isNetFlow && idx === 0)
              ? '+'
              : '';
          return (
            <span
              key={`${activeTab}-${densityViewMode}-${entryExitMode}-${idx}`}
            >
              {prefix}
              {stop.toLocaleString()}
              {suffix}
            </span>
          );
        })}
      </div>
    </div>
  );
});

export default MobileLegendBar;
