'use client';

import { memo, useMemo } from 'react';
import type {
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
  selectedDistrict: GeoServerDistrictProps | null;
  selectedRoute: (TravelRouteStats & { filteredCommuters: number }) | null;
  activeSelectedHotspot: HotspotProps | null;
  districts: GeoServerDistrictProps[];
  isDemographicFiltered: boolean;
  selectedFilteredPop: number;
  selectedEntryExit: ReturnType<typeof computeEntryExitByGender> | null;
  onCloseDistrict: () => void;
  onCloseRoute: () => void;
  onCloseHotspot: () => void;
  onSelectDistrictFromHotspot: (district: GeoServerDistrictProps) => void;
  onStartCompare?: (district: GeoServerDistrictProps) => void;
}

const DetailCards = memo(function DetailCards({
  activeTab,
  densityViewMode,
  selectedDistrict,
  selectedRoute,
  activeSelectedHotspot,
  districts,
  isDemographicFiltered,
  selectedFilteredPop,
  selectedEntryExit,
  onCloseDistrict,
  onCloseRoute,
  onCloseHotspot,
  onSelectDistrictFromHotspot,
  onStartCompare,
}: DetailCardsProps) {
  const matchedHotspotDistrict = useMemo(
    () =>
      activeSelectedHotspot
        ? (districts.find(
            (d) =>
              d.amp_code === activeSelectedHotspot.amp_code ||
              d.amp_th === activeSelectedHotspot.amp_th,
          ) ?? null)
        : null,
    [districts, activeSelectedHotspot],
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-12 md:z-10 lg:right-14">
      {activeTab !== 'travel' && selectedDistrict && selectedEntryExit && (
        <DistrictDetailCard
          activeTab={activeTab}
          district={selectedDistrict}
          districts={districts}
          isDemographicFiltered={isDemographicFiltered}
          filteredPop={selectedFilteredPop}
          entryExit={selectedEntryExit}
          onClose={onCloseDistrict}
          onStartCompare={onStartCompare}
        />
      )}

      {activeTab === 'travel' && selectedRoute && (
        <RouteDetailCard route={selectedRoute} onClose={onCloseRoute} />
      )}

      {activeTab === 'density' &&
        densityViewMode === 'circles' &&
        activeSelectedHotspot &&
        !selectedDistrict && (
          <HotspotDetailCard
            hotspot={activeSelectedHotspot}
            matchedDistrict={matchedHotspotDistrict}
            isDemographicFiltered={isDemographicFiltered}
            onClose={onCloseHotspot}
            onSelectDistrict={onSelectDistrictFromHotspot}
          />
        )}
    </div>
  );
});

export default DetailCards;
