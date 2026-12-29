'use client';

import dynamic from 'next/dynamic';
import { Crosshair, X } from 'lucide-react';
import {
  formatHourLabel,
  formatMobilityMonth,
  formatTripDate,
  useLocale,
} from '../i18n';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  ProvinceOption,
  TravelRouteStats,
} from '../types/geo';
import type { PresenceSnapshot } from '../utils/animatedPresence';
import type { MobilitySliceState } from '../utils/dataSources';
import {
  type BasemapMode,
  type HotspotProps,
  resolveEffectiveMigrationParam,
  SATELLITE_TILE_URL,
} from '../utils/geoserver';
import type { computeEntryExitByGender } from '../utils/population';
import type { TravelFocusDirection } from '../utils/routeGeometry';
import type { ParsedCoordinate } from '../utils/searchParser';
import DetailCards from './DetailCards';
import FilterPanel from './FilterPanel';
import MapLegend from './MapLegend';
import SidebarPanel from './SidebarPanel';

const CompareDistrictsCard = dynamic(() => import('./CompareDistrictsCard'), {
  ssr: false,
});
const CompareMonthsCard = dynamic(() => import('./CompareMonthsCard'), {
  ssr: false,
});
const RankingPanel = dynamic(() => import('./RankingPanel'), {
  ssr: false,
});
const SecondaryFilterPanel = dynamic(() => import('./SecondaryFilterPanel'), {
  ssr: false,
});

export type RightPanelSnapshot =
  | { kind: 'ranking' }
  | { kind: 'compare-months'; district: GeoServerDistrictProps }
  | {
      kind: 'compare-districts';
      primary: GeoServerDistrictProps;
      secondary: GeoServerDistrictProps | null;
    }
  | {
      kind: 'district';
      district: GeoServerDistrictProps;
      filteredPop: number;
      entryExit: ReturnType<typeof computeEntryExitByGender>;
    }
  | {
      kind: 'route';
      route: TravelRouteStats & { filteredCommuters: number };
      overlappingRoutes: Array<TravelRouteStats & { filteredCommuters: number }>;
    }
  | {
      kind: 'hotspot';
      hotspot: HotspotProps;
      overlappingHotspots: HotspotProps[];
    };

export interface DesktopHudProps {
  activeTab: MenuTab;
  displayTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  isGridCirclesMode: boolean;
  filter: DemographicFilter;
  isDemographicFiltered: boolean;
  hasAnyFilterActive: boolean;
  provinces: ProvinceOption[];
  selectedProvinceCode: string;
  selectedProvinceLabel: string;
  loadingProvince: boolean;
  districts: GeoServerDistrictProps[];
  activeSelectedDistrict: GeoServerDistrictProps | null;
  searchingCoord: boolean;
  coordSearchError: string | null;
  mobilitySlice: MobilitySliceState;
  hotspotMinDensity: number;
  hotspotMissingInSlice: boolean;
  routeMinCommuters: number;
  routeTopLimit: number;
  focusedTravelSubdistrict: string | null;
  focusedTravelDirection: TravelFocusDirection;
  loadingTravelRoutes: boolean;
  filteredTravelRoutes: TravelRouteStats[];
  travelTotalTrips: number;
  topHotspots: HotspotProps[];
  loadingHotspotsRanking: boolean;
  mobileFilterOpen: boolean;
  secondaryFilterOpen: boolean;
  showRanking: boolean;
  basemapMode: BasemapMode;
  legendStops: number[];
  isTimelapsePlaying: boolean;
  timelapseSpeed: 1 | 2;
  mobileFilterPresence: PresenceSnapshot;
  secondaryPresence: PresenceSnapshot;
  pickSecondPresence: PresenceSnapshot;
  backToPresence: PresenceSnapshot & { displayValue: string | undefined };
  rightPanelPresence: PresenceSnapshot & {
    displayValue: RightPanelSnapshot | undefined;
  };
  didSwapRightKind: boolean;
  onTabChange: (tab: MenuTab) => void;
  onToggleMobileFilter: () => void;
  onCloseMobileFilter: () => void;
  onToggleRanking: () => void;
  onCloseRanking: () => void;
  onOpenAbout: () => void;
  onFilterChange: (next: DemographicFilter) => void;
  onSelectProvince: (proCode: string) => void;
  onSelectDistrict: (district: GeoServerDistrictProps) => void;
  onSelectCoordinate: (coord: ParsedCoordinate) => void;
  onDensityViewModeChange: (mode: 'polygon' | 'circles') => void;
  onHotspotMinDensityChange: (val: number) => void;
  onRouteMinCommutersChange: (val: number) => void;
  onRouteTopLimitChange: (val: number) => void;
  onFocusedTravelDirectionChange: (dir: TravelFocusDirection) => void;
  onClearFocusedTravelSubdistrict: () => void;
  onResetAll: () => void;
  onMobilitySliceChange: (next: MobilitySliceState) => void;
  onToggleSecondary: () => void;
  onCloseSecondary: () => void;
  onSwitchToCircles: () => void;
  onSwitchToTravel: () => void;
  onHourChange: (hour: number) => void;
  onToggleTimelapse: () => void;
  onTimelapseSpeedChange: (speed: 1 | 2) => void;
  onStopTimelapse: () => void;
  onBasemapModeChange: (mode: BasemapMode) => void;
  onSelectDistrictFromRanking: (district: GeoServerDistrictProps) => void;
  onSelectRouteFromRanking: (route: TravelRouteStats) => void;
  onSelectHotspotFromRanking: (hotspot: HotspotProps) => void;
  onSelectMonth: (month: string) => void;
  onSelectSecondaryCompare: (district: GeoServerDistrictProps) => void;
  onCloseCompareMonths: () => void;
  onCloseCompareDistricts: () => void;
  onCloseDistrict: () => void;
  onCloseRoute: () => void;
  onCloseHotspot: () => void;
  onSelectDistrictFromHotspot: (district: GeoServerDistrictProps) => void;
  onStartCompare: (district: GeoServerDistrictProps) => void;
  onStartCompareMonths: (district: GeoServerDistrictProps) => void;
  onFocusTravelSubdistrict: (name: string) => void;
  onSelectOverlappingRoute: (route: TravelRouteStats) => void;
  onHoverOverlappingRoute: (route: TravelRouteStats | null) => void;
  onSelectOverlappingHotspot: (hotspot: HotspotProps) => void;
  onFocusSelectedTarget: () => void;
  onFocusDistrict: (district: GeoServerDistrictProps) => void;
}

export default function DesktopHud({
  activeTab,
  displayTab,
  densityViewMode,
  isGridCirclesMode,
  filter,
  isDemographicFiltered,
  hasAnyFilterActive,
  provinces,
  selectedProvinceCode,
  selectedProvinceLabel,
  loadingProvince,
  districts,
  activeSelectedDistrict,
  searchingCoord,
  coordSearchError,
  mobilitySlice,
  hotspotMinDensity,
  hotspotMissingInSlice,
  routeMinCommuters,
  routeTopLimit,
  focusedTravelSubdistrict,
  focusedTravelDirection,
  loadingTravelRoutes,
  filteredTravelRoutes,
  travelTotalTrips,
  topHotspots,
  loadingHotspotsRanking,
  mobileFilterOpen,
  secondaryFilterOpen,
  showRanking,
  basemapMode,
  legendStops,
  isTimelapsePlaying,
  timelapseSpeed,
  mobileFilterPresence,
  secondaryPresence,
  pickSecondPresence,
  backToPresence,
  rightPanelPresence,
  didSwapRightKind,
  onTabChange,
  onToggleMobileFilter,
  onCloseMobileFilter,
  onToggleRanking,
  onCloseRanking,
  onOpenAbout,
  onFilterChange,
  onSelectProvince,
  onSelectDistrict,
  onSelectCoordinate,
  onDensityViewModeChange,
  onHotspotMinDensityChange,
  onRouteMinCommutersChange,
  onRouteTopLimitChange,
  onFocusedTravelDirectionChange,
  onClearFocusedTravelSubdistrict,
  onResetAll,
  onMobilitySliceChange,
  onToggleSecondary,
  onCloseSecondary,
  onSwitchToCircles,
  onSwitchToTravel,
  onHourChange,
  onToggleTimelapse,
  onTimelapseSpeedChange,
  onStopTimelapse,
  onBasemapModeChange,
  onSelectDistrictFromRanking,
  onSelectRouteFromRanking,
  onSelectHotspotFromRanking,
  onSelectMonth,
  onSelectSecondaryCompare,
  onCloseCompareMonths,
  onCloseCompareDistricts,
  onCloseDistrict,
  onCloseRoute,
  onCloseHotspot,
  onSelectDistrictFromHotspot,
  onStartCompare,
  onStartCompareMonths,
  onFocusTravelSubdistrict,
  onSelectOverlappingRoute,
  onHoverOverlappingRoute,
  onSelectOverlappingHotspot,
  onFocusSelectedTarget,
  onFocusDistrict,
}: DesktopHudProps) {
  const { locale, t } = useLocale();
  const displayRightPanel = rightPanelPresence.displayValue;

  return (
    <>
      {/* Top / Left Stack: 3-Tab Menu + FilterPanel (+ SecondaryFilterPanel to the right on md+) */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-20 flex flex-col gap-2 md:top-3 md:right-auto md:left-3 md:gap-2.5">
        <div className="pointer-events-auto md:w-72 short:w-auto">
          <SidebarPanel
            activeTab={displayTab}
            onTabChange={onTabChange}
            loadingRoutes={loadingTravelRoutes}
            mobileFilterOpen={mobileFilterOpen}
            onToggleMobileFilter={onToggleMobileFilter}
            hasActiveFilter={hasAnyFilterActive}
            showRanking={showRanking}
            onToggleRanking={onToggleRanking}
            onOpenAbout={onOpenAbout}
          />
        </div>

        <div
          data-state={
            mobileFilterPresence.shouldRender
              ? mobileFilterPresence.dataState
              : undefined
          }
          aria-hidden={mobileFilterPresence.isExiting || undefined}
          inert={mobileFilterPresence.isExiting || undefined}
          className={`ui-presence-mobile-drawer pointer-events-none w-full max-w-sm flex-col gap-2 pr-12 md:max-w-none md:flex-row md:items-start md:pr-0 short:max-w-[calc(100vw-4rem)] short:flex-row short:items-start short:pr-0 ${
            mobileFilterPresence.shouldRender
              ? 'flex'
              : 'hidden md:flex short:hidden'
          } ${
            mobileFilterPresence.isExiting
              ? 'max-md:[&_*]:pointer-events-none short:[&_*]:pointer-events-none'
              : ''
          }`}
        >
          <div className="pointer-events-auto w-full shrink-0 md:w-72 short:w-64 md:short:w-72">
            <FilterPanel
              filter={filter}
              onFilterChange={onFilterChange}
              provinces={provinces}
              selectedProvinceCode={selectedProvinceCode}
              onSelectProvince={onSelectProvince}
              loadingProvince={loadingProvince}
              districts={districts}
              onSelectDistrict={onSelectDistrict}
              onSelectCoordinate={onSelectCoordinate}
              searchingCoord={searchingCoord}
              coordError={coordSearchError}
              onCloseMobile={onCloseMobileFilter}
              activeTab={activeTab}
              densityViewMode={densityViewMode}
              onDensityViewModeChange={onDensityViewModeChange}
              hotspotMinDensity={hotspotMinDensity}
              onHotspotMinDensityChange={onHotspotMinDensityChange}
              routeMinCommuters={routeMinCommuters}
              onRouteMinCommutersChange={onRouteMinCommutersChange}
              routeTopLimit={routeTopLimit}
              onRouteTopLimitChange={onRouteTopLimitChange}
              focusedTravelSubdistrict={focusedTravelSubdistrict}
              focusedTravelDirection={focusedTravelDirection}
              onFocusedTravelDirectionChange={onFocusedTravelDirectionChange}
              onClearFocusedTravelSubdistrict={onClearFocusedTravelSubdistrict}
              onResetAll={onResetAll}
              mobilitySlice={mobilitySlice}
              onMobilitySliceChange={onMobilitySliceChange}
              secondaryOpen={secondaryFilterOpen}
              onToggleSecondary={onToggleSecondary}
              loadingRoutes={loadingTravelRoutes}
              travelRouteCount={filteredTravelRoutes.length}
              travelTotalTrips={travelTotalTrips}
              onSwitchToCircles={onSwitchToCircles}
              onSwitchToTravel={onSwitchToTravel}
            />
          </div>
          {secondaryPresence.shouldRender && (
            <div
              data-state={secondaryPresence.dataState}
              aria-hidden={secondaryPresence.isExiting || undefined}
              inert={secondaryPresence.isExiting || undefined}
              className={`ui-presence-panel w-full shrink-0 md:w-64 short:w-52 md:short:w-64 ${
                secondaryPresence.isExiting
                  ? 'pointer-events-none [&_*]:pointer-events-none'
                  : 'pointer-events-auto'
              }`}
            >
              <SecondaryFilterPanel
                filter={filter}
                onFilterChange={onFilterChange}
                onClose={onCloseSecondary}
                hasTimeControls={activeTab === 'travel' || isGridCirclesMode}
              />
            </div>
          )}
        </div>
      </div>

      {pickSecondPresence.shouldRender && (
        <div
          role="status"
          data-state={pickSecondPresence.dataState}
          aria-hidden={pickSecondPresence.isExiting || undefined}
          inert={pickSecondPresence.isExiting || undefined}
          className={`ui-presence-pill absolute top-[7.25rem] left-1/2 z-20 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-md md:top-3 short:top-auto short:bottom-2 short:left-2.5 short:max-w-[calc(100vw-23.5rem)] short:translate-x-0 ${
            pickSecondPresence.isExiting
              ? 'pointer-events-none'
              : 'pointer-events-auto'
          }`}
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-cyan-500"
          />
          <span className="truncate">{t.compare.pickSecondMapHint}</span>
          <button
            type="button"
            onClick={onCloseCompareDistricts}
            aria-label={t.compare.cancelCompareAriaLabel}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {backToPresence.shouldRender && backToPresence.displayValue && (
        <button
          type="button"
          data-state={backToPresence.dataState}
          aria-hidden={backToPresence.isExiting || undefined}
          inert={backToPresence.isExiting || undefined}
          onClick={onFocusSelectedTarget}
          className={`ui-presence-pill absolute top-[9.5rem] left-2.5 z-20 flex max-w-[calc(100vw-4.5rem)] cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-md transition-[background-color,border-color,color,transform] duration-150 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-900 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 md:top-3 md:left-1/2 md:max-w-[calc(100vw-44rem)] md:-translate-x-1/2 short:top-[7.75rem] short:left-2.5 short:max-w-[16rem] short:translate-x-0 ${
            backToPresence.isExiting
              ? 'pointer-events-none'
              : 'pointer-events-auto'
          }`}
        >
          <Crosshair
            className="h-3.5 w-3.5 shrink-0 text-violet-700"
            aria-hidden="true"
          />
          <span className="truncate">
            {t.map.backToTarget(backToPresence.displayValue)}
          </span>
        </button>
      )}

      <MapLegend
        activeTab={activeTab}
        densityViewMode={densityViewMode}
        basemapMode={basemapMode}
        hasSatelliteBasemap={Boolean(SATELLITE_TILE_URL)}
        entryExitMode={mobilitySlice.entryExitMode}
        legendStops={legendStops}
        hour={mobilitySlice.hour}
        isTimelapsePlaying={isTimelapsePlaying}
        timelapseSpeed={timelapseSpeed}
        onHourChange={onHourChange}
        onToggleTimelapse={onToggleTimelapse}
        onTimelapseSpeedChange={onTimelapseSpeedChange}
        onStopTimelapse={onStopTimelapse}
        onBasemapModeChange={onBasemapModeChange}
      />

      {rightPanelPresence.shouldRender && displayRightPanel && (
        <div
          data-state={rightPanelPresence.dataState}
          aria-hidden={rightPanelPresence.isExiting || undefined}
          inert={rightPanelPresence.isExiting || undefined}
          className={`ui-presence-sheet pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-12 md:z-10 lg:right-14 short:absolute short:inset-auto short:top-2.5 short:right-12 short:bottom-auto short:z-30 ${
            rightPanelPresence.isExiting ? '[&_*]:pointer-events-none' : ''
          }`}
        >
          <div
            key={displayRightPanel.kind}
            className={`flex w-full flex-col items-end ${
              didSwapRightKind && !rightPanelPresence.isExiting
                ? 'animate-swap-in'
                : ''
            }`}
          >
            {displayRightPanel.kind === 'ranking' ? (
              <RankingPanel
                activeTab={activeTab}
                densityViewMode={densityViewMode}
                entryExitMode={mobilitySlice.entryExitMode}
                districts={districts}
                filter={filter}
                travelRoutes={filteredTravelRoutes}
                topHotspots={topHotspots}
                loadingHotspotsRanking={loadingHotspotsRanking}
                selectedProvinceCode={selectedProvinceCode}
                selectedProvinceLabel={selectedProvinceLabel}
                selectedDistrictCode={activeSelectedDistrict?.tam_code ?? null}
                activeSliceLabel={
                  activeTab === 'travel'
                    ? `${formatTripDate(mobilitySlice.tripDate, locale)} · ${formatHourLabel(mobilitySlice.hour, locale)}`
                    : isGridCirclesMode
                      ? `${formatMobilityMonth(mobilitySlice.densityMonth, locale)} · ${formatHourLabel(mobilitySlice.hour, locale)}`
                      : formatMobilityMonth(
                          mobilitySlice.migrationMonth,
                          locale,
                        )
                }
                onSelectDistrict={onSelectDistrictFromRanking}
                onSelectRoute={onSelectRouteFromRanking}
                onSelectHotspot={onSelectHotspotFromRanking}
                onClose={onCloseRanking}
              />
            ) : displayRightPanel.kind === 'compare-months' ? (
              <CompareMonthsCard
                district={displayRightPanel.district}
                initialMonthA={mobilitySlice.migrationMonth}
                activeMapMonth={mobilitySlice.migrationMonth}
                migrationParam={resolveEffectiveMigrationParam(
                  activeTab,
                  mobilitySlice,
                )}
                filter={filter}
                onSelectMapMonth={onSelectMonth}
                onFocusOnMap={onFocusSelectedTarget}
                onClose={onCloseCompareMonths}
              />
            ) : displayRightPanel.kind === 'compare-districts' ? (
              <CompareDistrictsCard
                primary={displayRightPanel.primary}
                secondary={displayRightPanel.secondary}
                districts={districts}
                filter={filter}
                onSelectSecondary={onSelectSecondaryCompare}
                onFocusOnMap={onFocusSelectedTarget}
                onFocusDistrict={onFocusDistrict}
                onClose={onCloseCompareDistricts}
              />
            ) : (
              <DetailCards
                activeTab={
                  displayRightPanel.kind === 'route'
                    ? 'travel'
                    : displayRightPanel.kind === 'hotspot'
                      ? 'density'
                      : activeTab === 'travel'
                        ? 'density'
                        : activeTab
                }
                densityViewMode={
                  displayRightPanel.kind === 'hotspot'
                    ? 'circles'
                    : displayRightPanel.kind === 'district'
                      ? 'polygon'
                      : densityViewMode
                }
                entryExitMode={mobilitySlice.entryExitMode}
                selectedDistrict={
                  displayRightPanel.kind === 'district'
                    ? displayRightPanel.district
                    : null
                }
                selectedRoute={
                  displayRightPanel.kind === 'route'
                    ? displayRightPanel.route
                    : null
                }
                overlappingRoutes={
                  displayRightPanel.kind === 'route'
                    ? displayRightPanel.overlappingRoutes
                    : []
                }
                routeMinCommuters={routeMinCommuters}
                hotspotMinDensity={hotspotMinDensity}
                hotspotMissingInSlice={hotspotMissingInSlice}
                currentHour={mobilitySlice.hour}
                tripDate={mobilitySlice.tripDate}
                onSelectHour={onHourChange}
                onSelectOverlappingRoute={onSelectOverlappingRoute}
                onHoverOverlappingRoute={onHoverOverlappingRoute}
                activeSelectedHotspot={
                  displayRightPanel.kind === 'hotspot'
                    ? displayRightPanel.hotspot
                    : null
                }
                overlappingHotspots={
                  displayRightPanel.kind === 'hotspot'
                    ? displayRightPanel.overlappingHotspots
                    : []
                }
                onSelectOverlappingHotspot={onSelectOverlappingHotspot}
                districts={districts}
                isDemographicFiltered={isDemographicFiltered}
                filter={filter}
                selectedFilteredPop={
                  displayRightPanel.kind === 'district'
                    ? displayRightPanel.filteredPop
                    : 0
                }
                selectedEntryExit={
                  displayRightPanel.kind === 'district'
                    ? displayRightPanel.entryExit
                    : null
                }
                onCloseDistrict={onCloseDistrict}
                onCloseRoute={onCloseRoute}
                onCloseHotspot={onCloseHotspot}
                onSelectDistrictFromHotspot={onSelectDistrictFromHotspot}
                onSelectMonth={onSelectMonth}
                onStartCompare={onStartCompare}
                onStartCompareMonths={onStartCompareMonths}
                onFocusTravelSubdistrict={onFocusTravelSubdistrict}
                onFocusOnMap={onFocusSelectedTarget}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}
