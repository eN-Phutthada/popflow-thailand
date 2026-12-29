'use client';

import { memo, useMemo } from 'react';
import dynamic from 'next/dynamic';
import type {
  DemographicFilter,
  EntryExitViewMode,
  GeoServerDistrictProps,
  MenuTab,
  TravelRouteStats,
} from '../types/geo';
import type { HotspotProps } from '../utils/geoserver';
import type { computeEntryExitByGender } from '../utils/population';

const DistrictDetailCard = dynamic(
  () => import('./details/DistrictDetailCard'),
  { ssr: false },
);
const HotspotDetailCard = dynamic(
  () => import('./details/HotspotDetailCard'),
  { ssr: false },
);
const RouteDetailCard = dynamic(() => import('./details/RouteDetailCard'), {
  ssr: false,
});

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
  embedded?: boolean;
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
  embedded = false,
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
    <>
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
          embedded={embedded}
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
          embedded={embedded}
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
            embedded={embedded}
          />
        )}
    </>
  );
});

export default DetailCards;
