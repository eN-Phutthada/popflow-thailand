'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  ProvinceOption,
} from '../types/geo';
import {
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
} from '../utils/population';

interface FilterPanelProps {
  filter: DemographicFilter;
  onFilterChange: (next: DemographicFilter) => void;
  provinces: ProvinceOption[];
  selectedProvinceCode: string;
  onSelectProvince: (proCode: string) => void;
  loadingProvince: boolean;
  districts: GeoServerDistrictProps[];
  onSelectDistrict: (district: GeoServerDistrictProps) => void;
}

export default function FilterPanel({
  filter,
  onFilterChange,
  provinces,
  selectedProvinceCode,
  onSelectProvince,
  loadingProvince,
  districts,
  onSelectDistrict,
}: FilterPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggle = (key: keyof Omit<DemographicFilter, 'search'>) => {
    onFilterChange({ ...filter, [key]: !filter[key] });
  };

  const searchLower = filter.search.trim().toLowerCase();
  const isDemographicFiltered =
    !filter.male ||
    !filter.female ||
    !filter.age0To14 ||
    !filter.age15To24 ||
    !filter.age25To59 ||
    !filter.age60Plus;

  const { provinceTotalPop, provinceFilteredPop } = useMemo(() => {
    const total = districts.reduce(
      (sum, d) => sum + Number(d.population || 0),
      0,
    );
    if (!isDemographicFiltered) {
      return { provinceTotalPop: total, provinceFilteredPop: total };
    }
    const metricFilter: DemographicFilter = {
      search: '',
      male: filter.male,
      female: filter.female,
      age0To14: filter.age0To14,
      age15To24: filter.age15To24,
      age25To59: filter.age25To59,
      age60Plus: filter.age60Plus,
    };
    const filtered = districts.reduce(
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

  const { provinceSuggestions, districtSuggestions } = useMemo(() => {
    if (!searchLower) {
      return { provinceSuggestions: [], districtSuggestions: [] };
    }

    const matchedProvinces = provinces
      .filter(
        (p) =>
          p.pro_th.toLowerCase().includes(searchLower) ||
          p.pro_en.toLowerCase().includes(searchLower),
      )
      .sort((a, b) => {
        const aStarts =
          a.pro_th.toLowerCase().startsWith(searchLower) ||
          a.pro_en.toLowerCase().startsWith(searchLower);
        const bStarts =
          b.pro_th.toLowerCase().startsWith(searchLower) ||
          b.pro_en.toLowerCase().startsWith(searchLower);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;
        return a.pro_th.localeCompare(b.pro_th, 'th');
      })
      .slice(0, 4);

    const matchedDistricts = districts
      .filter(
        (d) =>
          d.amp_th.toLowerCase().includes(searchLower) ||
          d.amp_en.toLowerCase().includes(searchLower),
      )
      .sort((a, b) => {
        const aStarts =
          a.amp_th.toLowerCase().startsWith(searchLower) ||
          a.amp_en.toLowerCase().startsWith(searchLower);
        const bStarts =
          b.amp_th.toLowerCase().startsWith(searchLower) ||
          b.amp_en.toLowerCase().startsWith(searchLower);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;
        return a.amp_th.localeCompare(b.amp_th, 'th');
      })
      .slice(0, 6);

    return {
      provinceSuggestions: matchedProvinces,
      districtSuggestions: matchedDistricts,
    };
  }, [provinces, districts, searchLower]);

  return (
    <div className="w-full rounded-xl bg-white/95 p-4 text-sm text-zinc-800 shadow-lg backdrop-blur">
      <div className="flex items-center justify-between gap-1">
        <span className="truncate font-semibold text-zinc-900">
          ค้นหาและตัวกรอง
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onFilterChange(DEFAULT_DEMOGRAPHIC_FILTER);
              setShowSuggestions(false);
            }}
            className="rounded px-1.5 py-0.5 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50"
          >
            รีเซ็ต
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'ขยายตัวกรอง' : 'พับตัวกรอง'}
            className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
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
        </div>
      </div>

      {!collapsed && (
        <div className="mt-2.5 flex flex-col gap-2.5">
          {/* Province Selector + Compact Quick Chips */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-1 text-xs font-medium text-zinc-600">
              <span>เลือกจังหวัด</span>
              <div className="flex items-center gap-1">
                {loadingProvince && (
                  <span className="mr-1 text-[11px] font-normal text-blue-600">
                    กำลังโหลด...
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onSelectProvince('10')}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    selectedProvinceCode === '10'
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  กทม.
                </button>
                <button
                  type="button"
                  onClick={() => onSelectProvince('50')}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    selectedProvinceCode === '50'
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  เชียงใหม่
                </button>
              </div>
            </div>
            <select
              value={selectedProvinceCode}
              onChange={(e) => onSelectProvince(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none"
            >
              {provinces.map((p) => (
                <option key={p.pro_code} value={p.pro_code}>
                  {p.pro_th}
                </option>
              ))}
              <option value="ALL">ทุกจังหวัด (ทั่วประเทศ)</option>
            </select>

            {districts.length > 0 && (
              <div className="mt-2 rounded-lg bg-zinc-50 px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                  <span className="truncate">
                    {selectedProvinceCode === 'ALL'
                      ? isDemographicFiltered
                        ? 'ประชากร (ตามตัวกรอง)'
                        : 'ประชากรทั่วประเทศ'
                      : isDemographicFiltered
                        ? 'ประชากร (ตามตัวกรอง)'
                        : 'ประชากรทั้งจังหวัด'}
                  </span>
                  <span className="shrink-0 whitespace-nowrap font-medium text-zinc-600">
                    {districts.length.toLocaleString()}{' '}
                    {selectedProvinceCode === '10'
                      ? 'เขต'
                      : selectedProvinceCode === 'ALL'
                        ? 'แห่ง'
                        : 'อำเภอ'}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-base font-bold text-zinc-900 tabular-nums">
                  <span>{provinceFilteredPop.toLocaleString()} คน</span>
                  {isDemographicFiltered && (
                    <span className="text-[11px] font-normal text-zinc-500">
                      (ยอดเต็ม {provinceTotalPop.toLocaleString()})
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Search Box with Floating Dropdown */}
          <div ref={searchWrapperRef} className="relative">
            <input
              type="text"
              value={filter.search}
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => {
                onFilterChange({ ...filter, search: e.target.value });
                setShowSuggestions(true);
              }}
              placeholder="ค้นหาจังหวัด / เขต / อำเภอ..."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none"
            />

            {showSuggestions && searchLower.length > 0 && (
              <div className="thin-scrollbar absolute right-0 left-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-xl">
                {provinceSuggestions.map((p) => (
                  <button
                    key={`prov-${p.pro_code}`}
                    type="button"
                    onClick={() => {
                      onFilterChange({ ...filter, search: p.pro_th });
                      setShowSuggestions(false);
                      onSelectProvince(p.pro_code);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-zinc-100"
                  >
                    <span className="flex items-center gap-2 text-sm">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        className="h-4 w-4 shrink-0 text-blue-600"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M12 21s-6-5.686-6-10a6 6 0 1 1 12 0c0 4.314-6 10-6 10Z"
                        />
                        <circle cx="12" cy="11" r="2.2" />
                      </svg>
                      <span className="font-semibold text-zinc-900">
                        {p.pro_th}
                      </span>
                    </span>
                    <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                      จังหวัด
                    </span>
                  </button>
                ))}

                {districtSuggestions.map((d) => (
                  <button
                    key={`dist-${d.amp_code}`}
                    type="button"
                    onClick={() => {
                      onFilterChange({ ...filter, search: d.amp_th });
                      setShowSuggestions(false);
                      onSelectDistrict(d);
                    }}
                    className="flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-zinc-100"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 21s-6-5.686-6-10a6 6 0 1 1 12 0c0 4.314-6 10-6 10Z"
                      />
                      <circle cx="12" cy="11" r="2.2" />
                    </svg>
                    <span className="text-sm leading-snug">
                      <span className="font-medium text-zinc-900">
                        {d.amp_th}
                      </span>{' '}
                      <span className="text-xs text-zinc-500">{d.pro_th}</span>
                    </span>
                  </button>
                ))}

                {provinceSuggestions.length === 0 &&
                  districtSuggestions.length === 0 && (
                    <div className="px-3 py-2 text-center text-sm text-zinc-400">
                      ไม่พบจังหวัดหรือเขต/อำเภอที่ค้นหา
                    </div>
                  )}
              </div>
            )}
          </div>

          {/* Gender Checkboxes */}
          <div>
            <div className="mb-1 text-xs font-medium text-zinc-600">เพศ</div>
            <div className="flex items-center gap-4">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={filter.male}
                  onChange={() => toggle('male')}
                  className="h-4 w-4 rounded border-zinc-300 accent-blue-600"
                />
                <span>ชาย</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={filter.female}
                  onChange={() => toggle('female')}
                  className="h-4 w-4 rounded border-zinc-300 accent-pink-600"
                />
                <span>หญิง</span>
              </label>
            </div>
          </div>

          {/* Age Group Checkboxes (2x2 Grid) */}
          <div>
            <div className="mb-1 text-xs font-medium text-zinc-600">
              ช่วงอายุ
            </div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={filter.age0To14}
                  onChange={() => toggle('age0To14')}
                  className="h-4 w-4 rounded border-zinc-300 accent-indigo-600"
                />
                <span>0–14 ปี</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={filter.age15To24}
                  onChange={() => toggle('age15To24')}
                  className="h-4 w-4 rounded border-zinc-300 accent-indigo-600"
                />
                <span>15–24 ปี</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={filter.age25To59}
                  onChange={() => toggle('age25To59')}
                  className="h-4 w-4 rounded border-zinc-300 accent-indigo-600"
                />
                <span>25–59 ปี</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={filter.age60Plus}
                  onChange={() => toggle('age60Plus')}
                  className="h-4 w-4 rounded border-zinc-300 accent-indigo-600"
                />
                <span>60+ ปี</span>
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
