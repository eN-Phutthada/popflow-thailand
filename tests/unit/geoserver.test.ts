import { describe, expect, it } from 'vitest';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeoServerDistrictProps } from '../../app/types/geo';
import { CACHE_LIMITS } from '../../app/config/map.config';
import {
  buildDistrictsWfsUrl,
  buildDistrictsWmsUrl,
  buildHotspotsWmsUrl,
  buildTravelCorridorsWfsUrl,
  computeCollectionBbox,
  FIXED_ENTRY_EXIT_STOPS,
  FIXED_HOTSPOT_STOPS,
  FIXED_POPULATION_STOPS,
  FIXED_TRAVEL_STOPS,
  formatHourRange,
  parseDistrictsWfsCsv,
  resolveEffectiveMigrationParam,
  setBoundedCache,
} from '../../app/utils/geoserver';
import {
  DEFAULT_MOBILITY_SLICE,
  formatMobilityMonthTh,
  formatMobilityProvinceTh,
  proCodeToMobilityProvince,
} from '../../app/utils/dataSources';
import { DEFAULT_DEMOGRAPHIC_FILTER } from '../../app/utils/population';

describe('geoserver utilities', () => {
  it('formats hourly range labels cleanly', () => {
    expect(formatHourRange(8)).toBe('08:00–09:00 น.');
    expect(formatHourRange(23)).toBe('23:00–00:00 น.');
    expect(formatHourRange(0)).toBe('00:00–01:00 น.');
  });

  it('maps scoped province codes to mobility_db province names', () => {
    expect(proCodeToMobilityProvince('50')).toBe('CHIANG MAI');
    expect(proCodeToMobilityProvince('51')).toBe('LAMPHUN');
    expect(proCodeToMobilityProvince('45')).toBe('ROI ET');
    expect(proCodeToMobilityProvince('ALL')).toBe('ALL');
  });

  it('formats mobility months and province names in Thai', () => {
    expect(formatMobilityMonthTh('Nov-24')).toBe('พ.ย. 67');
    expect(formatMobilityMonthTh('Oct-25')).toBe('ต.ค. 68');
    expect(formatMobilityMonthTh('202510')).toBe('ต.ค. 68');
    expect(formatMobilityProvinceTh('CHIANG MAI')).toBe('เชียงใหม่');
    expect(formatMobilityProvinceTh('LAMPHUN')).toBe('ลำพูน');
    expect(formatMobilityProvinceTh('ROI ET')).toBe('ร้อยเอ็ด');
  });

  it('keeps legend stops strictly ascending', () => {
    for (const stops of [
      FIXED_POPULATION_STOPS,
      FIXED_HOTSPOT_STOPS,
      FIXED_ENTRY_EXIT_STOPS,
      FIXED_TRAVEL_STOPS,
    ]) {
      for (let i = 1; i < stops.length; i++) {
        expect(stops[i]).toBeGreaterThan(stops[i - 1]);
      }
    }
  });

  it('builds mobility density grid WMS URLs with viewparams, env scale, and minDensity CQL filter', () => {
    const urlAll = buildHotspotsWmsUrl('51', 1, 0, DEFAULT_MOBILITY_SLICE);
    expect(urlAll).toContain('layers=geonext%3Amobility_density_grid');
    expect(urlAll).toContain(
      'viewparams=province%3ALAMPHUN%3Bmonth%3A202510%3Bhour%3A8',
    );
    expect(urlAll).toContain('bbox={bbox-epsg-3857}');

    const urlFiltered = buildHotspotsWmsUrl('51', 0.5, 5000, {
      ...DEFAULT_MOBILITY_SLICE,
      hour: 18,
    });
    expect(urlFiltered).toContain(
      'viewparams=province%3ALAMPHUN%3Bmonth%3A202510%3Bhour%3A18',
    );
    expect(urlFiltered).toContain('cql_filter=density%3E%3D10000');
    expect(urlFiltered).toContain('env=scale%3A0.50');
  });

  it('resolves effective migration param per tab and entryExitMode', () => {
    expect(
      resolveEffectiveMigrationParam('density', DEFAULT_MOBILITY_SLICE),
    ).toBe('present');
    expect(
      resolveEffectiveMigrationParam('entry-exit', {
        ...DEFAULT_MOBILITY_SLICE,
        entryExitMode: 'net',
      }),
    ).toBe('present');
    expect(
      resolveEffectiveMigrationParam('entry-exit', {
        ...DEFAULT_MOBILITY_SLICE,
        entryExitMode: 'migrate-out',
      }),
    ).toBe('migrate-out');
  });

  it('builds mobility_migration WMS URLs with styles, 6 ages + 4 affordability env vars, and viewparams', () => {
    const densityUrl = buildDistrictsWmsUrl(
      '50',
      'density',
      'polygon',
      DEFAULT_DEMOGRAPHIC_FILTER,
      DEFAULT_MOBILITY_SLICE,
    );
    expect(densityUrl).toContain('layers=geonext%3Amobility_migration');
    expect(densityUrl).toContain('styles=geonext%3Adistricts_density_style');
    expect(densityUrl).toContain(
      'viewparams=province%3ACHIANG+MAI%3Bmonth%3AOct-25%3Bmigration%3Apresent',
    );
    expect(densityUrl).toContain('env=m%3A1%3Bf%3A1%3Ba1%3A1');
    expect(densityUrl).toContain('af4%3A1');

    const circlesUrl = buildDistrictsWmsUrl(
      'ALL',
      'density',
      'circles',
      DEFAULT_DEMOGRAPHIC_FILTER,
      DEFAULT_MOBILITY_SLICE,
    );
    expect(circlesUrl).toContain('styles=geonext%3Adistricts_outline_style');
    expect(circlesUrl).toContain('province%3AALL');
    expect(circlesUrl).toContain('cql_filter=has_grid_data%3Dtrue');

    const travelUrl = buildDistrictsWmsUrl(
      '51',
      'travel',
      'polygon',
      DEFAULT_DEMOGRAPHIC_FILTER,
      DEFAULT_MOBILITY_SLICE,
    );
    expect(travelUrl).toContain('styles=geonext%3Adistricts_outline_style');
    expect(travelUrl).toContain('cql_filter=has_od_data%3Dtrue');

    const entryExitNetUrl = buildDistrictsWmsUrl(
      '45',
      'entry-exit',
      'polygon',
      DEFAULT_DEMOGRAPHIC_FILTER,
      DEFAULT_MOBILITY_SLICE,
    );
    expect(entryExitNetUrl).toContain(
      'styles=geonext%3Adistricts_entry_exit_style',
    );
    expect(entryExitNetUrl).toContain('province%3AROI+ET');

    const entryExitOutUrl = buildDistrictsWmsUrl(
      '45',
      'entry-exit',
      'polygon',
      DEFAULT_DEMOGRAPHIC_FILTER,
      { ...DEFAULT_MOBILITY_SLICE, entryExitMode: 'migrate-out' },
    );
    expect(entryExitOutUrl).toContain(
      'styles=geonext%3Adistricts_density_style',
    );
    expect(entryExitOutUrl).toContain('migration%3Amigrate-out');
  });

  it('builds mobility_migration WFS URLs for single province (JSON) and ALL (CSV)', () => {
    const singleUrl = buildDistrictsWfsUrl('50', DEFAULT_MOBILITY_SLICE);
    expect(singleUrl).toContain('typeName=geonext%3Amobility_migration');
    expect(singleUrl).toContain('outputFormat=application%2Fjson');
    expect(singleUrl).toContain(
      'viewparams=province%3ACHIANG+MAI%3Bmonth%3AOct-25%3Bmigration%3Apresent',
    );

    const allUrl = buildDistrictsWfsUrl('ALL', DEFAULT_MOBILITY_SLICE);
    expect(allUrl).toContain('outputFormat=csv');
    expect(allUrl).toContain('province%3AALL');
  });

  it('builds mobility_od_trips WFS URLs with trip_date and hour viewparams', () => {
    const wfsUrl = buildTravelCorridorsWfsUrl('50', {
      ...DEFAULT_MOBILITY_SLICE,
      tripDate: '2025-09-15',
      hour: 17,
    });
    expect(wfsUrl).toContain('typeName=geonext%3Amobility_od_trips');
    expect(wfsUrl).toContain(
      'viewparams=province%3ACHIANG+MAI%3Btrip_date%3A2025-09-15%3Bhour%3A17',
    );
  });

  it('parses GeoServer WFS CSV rows with 6 age and 4 affordability fields', () => {
    const csv = [
      'FID,fid,tam_code,amp_code,pro_code,tam_th,amp_th,pro_th,tam_en,amp_en,pro_en,area_sqkm,has_data,migration,month,population,daily_entry,daily_exit,male_count,female_count,male_percent,female_percent,age_lessthan_18,age_18to25,age_26to35,age_36to45,age_46to60,age_morethan_60,age_lessthan_18_percent,age_18to25_percent,age_26to35_percent,age_36to45_percent,age_46to60_percent,age_morethan_60_percent,affordability_veryhigh,affordability_high,affordability_medium,affordability_low,affordability_veryhigh_percent,affordability_high_percent,affordability_medium_percent,affordability_low_percent,center_lng,center_lat',
      'mobility_migration.fid-1,500101,500101,5001,50,ศรีภูมิ,เมืองเชียงใหม่,เชียงใหม่,SI PHUM,MUEANG CHIANG MAI,CHIANG MAI,2.5,true,migrate-in,Oct-25,10000,4200,3500,4800,5200,48,52,1000,1500,2500,2000,2000,1000,10,15,25,20,20,10,1000,2000,5000,2000,10,20,50,20,98.985,18.79',
    ].join('\r\n');

    const fc = parseDistrictsWfsCsv(csv);
    expect(fc.features).toHaveLength(1);
    const props = fc.features[0].properties;
    expect(props.tam_code).toBe('500101');
    expect(props.tam_th).toBe('ศรีภูมิ');
    expect(props.has_data).toBe(true);
    expect(props.population).toBe(10000);
    expect(props.age_26to35_percent).toBe(25);
    expect(props.affordability_medium_percent).toBe(50);
    expect(props.center_lng).toBe(98.985);
    expect(props.center_lat).toBe(18.79);
  });

  it('computes collection bounding box across polygons', () => {
    const fc = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {} as GeoServerDistrictProps,
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [98.9, 18.7],
                [99.1, 18.7],
                [99.1, 18.9],
                [98.9, 18.9],
                [98.9, 18.7],
              ],
            ],
          },
        },
      ],
    } as FeatureCollection<Geometry, GeoServerDistrictProps>;

    const bbox = computeCollectionBbox(fc);
    expect(bbox).not.toBeNull();
    if (bbox) {
      expect(bbox[0][0]).toBeLessThan(98.9);
      expect(bbox[0][1]).toBeLessThan(18.7);
      expect(bbox[1][0]).toBeGreaterThan(99.1);
      expect(bbox[1][1]).toBeGreaterThan(18.9);
    }

    const mixedFc = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { has_data: true, amp_code: '5001' } as GeoServerDistrictProps,
          geometry: {
            type: 'Polygon',
            coordinates: [[[98.95, 18.75], [99.0, 18.75], [99.0, 18.8], [98.95, 18.8], [98.95, 18.75]]],
          },
        },
        {
          type: 'Feature',
          properties: { has_data: false, amp_code: '5099' } as GeoServerDistrictProps,
          geometry: {
            type: 'Polygon',
            coordinates: [[[98.1, 19.5], [98.2, 19.5], [98.2, 19.6], [98.1, 19.6], [98.1, 19.5]]],
          },
        },
      ],
    } as FeatureCollection<Geometry, GeoServerDistrictProps>;

    const focusedBbox = computeCollectionBbox(mixedFc);
    expect(focusedBbox).not.toBeNull();
    if (focusedBbox) {
      expect(focusedBbox[0][0]).toBeGreaterThan(98.8);
      expect(focusedBbox[1][1]).toBeLessThan(19.0);
    }
  });

  it('bounds province cache size with CACHE_LIMITS.provinces and evicts oldest entries', () => {
    const cache = new Map<string, number>();
    const limit = CACHE_LIMITS.provinces;
    expect(limit).toBeGreaterThan(0);

    for (let i = 0; i < limit + 5; i++) {
      setBoundedCache(cache, `slice-${i}`, i, limit);
    }

    expect(cache.size).toBe(limit);
    expect(cache.has('slice-0')).toBe(false);
    expect(cache.has('slice-4')).toBe(false);
    expect(cache.has('slice-5')).toBe(true);
    expect(cache.has(`slice-${limit + 4}`)).toBe(true);

    // Refreshing an existing key promotes it to most-recently-used
    setBoundedCache(cache, 'slice-5', 500, limit);
    setBoundedCache(cache, 'slice-new', 999, limit);
    expect(cache.size).toBe(limit);
    expect(cache.has('slice-5')).toBe(true);
    expect(cache.get('slice-5')).toBe(500);
    expect(cache.has('slice-6')).toBe(false);
  });
});
