'use client';

import { memo, useMemo, useState } from 'react';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  ProvinceOption,
} from '../types/geo';
import {
  computeEntryExitByGender,
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
  isFullDemographicFilter,
} from '../utils/population';
import type { MobilitySliceState } from '../utils/dataSources';
import type { TravelFocusDirection } from '../utils/routeGeometry';
import LocationSearchInput from './filters/LocationSearchInput';
import MobilityControls from './filters/MobilityControls';
import ProvinceSelector from './filters/ProvinceSelector';
import ThresholdSlider from './filters/ThresholdSlider';

interface FilterPanelProps {
  filter: DemographicFilter;
  onFilterChange: (next: DemographicFilter) => void;
  provinces: ProvinceOption[];
  selectedProvinceCode: string;
  onSelectProvince: (proCode: string) => void;
  loadingProvince: boolean;
  districts: GeoServerDistrictProps[];
  onSelectDistrict: (district: GeoServerDistrictProps) => void;
  onCloseMobile?: () => void;
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  hotspotMinDensity: number;
  onHotspotMinDensityChange?: (val: number) => void;
  routeMinCommuters: number;
  onRouteMinCommutersChange: (val: number) => void;
  routeTopLimit?: number;
  onRouteTopLimitChange?: (val: number) => void;
  focusedTravelSubdistrict?: string | null;
  focusedTravelDirection?: TravelFocusDirection;
  onFocusedTravelDirectionChange?: (dir: TravelFocusDirection) => void;
  onClearFocusedTravelSubdistrict?: () => void;
  onResetAll?: () => void;
  mobilitySlice: MobilitySliceState;
  onMobilitySliceChange: (next: MobilitySliceState) => void;
  secondaryOpen?: boolean;
  onToggleSecondary?: () => void;
  travelRouteCount?: number;
  travelTotalTrips?: number;
  onSwitchToCircles?: () => void;
  onSwitchToTravel?: () => void;
}

const FilterPanel = memo(function FilterPanel({
  filter,
  onFilterChange,
  provinces,
  selectedProvinceCode,
  onSelectProvince,
  loadingProvince,
  districts,
  onSelectDistrict,
  onCloseMobile,
  activeTab,
  densityViewMode,
  hotspotMinDensity,
  onHotspotMinDensityChange,
  routeMinCommuters,
  onRouteMinCommutersChange,
  routeTopLimit = 30,
  onRouteTopLimitChange,
  focusedTravelSubdistrict = null,
  focusedTravelDirection = 'all',
  onFocusedTravelDirectionChange,
  onClearFocusedTravelSubdistrict,
  onResetAll,
  mobilitySlice,
  onMobilitySliceChange,
  secondaryOpen = false,
  onToggleSecondary,
  travelRouteCount = 0,
  travelTotalTrips = 0,
  onSwitchToCircles,
  onSwitchToTravel,
}: FilterPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  const isDemographicFiltered = !isFullDemographicFilter(filter);

  const activeSecondaryGroups = useMemo(() => {
    let count = 0;
    if (!filter.male || !filter.female) count++;
    if (
      !filter.ageLessthan18 ||
      !filter.age18To25 ||
      !filter.age26To35 ||
      !filter.age36To45 ||
      !filter.age46To60 ||
      !filter.ageMorethan60
    ) {
      count++;
    }
    if (
      !filter.affVeryHigh ||
      !filter.affHigh ||
      !filter.affMedium ||
      !filter.affLow
    ) {
      count++;
    }
    return count;
  }, [filter]);

  const activeDistricts = useMemo(
    () => districts.filter((d) => d.has_data),
    [districts],
  );

  const {
    provinceTotalPop,
    provinceFilteredPop,
    provinceNetFlow,
    provinceTotalEntryExit,
  } = useMemo(() => {
    const metricFilter: DemographicFilter = {
      ...filter,
      search: '',
    };

    const total = activeDistricts.reduce(
      (sum, d) => sum + Number(d.population),
      0,
    );
    const filtered = !isDemographicFiltered
      ? total
      : activeDistricts.reduce(
        (sum, d) => sum + computeFilteredPopulation(d, metricFilter),
        0,
      );
    let netFlow = 0;
    let totalEntryExit = 0;
    for (const d of activeDistricts) {
      const ee = computeEntryExitByGender(d, metricFilter);
      netFlow += ee.netFlow;
      totalEntryExit += ee.entryTotal + ee.exitTotal;
    }
    return {
      provinceTotalPop: total,
      provinceFilteredPop: filtered,
      provinceNetFlow: netFlow,
      provinceTotalEntryExit: totalEntryExit,
    };
  }, [activeDistricts, isDemographicFiltered, filter]);

  const hasAnyFilterActive =
    filter.search.trim() !== '' ||
    isDemographicFiltered ||
    hotspotMinDensity > 0 ||
    routeMinCommuters > 0 ||
    Boolean(focusedTravelSubdistrict);

  return (
    <div className="w-full rounded-2xl border border-zinc-200/85 bg-white p-2.5 text-sm text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03]">
      <div className="sticky top-0 z-10 -mx-2.5 -mt-2.5 mb-1.5 flex items-center justify-between gap-1 rounded-t-2xl border-b border-zinc-100 bg-white px-2.5 py-1.5">
        <span className="truncate font-semibold text-zinc-900">
          ค้นหาและตัวกรอง
        </span>
        <div className="flex items-center gap-1">
          {onToggleSecondary && (
            <button
              type="button"
              onClick={onToggleSecondary}
              aria-expanded={secondaryOpen}
              aria-label={
                activeSecondaryGroups > 0
                  ? `ตัวกรองเพิ่มเติม (${activeSecondaryGroups})`
                  : 'ตัวกรองเพิ่มเติม'
              }
              title={
                secondaryOpen
                  ? 'ซ่อนตัวกรองเพิ่มเติม'
                  : activeSecondaryGroups > 0
                    ? `ตัวกรองเพิ่มเติม (${activeSecondaryGroups})`
                    : 'ตัวกรองเพิ่มเติม'
              }
              className={`relative flex h-6 items-center gap-1 rounded-md border px-1.5 text-[11px] font-medium transition-colors ${secondaryOpen
                ? 'border-zinc-900 bg-zinc-900 text-white'
                : activeSecondaryGroups > 0
                  ? 'border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-3 w-3 shrink-0"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 4h18l-7 8.5V19l-4 2v-8.5L3 4z"
                />
              </svg>
              <span>เพิ่มเติม</span>
              {activeSecondaryGroups > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-600 px-1 text-[9px] font-bold text-white ring-2 ring-white tabular-nums">
                  {activeSecondaryGroups}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            disabled={!hasAnyFilterActive}
            onClick={() => {
              if (onResetAll) {
                onResetAll();
              } else {
                onFilterChange(DEFAULT_DEMOGRAPHIC_FILTER);
                onRouteMinCommutersChange(0);
              }
            }}
            className={`rounded px-1.5 py-0.5 text-xs font-medium transition-colors ${hasAnyFilterActive
              ? 'text-blue-600 hover:bg-blue-50'
              : 'cursor-default text-zinc-400'
              }`}
          >
            รีเซ็ต
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'ขยายตัวกรอง' : 'พับตัวกรอง'}
            className="hidden h-6 w-6 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 md:flex"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className={`h-4 w-4 transition-transform ${collapsed ? 'rotate-180' : ''}`}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m18 15-6-6-6 6"
              />
            </svg>
          </button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="ปิดตัวกรอง"
              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 md:hidden"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-4 w-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M18 6 6 18M6 6l12 12"
                />
              </svg>
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="flex flex-col gap-1.5">
          <ProvinceSelector
            provinces={provinces}
            selectedProvinceCode={selectedProvinceCode}
            loadingProvince={loadingProvince}
            activeTab={activeTab}
            densityViewMode={densityViewMode}
            onSelectProvince={onSelectProvince}
          />

          <MobilityControls
            activeTab={activeTab}
            densityViewMode={densityViewMode}
            selectedProvinceCode={selectedProvinceCode}
            mobilitySlice={mobilitySlice}
            onSelectProvince={onSelectProvince}
            onMobilitySliceChange={onMobilitySliceChange}
          />

          <LocationSearchInput
            value={filter.search}
            provinces={provinces}
            districts={districts}
            onChange={(search) => onFilterChange({ ...filter, search })}
            onSelectProvince={onSelectProvince}
            onSelectDistrict={onSelectDistrict}
            onCloseMobile={onCloseMobile}
          />

          {activeTab === 'travel' && (
            <>
              <ThresholdSlider
                label="ปริมาณเดินทางขั้นต่ำ"
                value={routeMinCommuters}
                max={20000}
                step={500}
                unit="เที่ยว/ชม."
                onChange={onRouteMinCommutersChange}
              />
              {onRouteTopLimitChange && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2 py-1.5">
                  <span className="text-[11px] font-medium text-zinc-600">
                    จำนวนเส้นทาง
                  </span>
                  <div className="inline-flex rounded-md bg-zinc-200/75 p-0.5">
                    {[
                      { value: 30, label: 'Top 30' },
                      { value: 80, label: 'Top 80' },
                      { value: 0, label: 'ทั้งหมด' },
                    ].map((opt) => {
                      const active = routeTopLimit === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onRouteTopLimitChange(opt.value)}
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                            active
                              ? 'bg-zinc-900 text-white shadow-xs'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {focusedTravelSubdistrict && onClearFocusedTravelSubdistrict && (
                <div className="flex flex-col gap-1 rounded-lg border border-amber-200 bg-amber-50/85 px-2 py-1 text-[11px] text-amber-950">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                      <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-amber-500 ring-2 ring-amber-200" />
                      <span className="truncate">
                        โฟกัส: <strong>{focusedTravelSubdistrict}</strong>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={onClearFocusedTravelSubdistrict}
                      aria-label="ล้างการโฟกัสตำบล"
                      className="shrink-0 rounded px-1.5 py-0.5 font-semibold text-amber-900 transition-colors hover:bg-amber-200/70"
                    >
                      × ล้าง
                    </button>
                  </div>
                  {onFocusedTravelDirectionChange && (
                    <div className="grid grid-cols-3 gap-1 rounded-md bg-amber-100/90 p-0.5">
                      {(
                        [
                          { value: 'all', label: 'เข้า–ออก' },
                          { value: 'in', label: 'ขาเข้า' },
                          { value: 'out', label: 'ขาออก' },
                        ] as const
                      ).map((opt) => {
                        const active = focusedTravelDirection === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              onFocusedTravelDirectionChange(opt.value)
                            }
                            className={`rounded py-0.5 text-[10px] font-semibold transition-colors ${
                              active
                                ? 'bg-amber-800 text-white shadow-xs'
                                : 'text-amber-950 hover:bg-amber-200/70'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {activeTab === 'density' &&
            densityViewMode === 'circles' &&
            selectedProvinceCode === '51' &&
            onHotspotMinDensityChange && (
              <ThresholdSlider
                label="ความหนาแน่นขั้นต่ำ"
                value={hotspotMinDensity}
                max={2000}
                step={50}
                unit="คน/ชม."
                onChange={onHotspotMinDensityChange}
              />
            )}

          {activeTab === 'travel' ? (
            <div
              className={`flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity ${loadingProvince ? 'animate-pulse opacity-60' : ''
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
          ) : activeTab === 'density' && densityViewMode === 'circles' ? (
            selectedProvinceCode !== '51' && (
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
            )
          ) : activeDistricts.length > 0 ? (
            activeTab === 'entry-exit' && mobilitySlice.entryExitMode === 'net' ? (
              <div
                className={`flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity ${loadingProvince ? 'animate-pulse opacity-60' : ''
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
                  {activeDistricts.length} ตำบล
                </span>
              </div>
            ) : (
            <div
              className={`flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity ${loadingProvince ? 'animate-pulse opacity-60' : ''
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
                {activeDistricts.length.toLocaleString()} ตำบล
              </span>
            </div>
            )
          ) : (
            !loadingProvince && (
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
            )
          )}
        </div>
      )}
    </div>
  );
});

export default FilterPanel;
