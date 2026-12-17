'use client';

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
  return (
    <div className="pointer-events-auto w-full shrink-0 rounded-t-2xl bg-white p-4 text-sm text-zinc-800 shadow-2xl md:w-72 md:rounded-xl md:p-3.5 md:shadow-lg lg:w-96 lg:p-5">
      <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-zinc-300 md:hidden" />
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
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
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
