'use client';

import { memo, useMemo } from 'react';
import { getEntryExitModeLabel, useLocale } from '../i18n';
import type { EntryExitViewMode, MenuTab } from '../types/geo';
import type { BasemapMode } from '../utils/geoserver';
import TimeLapseControls from './legend/TimeLapseControls';
import { CollapsibleRegion } from '@/components/ui/collapsible-region';
import { SegmentedPillSwitch } from '@/components/ui/segmented-pill-switch';

interface MapLegendProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  basemapMode?: BasemapMode;
  hasSatelliteBasemap?: boolean;
  entryExitMode?: EntryExitViewMode;
  legendStops: number[];
  hour?: number;
  isTimelapsePlaying?: boolean;
  timelapseSpeed?: 1 | 2;
  onHourChange?: (hour: number) => void;
  onToggleTimelapse?: () => void;
  onTimelapseSpeedChange?: (speed: 1 | 2) => void;
  onStopTimelapse?: () => void;
  onBasemapModeChange?: (mode: BasemapMode) => void;
}

const MapLegend = memo(function MapLegend({
  activeTab,
  densityViewMode,
  basemapMode = 'satellite',
  hasSatelliteBasemap = true,
  entryExitMode = 'net',
  legendStops,
  hour = 8,
  isTimelapsePlaying = false,
  timelapseSpeed = 1,
  onHourChange,
  onToggleTimelapse,
  onTimelapseSpeedChange,
  onStopTimelapse,
  onBasemapModeChange,
}: MapLegendProps) {
  const { locale, t } = useLocale();

  const basemapOptions = useMemo(
    () => [
      { value: 'dark' as BasemapMode, label: t.legend.basemapDark },
      ...(hasSatelliteBasemap
        ? [
            {
              value: 'satellite' as BasemapMode,
              label: t.legend.basemapSatellite,
            },
          ]
        : []),
    ],
    [hasSatelliteBasemap, t.legend.basemapDark, t.legend.basemapSatellite],
  );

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

  const sourceText =
    activeTab === 'travel'
      ? t.legend.travelSource
      : activeTab === 'entry-exit'
        ? isNetFlow
          ? t.legend.netFlowSource
          : t.legend.entryExitSource
        : densityViewMode === 'circles'
          ? t.legend.gridSource
          : t.legend.populationSource;

  const showTimeControls =
    Boolean(onHourChange) &&
    (activeTab === 'travel' ||
      (activeTab === 'density' && densityViewMode === 'circles'));

  return (
    <>
      {legendStops.length > 0 && (
        <div
          className={`${showTimeControls ? 'pointer-events-auto' : 'pointer-events-none'} absolute right-2.5 bottom-2 left-2.5 z-10 rounded-2xl border border-zinc-200/85 bg-white/95 px-2.5 py-1.5 text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:right-3 md:bottom-3 md:left-[19rem] md:mx-auto md:w-auto md:max-w-lg md:translate-x-0 md:px-3 md:py-1.5 xl:right-auto xl:left-1/2 xl:w-[90vw] xl:-translate-x-1/2 short:right-2.5 short:bottom-1.5 short:left-auto short:w-[min(22rem,calc(100vw-1.25rem))] short:translate-x-0 short:px-2 short:py-1`}
        >
          {onHourChange && (
            <CollapsibleRegion open={showTimeControls} slideOffset={false}>
              <TimeLapseControls
                hour={hour}
                isTimelapsePlaying={isTimelapsePlaying}
                timelapseSpeed={timelapseSpeed}
                onHourChange={onHourChange}
                onToggleTimelapse={onToggleTimelapse}
                onTimelapseSpeedChange={onTimelapseSpeedChange}
                onStopTimelapse={onStopTimelapse}
                footerSlot={
                  showTimeControls && onBasemapModeChange ? (
                    <div className="mb-1.5 flex items-center justify-end gap-2 border-b border-zinc-200/80 pb-1.5 md:hidden short:mb-1 short:flex short:pb-1">
                      <span className="shrink-0 text-[11px] font-semibold text-zinc-700">
                        {t.legend.basemapLabel}
                      </span>
                      <SegmentedPillSwitch
                        value={basemapMode}
                        onChange={onBasemapModeChange}
                        size="sm"
                        ariaLabel={t.legend.basemapLabel}
                        itemClassName="px-2 py-0.5"
                        options={basemapOptions}
                      />
                    </div>
                  ) : null
                }
              />
            </CollapsibleRegion>
          )}
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-800 md:text-xs">
              {titleText}
            </span>
            <span className="hidden truncate text-[11px] font-medium text-zinc-600 sm:inline short:hidden">
              {sourceText}
            </span>
          </div>
          <div
            className="h-1.5 w-full rounded-full ring-1 ring-zinc-300/70 md:h-2"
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
          <div className="mt-1 flex items-center justify-between text-[11px] font-semibold text-zinc-700 tabular-nums md:text-xs">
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
      )}

      {onBasemapModeChange && (
        <div
          className={`pointer-events-auto absolute right-2.5 z-10 items-center gap-2 rounded-2xl border border-zinc-200/90 bg-white/95 p-1.5 text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:right-3 md:flex md:gap-2.5 md:p-2 md:text-xs xl:bottom-3 short:gap-1 short:p-1 ${
            showTimeControls
              ? 'hidden md:bottom-[7.75rem] short:hidden'
              : 'flex md:bottom-[5.25rem]'
          } ${
            legendStops.length === 0
              ? 'bottom-2 short:bottom-1.5'
              : 'bottom-[4.75rem] short:bottom-[4.25rem]'
          }`}
        >
          <span className="shrink-0 pl-1 text-[11px] font-semibold text-zinc-700 short:pl-0.5 short:text-[10px]">
            {t.legend.basemapLabel}
          </span>
          <SegmentedPillSwitch
            value={basemapMode}
            onChange={onBasemapModeChange}
            size="sm"
            ariaLabel={t.legend.basemapLabel}
            itemClassName="px-2.5 md:px-3 short:px-1.5 short:py-0.5 short:text-[10px]"
            options={basemapOptions}
          />
        </div>
      )}
    </>
  );
});

export default MapLegend;
