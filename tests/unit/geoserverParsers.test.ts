import { describe, expect, it } from 'vitest';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeoServerDistrictProps } from '../../app/types/geo';
import {
  normalizeDistrictsCollection,
  parseDistrictsWfsCsv,
  parseHotspotFeatureInfo,
  type HotspotProps,
} from '../../app/utils/geoserverParsers';
import { DEFAULT_DEMOGRAPHIC_FILTER } from '../../app/utils/population';

describe('geoserverParsers', () => {
  it('parses, deduplicates, sorts, and filters hotspot GetFeatureInfo results', () => {
    const fc: FeatureCollection<Geometry, HotspotProps> = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [99.01, 18.58] },
          properties: {
            hotspot_id: 'hs-low',
            province: 'LAMPHUN',
            lat: 18.58,
            lng: 99.01,
            density: 200,
            gender_male: 100,
            gender_female: 100,
          },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [99.02, 18.59] },
          properties: {
            hotspot_id: 'hs-high',
            province: 'LAMPHUN',
            lat: 18.59,
            lng: 99.02,
            density: 1000,
            gender_male: 600,
            gender_female: 400,
          },
        },
        // Duplicate hotspot_id should be ignored
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [99.02, 18.59] },
          properties: {
            hotspot_id: 'hs-high',
            province: 'LAMPHUN',
            lat: 18.59,
            lng: 99.02,
            density: 1000,
            gender_male: 600,
            gender_female: 400,
          },
        },
      ],
    };

    const maleOnlyFilter = { ...DEFAULT_DEMOGRAPHIC_FILTER, female: false };
    const parsed = parseHotspotFeatureInfo(
      fc,
      { lng: 99.0, lat: 18.5 },
      maleOnlyFilter,
    );

    expect(parsed).not.toBeNull();
    expect(parsed?.key).toBe('hs-high');
    expect(parsed?.hotspotData.density).toBe(600);
    expect(parsed?.hotspotData.raw_density).toBe(1000);
    expect(parsed?.overlappingHotspots).toHaveLength(2);
    expect(parsed?.overlappingHotspots[1].density).toBe(100);

    const preferred = parseHotspotFeatureInfo(
      fc,
      { lng: 99.0, lat: 18.5 },
      DEFAULT_DEMOGRAPHIC_FILTER,
      'hs-low',
    );
    expect(preferred?.key).toBe('hs-low');
    expect(preferred?.hotspotData.density).toBe(200);
  });

  it('returns null when hotspot FeatureCollection is empty', () => {
    const empty: FeatureCollection<Geometry, HotspotProps> = {
      type: 'FeatureCollection',
      features: [],
    };
    expect(
      parseHotspotFeatureInfo(
        empty,
        { lng: 99.0, lat: 18.5 },
        DEFAULT_DEMOGRAPHIC_FILTER,
      ),
    ).toBeNull();
  });

  it('normalizes missing polygon centroids while preserving explicit centers', () => {
    const fc = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [98.0, 18.0],
                [99.0, 18.0],
                [99.0, 19.0],
                [98.0, 19.0],
              ],
            ],
          },
          properties: { tam_code: '500101' } as GeoServerDistrictProps,
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [99.1, 18.6] },
          properties: {
            tam_code: '500102',
            center_lng: 99.123,
            center_lat: 18.654,
          } as GeoServerDistrictProps,
        },
      ],
    } as FeatureCollection<Geometry, GeoServerDistrictProps>;

    const normalized = normalizeDistrictsCollection(fc);
    expect(normalized.features[0].properties.center_lng).toBeCloseTo(98.5, 5);
    expect(normalized.features[0].properties.center_lat).toBeCloseTo(18.5, 5);
    expect(normalized.features[1].properties.center_lng).toBe(99.123);
    expect(normalized.features[1].properties.center_lat).toBe(18.654);
  });

  it('handles empty or malformed CSV input gracefully', () => {
    expect(parseDistrictsWfsCsv('').features).toHaveLength(0);
    expect(parseDistrictsWfsCsv('FID,tam_code\n').features).toHaveLength(0);
    // Row with wrong column count is skipped
    const malformed = 'FID,tam_code,tam_th\n1,500101\n';
    expect(parseDistrictsWfsCsv(malformed).features).toHaveLength(0);
  });
});
