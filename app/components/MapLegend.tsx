'use client';

import { memo } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { EntryExitViewMode, MenuTab } from '../types/geo';
import { ENTRY_EXIT_MODE_LABELS } from '../utils/dataSources';
import type { BasemapMode } from '../utils/geoserver';

interface MapLegendProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  basemapMode?: BasemapMode;
  hasSatelliteBasemap?: boolean;
  isClusterZoom?: boolean;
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
  isClusterZoom = false,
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
  const isNetFlow = activeTab === 'entry-exit' && entryExitMode === 'net';
  const titleText =
    activeTab === 'travel'
      ? 'ความหนาแน่นการเดินทาง (เที่ยว/ชม.)'
      : activeTab === 'entry-exit'
        ? isNetFlow
          ? 'สุทธิย้ายเข้า (+) / ย้ายออก (–) (คน)'
          : `${ENTRY_EXIT_MODE_LABELS[entryExitMode]} (คน)`
        : densityViewMode === 'circles'
          ? isClusterZoom
            ? 'ความหนาแน่นกลุ่ม ~500 ม. (สะสม ต.ค. 68)'
            : 'ความหนาแน่น Grid 100 ม. (สะสม ต.ค. 68)'
          : 'ประชากรในพื้นที่ (คน)';

  const sourceText =
    activeTab === 'travel'
      ? 'ข้อมูลเส้นทางรายชั่วโมง'
      : activeTab === 'entry-exit'
        ? isNetFlow
          ? 'เทียบย้ายเข้ากับย้ายออก'
          : 'ข้อมูลการย้ายถิ่นรายตำบล'
        : densityViewMode === 'circles'
          ? isClusterZoom
            ? 'กลุ่มรวม ~500 ม. (ซูมเข้าเพื่อดูจุด 100 ม.)'
            : 'ยอดสะสม ต.ค. 68 แยกตามช่วงเวลา'
          : 'ไม่ย้าย + ย้ายเข้า + ย้ายในเขต';

  const showTimeControls =
    Boolean(onHourChange) &&
    (activeTab === 'travel' ||
      (activeTab === 'density' && densityViewMode === 'circles'));

  return (
    <>
      {legendStops.length > 0 && (
        <div
          className={`${showTimeControls ? 'pointer-events-auto' : 'pointer-events-none'} absolute right-2.5 bottom-2 left-2.5 z-10 rounded-2xl border border-zinc-200/85 bg-white/95 px-2.5 py-1.5 text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:right-3 md:bottom-2.5 md:left-[19rem] md:mx-auto md:w-auto md:max-w-lg md:translate-x-0 md:px-3 md:py-1.5 xl:right-auto xl:left-1/2 xl:w-[90vw] xl:-translate-x-1/2 short:right-2.5 short:bottom-1.5 short:left-auto short:w-[min(22rem,calc(100vw-1.25rem))] short:translate-x-0 short:px-2 short:py-1`}
        >
          {showTimeControls && (
            <div className="mb-1.5 border-b border-zinc-200/80 pb-1.5 short:mb-1 short:pb-1">
              <div className="flex items-start gap-1.5">
                {onToggleTimelapse && (
                  <button
                    type="button"
                    onClick={onToggleTimelapse}
                    aria-label={
                      isTimelapsePlaying
                        ? 'หยุดเล่น Time-Lapse'
                        : 'เล่น Time-Lapse 24 ชั่วโมง'
                    }
                    className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      isTimelapsePlaying
                        ? 'bg-zinc-900 text-white hover:bg-zinc-700'
                        : 'bg-zinc-100 text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-200'
                    }`}
                  >
                    <span>{isTimelapsePlaying ? '⏸ หยุด' : '▶ เล่น'}</span>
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
                        aria-label="สลับความเร็ว Time-Lapse"
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold transition-colors ${
                          isTimelapsePlaying
                            ? 'bg-violet-100 text-violet-800 ring-1 ring-violet-200 hover:bg-violet-200'
                            : 'bg-zinc-100 text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-200'
                        }`}
                      >
                        {timelapseSpeed}x
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6}>
                      สลับความเร็ว Time-Lapse (1x / 2x)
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
                    aria-label="ชั่วโมงข้อมูล"
                    onChange={(e) => {
                      onStopTimelapse?.();
                      onHourChange?.(Number(e.target.value));
                    }}
                    className="modern-range block w-full cursor-pointer"
                  />
                  <div className="relative mt-1 h-3.5 text-[10px] font-medium text-zinc-600 tabular-nums">
                    {[
                      { h: 0, label: '00:00', align: 'translate-x-0' },
                      { h: 6, label: '06:00', align: '-translate-x-1/2' },
                      { h: 12, label: '12:00', align: '-translate-x-1/2' },
                      { h: 18, label: '18:00', align: '-translate-x-1/2' },
                      { h: 23, label: '23:00', align: '-translate-x-full' },
                    ].map((tick) => (
                      <span
                        key={tick.h}
                        style={{ left: `${(tick.h / 23) * 100}%` }}
                        className={`absolute top-0 whitespace-nowrap ${tick.align}`}
                      >
                        {tick.label}
                      </span>
                    ))}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold text-zinc-900 tabular-nums">
                  {String(hour).padStart(2, '0')}:00 น.
                </span>
              </div>
            </div>
          )}
          {showTimeControls && onBasemapModeChange && (
            <div className="mb-1.5 flex items-center justify-end gap-2 border-b border-zinc-200/80 pb-1.5 md:hidden">
              <span className="shrink-0 text-[11px] font-semibold text-zinc-700">
                พื้นหลัง
              </span>
              <div className="flex gap-0.5 rounded-lg bg-zinc-100 p-0.5 ring-1 ring-zinc-200/70">
                {(
                  [
                    ['dark', 'มืด'],
                    ...(hasSatelliteBasemap
                      ? [['satellite', 'ดาวเทียม'] as const]
                      : []),
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onBasemapModeChange(mode)}
                    className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      basemapMode === mode
                        ? 'bg-zinc-900 text-white shadow-sm'
                        : 'text-zinc-700 hover:bg-white/60 hover:text-zinc-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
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
            className="h-1.5 w-full rounded-full border border-zinc-200/80 md:h-2"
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
          className={`absolute right-2.5 z-10 items-center gap-2 rounded-2xl border border-zinc-200/90 bg-white/95 p-1.5 text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:right-3 md:bottom-20 md:flex md:gap-2.5 md:p-2 md:text-xs xl:bottom-3 short:p-1 ${
            showTimeControls ? 'hidden short:hidden' : 'flex'
          } ${legendStops.length === 0 ? 'bottom-2 short:bottom-1.5' : 'bottom-16 short:bottom-12'}`}
        >
          <span className="shrink-0 pl-0.5 text-[11px] font-semibold text-zinc-700">
            พื้นหลัง
          </span>
          <div className="flex gap-0.5 rounded-lg bg-zinc-100 p-0.5 ring-1 ring-zinc-200/70">
            {(
              [
                ['dark', 'มืด'],
                ...(hasSatelliteBasemap
                  ? [['satellite', 'ดาวเทียม'] as const]
                  : []),
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => onBasemapModeChange(mode)}
                className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors md:px-2.5 ${
                  basemapMode === mode
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-zinc-700 hover:bg-white/60 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
});

export default MapLegend;
