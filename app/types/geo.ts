export type MenuTab = 'density' | 'travel' | 'entry-exit';
export type PeakHourBucket = 'all' | 'morning' | 'midday' | 'evening';

export interface ProvinceOption {
  pro_code: string;
  pro_th: string;
  pro_en: string;
}

export interface DemographicFilter {
  search: string;
  male: boolean;
  female: boolean;
  age0To14: boolean;
  age15To24: boolean;
  age25To59: boolean;
  age60Plus: boolean;
}

export interface GeoServerDistrictProps {
  fid: number;
  csv_id: string;
  amp_code: string;
  amp_th: string;
  amp_en: string;
  pro_code: string;
  pro_th: string;
  pro_en: string;
  area_sqkm: number;
  has_data: boolean;
  population: number;
  male_percent: number;
  female_percent: number;
  male_count: number;
  female_count: number;
  age_0_14_percent: number;
  age_15_24_percent: number;
  age_25_59_percent: number;
  age_60_plus_percent: number;
  age_0_14_count: number;
  age_15_24_count: number;
  age_25_59_count: number;
  age_60_plus_count: number;
  daily_entry: number;
  daily_exit: number;
  sub_districts: string;
  center_lng?: number;
  center_lat?: number;
}

export interface TravelCorridor {
  id: string;
  proCode: string;
  city: string;
  fromName: string;
  toName: string;
  fromCoords: [number, number];
  toCoords: [number, number];
  commuters: number;
  peakHour: string;
}

export interface TravelRouteStats {
  id: string;
  proCode: string;
  city: string;
  fromName: string;
  toName: string;
  commuters: number;
  filteredCommuters: number;
  peakHour: string;
  distanceKm: number;
  durationMin: number;
  coordinates: [number, number][];
}