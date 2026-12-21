export type MenuTab = 'density' | 'travel' | 'entry-exit';
export type PeakHourBucket = 'all' | 'morning' | 'midday' | 'evening';

export type {
  AffordabilityTier,
  EntryExitViewMode,
  MigrationType,
  MobilitySliceState,
} from '../utils/dataSources';

export interface ProvinceOption {
  pro_code: string;
  pro_th: string;
  pro_en: string;
}

export interface DemographicFilter {
  search: string;
  male: boolean;
  female: boolean;
  ageLessthan18: boolean;
  age18To25: boolean;
  age26To35: boolean;
  age36To45: boolean;
  age46To60: boolean;
  ageMorethan60: boolean;
  affVeryHigh: boolean;
  affHigh: boolean;
  affMedium: boolean;
  affLow: boolean;
}

export interface GeoServerDistrictProps {
  fid: number;
  tam_code: string;
  amp_code: string;
  pro_code: string;
  tam_th: string;
  amp_th: string;
  pro_th: string;
  tam_en: string;
  amp_en: string;
  pro_en: string;
  area_sqkm: number;
  has_data: boolean;
  migration: string;
  month: string;
  population: number;
  daily_entry: number;
  daily_exit: number;
  male_count: number;
  female_count: number;
  male_percent: number;
  female_percent: number;
  age_lessthan_18: number;
  age_18to25: number;
  age_26to35: number;
  age_36to45: number;
  age_46to60: number;
  age_morethan_60: number;
  age_lessthan_18_percent: number;
  age_18to25_percent: number;
  age_26to35_percent: number;
  age_36to45_percent: number;
  age_46to60_percent: number;
  age_morethan_60_percent: number;
  affordability_veryhigh: number;
  affordability_high: number;
  affordability_medium: number;
  affordability_low: number;
  affordability_veryhigh_percent: number;
  affordability_high_percent: number;
  affordability_medium_percent: number;
  affordability_low_percent: number;
  center_lng?: number;
  center_lat?: number;
}

export interface TravelRouteStats {
  id: string;
  fromName: string;
  toName: string;
  city: string;
  proCode: string;
  commuters: number;
  filteredCommuters: number;
  distanceKm: number;
  durationMin: number;
  peakHour: string;
  hour?: number;
  coordinates: [number, number][];
}
