import { describe, expect, it } from 'vitest';
import type { GeoServerDistrictProps } from '../../app/types/geo';
import {
  allocateCountsByPercent,
  computeEntryExitByGender,
  computeFilteredCountFromBreakdown,
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
  getFilterRatio,
} from '../../app/utils/population';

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
  center_lng: 98.985,
  center_lat: 18.79,
};

describe('population utilities', () => {
  it('returns exact population when all genders, 6 ages, and 4 affordability tiers are selected', () => {
    expect(
      computeFilteredPopulation(SAMPLE_SUBDISTRICT, DEFAULT_DEMOGRAPHIC_FILTER),
    ).toBe(10000);
  });

  it('returns exact male_count / female_count when all ages & affordability are selected', () => {
    expect(
      computeFilteredPopulation(SAMPLE_SUBDISTRICT, {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        female: false,
      }),
    ).toBe(4800);

    expect(
      computeFilteredPopulation(SAMPLE_SUBDISTRICT, {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        male: false,
      }),
    ).toBe(5200);
  });

  it('scales population proportionally when 6 age groups or 4 affordability tiers are filtered', () => {
    const elderlyOnly = computeFilteredPopulation(SAMPLE_SUBDISTRICT, {
      ...DEFAULT_DEMOGRAPHIC_FILTER,
      ageLessthan18: false,
      age18To25: false,
      age26To35: false,
      age36To45: false,
      age46To60: false,
      ageMorethan60: true,
    });
    expect(elderlyOnly).toBe(1000);

    const highAffMaleOnly = computeFilteredPopulation(SAMPLE_SUBDISTRICT, {
      ...DEFAULT_DEMOGRAPHIC_FILTER,
      female: false,
      affMedium: false,
      affLow: false,
    });
    // male (0.48) * allAges (1.0) * (veryhigh 0.1 + high 0.2 = 0.3) * 10000 = 1440
    expect(highAffMaleOnly).toBe(1440);
  });

  it('returns 0 when any demographic dimension has zero checkboxes selected', () => {
    expect(
      computeFilteredPopulation(SAMPLE_SUBDISTRICT, {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        male: false,
        female: false,
      }),
    ).toBe(0);
    expect(
      computeFilteredPopulation(SAMPLE_SUBDISTRICT, {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        ageLessthan18: false,
        age18To25: false,
        age26To35: false,
        age36To45: false,
        age46To60: false,
        ageMorethan60: false,
      }),
    ).toBe(0);
    expect(
      computeFilteredPopulation(SAMPLE_SUBDISTRICT, {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        affVeryHigh: false,
        affHigh: false,
        affMedium: false,
        affLow: false,
      }),
    ).toBe(0);
  });

  it('clamps filter ratios between 0 and 1', () => {
    const ratios = getFilterRatio(
      {
        ...SAMPLE_SUBDISTRICT,
        male_percent: 60,
        female_percent: 60,
        age_lessthan_18_percent: -10,
        age_18to25_percent: 0,
        age_26to35_percent: 0,
        age_36to45_percent: 0,
        age_46to60_percent: 0,
        age_morethan_60_percent: 0,
      },
      DEFAULT_DEMOGRAPHIC_FILTER,
    );
    expect(ratios.genderRatio).toBe(1);
    expect(ratios.ageRatio).toBe(0);
    expect(ratios.affordabilityRatio).toBe(1);
  });

  it('computes filtered counts from raw breakdown counts (routes & grid)', () => {
    const val = computeFilteredCountFromBreakdown(
      200,
      {
        gender_male: 100,
        gender_female: 100,
        age_lessthan_18: 20,
        age_18to25: 30,
        age_26to35: 50,
        age_36to45: 40,
        age_46to60: 40,
        age_morethan_60: 20,
        affordability_veryhigh: 20,
        affordability_high: 40,
        affordability_medium: 100,
        affordability_low: 40,
      },
      {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        female: false,
        affLow: false,
      },
    );
    // 200 * 0.5 * 1.0 * 0.8 = 80
    expect(val).toBe(80);
  });

  it('preserves exact total in allocateCountsByPercent', () => {
    const parts = allocateCountsByPercent(1001, [33.33, 33.33, 33.34]);
    expect(parts.reduce((sum, n) => sum + n, 0)).toBe(1001);
  });

  it('computes entry/exit totals, netFlow, and trafficVolume consistently', () => {
    const full = computeEntryExitByGender(
      SAMPLE_SUBDISTRICT,
      DEFAULT_DEMOGRAPHIC_FILTER,
    );
    expect(full.entryTotal).toBe(4200);
    expect(full.exitTotal).toBe(3500);
    expect(full.netFlow).toBe(700);
    expect(full.trafficVolume).toBe(7700);
    expect(full.entryMale + full.entryFemale).toBe(full.entryTotal);
    expect(full.exitMale + full.exitFemale).toBe(full.exitTotal);

    const maleOnly = computeEntryExitByGender(SAMPLE_SUBDISTRICT, {
      ...DEFAULT_DEMOGRAPHIC_FILTER,
      female: false,
    });
    expect(maleOnly.entryFemale).toBe(0);
    expect(maleOnly.exitFemale).toBe(0);
    expect(maleOnly.entryTotal).toBe(maleOnly.entryMale);
  });
});
