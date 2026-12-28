'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, MapPin, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  formatDistrictContext,
  formatProvinceName,
  formatSubdistrictName,
  toTitleCase,
  useLocale,
} from '../../i18n';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import type { GeoServerDistrictProps, ProvinceOption } from '../../types/geo';
import {
  type CoordinateSearchScope,
  type DistrictSearchScope,
  MAX_SEARCH_LENGTH,
  parseCoordinateInput,
  type ParsedCoordinate,
  sanitizeSearchQuery,
  searchDistricts,
  searchProvinces,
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
  districtSearchScope?: DistrictSearchScope;
  resetKey?: string;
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
  districtSearchScope = 'migration',
  resetKey,
  searchingCoord = false,
  coordError = null,
  onChange,
  onSelectProvince,
  onSelectDistrict,
  onSelectCoordinate,
  onCloseMobile,
}: LocationSearchInputProps) {
  const { locale, t } = useLocale();
  const [localValue, setLocalValue] = useState(value);
  const [prevPropValue, setPrevPropValue] = useState(value);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setPrevPropValue(value);
    setLocalValue('');
  } else if (value !== prevPropValue) {
    setPrevPropValue(value);
    setLocalValue(value);
  }
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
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
              label: t.filters.goToCoordLabel(coordParse.coord.formatted),
              subLabel: t.filters.coordSuggestionSubLabel,
              coord: coordParse.coord,
            },
          ]
        : [];

    const matchedProvinces = searchProvinces(provinces, localValue, locale, 4).map(
      (p): SearchSuggestion => ({
        type: 'province',
        key: `prov-${p.pro_code}`,
        label: formatProvinceName(p, locale),
        province: p,
      }),
    );

    const matchedDistricts = searchDistricts(
      districts,
      localValue,
      districtSearchScope,
      locale,
      6,
    ).map(
      (d): SearchSuggestion => ({
        type: 'district',
        key: `dist-${d.tam_code}`,
        label: formatSubdistrictName(d, locale),
        subLabel: formatDistrictContext(d, locale),
        district: d,
      }),
    );

    return [...coordSuggestions, ...matchedProvinces, ...matchedDistricts];
  }, [
    provinces,
    districts,
    districtSearchScope,
    localValue,
    searchLower,
    coordParse,
    onSelectCoordinate,
    locale,
    t.filters,
  ]);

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
      setLocalValue('');
      onChange('');
      onSelectProvince(item.province.pro_code);
    } else {
      const displayName =
        locale === 'en'
          ? item.district.tam_en
            ? toTitleCase(item.district.tam_en)
            : item.district.tam_th
          : item.district.tam_th;
      setLocalValue(displayName);
      onChange(displayName);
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
      if (!showSuggestions) {
        setShowSuggestions(true);
        setActiveIndex(suggestions.length > 0 ? suggestions.length - 1 : -1);
        return;
      }
      if (suggestions.length > 0) {
        setActiveIndex((prev) =>
          prev <= 0 ? suggestions.length - 1 : prev - 1,
        );
      }
      return;
    }

    if (e.key === 'Enter') {
      if (
        showSuggestions &&
        activeIndex >= 0 &&
        activeIndex < suggestions.length
      ) {
        e.preventDefault();
        handleSelectSuggestion(suggestions[activeIndex]);
      } else if (coordParse.status === 'valid' && onSelectCoordinate) {
        e.preventDefault();
        setShowSuggestions(false);
        setActiveIndex(-1);
        setLocalValue(coordParse.coord.formatted);
        onChange(coordParse.coord.formatted);
        onSelectCoordinate(coordParse.coord);
        onCloseMobile?.();
      } else if (suggestions.length > 0 && showSuggestions) {
        e.preventDefault();
        handleSelectSuggestion(suggestions[0]);
      }
    }
  };

  const emptyMessage =
    coordParse.status === 'out-of-bounds'
      ? t.filters.coordOutOfBounds
      : coordParse.status === 'no-data-bounds'
        ? coordParse.scope === 'grid'
          ? t.filters.coordOutsideGrid
          : t.filters.coordOutsideData
        : t.filters.noSearchResults;

  const isDropdownOpen = showSuggestions && searchLower.length > 0;
  const dropdownSnapshot = useMemo(
    () => ({ suggestions, emptyMessage }),
    [suggestions, emptyMessage],
  );
  const dropdownPresence = useAnimatedPresence(isDropdownOpen, 150, {
    resetKey,
    value: dropdownSnapshot,
  });
  const clearBtnPresence = useAnimatedPresence(
    !searchingCoord && localValue.length > 0,
    140,
    { resetKey },
  );
  const displaySuggestions =
    dropdownPresence.displayValue?.suggestions ?? suggestions;
  const displayEmptyMessage =
    dropdownPresence.displayValue?.emptyMessage ?? emptyMessage;

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
        />
        <input
          id="filter-search"
          name="search"
          type="text"
          role="combobox"
          aria-expanded={showSuggestions && searchLower.length > 0}
          aria-controls="filter-search-listbox"
          aria-activedescendant={
            activeIndex >= 0 && suggestions[activeIndex]
              ? suggestions[activeIndex].key
              : undefined
          }
          aria-autocomplete="list"
          autoComplete="off"
          maxLength={MAX_SEARCH_LENGTH}
          value={localValue}
          onFocus={() => setShowSuggestions(true)}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            const safe = sanitizeSearchQuery(e.target.value);
            setLocalValue(safe);
            setShowSuggestions(true);
            setActiveIndex(-1);
          }}
          placeholder={t.filters.searchPlaceholder}
          className="h-8 w-full rounded-lg border border-zinc-300 bg-white pr-8 pl-8 text-xs text-zinc-900 transition-[border-color,box-shadow] duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] placeholder:text-zinc-500 hover:border-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900/15 focus:outline-none"
        />
        {searchingCoord ? (
          <span
            aria-label={t.filters.searchingCoordAriaLabel}
            className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 motion-safe:animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700"
          />
        ) : (
          clearBtnPresence.shouldRender && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              data-state={clearBtnPresence.dataState}
              aria-hidden={clearBtnPresence.isExiting || undefined}
              inert={clearBtnPresence.isExiting || undefined}
              onClick={handleClear}
              aria-label={t.filters.clearSearchAriaLabel}
              className={`absolute top-1/2 right-1 z-10 h-6 w-6 -translate-y-1/2 text-zinc-500 transition-[opacity,background-color,color] duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] hover:bg-zinc-100 hover:text-zinc-900 active:not-aria-[haspopup]:-translate-y-1/2 motion-reduce:transition-none ${
                clearBtnPresence.isExiting
                  ? 'pointer-events-none opacity-0'
                  : 'opacity-100'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )
        )}
      </div>

      {dropdownPresence.shouldRender && (
        <div
          data-state={dropdownPresence.dataState}
          aria-hidden={dropdownPresence.isExiting || undefined}
          inert={dropdownPresence.isExiting || undefined}
          className={`ui-presence-popover absolute right-0 left-0 z-50 mt-1 origin-top ${
            dropdownPresence.isExiting ? 'pointer-events-none' : ''
          }`}
        >
          <Command
            shouldFilter={false}
            className="rounded-xl border border-zinc-200 bg-white p-0 shadow-xl"
          >
            <CommandList
              id="filter-search-listbox"
              className="ui-scrollbar max-h-56 overflow-y-auto py-1"
            >
              {displaySuggestions.length === 0 ? (
                <CommandEmpty className="px-3 py-2 text-center text-xs text-zinc-600">
                  {displayEmptyMessage}
                </CommandEmpty>
              ) : (
                <CommandGroup className="p-0">
                  {displaySuggestions.map((item, idx) => {
                    const isHighlighted = idx === activeIndex;
                    if (item.type === 'coordinate') {
                      return (
                        <CommandItem
                          key={item.key}
                          id={item.key}
                          value={item.key}
                          ref={(el) => {
                            optionRefs.current[idx] = el;
                          }}
                          aria-selected={isHighlighted}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onSelect={() => handleSelectSuggestion(item)}
                          className={`cursor-pointer items-start gap-2 rounded-none px-3 py-2 text-left ${
                            isHighlighted ? 'bg-zinc-100' : 'hover:bg-zinc-100'
                          }`}
                        >
                          <Crosshair className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <span className="text-sm leading-snug">
                            <span className="block font-semibold text-zinc-900">
                              {item.label}
                            </span>
                            <span className="text-xs text-zinc-600">
                              {item.subLabel}
                            </span>
                          </span>
                        </CommandItem>
                      );
                    }
                    return item.type === 'province' ? (
                      <CommandItem
                        key={item.key}
                        id={item.key}
                        value={item.key}
                        ref={(el) => {
                          optionRefs.current[idx] = el;
                        }}
                        aria-selected={isHighlighted}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onSelect={() => handleSelectSuggestion(item)}
                        className={`cursor-pointer justify-between gap-2 rounded-none px-3 py-2 text-left ${
                          isHighlighted ? 'bg-zinc-100' : 'hover:bg-zinc-100'
                        }`}
                      >
                        <span className="flex items-center gap-2 text-sm">
                          <MapPin className="h-4 w-4 shrink-0 text-blue-600" />
                          <span className="font-semibold text-zinc-900">
                            {item.label}
                          </span>
                        </span>
                        <Badge
                          variant="secondary"
                          className="h-4.5 rounded bg-blue-50 px-1.5 text-[10px] font-medium text-blue-700"
                        >
                          {t.common.provinceBadge}
                        </Badge>
                      </CommandItem>
                    ) : (
                      <CommandItem
                        key={item.key}
                        id={item.key}
                        value={item.key}
                        ref={(el) => {
                          optionRefs.current[idx] = el;
                        }}
                        aria-selected={isHighlighted}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onSelect={() => handleSelectSuggestion(item)}
                        className={`cursor-pointer items-start gap-2 rounded-none px-3 py-2 text-left ${
                          isHighlighted ? 'bg-zinc-100' : 'hover:bg-zinc-100'
                        }`}
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                        <span className="text-sm leading-snug">
                          <span className="font-medium text-zinc-900">
                            {item.label}
                          </span>{' '}
                          <span className="text-xs text-zinc-600">
                            {item.subLabel}
                          </span>
                        </span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </div>
      )}

      {coordError && localValue.length > 0 && (
        <p className="animate-swap-in mt-1 text-[11px] font-medium text-amber-700">
          {coordError}
        </p>
      )}
    </div>
  );
}
