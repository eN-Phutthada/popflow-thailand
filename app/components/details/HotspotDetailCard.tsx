'use client';

import { useBottomSheetDrag } from '../../hooks/useBottomSheetDrag';
import type { GeoServerDistrictProps } from '../../types/geo';
import type { HotspotProps } from '../../utils/geoserver';
import CloseIcon from './CloseIcon';

interface HotspotDetailCardProps {
  hotspot: HotspotProps;
  matchedDistrict: GeoServerDistrictProps | null;
  isDemographicFiltered: boolean;
  onClose: () => void;
  onSelectDistrict: (district: GeoServerDistrictProps) => void;
}

export default function HotspotDetailCard({
  hotspot,
  matchedDistrict,
  isDemographicFiltered,
  onClose,
  onSelectDistrict,
}: HotspotDetailCardProps) {
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose });

  return (
    <div
      ref={sheetRef}
      {...sheetTouchHandlers}
      className={`animate-sheet-in md:animate-panel-in pointer-events-auto thin-scrollbar w-full shrink-0 overflow-y-auto overscroll-y-contain rounded-t-2xl border border-zinc-200/85 bg-white p-4 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 md:max-h-[calc(100vh-3.5rem)] md:w-72 md:rounded-2xl md:p-3.5 lg:w-96 lg:p-5 ${snapHeightClass}`}
    >
      <div
        className="-mx-4 -mt-4 mb-2 cursor-grab touch-none pt-3 pb-1.5 active:cursor-grabbing md:hidden"
        {...handlePointerHandlers}
      >
        <button
          type="button"
          onClick={cycleSnap}
          aria-label={
            snap === 'expanded'
              ? 'ย่อหน้าต่าง'
              : snap === 'peek'
                ? 'เปิดขนาดกลาง'
                : 'ขยายหน้าต่าง'
          }
          className="mx-auto block h-1.5 w-11 rounded-full bg-zinc-300 transition-colors hover:bg-zinc-400"
        />
      </div>
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
        <div>
          <h2 className="text-base font-bold text-zinc-900 md:text-lg">
            {hotspot.amp_th}
          </h2>
          <p className="text-xs text-zinc-500">
            {hotspot.pro_th} • จุดความหนาแน่นประชากร
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดรายละเอียดจุดพิกัด"
          className="hidden h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 md:flex"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="mt-3 space-y-2.5 text-sm">
        <div className="rounded-lg bg-zinc-50 p-3">
          <div className="text-xs text-zinc-500">
            {isDemographicFiltered
              ? 'ความหนาแน่นระดับพิกัด (ตามตัวกรอง)'
              : 'ความหนาแน่นระดับพิกัด'}
          </div>
          <div className="text-xl font-bold text-zinc-900 tabular-nums">
            {Number(hotspot.density).toLocaleString()} คน/จุด
            {isDemographicFiltered && hotspot.raw_density !== undefined && (
              <span className="ml-1.5 text-xs font-normal text-zinc-500">
                (ยอดเต็ม {Number(hotspot.raw_density).toLocaleString()})
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-between text-xs text-zinc-600">
          <span>พิกัด (Lat, Lng)</span>
          <span className="font-mono font-semibold text-zinc-900">
            {Number(hotspot.lat).toFixed(5)}, {Number(hotspot.lng).toFixed(5)}
          </span>
        </div>

        {matchedDistrict && (
          <button
            type="button"
            onClick={() => onSelectDistrict(matchedDistrict)}
            className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-100"
          >
            ดูข้อมูลประชากรทั้งเขต {hotspot.amp_th} →
          </button>
        )}
        <p className="border-t border-zinc-200 pt-2 text-[11px] text-zinc-400">
          ที่มา: Meta / CIESIN HRSL 2020 ปรับเทียบประชากรปี 2023
        </p>
      </div>
    </div>
  );
}
