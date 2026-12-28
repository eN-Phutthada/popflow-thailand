'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  formatProvinceByCode,
  formatProvinceName,
  useLocale,
} from '../../i18n';
import type { MenuTab, ProvinceOption } from '../../types/geo';
import { MOBILITY_LAYER_AVAILABILITY } from '../../utils/dataSources';

interface ProvinceSelectorProps {
  provinces: ProvinceOption[];
  selectedProvinceCode: string;
  loadingProvince: boolean;
  activeTab?: MenuTab;
  densityViewMode?: 'polygon' | 'circles';
  onSelectProvince: (proCode: string) => void;
  onOpenMenu?: () => void;
}

function hasDataForProvince(
  proCode: string,
  activeTab: MenuTab,
  densityViewMode: 'polygon' | 'circles',
): boolean {
  const avail = MOBILITY_LAYER_AVAILABILITY[proCode];
  if (!avail) return false;
  if (activeTab === 'travel') return avail.odTrips;
  if (activeTab === 'density' && densityViewMode === 'circles') {
    return avail.densityGrid;
  }
  return avail.migration;
}

const QUICK_PROVINCE_CODES = ['50', '51', '45'] as const;

export default function ProvinceSelector({
  provinces,
  selectedProvinceCode,
  loadingProvince,
  activeTab = 'density',
  densityViewMode = 'polygon',
  onSelectProvince,
  onOpenMenu,
}: ProvinceSelectorProps) {
  const { locale, t } = useLocale();
  const [showProvinceMenu, setShowProvinceMenu] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setShowProvinceMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedProvinceLabel = useMemo(() => {
    const found = provinces.find((p) => p.pro_code === selectedProvinceCode);
    return found
      ? formatProvinceName(found, locale)
      : t.filters.selectProvincePlaceholder;
  }, [provinces, selectedProvinceCode, locale, t.filters.selectProvincePlaceholder]);

  const provinceMenuOptions = useMemo(
    () =>
      provinces.map((p) => ({
        code: p.pro_code,
        label: formatProvinceName(p, locale),
      })),
    [provinces, locale],
  );

  const showDropdown = provinces.length > 3;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 pt-0.5 text-xs leading-normal font-medium text-zinc-600">
        <span>{t.filters.selectProvince}</span>
        {loadingProvince && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600">
            <span className="h-3 w-3 motion-safe:animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
            {t.filters.loadingProvince}
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-0.5 rounded-xl bg-zinc-100 p-0.5 ring-1 ring-zinc-200/80">
        {QUICK_PROVINCE_CODES.map((code) => {
          const label = formatProvinceByCode(code, locale);
          const isSelected = selectedProvinceCode === code;
          const hasData = hasDataForProvince(code, activeTab, densityViewMode);
          return (
            <Tooltip key={code}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setShowProvinceMenu(false);
                    onSelectProvince(code);
                  }}
                  className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-[10px] px-1 py-1.5 text-center text-[10.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                    isSelected
                      ? 'bg-white text-zinc-900 shadow-xs ring-1 ring-zinc-200'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      hasData ? 'bg-emerald-500' : 'bg-zinc-400'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                {hasData
                  ? t.filters.provinceHasDataTooltip(label)
                  : t.filters.provinceNoDataTooltip(label)}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>

      {showDropdown && (
        <div ref={wrapperRef} className="relative mt-1.5">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={showProvinceMenu}
            onClick={() => {
              setShowProvinceMenu((prev) => {
                const next = !prev;
                if (next) onOpenMenu?.();
                return next;
              });
            }}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-left text-sm text-zinc-900 transition-colors hover:border-zinc-400 focus:border-blue-500 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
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
              {provinceMenuOptions.map((opt) => {
                const isSelected = opt.code === selectedProvinceCode;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setShowProvinceMenu(false);
                      onSelectProvince(opt.code);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-zinc-900 ${isSelected
                        ? 'bg-zinc-900 font-semibold text-white'
                        : 'text-zinc-800 hover:bg-zinc-100'
                      }`}
                  >
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
