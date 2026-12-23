import { describe, expect, it } from 'vitest';
import {
  buildHotspotHourlyWfsUrl,
  buildRouteHourlyWfsUrl,
} from '../../app/utils/geoserver';
import { normalizeHourlyTrendSeries } from '../../app/hooks/useHourlyTrend';
import { DEFAULT_DEMOGRAPHIC_FILTER } from '../../app/utils/population';

describe('hourlyTrend utilities', () => {
  it('builds hotspot and route 24h WFS URLs', () => {
    const gridUrl = buildHotspotHourlyWfsUrl('51', '105997106072', '202510', true);
    expect(gridUrl).toContain('typeName=geonext%3Amobility_grid_hourly');
    expect(gridUrl).toContain(
      'viewparams=province%3ALAMPHUN%3Bmonth%3A202510%3Bgrid_id%3A105997106072%3Bmerge%3A1',
    );

    const routeUrl = buildRouteHourlyWfsUrl(
      '50',
      'SRI PHUM->SUTHEP',
      '2025-09-01',
    );
    expect(routeUrl).toContain('typeName=geonext%3Amobility_od_hourly');
    expect(routeUrl).toContain(
      'viewparams=province%3ACHIANG+MAI%3Btrip_date%3A2025-09-01%3Broute_id%3ASRI+PHUM-%3ESUTHEP',
    );
  });

  it('fills missing hours 0..23 and computes peakHour with demographic filter', () => {
    const series = normalizeHourlyTrendSeries(
      [
        {
          hour: 8,
          rawCount: 1000,
          gender_male: 600,
          gender_female: 400,
          age_lessthan_18: 0,
          age_18to25: 1000,
          age_26to35: 0,
          age_36to45: 0,
          age_46to60: 0,
          age_morethan_60: 0,
          affordability_veryhigh: 0,
          affordability_high: 0,
          affordability_medium: 1000,
          affordability_low: 0,
        },
        {
          hour: 17,
          rawCount: 1200,
          gender_male: 200,
          gender_female: 1000,
          age_lessthan_18: 0,
          age_18to25: 1200,
          age_26to35: 0,
          age_36to45: 0,
          age_46to60: 0,
          age_morethan_60: 0,
          affordability_veryhigh: 0,
          affordability_high: 0,
          affordability_medium: 1200,
          affordability_low: 0,
        },
      ],
      { ...DEFAULT_DEMOGRAPHIC_FILTER, female: false },
    );

    expect(series.bars).toHaveLength(24);
    expect(series.bars[0].count).toBe(0);
    expect(series.bars[0].suppressed).toBe(false);
    expect(series.bars[8].count).toBe(600);
    expect(series.bars[17].count).toBe(200);
    expect(series.peakHour).toBe(8);
    expect(series.peakValue).toBe(600);
  });
});
