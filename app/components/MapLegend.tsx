'use client';

import { memo } from 'react';
import type { EntryExitViewMode, MenuTab } from '../types/geo';
import { ENTRY_EXIT_MODE_LABELS } from '../utils/dataSources';

interface MapLegendProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  isClusterZoom?: boolean;
  mergeHotspots?: boolean;
  entryExitMode?: EntryExitViewMode;
  legendStops: number[];
  onDensityViewModeChange: (mode: 'polygon' | 'circles') => void;
  onMergeHotspotsChange?: (merged: boolean) => void;
}

const MapLegend = memo(function MapLegend({
  activeTab,
  densityViewMode,
  isClusterZoom = false,
  mergeHotspots = true,
  entryExitMode = 'net',
  legendStops,
  onDensityViewModeChange,
  onMergeHotspotsChange,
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
            ? 'ความหนาแน่นกลุ่ม ~500 ม. (คน/กลุ่ม)'
            : 'ความหนาแน่น Grid 100 ม. (คน/จุด)'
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
            : 'จุดพิกัด 100 ม. รายชั่วโมง'
          : 'ไม่ย้าย + ย้ายเข้า + ย้ายในเขต';

  return (
    <>
      {legendStops.length > 0 && (
        <div className="pointer-events-none absolute right-2.5 bottom-2 left-2.5 z-10 rounded-2xl border border-zinc-200/85 bg-white/95 px-2.5 py-1.5 text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] backdrop-blur-md md:right-3 md:bottom-2.5 md:left-[19rem] md:mx-auto md:w-auto md:max-w-lg md:translate-x-0 md:px-3 md:py-1.5 xl:right-auto xl:left-1/2 xl:w-[90vw] xl:-translate-x-1/2">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span className="text-[10px] font-semibold text-zinc-700 md:text-[11px]">
              {titleText}
            </span>
            <span className="hidden truncate text-[9px] text-zinc-400 sm:inline">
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
          <div className="mt-0.5 flex items-center justify-between text-[10px] font-medium text-zinc-700 tabular-nums md:text-[11px]">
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

      {activeTab === 'density' && (
        <div className="absolute right-2.5 bottom-16 z-10 flex flex-col items-end gap-1.5 md:right-3 md:bottom-20 xl:bottom-3">
          {densityViewMode === 'circles' && onMergeHotspotsChange && (
            <div className="flex gap-1 rounded-xl border border-zinc-200/85 bg-white/95 p-1 text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] backdrop-blur-md md:text-xs">
              <button
                type="button"
                onClick={() => onMergeHotspotsChange(false)}
                className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1 ${
                  !mergeHotspots
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                จุดจริง
              </button>
              <button
                type="button"
                onClick={() => onMergeHotspotsChange(true)}
                className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1 ${
                  mergeHotspots
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                รวมกลุ่ม
              </button>
            </div>
          )}
          <div className="flex gap-1 rounded-xl border border-zinc-200/85 bg-white/95 p-1 text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] backdrop-blur-md md:text-xs">
            <button
              type="button"
              onClick={() => onDensityViewModeChange('polygon')}
              className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1.5 ${
                densityViewMode === 'polygon'
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              รายตำบล
            </button>
            <button
              type="button"
              onClick={() => onDensityViewModeChange('circles')}
              className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1.5 ${
                densityViewMode === 'circles'
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              วงกลม Lat/Lng
            </button>
          </div>
        </div>
      )}
    </>
  );
});

export default MapLegend;
