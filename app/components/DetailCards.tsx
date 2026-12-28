'use client';

import { memo, useMemo } from 'react';
import type {
  DemographicFilter,
  EntryExitViewMode,
  GeoServerDistrictProps,
  MenuTab,
  TravelRouteStats,
} from '../types/geo';
import type { HotspotProps } from '../utils/geoserver';
import type { computeEntryExitByGender } from '../utils/population';
import DistrictDetailCard from './details/DistrictDetailCard';
import HotspotDetailCard from './details/HotspotDetailCard';
import RouteDetailCard from './details/RouteDetailCard';

interface DetailCardsProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  entryExitMode?: EntryExitViewMode;
  selectedDistrict: GeoServerDistrictProps | null;
  selectedRoute: (TravelRouteStats & { filteredCommuters: number }) | null;
  overlappingRoutes?: Array<TravelRouteStats & { filteredCommuters: number }>;
  onSelectOverlappingRoute?: (
    route: TravelRouteStats & { filteredCommuters: number },
  ) => void;
  onHoverOverlappingRoute?: (
    route: (TravelRouteStats & { filteredCommuters: number }) | null,
  ) => void;
  routeMinCommuters?: number;
  hotspotMinDensity?: number;
  hotspotMissingInSlice?: boolean;
  currentHour?: number;
  tripDate?: string;
  onSelectHour?: (hour: number) => void;
  activeSelectedHotspot: HotspotProps | null;
  overlappingHotspots?: HotspotProps[];
  onSelectOverlappingHotspot?: (hotspot: HotspotProps) => void;
  districts: GeoServerDistrictProps[];
  isDemographicFiltered: boolean;
  filter?: DemographicFilter;
  selectedFilteredPop: number;
  selectedEntryExit: ReturnType<typeof computeEntryExitByGender> | null;
  onCloseDistrict: () => void;
  onCloseRoute: () => void;
  onCloseHotspot: () => void;
  onSelectDistrictFromHotspot: (district: GeoServerDistrictProps) => void;
  onSelectMonth?: (month: string) => void;
  onStartCompare?: (district: GeoServerDistrictProps) => void;
  onStartCompareMonths?: (district: GeoServerDistrictProps) => void;
  onFocusTravelSubdistrict?: (subdistrictName: string) => void;
  onFocusOnMap?: () => void;
}

const DetailCards = memo(function DetailCards({
  activeTab,
  densityViewMode,
  entryExitMode = 'net',
  selectedDistrict,
  selectedRoute,
  overlappingRoutes = [],
  onSelectOverlappingRoute,
  onHoverOverlappingRoute,
  routeMinCommuters = 0,
  hotspotMinDensity = 0,
  hotspotMissingInSlice = false,
  currentHour,
  tripDate,
  onSelectHour,
  activeSelectedHotspot,
  overlappingHotspots = [],
  onSelectOverlappingHotspot,
  districts,
  isDemographicFiltered,
  filter,
  selectedFilteredPop,
  selectedEntryExit,
  onCloseDistrict,
  onCloseRoute,
  onCloseHotspot,
  onSelectDistrictFromHotspot,
  onSelectMonth,
  onStartCompare,
  onStartCompareMonths,
  onFocusTravelSubdistrict,
  onFocusOnMap,
}: DetailCardsProps) {
  const matchedHotspotDistrict = useMemo(
    () =>
      activeSelectedHotspot &&
      (activeSelectedHotspot.tam_code ||
        activeSelectedHotspot.amp_code ||
        activeSelectedHotspot.amp_th)
        ? (districts.find(
            (d) =>
              d.has_data &&
              ((activeSelectedHotspot.tam_code &&
                d.tam_code === activeSelectedHotspot.tam_code) ||
                (activeSelectedHotspot.amp_code &&
                  d.amp_code === activeSelectedHotspot.amp_code) ||
                (activeSelectedHotspot.amp_th &&
                  d.amp_th === activeSelectedHotspot.amp_th)),
          ) ?? null)
        : null,
    [districts, activeSelectedHotspot],
  );

  const isCirclesMode =
    activeTab === 'density' && densityViewMode === 'circles';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-12 md:z-10 lg:right-14 short:absolute short:inset-auto short:top-2.5 short:right-12 short:bottom-auto short:z-30">
      {activeTab !== 'travel' &&
        !isCirclesMode &&
        selectedDistrict &&
        selectedEntryExit && (
        <DistrictDetailCard
          activeTab={activeTab}
          entryExitMode={entryExitMode}
          district={selectedDistrict}
          districts={districts}
          isDemographicFiltered={isDemographicFiltered}
          filter={filter}
          filteredPop={selectedFilteredPop}
          entryExit={selectedEntryExit}
          onSelectMonth={onSelectMonth}
          onFocusOnMap={onFocusOnMap}
          onClose={onCloseDistrict}
          onStartCompare={onStartCompare}
          onStartCompareMonths={onStartCompareMonths}
        />
      )}

      {activeTab === 'travel' && selectedRoute && (
        <RouteDetailCard
          route={selectedRoute}
          districts={districts}
          overlappingRoutes={overlappingRoutes}
          onSelectOverlappingRoute={onSelectOverlappingRoute}
          onHoverOverlappingRoute={onHoverOverlappingRoute}
          minCommutersThreshold={routeMinCommuters}
          tripDate={tripDate}
          filter={filter}
          onSelectHour={onSelectHour}
          onFocusOnMap={onFocusOnMap}
          onClose={onCloseRoute}
          onFocusSubdistrict={onFocusTravelSubdistrict}
        />
      )}

      {activeTab === 'density' &&
        densityViewMode === 'circles' &&
        activeSelectedHotspot &&
        !selectedDistrict && (
          <HotspotDetailCard
            hotspot={activeSelectedHotspot}
            overlappingHotspots={overlappingHotspots}
            onSelectOverlappingHotspot={onSelectOverlappingHotspot}
            matchedDistrict={matchedHotspotDistrict}
            isDemographicFiltered={isDemographicFiltered}
            filter={filter}
            minDensityThreshold={hotspotMinDensity}
            missingInSlice={hotspotMissingInSlice}
            currentHour={currentHour}
            onSelectHour={onSelectHour}
            onFocusOnMap={onFocusOnMap}
            onClose={onCloseHotspot}
            onSelectDistrict={onSelectDistrictFromHotspot}
          />
        )}
    </div>
  );
});

export default DetailCards;
