import { describe, expect, it } from 'vitest';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeoServerDistrictProps } from '../../app/types/geo';
import {
  buildDistrictsWfsUrl,
  buildDistrictsWmsUrl,
  buildHotspotsWmsUrl,
  buildTravelCorridorsWfsUrl,
  classifyPeakHour,
  computeCollectionBbox,
  FIXED_ENTRY_EXIT_STOPS,
  FIXED_HOTSPOT_STOPS,
  FIXED_POPULATION_STOPS,
  FIXED_TRAVEL_STOPS,
  parseDistrictsWfsCsv,
} from '../../app/utils/geoserver';
import {
  buildGeoServerViewParams,
  DEFAULT_DATA_TIME_FILTER,
} from '../../app/utils/dataSources';
import { DEFAULT_DEMOGRAPHIC_FILTER } from '../../app/utils/population';

describe('geoserver utilities', () => {
  it('classifies peak hours into morning, midday, and evening buckets', () => {
    expect(classifyPeakHour('07:00 - 09:00', 'r-1')).toBe('morning');
    expect(classifyPeakHour('12:00 - 15:00', 'r-2')).toBe('midday');
    expect(classifyPeakHour('17:30 - 19:30', 'r-3')).toBe('evening');
    expect(classifyPeakHour('08:00 - 10:00', 'tour-01')).toBe('midday');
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

  it('builds hotspot WMS URLs with province and minDensity CQL filters', () => {
    const urlAll = buildHotspotsWmsUrl('ALL', 1, 0);
    expect(urlAll).toContain('layers=geonext%3Apopulation_hotspots');
    expect(urlAll).not.toContain('cql_filter=');
    expect(urlAll).toContain('bbox={bbox-epsg-3857}');

    const urlFiltered = buildHotspotsWmsUrl('10', 0.5, 5000);
    expect(urlFiltered).toContain('cql_filter=pro_code%3D%2710%27+AND+density%3E%3D10000');
    expect(urlFiltered).toContain('env=scale%3A0.50');
  });

  it('builds districts WMS URLs with correct styles per tab/mode', () => {
    const densityUrl = buildDistrictsWmsUrl(
      '10',
      'density',
      'polygon',
      DEFAULT_DEMOGRAPHIC_FILTER,
    );
    expect(densityUrl).toContain('styles=geonext%3Adistricts_density_style');
    expect(densityUrl).toContain('cql_filter=pro_code%3D%2710%27');
    expect(densityUrl).toContain('env=m%3A1%3Bf%3A1');

    const circlesUrl = buildDistrictsWmsUrl(
      'ALL',
      'density',
      'circles',
      DEFAULT_DEMOGRAPHIC_FILTER,
    );
    expect(circlesUrl).toContain('styles=geonext%3Adistricts_outline_style');
    expect(circlesUrl).toContain('cql_filter=has_data%3Dtrue');

    const entryExitUrl = buildDistrictsWmsUrl(
      '50',
      'entry-exit',
      'polygon',
      DEFAULT_DEMOGRAPHIC_FILTER,
    );
    expect(entryExitUrl).toContain('styles=geonext%3Adistricts_entry_exit_style');
  });

  it('builds districts WFS URLs for single province (JSON) and ALL (CSV)', () => {
    const singleUrl = buildDistrictsWfsUrl('10');
    expect(singleUrl).toContain('outputFormat=application/json');
    expect(singleUrl).toContain(
      `cql_filter=${encodeURIComponent("pro_code='10'")}`,
    );

    const allUrl = buildDistrictsWfsUrl('ALL');
    expect(allUrl).toContain('outputFormat=csv');
    expect(allUrl).toContain('cql_filter=has_data%3Dtrue');
  });

  it('parses GeoServer WFS CSV rows with quoted fields and numeric coercion', () => {
    const csv = [
      'FID,csv_id,amp_code,amp_th,amp_en,pro_code,pro_th,area_sqkm,has_data,population,male_percent,female_percent,male_count,female_count,age_0_14_percent,age_15_24_percent,age_25_59_percent,age_60_plus_percent,age_0_14_count,age_15_24_count,age_25_59_count,age_60_plus_count,daily_entry,daily_exit,sub_districts,center_lng,center_lat',
      'districts_population_web.fid-1,TH-1018,1018,คลองสาน,Khlong San,10,กรุงเทพมหานคร,6.05,true,58112,48,52,27894,30218,12,13,55,20,6973,7555,31962,11622,42000,35000,"สมเด็จเจ้าพระยา, คลองสาน",100.504,13.73',
    ].join('\r\n');

    const fc = parseDistrictsWfsCsv(csv);
    expect(fc.features).toHaveLength(1);
    const props = fc.features[0].properties;
    expect(props.amp_code).toBe('1018');
    expect(props.has_data).toBe(true);
    expect(props.population).toBe(58112);
    expect(props.sub_districts).toBe('สมเด็จเจ้าพระยา, คลองสาน');
    expect(props.center_lng).toBe(100.504);
    expect(props.center_lat).toBe(13.73);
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
                [100.4, 13.6],
                [100.8, 13.6],
                [100.8, 13.9],
                [100.4, 13.9],
                [100.4, 13.6],
              ],
            ],
          },
        },
      ],
    } as FeatureCollection<Geometry, GeoServerDistrictProps>;

    const bbox = computeCollectionBbox(fc);
    expect(bbox).not.toBeNull();
    if (bbox) {
      expect(bbox[0][0]).toBeLessThan(100.4);
      expect(bbox[0][1]).toBeLessThan(13.6);
      expect(bbox[1][0]).toBeGreaterThan(100.8);
      expect(bbox[1][1]).toBeGreaterThan(13.9);
    }
  });

  it('builds and sanitizes GeoServer AIS viewparams cleanly', () => {
    expect(buildGeoServerViewParams(DEFAULT_DATA_TIME_FILTER)).toBeNull();
    expect(buildGeoServerViewParams(DEFAULT_DATA_TIME_FILTER, true)).toBe(
      'day_type:all;time_slot:all',
    );
    expect(
      buildGeoServerViewParams({ dayType: 'weekday', timeSlot: '08' }),
    ).toBe('day_type:weekday;time_slot:08');

    // Rejects invalid/injection strings and falls back safely
    expect(
      buildGeoServerViewParams({
        dayType: 'weekday; DROP TABLE' as unknown as 'weekday',
        timeSlot: '99; --',
      }),
    ).toBeNull();

    const wmsWithVp = buildDistrictsWmsUrl(
      '10',
      'density',
      'polygon',
      DEFAULT_DEMOGRAPHIC_FILTER,
      { dayType: 'weekend', timeSlot: 'evening' },
    );
    expect(wmsWithVp).toContain('viewparams=day_type%3Aweekend%3Btime_slot%3Aevening');

    const wfsWithVp = buildTravelCorridorsWfsUrl('10', {
      dayType: 'weekday',
      timeSlot: '08',
    });
    expect(wfsWithVp).toContain('viewparams=day_type%3Aweekday%3Btime_slot%3A08');
  });
});
