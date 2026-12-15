'use client';

import { memo } from 'react';
import type { MenuTab } from '../types/geo';

interface MapLegendProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  basemapMode: 'satellite' | 'flat';
  legendStops: number[];
  onDensityViewModeChange: (mode: 'polygon' | 'circles') => void;
  onBasemapModeChange: (mode: 'satellite' | 'flat') => void;
}

const MapLegend = memo(function MapLegend({
  activeTab,
  densityViewMode,
  basemapMode,
  legendStops,
  onDensityViewModeChange,
  onBasemapModeChange,
}: MapLegendProps) {
  return (
    <>
      {/* Legend */}
      {legendStops.length > 0 && (
        <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 z-10 rounded-xl bg-white/95 px-3 py-2 text-zinc-800 shadow-lg md:right-auto md:bottom-3 md:left-1/2 md:w-[90vw] md:max-w-md md:-translate-x-1/2 md:px-3.5 md:py-2.5">
          <div className="mb-1 text-[10px] font-semibold text-zinc-700 md:mb-1.5 md:text-[11px]">
            {activeTab === 'travel'
              ? 'ความหนาแน่นการเดินทาง (คน/วัน)'
              : activeTab === 'entry-exit'
                ? 'สุทธิเข้า (+) / ออก (–) เขต (คน/วัน)'
                : densityViewMode === 'circles'
                  ? 'ความหนาแน่นระดับพิกัด (คน/จุด)'
                  : 'จำนวนประชากร (คน)'}
          </div>
          <div
            className="h-2 w-full rounded-full border border-zinc-200/80 md:h-2.5"
            style={{
              backgroundImage:
                activeTab === 'travel'
                  ? 'linear-gradient(90deg, rgba(56,189,248,0.94) 0%, rgba(59,130,246,0.94) 25%, rgba(168,85,247,0.95) 55%, rgba(244,63,94,0.96) 80%, rgba(225,29,72,0.98) 100%)'
                  : activeTab === 'entry-exit'
                    ? 'linear-gradient(90deg, rgba(194,65,12,0.95) 0%, rgba(249,115,22,0.92) 17%, rgba(251,191,36,0.9) 34%, rgba(248,250,252,0.88) 50%, rgba(110,231,183,0.9) 67%, rgba(16,185,129,0.92) 84%, rgba(4,120,87,0.95) 100%)'
                    : 'linear-gradient(90deg, rgba(248,250,252,0.9) 0%, rgba(224,242,254,0.95) 17%, rgba(147,197,253,0.95) 34%, rgba(96,165,250,0.95) 50%, rgba(59,130,246,0.95) 67%, rgba(99,102,241,0.95) 84%, rgba(109,40,217,0.95) 100%)',
            }}
          />
          <div className="mt-1 flex items-center justify-between text-[10px] font-medium text-zinc-700 tabular-nums md:text-[11px]">
            {legendStops.map((stop, idx) => {
              const isEntryExit = activeTab === 'entry-exit';
              const prefix = isEntryExit && stop > 0 ? '+' : '';
              const suffix =
                idx === legendStops.length - 1 || (isEntryExit && idx === 0)
                  ? '+'
                  : '';
              return (
                <span key={`${activeTab}-${densityViewMode}-${idx}`}>
                  {prefix}
                  {stop.toLocaleString()}
                  {suffix}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom-Right Controls: Density View Mode + Basemap Switcher */}
      <div className="absolute right-2.5 bottom-24 z-10 flex flex-col items-end gap-1.5 md:right-3 md:bottom-20 lg:bottom-3">
        {activeTab === 'density' && (
          <div className="flex gap-1 rounded-lg bg-white/95 p-1 text-[11px] shadow-lg md:text-xs">
            <button
              type="button"
              onClick={() => onDensityViewModeChange('polygon')}
              className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1.5 ${
                densityViewMode === 'polygon'
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              รายเขต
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
        )}

        <div className="flex gap-1 rounded-lg bg-white/95 p-1 text-[11px] shadow-lg md:text-xs">
          <button
            type="button"
            onClick={() => onBasemapModeChange('flat')}
            className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1.5 ${
              basemapMode === 'flat'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            แผนที่เรียบ
          </button>
          <button
            type="button"
            onClick={() => onBasemapModeChange('satellite')}
            className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1.5 ${
              basemapMode === 'satellite'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            ดาวเทียม
          </button>
        </div>
      </div>
    </>
  );
});

export default MapLegend;
