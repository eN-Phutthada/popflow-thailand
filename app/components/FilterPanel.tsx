'use client';

import { memo, useMemo, useState } from 'react';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  PeakHourBucket,
  ProvinceOption,
} from '../types/geo';
import {
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
} from '../utils/population';
import LocationSearchInput from './filters/LocationSearchInput';
import ProvinceSelector from './filters/ProvinceSelector';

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
  hotspotMinDensity: number;
  routeMinCommuters: number;
  onRouteMinCommutersChange: (val: number) => void;
  routePeakFilter: PeakHourBucket;
  onRoutePeakFilterChange: (val: PeakHourBucket) => void;
  onResetAll?: () => void;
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
  hotspotMinDensity,
  routeMinCommuters,
  onRouteMinCommutersChange,
  routePeakFilter,
  onRoutePeakFilterChange,
  onResetAll,
}: FilterPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [demoExpandedInTravel, setDemoExpandedInTravel] = useState(false);
  const showDemographics = activeTab !== 'travel' || demoExpandedInTravel;

  const toggle = (key: keyof Omit<DemographicFilter, 'search'>) => {
    onFilterChange({ ...filter, [key]: !filter[key] });
  };

  const isDemographicFiltered =
    !filter.male ||
    !filter.female ||
    !filter.age0To14 ||
    !filter.age15To24 ||
    !filter.age25To59 ||
    !filter.age60Plus;

  const { provinceTotalPop, provinceFilteredPop } = useMemo(() => {
    const metricFilter: DemographicFilter = {
      search: '',
      male: filter.male,
      female: filter.female,
      age0To14: filter.age0To14,
      age15To24: filter.age15To24,
      age25To59: filter.age25To59,
      age60Plus: filter.age60Plus,
    };

    const total = districts.reduce((sum, d) => sum + Number(d.population), 0);
    const filtered = !isDemographicFiltered
      ? total
      : districts.reduce(
          (sum, d) => sum + computeFilteredPopulation(d, metricFilter),
          0,
        );
    return { provinceTotalPop: total, provinceFilteredPop: filtered };
  }, [
    districts,
    isDemographicFiltered,
    filter.male,
    filter.female,
    filter.age0To14,
    filter.age15To24,
    filter.age25To59,
    filter.age60Plus,
  ]);

  const hasAnyFilterActive =
    filter.search.trim() !== '' ||
    isDemographicFiltered ||
    hotspotMinDensity > 0 ||
    routeMinCommuters > 0 ||
    routePeakFilter !== 'all' ||
    selectedProvinceCode !== '10';

  return (
    <div className="w-full rounded-2xl border border-zinc-200/85 bg-white p-2.5 text-sm text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03]">
      <div className="sticky top-0 z-10 -mx-2.5 -mt-2.5 mb-1.5 flex items-center justify-between gap-1 rounded-t-2xl border-b border-zinc-100 bg-white px-2.5 py-1.5">
        <span className="truncate font-semibold text-zinc-900">
          ค้นหาและตัวกรอง
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!hasAnyFilterActive}
            onClick={() => {
              if (onResetAll) {
                onResetAll();
              } else {
                onFilterChange(DEFAULT_DEMOGRAPHIC_FILTER);
                onRouteMinCommutersChange(0);
                onRoutePeakFilterChange('all');
                if (selectedProvinceCode !== '10') {
                  onSelectProvince('10');
                }
              }
            }}
            className={`rounded px-1.5 py-0.5 text-xs font-medium transition-colors ${
              hasAnyFilterActive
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
            onSelectProvince={onSelectProvince}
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

          {districts.length > 0 && (
            <div
              className={`flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity ${
                loadingProvince ? 'animate-pulse opacity-60' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="truncate text-[10px] text-zinc-500">
                  {selectedProvinceCode === 'ALL'
                    ? isDemographicFiltered
                      ? 'ประชากร (ตามตัวกรอง)'
                      : 'ประชากรทั่วประเทศ'
                    : isDemographicFiltered
                      ? 'ประชากร (ตามตัวกรอง)'
                      : 'ประชากรทั้งจังหวัด'}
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
                {districts.length.toLocaleString()}{' '}
                {selectedProvinceCode === '10'
                  ? 'เขต'
                  : selectedProvinceCode === 'ALL'
                    ? 'แห่ง'
                    : 'อำเภอ'}
              </span>
            </div>
          )}

          {activeTab === 'travel' && (
            <button
              type="button"
              onClick={() => setDemoExpandedInTravel((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/80 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100"
            >
              <span className="flex items-center gap-1.5">
                <span>เพศ · ช่วงอายุ</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    isDemographicFiltered
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-white text-zinc-500 ring-1 ring-zinc-200'
                  }`}
                >
                  {isDemographicFiltered ? 'กำลังกรอง' : 'ทั้งหมด'}
                </span>
              </span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${
                  demoExpandedInTravel ? 'rotate-180' : ''
                }`}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m6 9 6 6 6-6"
                />
              </svg>
            </button>
          )}

          {showDemographics && (
            <>
              <div>
                <div className="mb-1 text-xs font-medium text-zinc-600">เพศ</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['male', 'ชาย', 'bg-sky-600'],
                      ['female', 'หญิง', 'bg-rose-400'],
                    ] as const
                  ).map(([key, label, dotCls]) => (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold transition-all ${
                        filter[key]
                          ? 'border-blue-500/35 bg-blue-50/90 text-blue-950'
                          : 'border-zinc-200 bg-white text-zinc-400 hover:bg-zinc-50 hover:text-zinc-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={filter[key]}
                        onChange={() => toggle(key)}
                        className="sr-only"
                      />
                      <span
                        className={`h-2 w-2 rounded-full transition-opacity ${dotCls} ${
                          filter[key] ? 'opacity-100' : 'opacity-35'
                        }`}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-xs font-medium text-zinc-600">
                  ช่วงอายุ
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['age0To14', '0–14 ปี'],
                      ['age15To24', '15–24 ปี'],
                      ['age25To59', '25–59 ปี'],
                      ['age60Plus', '60+ ปี'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition-all ${
                        filter[key]
                          ? 'border-blue-500/35 bg-blue-50/90 text-blue-950'
                          : 'border-zinc-200 bg-white text-zinc-400 hover:bg-zinc-50 hover:text-zinc-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={filter[key]}
                        onChange={() => toggle(key)}
                        className="sr-only"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'travel' && (
            <div className="space-y-2 border-t border-zinc-200 pt-2 pb-1">
              <div>
                <div className="mb-1 text-xs font-semibold text-zinc-700">
                  ช่วงเวลาเร่งด่วน
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['all', 'ทั้งหมด'],
                      ['morning', 'เช้า'],
                      ['midday', 'กลางวัน/เที่ยว'],
                      ['evening', 'เย็น/ค่ำ'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onRoutePeakFilterChange(val)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                        routePeakFilter === val
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-700">
                  <span>ผู้เดินทางขั้นต่ำ</span>
                  <span className="font-bold text-rose-600 tabular-nums">
                    {routeMinCommuters > 0
                      ? `≥ ${routeMinCommuters.toLocaleString()} คน/วัน`
                      : 'ทั้งหมด'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100000}
                  step={5000}
                  value={routeMinCommuters}
                  onChange={(e) =>
                    onRouteMinCommutersChange(Number(e.target.value))
                  }
                  className="modern-range w-full cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default FilterPanel;
