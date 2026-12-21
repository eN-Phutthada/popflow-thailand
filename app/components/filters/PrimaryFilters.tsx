'use client';

import type {
  GeoServerDistrictProps,
  MenuTab,
  ProvinceOption,
} from '../../types/geo';
import type { MobilitySliceState } from '../../utils/dataSources';
import LocationSearchInput from './LocationSearchInput';
import MobilityControls from './MobilityControls';
import ProvinceSelector from './ProvinceSelector';

interface PrimaryFiltersProps {
  provinces: ProvinceOption[];
  selectedProvinceCode: string;
  loadingProvince: boolean;
  districts: GeoServerDistrictProps[];
  search: string;
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  mobilitySlice: MobilitySliceState;
  onSelectProvince: (proCode: string) => void;
  onSelectDistrict: (district: GeoServerDistrictProps) => void;
  onSearchChange: (search: string) => void;
  onMobilitySliceChange: (next: MobilitySliceState) => void;
  onCloseMobile?: () => void;
}

export default function PrimaryFilters({
  provinces,
  selectedProvinceCode,
  loadingProvince,
  districts,
  search,
  activeTab,
  densityViewMode,
  mobilitySlice,
  onSelectProvince,
  onSelectDistrict,
  onSearchChange,
  onMobilitySliceChange,
  onCloseMobile,
}: PrimaryFiltersProps) {
  return (
    <div className="flex flex-col gap-1.5">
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
        value={search}
        provinces={provinces}
        districts={districts}
        onChange={onSearchChange}
        onSelectProvince={onSelectProvince}
        onSelectDistrict={onSelectDistrict}
        onCloseMobile={onCloseMobile}
      />
    </div>
  );
}
