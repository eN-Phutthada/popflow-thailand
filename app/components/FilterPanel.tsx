'use client';

import { memo, useMemo, useState } from 'react';
import { ChevronUp, Filter, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { resolveSubdistrictNameByRaw, useLocale } from '../i18n';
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
import {
  MOBILITY_LAYER_AVAILABILITY,
  type MobilitySliceState,
} from '../utils/dataSources';
import type { TravelFocusDirection } from '../utils/routeGeometry';
import type { ParsedCoordinate } from '../utils/searchParser';
import FilterSummaryBox from './filters/FilterSummaryBox';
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
  onSelectCoordinate?: (coord: ParsedCoordinate) => void;
  searchingCoord?: boolean;
  coordError?: string | null;
  onCloseMobile?: () => void;
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  onDensityViewModeChange?: (mode: 'polygon' | 'circles') => void;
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
  loadingRoutes?: boolean;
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
  onSelectCoordinate,
  searchingCoord = false,
  coordError = null,
  onCloseMobile,
  activeTab,
  densityViewMode,
  onDensityViewModeChange,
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
  loadingRoutes = false,
  travelRouteCount = 0,
  travelTotalTrips = 0,
  onSwitchToCircles,
  onSwitchToTravel,
}: FilterPanelProps) {
  const { locale, t } = useLocale();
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
    <div
      className={`flex w-full flex-col overflow-hidden rounded-2xl border border-zinc-200/85 bg-white text-sm text-zinc-800 shadow-[0_8px_28px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] md:max-h-[calc(100dvh-17.5rem)] short:max-h-[calc(100dvh-9.75rem)] ${
        secondaryOpen ? 'max-h-[30dvh]' : 'max-h-[calc(100dvh-18rem)]'
      }`}
    >
      <div
        className={`flex shrink-0 items-center justify-between gap-1 px-2.5 py-1.5 ${
          collapsed ? '' : 'border-b border-zinc-100'
        }`}
      >
        <span className="truncate font-semibold text-zinc-900">
          {t.filters.title}
        </span>
        <div className="flex items-center gap-1">
          {onToggleSecondary && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={onToggleSecondary}
                  aria-expanded={secondaryOpen}
                  aria-label={
                    activeSecondaryGroups > 0
                      ? t.filters.moreAriaLabelWithCount(activeSecondaryGroups)
                      : t.filters.moreAriaLabel
                  }
                  className={`relative h-6 gap-1 px-1.5 text-[11px] font-medium ${
                    secondaryOpen
                      ? 'border-transparent bg-zinc-100 text-zinc-900 ring-1 ring-zinc-300 hover:bg-zinc-200/80'
                      : activeSecondaryGroups > 0
                        ? 'border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  <Filter className="h-3 w-3 shrink-0" />
                  <span>{t.filters.moreButton}</span>
                  {activeSecondaryGroups > 0 && (
                    <Badge className="absolute -top-1.5 -right-1.5 h-4 min-w-4 bg-violet-600 px-1 text-[9px] font-bold text-white ring-2 ring-white tabular-nums">
                      {activeSecondaryGroups}
                    </Badge>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={6}>
                {secondaryOpen
                  ? t.filters.hideMoreTooltip
                  : activeSecondaryGroups > 0
                    ? t.filters.showMoreTooltipWithCount(activeSecondaryGroups)
                    : t.filters.showMoreTooltip}
              </TooltipContent>
            </Tooltip>
          )}
          {hasAnyFilterActive && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                if (onResetAll) {
                  onResetAll();
                } else {
                  onFilterChange(DEFAULT_DEMOGRAPHIC_FILTER);
                  onRouteMinCommutersChange(0);
                }
              }}
              className="h-6 px-1.5 text-xs font-medium text-violet-700 hover:bg-violet-50 hover:text-violet-900"
            >
              {t.common.reset}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={
              collapsed
                ? t.filters.expandAriaLabel
                : t.filters.collapseAriaLabel
            }
            className="hidden text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900 md:flex short:hidden"
          >
            <ChevronUp
              className={`h-4 w-4 transition-transform ${collapsed ? 'rotate-180' : ''}`}
            />
          </Button>
          {onCloseMobile && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={onCloseMobile}
              aria-label={t.filters.closeAriaLabel}
              className="text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900 md:hidden short:flex"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="thin-scrollbar flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-y-contain p-2.5 pt-1.5">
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
            coordScope={
              activeTab === 'density' && densityViewMode === 'circles'
                ? 'grid'
                : 'all'
            }
            districtSearchScope={
              activeTab === 'travel'
                ? 'od'
                : activeTab === 'density' && densityViewMode === 'circles'
                  ? 'grid'
                  : 'migration'
            }
            resetKey={selectedProvinceCode}
            searchingCoord={searchingCoord}
            coordError={coordError}
            onChange={(search) => onFilterChange({ ...filter, search })}
            onSelectProvince={onSelectProvince}
            onSelectDistrict={onSelectDistrict}
            onSelectCoordinate={onSelectCoordinate}
            onCloseMobile={onCloseMobile}
          />

          {activeTab === 'travel' && (
            <>
              <ThresholdSlider
                label={t.filters.minTravelVolumeLabel}
                value={routeMinCommuters}
                max={20000}
                step={500}
                unit={t.common.tripsPerHourUnit}
                onChange={onRouteMinCommutersChange}
              />
              {onRouteTopLimitChange && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2 py-1.5">
                  <span className="text-[11px] font-medium text-zinc-600">
                    {t.filters.routeCountLabel}
                  </span>
                  <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 ring-1 ring-zinc-200/70">
                    {[
                      { value: 30, label: t.filters.top30 },
                      { value: 80, label: t.filters.top80 },
                      { value: 0, label: t.common.all },
                    ].map((opt) => {
                      const active = routeTopLimit === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onRouteTopLimitChange(opt.value)}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                            active
                              ? 'bg-white text-zinc-900 shadow-xs ring-1 ring-zinc-200'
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
                        {t.filters.focusLabel}{' '}
                        <strong>
                          {resolveSubdistrictNameByRaw(
                            focusedTravelSubdistrict,
                            districts,
                            locale,
                          )}
                        </strong>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={onClearFocusedTravelSubdistrict}
                      aria-label={t.filters.clearFocusAriaLabel}
                      className="shrink-0 rounded px-1.5 py-0.5 font-semibold text-amber-900 transition-colors hover:bg-amber-200/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
                    >
                      {t.filters.clearFocusButton}
                    </button>
                  </div>
                  {onFocusedTravelDirectionChange && (
                    <div className="grid grid-cols-3 gap-1 rounded-md bg-amber-100/90 p-0.5">
                      {(
                        [
                          { value: 'all', label: t.filters.directionAll },
                          { value: 'in', label: t.filters.directionIn },
                          { value: 'out', label: t.filters.directionOut },
                        ] as const
                      ).map((opt) => {
                        const active = focusedTravelDirection === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              onFocusedTravelDirectionChange(opt.value)
                            }
                            className={`rounded py-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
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

          {activeTab === 'density' && onDensityViewModeChange && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2 py-1.5">
              <span className="text-[11px] font-medium text-zinc-700">
                {t.filters.viewModeLabel}
              </span>
              <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 ring-1 ring-zinc-200/70">
                <button
                  type="button"
                  aria-pressed={densityViewMode === 'polygon'}
                  onClick={() => onDensityViewModeChange('polygon')}
                  className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                    densityViewMode === 'polygon'
                      ? 'bg-white text-zinc-900 shadow-xs ring-1 ring-zinc-200'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {t.filters.viewModePolygon}
                </button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-pressed={densityViewMode === 'circles'}
                      onClick={() => onDensityViewModeChange('circles')}
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                        densityViewMode === 'circles'
                          ? 'bg-white text-zinc-900 shadow-xs ring-1 ring-zinc-200'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          MOBILITY_LAYER_AVAILABILITY[selectedProvinceCode]
                            ?.densityGrid
                            ? 'bg-emerald-500'
                            : 'bg-zinc-400'
                        }`}
                      />
                      <span>{t.filters.viewModeGrid}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6}>
                    {MOBILITY_LAYER_AVAILABILITY[selectedProvinceCode]
                      ?.densityGrid
                      ? t.filters.viewModeGridTooltip
                      : t.filters.viewModeGridUnavailableTooltip}
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>
          )}

          {activeTab === 'density' &&
            densityViewMode === 'circles' &&
            MOBILITY_LAYER_AVAILABILITY[selectedProvinceCode]?.densityGrid &&
            onHotspotMinDensityChange && (
              <ThresholdSlider
                label={t.filters.minDensityLabel}
                value={hotspotMinDensity}
                max={2000}
                step={50}
                unit={t.common.peopleUnit}
                onChange={onHotspotMinDensityChange}
              />
            )}

          <FilterSummaryBox
            activeTab={activeTab}
            densityViewMode={densityViewMode}
            selectedProvinceCode={selectedProvinceCode}
            entryExitMode={mobilitySlice.entryExitMode}
            loadingProvince={loadingProvince}
            loadingRoutes={loadingRoutes}
            isDemographicFiltered={isDemographicFiltered}
            hotspotHour={mobilitySlice.hour}
            hotspotMinDensity={hotspotMinDensity}
            routeMinCommuters={routeMinCommuters}
            hasFocusedTravelSubdistrict={Boolean(focusedTravelSubdistrict)}
            travelTotalTrips={travelTotalTrips}
            travelRouteCount={travelRouteCount}
            activeDistrictCount={activeDistricts.length}
            provinceTotalPop={provinceTotalPop}
            provinceFilteredPop={provinceFilteredPop}
            provinceNetFlow={provinceNetFlow}
            provinceTotalEntryExit={provinceTotalEntryExit}
            onSelectProvince={onSelectProvince}
            onSwitchToCircles={onSwitchToCircles}
            onSwitchToTravel={onSwitchToTravel}
            onClearTravelFilters={() => {
              onRouteMinCommutersChange(0);
              onClearFocusedTravelSubdistrict?.();
              if (isDemographicFiltered) {
                onFilterChange({
                  ...DEFAULT_DEMOGRAPHIC_FILTER,
                  search: filter.search,
                });
              }
            }}
          />
        </div>
      )}
    </div>
  );
});

export default FilterPanel;
