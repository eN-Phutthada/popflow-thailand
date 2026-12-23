import { describe, expect, it } from 'vitest';
import type { GeoServerDistrictProps } from '../../app/types/geo';
import { buildDistrictMonthlyWfsUrl } from '../../app/utils/geoserver';
import { normalizeMonthlyTrendSeries } from '../../app/hooks/useMonthlyTrend';
import { DEFAULT_DEMOGRAPHIC_FILTER } from '../../app/utils/population';

function makeDistrictRow(
  month: string,
  population: number,
  maleCount: number,
  femaleCount: number,
): GeoServerDistrictProps {
  return {
    fid: 1,
    tam_code: '500109',
    amp_code: '5001',
    pro_code: '50',
    tam_th: 'สุเทพ',
    amp_th: 'เมืองเชียงใหม่',
    pro_th: 'เชียงใหม่',
    tam_en: 'SUTHEP',
    amp_en: 'MUEANG CHIANG MAI',
    pro_en: 'CHIANG MAI',
    area_sqkm: 10,
    has_data: true,
    migration: 'present',
    month,
    population,
    daily_entry: 1000,
    daily_exit: 500,
    male_count: maleCount,
    female_count: femaleCount,
    male_percent: 50,
    female_percent: 50,
    age_lessthan_18: 0,
    age_18to25: population,
    age_26to35: 0,
    age_36to45: 0,
    age_46to60: 0,
    age_morethan_60: 0,
    age_lessthan_18_percent: 0,
    age_18to25_percent: 100,
    age_26to35_percent: 0,
    age_36to45_percent: 0,
    age_46to60_percent: 0,
    age_morethan_60_percent: 0,
    affordability_veryhigh: 0,
    affordability_high: 0,
    affordability_medium: population,
    affordability_low: 0,
    affordability_veryhigh_percent: 0,
    affordability_high_percent: 0,
    affordability_medium_percent: 100,
    affordability_low_percent: 0,
    center_lng: 98.95,
    center_lat: 18.79,
  };
}

describe('monthlyTrend utilities', () => {
  it('builds 12-month WFS URL for mobility_migration_monthly', () => {
    const url = buildDistrictMonthlyWfsUrl('500109', 'present');
    expect(url).toContain('typeName=geonext%3Amobility_migration_monthly');
    expect(url).toContain('viewparams=tam_code%3A500109%3Bmigration%3Apresent');
  });

  it('orders all 12 months and identifies peakMonth under DemographicFilter', () => {
    const rowsByMonth = new Map<string, GeoServerDistrictProps>([
      ['Nov-24', makeDistrictRow('Nov-24', 20000, 12000, 8000)],
      ['Oct-25', makeDistrictRow('Oct-25', 24000, 10000, 14000)],
    ]);

    const series = normalizeMonthlyTrendSeries(rowsByMonth, {
      ...DEFAULT_DEMOGRAPHIC_FILTER,
      male: false,
    });
    expect(series.bars).toHaveLength(12);
    expect(series.bars[0].month).toBe('Nov-24');
    expect(series.bars[0].count).toBe(8000);
    expect(series.bars[11].month).toBe('Oct-25');
    expect(series.bars[11].count).toBe(14000);
    expect(series.peakMonth).toBe('Oct-25');
    expect(series.peakValue).toBe(14000);
  });
});
