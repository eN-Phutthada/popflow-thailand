'use client';

import type { EntryExitViewMode, MenuTab } from '../../types/geo';

interface FilterSummaryBoxProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  selectedProvinceCode: string;
  entryExitMode: EntryExitViewMode;
  loadingProvince: boolean;
  isDemographicFiltered: boolean;
  hotspotHour?: number;
  hotspotMinDensity?: number;
  routeMinCommuters: number;
  travelTotalTrips: number;
  travelRouteCount: number;
  activeDistrictCount: number;
  provinceTotalPop: number;
  provinceFilteredPop: number;
  provinceNetFlow: number;
  provinceTotalEntryExit: number;
  onSelectProvince: (proCode: string) => void;
  onSwitchToCircles?: () => void;
  onSwitchToTravel?: () => void;
}

export default function FilterSummaryBox({
  activeTab,
  densityViewMode,
  selectedProvinceCode,
  entryExitMode,
  loadingProvince,
  isDemographicFiltered,
  hotspotHour = 8,
  hotspotMinDensity = 0,
  routeMinCommuters,
  travelTotalTrips,
  travelRouteCount,
  activeDistrictCount,
  provinceTotalPop,
  provinceFilteredPop,
  provinceNetFlow,
  provinceTotalEntryExit,
  onSelectProvince,
  onSwitchToCircles,
  onSwitchToTravel,
}: FilterSummaryBoxProps) {
  if (activeTab === 'travel') {
    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity ${
          loadingProvince ? 'animate-pulse opacity-60' : ''
        }`}
      >
        <div className="min-w-0">
          <div className="truncate text-[10px] text-zinc-500">
            {isDemographicFiltered || routeMinCommuters > 0
              ? 'เที่ยวเดินทางรวม (ตามตัวกรอง)'
              : 'เที่ยวเดินทางรวม (ชม.นี้)'}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1 text-sm font-bold text-zinc-900 tabular-nums">
            <span>{travelTotalTrips.toLocaleString()} เที่ยว</span>
          </div>
        </div>
        <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 ring-1 ring-zinc-200/80">
          {travelRouteCount.toLocaleString()} เส้นทาง
        </span>
      </div>
    );
  }

  if (activeTab === 'density' && densityViewMode === 'circles') {
    if (selectedProvinceCode === '51') {
      return (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity ${
            loadingProvince ? 'animate-pulse opacity-60' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="truncate text-[10px] text-zinc-500">
              ข้อมูลพิกัด Grid 100 ม. (ลำพูน)
            </div>
            <div className="text-xs font-bold text-zinc-900 tabular-nums">
              เวลา {String(hotspotHour).padStart(2, '0')}:00 น.
            </div>
          </div>
          <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 ring-1 ring-zinc-200/80 tabular-nums">
            {hotspotMinDensity > 0
              ? `≥ ${hotspotMinDensity.toLocaleString()} คน`
              : 'แสดงทุกจุด'}
          </span>
        </div>
      );
    }
    return (
      <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-2 text-[11px] text-amber-900">
        <div>
          ข้อมูลระดับพิกัด (Lat/Lng) ปัจจุบันมีเฉพาะจังหวัด{' '}
          <span className="font-semibold">ลำพูน</span>
        </div>
        <button
          type="button"
          onClick={() => onSelectProvince('51')}
          className="mt-1.5 rounded-md bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-zinc-700"
        >
          ดูข้อมูลจังหวัดลำพูน →
        </button>
      </div>
    );
  }

  if (activeDistrictCount > 0) {
    if (activeTab === 'entry-exit' && entryExitMode === 'net') {
      return (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity ${
            loadingProvince ? 'animate-pulse opacity-60' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="truncate text-[10px] text-zinc-500">
              {isDemographicFiltered
                ? 'สุทธิเข้า–ออกทั้งจังหวัด (ตามตัวกรอง)'
                : 'สุทธิ (เข้า − ออก) ทั้งจังหวัด'}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm font-bold text-zinc-900 tabular-nums">
              <span>
                {provinceNetFlow > 0 ? '+' : ''}
                {provinceNetFlow.toLocaleString()} คน
              </span>
              <span className="text-[10px] font-normal text-zinc-500">
                (เข้า–ออกรวม {provinceTotalEntryExit.toLocaleString()})
              </span>
            </div>
          </div>
          <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 ring-1 ring-zinc-200/80">
            {activeDistrictCount} ตำบล
          </span>
        </div>
      );
    }

    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity ${
          loadingProvince ? 'animate-pulse opacity-60' : ''
        }`}
      >
        <div className="min-w-0">
          <div className="truncate text-[10px] text-zinc-500">
            {selectedProvinceCode === 'ALL'
              ? isDemographicFiltered
                ? 'ประชากร/ย้ายถิ่น (ตามตัวกรอง)'
                : 'รวมทุกตำบลที่มีข้อมูล'
              : isDemographicFiltered
                ? 'ประชากร/ย้ายถิ่น (ตามตัวกรอง)'
                : 'ยอดรวมทั้งจังหวัด'}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1 text-sm font-bold text-zinc-900 tabular-nums">
            <span>{provinceFilteredPop.toLocaleString()} คน</span>
            {isDemographicFiltered && (
              <span className="text-[10px] font-normal text-zinc-500">
                / {provinceTotalPop.toLocaleString()}
              </span>
            )}
          </div>
        </div>
        <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 ring-1 ring-zinc-200/80">
          {activeDistrictCount.toLocaleString()} ตำบล
        </span>
      </div>
    );
  }

  if (loadingProvince) return null;

  return (
    <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-2 text-[11px] text-amber-900">
      <div>ยังไม่มีข้อมูลรายตำบลสำหรับจังหวัดนี้</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {selectedProvinceCode === '51' && onSwitchToCircles && (
          <button
            type="button"
            onClick={onSwitchToCircles}
            className="rounded-md bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-zinc-700"
          >
            โหมดวงกลม Lat/Lng →
          </button>
        )}
        {onSwitchToTravel && (
          <button
            type="button"
            onClick={onSwitchToTravel}
            className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-100"
          >
            ไปที่ การเดินทาง →
          </button>
        )}
      </div>
    </div>
  );
}
