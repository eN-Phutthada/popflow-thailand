import { describe, expect, it } from 'vitest';
import type { GeoServerDistrictProps, TravelRouteStats } from '../../app/types/geo';
import { buildDistrictsCsv, buildRoutesCsv } from '../../app/utils/exportData';
import { DEFAULT_DEMOGRAPHIC_FILTER } from '../../app/utils/population';

const SAMPLE_SUBDISTRICT: GeoServerDistrictProps = {
  fid: 500101,
  tam_code: '500101',
  amp_code: '5001',
  pro_code: '50',
  tam_th: 'ศรีภูมิ',
  amp_th: 'เมืองเชียงใหม่',
  pro_th: 'เชียงใหม่',
  tam_en: 'SI PHUM',
  amp_en: 'MUEANG CHIANG MAI',
  pro_en: 'CHIANG MAI',
  area_sqkm: 2.5,
  has_data: true,
  migration: 'migrate-in',
  month: 'Oct-25',
  population: 10000,
  daily_entry: 4200,
  daily_exit: 3500,
  male_count: 4800,
  female_count: 5200,
  male_percent: 48,
  female_percent: 52,
  age_lessthan_18: 1000,
  age_18to25: 1500,
  age_26to35: 2500,
  age_36to45: 2000,
  age_46to60: 2000,
  age_morethan_60: 1000,
  age_lessthan_18_percent: 10,
  age_18to25_percent: 15,
  age_26to35_percent: 25,
  age_36to45_percent: 20,
  age_46to60_percent: 20,
  age_morethan_60_percent: 10,
  affordability_veryhigh: 1000,
  affordability_high: 2000,
  affordability_medium: 5000,
  affordability_low: 2000,
  affordability_veryhigh_percent: 10,
  affordability_high_percent: 20,
  affordability_medium_percent: 50,
  affordability_low_percent: 20,
};

const SAMPLE_ROUTE: TravelRouteStats = {
  id: 'r-1',
  proCode: '50',
  city: 'CHIANG MAI',
  fromName: 'ช้างเผือก, ศรีภูมิ',
  toName: 'สุเทพ',
  commuters: 12000,
  filteredCommuters: 6000,
  peakHour: '08:00–09:00 น.',
  hour: 8,
  distanceKm: 6.5,
  durationMin: 14,
  coordinates: [
    [98.98, 18.79],
    [98.96, 18.78],
  ],
};

describe('exportData utilities', () => {
  it('builds UTF-8 BOM CSV for subdistricts with proper mobility_db columns', () => {
    const csv = buildDistrictsCsv(
      [SAMPLE_SUBDISTRICT],
      DEFAULT_DEMOGRAPHIC_FILTER,
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('tam_code,subdistrict_th,district_th,province_th');
    expect(lines[0]).toContain('affordability_veryhigh_percent');
    expect(lines[1]).toContain('500101,ศรีภูมิ,เมืองเชียงใหม่,เชียงใหม่');
  });

  it('escapes commas in route CSV cells', () => {
    const csv = buildRoutesCsv([SAMPLE_ROUTE]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('route_id,origin,destination');
    expect(lines[1]).toContain('"ช้างเผือก, ศรีภูมิ"');
    expect(lines[1]).toContain('6000,12000');
  });
});
