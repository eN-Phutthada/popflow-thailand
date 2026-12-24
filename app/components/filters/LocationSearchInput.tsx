'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoServerDistrictProps, ProvinceOption } from '../../types/geo';
import {
  type CoordinateSearchScope,
  MAX_SEARCH_LENGTH,
  parseCoordinateInput,
  type ParsedCoordinate,
  sanitizeSearchQuery,
} from '../../utils/searchParser';

type SearchSuggestion =
  | {
      type: 'coordinate';
      key: string;
      label: string;
      subLabel: string;
      coord: ParsedCoordinate;
    }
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
  coordScope?: CoordinateSearchScope;
  searchingCoord?: boolean;
  coordError?: string | null;
  onChange: (nextSearch: string) => void;
  onSelectProvince: (proCode: string) => void;
  onSelectDistrict: (district: GeoServerDistrictProps) => void;
  onSelectCoordinate?: (coord: ParsedCoordinate) => void;
  onCloseMobile?: () => void;
}

export default function LocationSearchInput({
  value,
  provinces,
  districts,
  coordScope = 'all',
  searchingCoord = false,
  coordError = null,
  onChange,
  onSelectProvince,
  onSelectDistrict,
  onSelectCoordinate,
  onCloseMobile,
}: LocationSearchInputProps) {
  const [localValue, setLocalValue] = useState(value);
  const [prevPropValue, setPrevPropValue] = useState(value);
  if (value !== prevPropValue) {
    setPrevPropValue(value);
    setLocalValue(value);
  }
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Debounce syncing input to parent filter state (250ms) so typing does not re-render MapView
  useEffect(() => {
    if (localValue === value) return;
    const timer = setTimeout(() => {
      onChangeRef.current(localValue);
    }, 250);
    return () => clearTimeout(timer);
  }, [localValue, value]);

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

  const searchLower = localValue.trim().toLowerCase();
  const coordParse = useMemo(
    () => parseCoordinateInput(localValue, coordScope),
    [localValue, coordScope],
  );

  const suggestions = useMemo<SearchSuggestion[]>(() => {
    if (!searchLower) return [];

    const coordSuggestions: SearchSuggestion[] =
      coordParse.status === 'valid' && onSelectCoordinate
        ? [
            {
              type: 'coordinate',
              key: `coord-${coordParse.coord.lat}-${coordParse.coord.lng}`,
              label: `ไปยังพิกัด ${coordParse.coord.formatted}`,
              subLabel: 'ค้นหาพื้นที่ / จุดพิกัดในประเทศไทย',
              coord: coordParse.coord,
            },
          ]
        : [];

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

    return [...coordSuggestions, ...matchedProvinces, ...matchedDistricts];
  }, [provinces, districts, searchLower, coordParse, onSelectCoordinate]);

  useEffect(() => {
    if (activeIndex >= 0 && optionRefs.current[activeIndex]) {
      optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const handleSelectSuggestion = (item: SearchSuggestion) => {
    setShowSuggestions(false);
    setActiveIndex(-1);
    if (item.type === 'coordinate') {
      setLocalValue(item.coord.formatted);
      onChange(item.coord.formatted);
      onSelectCoordinate?.(item.coord);
    } else if (item.type === 'province') {
      setLocalValue(item.province.pro_th);
      onChange(item.province.pro_th);
      onSelectProvince(item.province.pro_code);
    } else {
      setLocalValue(item.district.tam_th);
      onChange(item.district.tam_th);
      onSelectDistrict(item.district);
    }
    onCloseMobile?.();
  };

  const handleClear = () => {
    setLocalValue('');
    onChange('');
    setShowSuggestions(false);
    setActiveIndex(-1);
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
      <div className="relative">
        <input
          id="filter-location-search"
          name="locationSearch"
          type="text"
          maxLength={MAX_SEARCH_LENGTH}
          role="combobox"
          aria-label="ค้นหาจังหวัด อำเภอ ตำบล หรือพิกัด lat, lng"
          aria-controls="filter-search-listbox"
          aria-expanded={showSuggestions && searchLower.length > 0}
          aria-activedescendant={
            activeIndex >= 0 && suggestions[activeIndex]
              ? suggestions[activeIndex].key
              : undefined
          }
          value={localValue}
          onFocus={() => setShowSuggestions(true)}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            const next = sanitizeSearchQuery(e.target.value);
            setLocalValue(next);
            setShowSuggestions(true);
            setActiveIndex(-1);
          }}
          placeholder="ค้นหาจังหวัด / อำเภอ หรือ lat, lng..."
          className="w-full rounded-lg border border-zinc-300 bg-white py-1.5 pr-8 pl-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
        />
        {searchingCoord ? (
          <span
            aria-label="กำลังค้นหาพิกัด"
            className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 motion-safe:animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700"
          />
        ) : (
          localValue.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="ล้างคำค้นหา"
              className="absolute top-1/2 right-1.5 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            >
              ×
            </button>
          )
        )}
      </div>

      {showSuggestions && searchLower.length > 0 && (
        <div
          id="filter-search-listbox"
          role="listbox"
          className="animate-panel-in motion-reduce:animate-none thin-scrollbar absolute right-0 left-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-xl"
        >
          {suggestions.map((item, idx) => {
            const isHighlighted = idx === activeIndex;
            if (item.type === 'coordinate') {
              return (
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
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 2v3m0 14v3M2 12h3m14 0h3"
                    />
                  </svg>
                  <span className="text-sm leading-snug">
                    <span className="block font-semibold text-zinc-900">
                      {item.label}
                    </span>
                    <span className="text-xs text-zinc-600">
                      {item.subLabel}
                    </span>
                  </span>
                </button>
              );
            }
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
            <div className="px-3 py-2 text-center text-xs text-zinc-600">
              {coordParse.status === 'out-of-bounds'
                ? 'พิกัดอยู่นอกขอบเขตประเทศไทย (Lat 5.6–20.5, Lng 97.3–105.7)'
                : coordParse.status === 'no-data-bounds'
                  ? coordParse.scope === 'grid'
                    ? 'พิกัดนี้อยู่นอกพื้นที่ Grid 100 ม. (รองรับเฉพาะ อ.เมืองลำพูน)'
                    : 'พิกัดนี้อยู่นอกพื้นที่ที่มีข้อมูล (เชียงใหม่ / ลำพูน / ร้อยเอ็ด)'
                  : 'ไม่พบพื้นที่หรือพิกัดที่ค้นหา'}
            </div>
          )}
        </div>
      )}

      {coordError && localValue.length > 0 && (
        <p className="mt-1 text-[11px] font-medium text-amber-700">
          {coordError}
        </p>
      )}
    </div>
  );
}
