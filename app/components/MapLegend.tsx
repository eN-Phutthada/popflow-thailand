'use client';

import { memo, useEffect, useMemo, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  formatHourLabel,
  getEntryExitModeLabel,
  useLocale,
} from '../i18n';
import type { EntryExitViewMode, MenuTab } from '../types/geo';
import { isReducedMotionPreferred } from '../utils/animatedPresence';
import type { BasemapMode } from '../utils/geoserver';
import { SegmentedPillSwitch } from './ui/segmented-pill-switch';

const SLIDER_THUMB_PX = 16;

const HOUR_TICK_MARKS = [
  { hour: 0, label: '00', align: 'left' },
  { hour: 6, label: '06', align: 'center' },
  { hour: 12, label: '12', align: 'center' },
  { hour: 18, label: '18', align: 'center' },
  { hour: 23, label: '23', align: 'right' },
] as const;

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
  const hourOptions = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => ({
        value: String(idx),
        label: formatHourLabel(idx, locale),
      })),
    [locale],
  );

  const basemapOptions = useMemo(
    () => [
      { value: 'dark' as BasemapMode, label: t.legend.basemapDark },
      ...(hasSatelliteBasemap
        ? [{ value: 'satellite' as BasemapMode, label: t.legend.basemapSatellite }]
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

  const [prevShowTimeControls, setPrevShowTimeControls] =
    useState(showTimeControls);
  const [isTimeAnimating, setIsTimeAnimating] = useState(false);

  if (showTimeControls !== prevShowTimeControls) {
    setPrevShowTimeControls(showTimeControls);
    if (!isReducedMotionPreferred()) {
      setIsTimeAnimating(true);
    }
  }

  useEffect(() => {
    if (!isTimeAnimating) return;
    const fallback = setTimeout(() => setIsTimeAnimating(false), 240);
    return () => clearTimeout(fallback);
  }, [isTimeAnimating]);

  return (
    <>
      {legendStops.length > 0 && (
        <div
          className={`${showTimeControls ? 'pointer-events-auto' : 'pointer-events-none'} absolute right-2.5 bottom-2 left-2.5 z-10 rounded-2xl border border-zinc-200/85 bg-white/95 px-2.5 py-1.5 text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:right-3 md:bottom-3 md:left-[19rem] md:mx-auto md:w-auto md:max-w-lg md:translate-x-0 md:px-3 md:py-1.5 xl:right-auto xl:left-1/2 xl:w-[90vw] xl:-translate-x-1/2 short:right-2.5 short:bottom-1.5 short:left-auto short:w-[min(22rem,calc(100vw-1.25rem))] short:translate-x-0 short:px-2 short:py-1`}
        >
          {Boolean(onHourChange) && (
            <div
              aria-hidden={!showTimeControls || undefined}
              inert={!showTimeControls || undefined}
              onTransitionEnd={(e) => {
                if (
                  e.target === e.currentTarget &&
                  e.propertyName === 'grid-template-rows'
                ) {
                  setIsTimeAnimating(false);
                }
              }}
              className={`grid transition-[grid-template-rows,opacity,visibility] duration-[var(--duration-ui-slide)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${
                showTimeControls
                  ? 'visible grid-rows-[1fr] opacity-100'
                  : 'invisible pointer-events-none grid-rows-[0fr] opacity-0'
              }`}
            >
              <div
                className={`min-h-0 ${
                  !showTimeControls || isTimeAnimating
                    ? 'overflow-hidden'
                    : 'overflow-visible'
                }`}
              >
                <div className="mb-1.5 border-b border-zinc-200/80 pb-1.5 short:mb-1 short:pb-1">
              <div className="flex items-start gap-1.5 short:gap-1">
                {onToggleTimelapse && (
                  <button
                    type="button"
                    onClick={onToggleTimelapse}
                    aria-label={
                      isTimelapsePlaying
                        ? t.legend.pauseTimelapseAriaLabel
                        : t.legend.playTimelapseAriaLabel
                    }
                    className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                      isTimelapsePlaying
                        ? 'bg-zinc-900 text-white hover:bg-zinc-700'
                        : 'bg-zinc-100 text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-200'
                    }`}
                  >
                    <span>
                      {isTimelapsePlaying
                        ? t.legend.pauseTimelapse
                        : t.legend.playTimelapse}
                    </span>
                  </button>
                )}
                {onTimelapseSpeedChange && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() =>
                          onTimelapseSpeedChange(timelapseSpeed === 1 ? 2 : 1)
                        }
                        aria-label={t.legend.toggleSpeedAriaLabel}
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                          isTimelapsePlaying
                            ? 'bg-violet-100 text-violet-800 ring-1 ring-violet-200 hover:bg-violet-200'
                            : 'bg-zinc-100 text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-200'
                        }`}
                      >
                        {timelapseSpeed}x
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6}>
                      {t.legend.toggleSpeedTooltip}
                    </TooltipContent>
                  </Tooltip>
                )}
                <div className="min-w-0 flex-1 pt-0.5">
                  <input
                    id="legend-hour-slider"
                    name="legendHour"
                    type="range"
                    min={0}
                    max={23}
                    step={1}
                    value={hour}
                    aria-label={t.legend.hourSliderAriaLabel}
                    onChange={(e) => {
                      onStopTimelapse?.();
                      onHourChange?.(Number(e.target.value));
                    }}
                    className="modern-range block w-full cursor-pointer"
                  />
                  <div className="relative mt-0.5 h-5 pt-1 text-[10px] leading-none font-medium text-zinc-600 tabular-nums">
                    {HOUR_TICK_MARKS.map((tick) => {
                      const isActive = hour === tick.hour;
                      const fullLabel = formatHourLabel(tick.hour, locale);
                      const ratio = tick.hour / 23;
                      const positionStyle =
                        tick.align === 'left'
                          ? { left: '0px' }
                          : tick.align === 'right'
                            ? { right: '0px' }
                            : {
                                left: `calc(${ratio * 100}% + ${(0.5 - ratio) * SLIDER_THUMB_PX}px)`,
                              };
                      return (
                        <button
                          key={tick.label}
                          type="button"
                          onClick={() => {
                            onStopTimelapse?.();
                            onHourChange?.(tick.hour);
                          }}
                          title={fullLabel}
                          aria-label={t.legend.jumpToHourAriaLabel(fullLabel)}
                          aria-pressed={isActive}
                          style={positionStyle}
                          className={`absolute top-0.5 -my-1 cursor-pointer border-0 bg-transparent py-1 whitespace-nowrap transition-colors hover:text-zinc-900 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                            tick.align === 'center'
                              ? '-translate-x-1/2 px-1'
                              : tick.align === 'left'
                                ? 'pr-1.5 pl-0'
                                : 'pr-0 pl-1.5'
                          } ${
                            isActive
                              ? 'font-bold text-zinc-900'
                              : 'text-zinc-600'
                          }`}
                        >
                          {tick.label}
                          <span className="hidden md:inline short:hidden">
                            :00
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <Select
                  value={String(hour)}
                  onValueChange={(val) => {
                    const parsed = Number(val);
                    if (
                      !Number.isInteger(parsed) ||
                      parsed < 0 ||
                      parsed > 23
                    ) {
                      return;
                    }
                    onStopTimelapse?.();
                    onHourChange?.(parsed);
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    aria-label={t.legend.selectHourAriaLabel}
                    className="h-6 shrink-0 gap-0.5 rounded-md border-zinc-200 bg-zinc-50 px-1.5 py-0 font-mono text-[11px] font-bold text-zinc-900 tabular-nums shadow-none hover:bg-zinc-100 data-[size=sm]:h-6 [&_svg]:size-3 [&_svg]:text-zinc-600"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="top"
                    align="end"
                    sideOffset={6}
                    className="z-50 max-h-56 min-w-[6.5rem] bg-white short:max-h-44"
                  >
                    {hourOptions.map((opt) => (
                      <SelectItem
                        key={opt.value}
                        value={opt.value}
                        className="font-mono text-xs tabular-nums"
                      >
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
                </div>
                {showTimeControls && onBasemapModeChange && (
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
                )}
              </div>
            </div>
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
                <span key={`${activeTab}-${densityViewMode}-${entryExitMode}-${idx}`}>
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
          className={`absolute right-2.5 z-10 items-center gap-2 rounded-2xl border border-zinc-200/90 bg-white/95 p-1.5 text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:right-3 md:flex md:gap-2.5 md:p-2 md:text-xs xl:bottom-3 short:gap-1 short:p-1 ${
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
