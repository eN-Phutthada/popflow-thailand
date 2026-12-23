'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoServerDistrictProps, ProvinceOption } from '../../types/geo';

type SearchSuggestion =
  | { type: 'province'; key: string; label: string; province: ProvinceOption }
  | {
      type: 'district';
      key: string;
      label: string;
      subLabel: string;
      district: GeoServerDistrictProps;
    };

interface LocationSearchInputProps {
  value: string;
  provinces: ProvinceOption[];
  districts: GeoServerDistrictProps[];
  onChange: (nextSearch: string) => void;
  onSelectProvince: (proCode: string) => void;
  onSelectDistrict: (district: GeoServerDistrictProps) => void;
  onCloseMobile?: () => void;
}

export default function LocationSearchInput({
  value,
  provinces,
  districts,
  onChange,
  onSelectProvince,
  onSelectDistrict,
  onCloseMobile,
}: LocationSearchInputProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchLower = value.trim().toLowerCase();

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
          d.has_data &&
          (d.tam_th.toLowerCase().includes(searchLower) ||
            d.tam_en.toLowerCase().includes(searchLower) ||
            d.amp_th.toLowerCase().includes(searchLower) ||
            d.amp_en.toLowerCase().includes(searchLower)),
      )
      .sort((a, b) => {
        const aStarts =
          a.tam_th.toLowerCase().startsWith(searchLower) ||
          a.tam_en.toLowerCase().startsWith(searchLower);
        const bStarts =
          b.tam_th.toLowerCase().startsWith(searchLower) ||
          b.tam_en.toLowerCase().startsWith(searchLower);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;
        return a.tam_th.localeCompare(b.tam_th, 'th');
      })
      .slice(0, 6)
      .map(
        (d): SearchSuggestion => ({
          type: 'district',
          key: `dist-${d.tam_code}`,
          label: `ต.${d.tam_th}`,
          subLabel: `อ.${d.amp_th} • ${d.pro_th}`,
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
      onChange(item.province.pro_th);
      onSelectProvince(item.province.pro_code);
    } else {
      onChange(item.district.tam_th);
      onSelectDistrict(item.district);
    }
    onCloseMobile?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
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
    <div ref={wrapperRef} className="relative">
      <input
        id="filter-location-search"
        name="locationSearch"
        type="text"
        role="combobox"
        aria-label="ค้นหาจังหวัด อำเภอ หรือตำบล"
        aria-controls="filter-search-listbox"
        aria-expanded={showSuggestions && searchLower.length > 0}
        aria-activedescendant={
          activeIndex >= 0 && suggestions[activeIndex]
            ? suggestions[activeIndex].key
            : undefined
        }
        value={value}
        onFocus={() => setShowSuggestions(true)}
        onKeyDown={handleKeyDown}
        onChange={(e) => {
          onChange(e.target.value);
          setShowSuggestions(true);
          setActiveIndex(-1);
        }}
        placeholder="ค้นหาจังหวัด / อำเภอ / ตำบล..."
        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none"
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
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                  isHighlighted ? 'bg-zinc-100' : 'hover:bg-zinc-100'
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
                className={`flex w-full items-start gap-2 px-3 py-2 text-left transition-colors ${
                  isHighlighted ? 'bg-zinc-100' : 'hover:bg-zinc-100'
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
                  <span className="text-xs text-zinc-500">{item.subLabel}</span>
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
  );
}
