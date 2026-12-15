'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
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
  onCloseMobile?: () => void;
}

type SearchSuggestion =
  | { type: 'province'; key: string; label: string; province: ProvinceOption }
  | {
    type: 'district';
    key: string;
    label: string;
    subLabel: string;
    district: GeoServerDistrictProps;
  };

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
}: FilterPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showProvinceMenu, setShowProvinceMenu] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const provinceWrapperRef = useRef<HTMLDivElement | null>(null);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        provinceWrapperRef.current &&
        !provinceWrapperRef.current.contains(target)
      ) {
        setShowProvinceMenu(false);
      }
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(target)
      ) {
        setShowSuggestions(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggle = (key: keyof Omit<DemographicFilter, 'search'>) => {
    onFilterChange({ ...filter, [key]: !filter[key] });
  };

  const selectedProvinceLabel = useMemo(() => {
    if (selectedProvinceCode === 'ALL') return 'ทุกจังหวัด (ทั่วประเทศ)';
    return (
      provinces.find((p) => p.pro_code === selectedProvinceCode)?.pro_th ??
      'เลือกจังหวัด'
    );
  }, [provinces, selectedProvinceCode]);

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

  const suggestions = useMemo<SearchSuggestion[]>(() => {
    if (!searchLower) return [];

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
      .slice(0, 4)
      .map(
        (p): SearchSuggestion => ({
          type: 'province',
          key: `prov-${p.pro_code}`,
          label: p.pro_th,
          province: p,
        }),
      );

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
      .slice(0, 6)
      .map(
        (d): SearchSuggestion => ({
          type: 'district',
          key: `dist-${d.amp_code}`,
          label: d.amp_th,
          subLabel: d.pro_th,
          district: d,
        }),
      );

    return [...matchedProvinces, ...matchedDistricts];
  }, [provinces, districts, searchLower]);

  useEffect(() => {
    if (activeIndex >= 0 && optionRefs.current[activeIndex]) {
      optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const handleSelectSuggestion = (item: SearchSuggestion) => {
    setShowSuggestions(false);
    setActiveIndex(-1);
    if (item.type === 'province') {
      onFilterChange({ ...filter, search: item.province.pro_th });
      onSelectProvince(item.province.pro_code);
    } else {
      onFilterChange({ ...filter, search: item.district.amp_th });
      onSelectDistrict(item.district);
    }
    onCloseMobile?.();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setShowSuggestions(false);
      setActiveIndex(-1);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!showSuggestions) {
        setShowSuggestions(true);
        setActiveIndex(suggestions.length > 0 ? 0 : -1);
        return;
      }
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!showSuggestions || suggestions.length === 0) return;
      setActiveIndex((prev) =>
        prev <= 0 ? suggestions.length - 1 : prev - 1,
      );
      return;
    }

    if (e.key === 'Enter' && showSuggestions && suggestions.length > 0) {
      e.preventDefault();
      const target =
        activeIndex >= 0 && activeIndex < suggestions.length
          ? suggestions[activeIndex]
          : suggestions[0];
      handleSelectSuggestion(target);
    }
  };

  return (
    <div className="w-full rounded-xl bg-white/95 p-3.5 text-sm text-zinc-800 shadow-lg md:p-4">
      <div className="flex items-center justify-between gap-1">
        <span className="truncate font-semibold text-zinc-900">
          ค้นหาและตัวกรอง
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onFilterChange(DEFAULT_DEMOGRAPHIC_FILTER);
              setShowProvinceMenu(false);
              setShowSuggestions(false);
              setActiveIndex(-1);
            }}
            className="rounded px-1.5 py-0.5 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50"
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
        <div className="mt-2.5 flex flex-col gap-2.5">
          {/* Province Custom Dropdown + Compact Quick Chips */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-1 text-xs font-medium text-zinc-600">
              <span>เลือกจังหวัด</span>
              <div className="flex items-center gap-1">
                {loadingProvince && (
                  <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-blue-600">
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
                    โหลดข้อมูล
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowProvinceMenu(false);
                    onSelectProvince('10');
                  }}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${selectedProvinceCode === '10'
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                    }`}
                >
                  กทม.
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowProvinceMenu(false);
                    onSelectProvince('50');
                  }}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${selectedProvinceCode === '50'
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                    }`}
                >
                  เชียงใหม่
                </button>
              </div>
            </div>

            <div ref={provinceWrapperRef} className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={showProvinceMenu}
                onClick={() => {
                  setShowProvinceMenu((prev) => !prev);
                  setShowSuggestions(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setShowProvinceMenu(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-left text-sm text-zinc-900 transition-colors hover:border-zinc-400 focus:border-blue-500 focus:outline-none"
              >
                <span className="truncate">{selectedProvinceLabel}</span>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${showProvinceMenu ? 'rotate-180' : ''
                    }`}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m6 9 6 6 6-6"
                  />
                </svg>
              </button>

              {showProvinceMenu && (
                <div
                  role="listbox"
                  className="thin-scrollbar absolute right-0 left-0 z-50 mt-1 max-h-52 overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-xl"
                >
                  {provinces.map((p) => {
                    const isSelected = p.pro_code === selectedProvinceCode;
                    return (
                      <button
                        key={p.pro_code}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setShowProvinceMenu(false);
                          onSelectProvince(p.pro_code);
                        }}
                        className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-sm transition-colors ${isSelected
                          ? 'bg-zinc-900 font-semibold text-white'
                          : 'text-zinc-800 hover:bg-zinc-100'
                          }`}
                      >
                        <span className="truncate">{p.pro_th}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedProvinceCode === 'ALL'}
                    onClick={() => {
                      setShowProvinceMenu(false);
                      onSelectProvince('ALL');
                    }}
                    className={`flex w-full items-center justify-between border-t border-zinc-100 px-3 py-1.5 text-left text-sm transition-colors ${selectedProvinceCode === 'ALL'
                      ? 'bg-zinc-900 font-semibold text-white'
                      : 'text-zinc-800 hover:bg-zinc-100'
                      }`}
                  >
                    <span>ทุกจังหวัด (ทั่วประเทศ)</span>
                  </button>
                </div>
              )}
            </div>

            {districts.length > 0 && (
              <div
                className={`mt-2 rounded-lg bg-zinc-50 px-3 py-2 transition-opacity ${loadingProvince ? 'animate-pulse opacity-60' : ''
                  }`}
              >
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

          {/* Search Box with Keyboard-Navigable Floating Dropdown */}
          <div ref={searchWrapperRef} className="relative">
            <input
              type="text"
              role="combobox"
              aria-controls="filter-search-listbox"
              aria-expanded={showSuggestions && searchLower.length > 0}
              aria-activedescendant={
                activeIndex >= 0 && suggestions[activeIndex]
                  ? suggestions[activeIndex].key
                  : undefined
              }
              value={filter.search}
              onFocus={() => {
                setShowSuggestions(true);
                setShowProvinceMenu(false);
              }}
              onKeyDown={handleSearchKeyDown}
              onChange={(e) => {
                onFilterChange({ ...filter, search: e.target.value });
                setShowSuggestions(true);
                setActiveIndex(-1);
              }}
              placeholder="ค้นหาจังหวัด / เขต / อำเภอ..."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none"
            />

            {showSuggestions && searchLower.length > 0 && (
              <div
                id="filter-search-listbox"
                role="listbox"
                className="thin-scrollbar absolute right-0 left-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-xl"
              >
                {suggestions.map((item, idx) => {
                  const isHighlighted = idx === activeIndex;
                  return item.type === 'province' ? (
                    <button
                      key={item.key}
                      id={item.key}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectSuggestion(item)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${isHighlighted ? 'bg-zinc-100' : 'hover:bg-zinc-100'
                        }`}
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
                          {item.label}
                        </span>
                      </span>
                      <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                        จังหวัด
                      </span>
                    </button>
                  ) : (
                    <button
                      key={item.key}
                      id={item.key}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectSuggestion(item)}
                      className={`flex w-full items-start gap-2 px-3 py-2 text-left transition-colors ${isHighlighted ? 'bg-zinc-100' : 'hover:bg-zinc-100'
                        }`}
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
                          {item.label}
                        </span>{' '}
                        <span className="text-xs text-zinc-500">
                          {item.subLabel}
                        </span>
                      </span>
                    </button>
                  );
                })}

                {suggestions.length === 0 && (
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
});

export default FilterPanel;