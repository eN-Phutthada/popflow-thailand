import { describe, expect, it } from 'vitest';
import type { GeoServerDistrictProps } from '../../app/types/geo';
import {
  allocateCountsByPercent,
  computeEntryExitByGender,
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
  getFilterRatio,
} from '../../app/utils/population';

const SAMPLE_DISTRICT: GeoServerDistrictProps = {
  fid: 1,
  csv_id: '1018',
  has_data: true,
  sub_districts: 'สมเด็จเจ้าพระยา, คลองสาน',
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

describe('population utilities', () => {
  it('returns exact population when all genders and ages are selected', () => {
    expect(
      computeFilteredPopulation(SAMPLE_DISTRICT, DEFAULT_DEMOGRAPHIC_FILTER),
    ).toBe(58112);
  });

  it('returns exact male_count / female_count when all ages are selected', () => {
    expect(
      computeFilteredPopulation(SAMPLE_DISTRICT, {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        female: false,
      }),
    ).toBe(27894);

    expect(
      computeFilteredPopulation(SAMPLE_DISTRICT, {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        male: false,
      }),
    ).toBe(30218);
  });

  it('scales population proportionally when age groups are filtered', () => {
    const result = computeFilteredPopulation(SAMPLE_DISTRICT, {
      ...DEFAULT_DEMOGRAPHIC_FILTER,
      age0To14: false,
      age15To24: false,
      age25To59: false,
      age60Plus: true,
    });
    expect(result).toBe(Math.round(58112 * 1 * 0.2));
  });

  it('returns 0 when no gender or no age group is selected', () => {
    expect(
      computeFilteredPopulation(SAMPLE_DISTRICT, {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        male: false,
        female: false,
      }),
    ).toBe(0);
    expect(
      computeFilteredPopulation(SAMPLE_DISTRICT, {
        ...DEFAULT_DEMOGRAPHIC_FILTER,
        age0To14: false,
        age15To24: false,
        age25To59: false,
        age60Plus: false,
      }),
    ).toBe(0);
  });

  it('clamps filter ratios between 0 and 1', () => {
    const ratios = getFilterRatio(
      {
        ...SAMPLE_DISTRICT,
        male_percent: 60,
        female_percent: 60,
        age_0_14_percent: -10,
        age_15_24_percent: 0,
        age_25_59_percent: 0,
        age_60_plus_percent: 0,
      },
      DEFAULT_DEMOGRAPHIC_FILTER,
    );
    expect(ratios.genderRatio).toBe(1);
    expect(ratios.ageRatio).toBe(0);
  });

  it('preserves exact total in allocateCountsByPercent', () => {
    const parts = allocateCountsByPercent(1001, [33.33, 33.33, 33.34]);
    expect(parts.reduce((sum, n) => sum + n, 0)).toBe(1001);
  });

  it('computes entry/exit totals, netFlow, and trafficVolume consistently', () => {
    const full = computeEntryExitByGender(
      SAMPLE_DISTRICT,
      DEFAULT_DEMOGRAPHIC_FILTER,
    );
    expect(full.entryTotal).toBe(42000);
    expect(full.exitTotal).toBe(35000);
    expect(full.netFlow).toBe(7000);
    expect(full.trafficVolume).toBe(77000);
    expect(full.entryMale + full.entryFemale).toBe(full.entryTotal);
    expect(full.exitMale + full.exitFemale).toBe(full.exitTotal);

    const maleOnly = computeEntryExitByGender(SAMPLE_DISTRICT, {
      ...DEFAULT_DEMOGRAPHIC_FILTER,
      female: false,
    });
    expect(maleOnly.entryFemale).toBe(0);
    expect(maleOnly.exitFemale).toBe(0);
    expect(maleOnly.entryTotal).toBe(maleOnly.entryMale);
  });
});
