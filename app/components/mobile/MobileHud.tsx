'use client';

import { useCallback, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { Crosshair, Trophy, X } from 'lucide-react';
import type { SheetSnap } from '../../hooks/useBottomSheetDrag';
import {
  formatHourLabel,
  formatMobilityMonth,
  formatTripDate,
  useLocale,
} from '../../i18n';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  ProvinceOption,
  TravelRouteStats,
} from '../../types/geo';
import type { PresenceSnapshot } from '../../utils/animatedPresence';
import type { MobilitySliceState } from '../../utils/dataSources';
import {
  type BasemapMode,
  type HotspotProps,
  resolveEffectiveMigrationParam,
  SATELLITE_TILE_URL,
} from '../../utils/geoserver';
import type { computeEntryExitByGender } from '../../utils/population';
import type { TravelFocusDirection } from '../../utils/routeGeometry';
import type { ParsedCoordinate } from '../../utils/searchParser';
import {
  resolveMobileSheetKind,
  type ViewportHudMode,
} from '../../utils/viewportHud';
import DetailCards from '../DetailCards';
import { SegmentedPillSwitch } from '@/components/ui/segmented-pill-switch';
import MobileBottomSheet from './MobileBottomSheet';
import MobileBottomTabBar from './MobileBottomTabBar';
import MobileFilterSheetContent from './MobileFilterSheetContent';
import MobileLegendBar from './MobileLegendBar';
import MobileTopBar from './MobileTopBar';

const CompareDistrictsCard = dynamic(() => import('../CompareDistrictsCard'), {
  ssr: false,
});
const CompareMonthsCard = dynamic(() => import('../CompareMonthsCard'), {
  ssr: false,
});
const RankingPanel = dynamic(() => import('../RankingPanel'), {
  ssr: false,
});

export interface MobileHudProps {
  hudMode: Extract<ViewportHudMode, 'mobile-portrait' | 'mobile-landscape'>;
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
  selectedRoute: (TravelRouteStats & { filteredCommuters: number }) | null;
  overlappingRoutes: Array<TravelRouteStats & { filteredCommuters: number }>;
  activeSelectedHotspot: HotspotProps | null;
  overlappingHotspots: HotspotProps[];
  selectedFilteredPop: number;
  selectedEntryExit: ReturnType<typeof computeEntryExitByGender> | null;
  comparePrimary: GeoServerDistrictProps | null;
  compareSecondary: GeoServerDistrictProps | null;
  compareMonthsDistrict: GeoServerDistrictProps | null;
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
  isTimelapseSyncingFrame: boolean;
  pickSecondPresence: PresenceSnapshot;
  backToPresence: PresenceSnapshot & { displayValue: string | undefined };
  onTabChange: (tab: MenuTab) => void;
  onOpenMobileFilter: () => void;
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

export default function MobileHud({
  hudMode,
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
  selectedRoute,
  overlappingRoutes,
  activeSelectedHotspot,
  overlappingHotspots,
  selectedFilteredPop,
  selectedEntryExit,
  comparePrimary,
  compareSecondary,
  compareMonthsDistrict,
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
  isTimelapseSyncingFrame,
  pickSecondPresence,
  backToPresence,
  onTabChange,
  onOpenMobileFilter,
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
}: MobileHudProps) {
  const { locale, t } = useLocale();
  const isLandscape = hudMode === 'mobile-landscape';
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('half');
  const [focusSearchTrigger, setFocusSearchTrigger] = useState(0);
  const [collapseToPeekToken, setCollapseToPeekToken] = useState(0);

  const hasActiveDetail = Boolean(
    (activeTab !== 'travel' &&
      !isGridCirclesMode &&
      activeSelectedDistrict &&
      selectedEntryExit) ||
      (activeTab === 'travel' && selectedRoute) ||
      (isGridCirclesMode && activeSelectedHotspot && !activeSelectedDistrict),
  );

  const sheetKind = resolveMobileSheetKind({
    isGridCirclesMode,
    hasCompareMonths: Boolean(compareMonthsDistrict),
    hasComparePrimary: Boolean(comparePrimary),
    hasCompareSecondary: Boolean(compareSecondary),
    hasActiveDetail,
    showRanking,
    mobileFilterOpen,
  });

  const activeFilterCount = useMemo(() => {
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

  const basemapOptions = useMemo(
    () => [
      { value: 'dark' as BasemapMode, label: t.legend.basemapDark },
      ...(Boolean(SATELLITE_TILE_URL)
        ? [
            {
              value: 'satellite' as BasemapMode,
              label: t.legend.basemapSatellite,
            },
          ]
        : []),
    ],
    [t.legend.basemapDark, t.legend.basemapSatellite],
  );

  const handleOpenSearch = useCallback(() => {
    if (sheetKind !== 'filters') {
      onOpenMobileFilter();
    }
    setFocusSearchTrigger((n) => n + 1);
  }, [sheetKind, onOpenMobileFilter]);

  const handleMobileFocusSelectedTarget = useCallback(() => {
    if (!isLandscape && sheetKind !== null) {
      setCollapseToPeekToken((n) => n + 1);
    }
    onFocusSelectedTarget();
  }, [isLandscape, sheetKind, onFocusSelectedTarget]);

  const handleMobileFocusDistrict = useCallback(
    (district: GeoServerDistrictProps) => {
      if (!isLandscape && sheetKind !== null) {
        setCollapseToPeekToken((n) => n + 1);
      }
      onFocusDistrict(district);
    },
    [isLandscape, sheetKind, onFocusDistrict],
  );

  const handleCloseActiveSheet = useCallback(() => {
    switch (sheetKind) {
      case 'compare-months':
        onCloseCompareMonths();
        break;
      case 'compare-districts':
        onCloseCompareDistricts();
        break;
      case 'detail':
        if (activeTab === 'travel') {
          onCloseRoute();
        } else if (isGridCirclesMode) {
          onCloseHotspot();
        } else {
          onCloseDistrict();
        }
        break;
      case 'ranking':
        onCloseRanking();
        break;
      case 'filters':
        onCloseMobileFilter();
        break;
      default:
        break;
    }
  }, [
    sheetKind,
    activeTab,
    isGridCirclesMode,
    onCloseCompareMonths,
    onCloseCompareDistricts,
    onCloseRoute,
    onCloseHotspot,
    onCloseDistrict,
    onCloseRanking,
    onCloseMobileFilter,
  ]);

  const showTimeControls =
    activeTab === 'travel' ||
    (activeTab === 'density' && densityViewMode === 'circles');

  const hidePortraitChromeForSheet =
    !isLandscape && sheetKind !== null && sheetSnap !== 'peek';

  const sheetContent =
    sheetKind === 'compare-months' && compareMonthsDistrict ? (
      <CompareMonthsCard
        embedded
        district={compareMonthsDistrict}
        initialMonthA={mobilitySlice.migrationMonth}
        activeMapMonth={mobilitySlice.migrationMonth}
        migrationParam={resolveEffectiveMigrationParam(
          activeTab,
          mobilitySlice,
        )}
        filter={filter}
        onSelectMapMonth={onSelectMonth}
        onFocusOnMap={handleMobileFocusSelectedTarget}
        onClose={onCloseCompareMonths}
      />
    ) : sheetKind === 'compare-districts' && comparePrimary ? (
      <CompareDistrictsCard
        embedded
        primary={comparePrimary}
        secondary={compareSecondary}
        districts={districts}
        filter={filter}
        onSelectSecondary={onSelectSecondaryCompare}
        onFocusOnMap={handleMobileFocusSelectedTarget}
        onFocusDistrict={handleMobileFocusDistrict}
        onClose={onCloseCompareDistricts}
      />
    ) : sheetKind === 'detail' ? (
      <DetailCards
        embedded
        activeTab={activeTab}
        densityViewMode={densityViewMode}
        entryExitMode={mobilitySlice.entryExitMode}
        selectedDistrict={activeSelectedDistrict}
        selectedRoute={selectedRoute}
        overlappingRoutes={overlappingRoutes}
        routeMinCommuters={routeMinCommuters}
        hotspotMinDensity={hotspotMinDensity}
        hotspotMissingInSlice={hotspotMissingInSlice}
        currentHour={mobilitySlice.hour}
        tripDate={mobilitySlice.tripDate}
        onSelectHour={onHourChange}
        onSelectOverlappingRoute={onSelectOverlappingRoute}
        onHoverOverlappingRoute={onHoverOverlappingRoute}
        activeSelectedHotspot={activeSelectedHotspot}
        overlappingHotspots={overlappingHotspots}
        onSelectOverlappingHotspot={onSelectOverlappingHotspot}
        districts={districts}
        isDemographicFiltered={isDemographicFiltered}
        filter={filter}
        selectedFilteredPop={selectedFilteredPop}
        selectedEntryExit={selectedEntryExit}
        onCloseDistrict={onCloseDistrict}
        onCloseRoute={onCloseRoute}
        onCloseHotspot={onCloseHotspot}
        onSelectDistrictFromHotspot={onSelectDistrictFromHotspot}
        onSelectMonth={onSelectMonth}
        onStartCompare={onStartCompare}
        onStartCompareMonths={onStartCompareMonths}
        onFocusTravelSubdistrict={onFocusTravelSubdistrict}
        onFocusOnMap={handleMobileFocusSelectedTarget}
      />
    ) : sheetKind === 'ranking' ? (
      <RankingPanel
        embedded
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
              : formatMobilityMonth(mobilitySlice.migrationMonth, locale)
        }
        onSelectDistrict={onSelectDistrictFromRanking}
        onSelectRoute={onSelectRouteFromRanking}
        onSelectHotspot={onSelectHotspotFromRanking}
        onClose={onCloseRanking}
      />
    ) : sheetKind === 'filters' ? (
      <MobileFilterSheetContent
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
        onClose={onCloseMobileFilter}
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
        onCloseSecondary={onCloseSecondary}
        loadingRoutes={loadingTravelRoutes}
        travelRouteCount={filteredTravelRoutes.length}
        travelTotalTrips={travelTotalTrips}
        onSwitchToCircles={onSwitchToCircles}
        onSwitchToTravel={onSwitchToTravel}
        focusSearchTrigger={focusSearchTrigger}
      />
    ) : null;

  const isRankingSheetActive = sheetKind === 'ranking';

  const sheetContentKey =
    sheetKind === 'compare-months'
      ? `compare-months:${compareMonthsDistrict?.tam_code ?? ''}`
      : sheetKind === 'compare-districts'
        ? `compare-districts:${comparePrimary?.tam_code ?? ''}:${compareSecondary?.tam_code ?? ''}`
        : sheetKind === 'detail'
          ? `detail:${activeTab}:${densityViewMode}:${activeSelectedDistrict?.tam_code ?? selectedRoute?.id ?? activeSelectedHotspot?.hotspot_id ?? ''}`
          : sheetKind === 'ranking'
            ? `ranking:${activeTab}:${densityViewMode}:${selectedProvinceCode}`
            : sheetKind === 'filters'
              ? `filters:${activeTab}`
              : 'none';

  return (
    <div data-slot="mobile-hud" data-hud-mode={hudMode}>
      <MobileTopBar
        hudMode={hudMode}
        activeTab={displayTab}
        onTabChange={onTabChange}
        loadingRoutes={loadingTravelRoutes}
        selectedProvinceLabel={selectedProvinceLabel}
        searchQuery={filter.search}
        activeSheetKind={sheetKind}
        hasActiveFilter={hasAnyFilterActive}
        activeFilterCount={activeFilterCount}
        onOpenSearch={handleOpenSearch}
        onToggleMobileFilter={onToggleMobileFilter}
        onToggleRanking={onToggleRanking}
        onOpenAbout={onOpenAbout}
      />

      {!isLandscape && (
        <button
          type="button"
          onClick={onToggleRanking}
          aria-pressed={isRankingSheetActive}
          aria-label={t.sidebar.top10Ranking}
          className={`pointer-events-auto fixed top-[4.25rem] left-2.5 z-20 flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold shadow-[0_6px_20px_rgba(0,0,0,0.08)] transition-[background-color,border-color,color] duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
            isRankingSheetActive
              ? 'border-violet-300 bg-violet-50 text-violet-900 ring-1 ring-violet-300/60'
              : 'border-zinc-200/90 bg-white text-zinc-800 hover:bg-zinc-50'
          }`}
        >
          <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Top 10</span>
        </button>
      )}

      <div
        data-slot="mobile-basemap-control"
        aria-hidden={hidePortraitChromeForSheet || undefined}
        inert={hidePortraitChromeForSheet || undefined}
        className={`fixed z-10 flex items-center gap-1.5 rounded-2xl border border-zinc-200/90 bg-white/95 p-1 text-[11px] shadow-[0_6px_20px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.03] transition-opacity duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${
          isLandscape
            ? showTimeControls
              ? 'right-2 bottom-[8.25rem]'
              : 'right-2 bottom-[4.375rem]'
            : showTimeControls
              ? 'right-2.5 bottom-[calc(12.5rem+env(safe-area-inset-bottom))]'
              : 'right-2.5 bottom-[calc(8.375rem+env(safe-area-inset-bottom))]'
        } ${
          hidePortraitChromeForSheet
            ? 'pointer-events-none opacity-0'
            : 'pointer-events-auto opacity-100'
        }`}
      >
        <span className="shrink-0 pl-1 text-[10px] font-semibold text-zinc-700">
          {t.legend.basemapLabel}
        </span>
        <SegmentedPillSwitch
          value={basemapMode}
          onChange={onBasemapModeChange}
          size="xs"
          ariaLabel={t.legend.basemapLabel}
          itemClassName="px-2 py-0.5 text-[10px]"
          options={basemapOptions}
        />
      </div>

      {pickSecondPresence.shouldRender && (
        <div
          role="status"
          data-state={pickSecondPresence.dataState}
          aria-hidden={pickSecondPresence.isExiting || undefined}
          inert={pickSecondPresence.isExiting || undefined}
          className={`ui-presence-pill fixed left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-md ${
            isLandscape
              ? 'top-[3.25rem] max-w-[calc(100vw-8rem)]'
              : 'top-[4.25rem] max-w-[calc(100vw-11.5rem)]'
          } ${pickSecondPresence.isExiting ? 'pointer-events-none' : 'pointer-events-auto'}`}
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
          onClick={handleMobileFocusSelectedTarget}
          className={`ui-presence-pill fixed left-1/2 z-20 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-md transition-[background-color,border-color,color] duration-150 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
            isLandscape
              ? 'top-[3.25rem] max-w-[calc(100vw-8rem)]'
              : 'top-[4.25rem] max-w-[calc(100vw-11.5rem)]'
          } ${backToPresence.isExiting ? 'pointer-events-none' : 'pointer-events-auto'}`}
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

      <MobileLegendBar
        hudMode={hudMode}
        activeTab={activeTab}
        densityViewMode={densityViewMode}
        entryExitMode={mobilitySlice.entryExitMode}
        legendStops={legendStops}
        hour={mobilitySlice.hour}
        isTimelapsePlaying={isTimelapsePlaying}
        timelapseSpeed={timelapseSpeed}
        isSyncingFrame={isTimelapseSyncingFrame}
        hiddenBySheet={hidePortraitChromeForSheet}
        onHourChange={onHourChange}
        onToggleTimelapse={onToggleTimelapse}
        onTimelapseSpeedChange={onTimelapseSpeedChange}
        onStopTimelapse={onStopTimelapse}
      />

      <MobileBottomSheet
        hudMode={hudMode}
        sheetKind={sheetKind}
        contentKey={sheetContentKey}
        resetKey={selectedProvinceCode}
        collapseToPeekToken={collapseToPeekToken}
        onClose={handleCloseActiveSheet}
        onSnapChange={setSheetSnap}
      >
        {sheetContent}
      </MobileBottomSheet>

      {!isLandscape && (
        <MobileBottomTabBar
          activeTab={displayTab}
          onTabChange={onTabChange}
          loadingRoutes={loadingTravelRoutes}
        />
      )}
    </div>
  );
}
