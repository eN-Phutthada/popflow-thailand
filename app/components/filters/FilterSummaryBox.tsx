'use client';

import { Button } from '@/components/ui/button';
import { formatHourLabel, useLocale } from '../../i18n';
import type { EntryExitViewMode, MenuTab } from '../../types/geo';

interface FilterSummaryBoxProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  selectedProvinceCode: string;
  entryExitMode: EntryExitViewMode;
  loadingProvince: boolean;
  loadingRoutes?: boolean;
  isDemographicFiltered: boolean;
  hotspotHour?: number;
  hotspotMinDensity?: number;
  routeMinCommuters: number;
  hasFocusedTravelSubdistrict?: boolean;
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
  onClearTravelFilters?: () => void;
}

export default function FilterSummaryBox({
  activeTab,
  densityViewMode,
  selectedProvinceCode,
  entryExitMode,
  loadingProvince,
  loadingRoutes = false,
  isDemographicFiltered,
  hotspotHour = 8,
  hotspotMinDensity = 0,
  routeMinCommuters,
  hasFocusedTravelSubdistrict = false,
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
  onClearTravelFilters,
}: FilterSummaryBoxProps) {
  const { locale, t } = useLocale();
  const recoveryBtnClass =
    'h-6 border-amber-300 bg-white px-2 text-[11px] font-semibold text-amber-950 transition-[background-color,border-color,color,transform] duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] hover:bg-amber-100 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100';

  if (activeTab === 'travel') {
    const hasActiveTravelFilter =
      isDemographicFiltered ||
      routeMinCommuters > 0 ||
      hasFocusedTravelSubdistrict;
    if (
      !loadingProvince &&
      !loadingRoutes &&
      travelRouteCount === 0 &&
      hasActiveTravelFilter &&
      onClearTravelFilters
    ) {
      return (
        <div
          key="summary-travel-empty"
          className="animate-swap-in rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-2 text-[11px] text-amber-950"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{t.filters.summaryTravelNoMatches}</span>
            <span className="shrink-0 rounded-md bg-amber-100/90 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-950 tabular-nums">
              0 {t.common.routesUnit}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={onClearTravelFilters}
              className={recoveryBtnClass}
            >
              {t.filters.summaryTravelClearFilters}
            </Button>
          </div>
        </div>
      );
    }
    return (
      <div
        key="summary-travel"
        className={`animate-swap-in flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity duration-150 ${
          loadingProvince || loadingRoutes ? 'motion-safe:animate-pulse opacity-60' : ''
        }`}
      >
        <div className="min-w-0">
          <div className="truncate text-[10px] text-zinc-600">
            {isDemographicFiltered || routeMinCommuters > 0
              ? t.filters.summaryTravelFiltered
              : t.filters.summaryTravelCurrentHour}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1 text-sm font-bold text-zinc-900 tabular-nums">
            <span>
              {travelTotalTrips.toLocaleString()} {t.common.tripsUnit}
            </span>
          </div>
        </div>
        <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 tabular-nums">
          {travelRouteCount.toLocaleString()} {t.common.routesUnit}
        </span>
      </div>
    );
  }

  if (activeTab === 'density' && densityViewMode === 'circles') {
    if (selectedProvinceCode === '51') {
      return (
        <div
          key="summary-grid-lamphun"
          className={`animate-swap-in flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity duration-150 ${
            loadingProvince ? 'motion-safe:animate-pulse opacity-60' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="truncate text-[10px] text-zinc-600">
              {t.filters.summaryGridLamphun}
            </div>
            <div className="text-xs font-bold text-zinc-900 tabular-nums">
              {t.filters.summaryGridTime(formatHourLabel(hotspotHour, locale))}
            </div>
          </div>
          <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 tabular-nums">
            {hotspotMinDensity > 0
              ? t.filters.summaryGridMinDensity(
                  hotspotMinDensity.toLocaleString(),
                )
              : t.filters.summaryGridAllPoints}
          </span>
        </div>
      );
    }
    return (
      <div
        key="summary-grid-other"
        className="animate-swap-in rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-2 text-[11px] text-amber-950"
      >
        <div className="font-medium">
          {t.filters.summaryGridOnlyLamphunPrefix}{' '}
          <span className="font-semibold">
            {t.filters.summaryGridOnlyLamphunProvince}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onSelectProvince('51')}
            className={recoveryBtnClass}
          >
            {t.filters.summaryGridViewLamphun}
          </Button>
        </div>
      </div>
    );
  }

  if (activeDistrictCount > 0) {
    if (activeTab === 'entry-exit' && entryExitMode === 'net') {
      return (
        <div
          key="summary-entry-exit-net"
          className={`animate-swap-in flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity duration-150 ${
            loadingProvince ? 'motion-safe:animate-pulse opacity-60' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="truncate text-[10px] text-zinc-600">
              {isDemographicFiltered
                ? t.filters.summaryNetFlowFiltered
                : t.filters.summaryNetFlowAll}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm font-bold text-zinc-900 tabular-nums">
              <span>
                {provinceNetFlow > 0 ? '+' : ''}
                {provinceNetFlow.toLocaleString()} {t.common.peopleUnit}
              </span>
              <span className="text-[10px] font-normal text-zinc-600">
                {t.filters.summaryEntryExitTotal(
                  provinceTotalEntryExit.toLocaleString(),
                )}
              </span>
            </div>
          </div>
          <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 tabular-nums">
            {activeDistrictCount} {t.common.subdistrictsUnit}
          </span>
        </div>
      );
    }

    return (
      <div
        key="summary-population"
        className={`animate-swap-in flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity duration-150 ${
          loadingProvince ? 'motion-safe:animate-pulse opacity-60' : ''
        }`}
      >
        <div className="min-w-0">
          <div className="truncate text-[10px] text-zinc-600">
            {selectedProvinceCode === 'ALL'
              ? isDemographicFiltered
                ? t.filters.summaryPopulationFiltered
                : t.filters.summaryPopulationAllSubdistricts
              : isDemographicFiltered
                ? t.filters.summaryPopulationFiltered
                : t.filters.summaryPopulationProvinceTotal}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1 text-sm font-bold text-zinc-900 tabular-nums">
            <span>
              {provinceFilteredPop.toLocaleString()} {t.common.peopleUnit}
            </span>
            {isDemographicFiltered && (
              <span className="text-[10px] font-normal text-zinc-600">
                / {provinceTotalPop.toLocaleString()}
              </span>
            )}
          </div>
        </div>
        <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 tabular-nums">
          {activeDistrictCount.toLocaleString()} {t.common.subdistrictsUnit}
        </span>
      </div>
    );
  }

  if (loadingProvince) {
    return (
      <div
        aria-hidden="true"
        className="flex h-[46px] items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 transition-opacity duration-150 motion-safe:animate-pulse"
      >
        <div className="space-y-1.5">
          <div className="h-2.5 w-20 rounded bg-zinc-200/80" />
          <div className="h-3.5 w-28 rounded bg-zinc-200" />
        </div>
        <div className="h-5 w-14 rounded-md bg-zinc-200/80" />
      </div>
    );
  }

  return (
    <div
      key="summary-no-data"
      className="animate-swap-in rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-2 text-[11px] text-amber-950"
    >
      <div className="font-medium">{t.filters.summaryNoSubdistrictData}</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {selectedProvinceCode === '51' && onSwitchToCircles && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onSwitchToCircles}
            className={recoveryBtnClass}
          >
            {t.filters.summarySwitchToGrid}
          </Button>
        )}
        {onSwitchToTravel && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onSwitchToTravel}
            className={recoveryBtnClass}
          >
            {t.filters.summaryGoToTravel}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => onSelectProvince('50')}
          className={recoveryBtnClass}
        >
          {t.filters.viewChiangMai}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => onSelectProvince('45')}
          className={recoveryBtnClass}
        >
          {t.filters.viewRoiEt}
        </Button>
      </div>
    </div>
  );
}
