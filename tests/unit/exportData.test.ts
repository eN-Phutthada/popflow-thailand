import { describe, expect, it } from 'vitest';
import type { GeoServerDistrictProps, TravelRouteStats } from '../../app/types/geo';
import { buildDistrictsCsv, buildRoutesCsv } from '../../app/utils/exportData';
import { DEFAULT_DEMOGRAPHIC_FILTER } from '../../app/utils/population';

const SAMPLE_DISTRICT: GeoServerDistrictProps = {
  fid: 1,
  csv_id: '1018',
  has_data: true,
  sub_districts: 'คลองสาน',
  amp_code: '1018',
  amp_th: 'คลองสาน',
  amp_en: 'Khlong San',
  pro_code: '10',
  pro_th: 'กรุงเทพมหานคร',
  pro_en: 'Bangkok',
  population: 58112,
  male_percent: 48,
  female_percent: 52,
  male_count: 27894,
  female_count: 30218,
  age_0_14_percent: 12,
  age_15_24_percent: 13,
  age_25_59_percent: 55,
  age_60_plus_percent: 20,
  age_0_14_count: 6973,
  age_15_24_count: 7555,
  age_25_59_count: 31962,
  age_60_plus_count: 11622,
  daily_entry: 42000,
  daily_exit: 35000,
  area_sqkm: 6.05,
};

const SAMPLE_ROUTE: TravelRouteStats = {
  id: 'r-1',
  proCode: '10',
  city: 'กรุงเทพมหานคร',
  fromName: 'ลาดพร้าว, บางกะปิ',
  toName: 'วัฒนา',
  commuters: 80000,
  filteredCommuters: 40000,
  peakHour: '07:00 - 09:00',
  distanceKm: 12.5,
  durationMin: 24,
  coordinates: [
    [100.5, 13.7],
    [100.6, 13.8],
  ],
};

describe('exportData utilities', () => {
  it('builds UTF-8 BOM CSV for districts with proper columns', () => {
    const csv = buildDistrictsCsv([SAMPLE_DISTRICT], DEFAULT_DEMOGRAPHIC_FILTER);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('district_code,district_th,district_en');
    expect(lines[0]).toContain('filtered_population,total_population');
    expect(lines[1]).toContain('1018,คลองสาน,Khlong San,กรุงเทพมหานคร');
  });

  it('escapes commas in route CSV cells', () => {
    const csv = buildRoutesCsv([SAMPLE_ROUTE]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('route_id,origin,destination');
    expect(lines[1]).toContain('"ลาดพร้าว, บางกะปิ"');
    expect(lines[1]).toContain('40000,80000');
  });
});
