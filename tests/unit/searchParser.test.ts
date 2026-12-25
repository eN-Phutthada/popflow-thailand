import { describe, expect, it } from 'vitest';
import type { GeoServerDistrictProps } from '../../app/types/geo';
import {
  filterSearchableDistricts,
  MAX_SEARCH_LENGTH,
  parseCoordinateInput,
  sanitizeSearchQuery,
} from '../../app/utils/searchParser';

describe('searchParser', () => {
  it('parses valid coordinates within data provinces with comma or space', () => {
    const res1 = parseCoordinateInput('18.5745, 99.0087', 'grid');
    expect(res1).toEqual({
      status: 'valid',
      coord: {
        lat: 18.5745,
        lng: 99.0087,
        formatted: '18.5745, 99.0087',
        matchedProCode: '51',
      },
    });

    const res2 = parseCoordinateInput('18.7883  98.9853', 'all');
    expect(res2).toEqual({
      status: 'valid',
      coord: {
        lat: 18.7883,
        lng: 98.9853,
        formatted: '18.7883, 98.9853',
        matchedProCode: '50',
      },
    });
  });

  it('rejects Thailand coordinates outside supported data areas', () => {
    expect(parseCoordinateInput('13.7563, 100.5018', 'all')).toEqual({
      status: 'no-data-bounds',
      scope: 'all',
      lat: 13.7563,
      lng: 100.5018,
    });
    expect(parseCoordinateInput('18.7883, 98.9853', 'grid')).toEqual({
      status: 'no-data-bounds',
      scope: 'grid',
      lat: 18.7883,
      lng: 98.9853,
    });
  });

  it('flags coordinates outside Thailand bounding box', () => {
    expect(parseCoordinateInput('35.6762, 139.6503')).toEqual({
      status: 'out-of-bounds',
      lat: 35.6762,
      lng: 139.6503,
    });
  });

  it('returns not-coordinate for area names and invalid numbers', () => {
    expect(parseCoordinateInput('เชียงใหม่')).toEqual({
      status: 'not-coordinate',
    });
    expect(parseCoordinateInput('Suthep')).toEqual({
      status: 'not-coordinate',
    });
    expect(parseCoordinateInput('999, 999')).toEqual({
      status: 'not-coordinate',
    });
  });

  it('truncates search input to MAX_SEARCH_LENGTH', () => {
    const long = 'a'.repeat(80);
    expect(sanitizeSearchQuery(long)).toHaveLength(MAX_SEARCH_LENGTH);
  });

  it('filters searchable districts per active map mode (migration, grid, od)', () => {
    const mockDistricts = [
      {
        tam_code: '500101',
        pro_code: '50',
        has_data: true,
        has_grid_data: false,
        has_od_data: true,
      },
      {
        tam_code: '510101',
        pro_code: '51',
        has_data: false,
        has_grid_data: true,
        has_od_data: true,
      },
      {
        tam_code: '510201',
        pro_code: '51',
        has_data: false,
        has_grid_data: false,
        has_od_data: false,
      },
    ] as GeoServerDistrictProps[];

    expect(
      filterSearchableDistricts(mockDistricts, 'migration').map(
        (d) => d.tam_code,
      ),
    ).toEqual(['500101']);

    expect(
      filterSearchableDistricts(mockDistricts, 'od').map((d) => d.tam_code),
    ).toEqual(['500101', '510101']);

    expect(
      filterSearchableDistricts(mockDistricts, 'grid').map((d) => d.tam_code),
    ).toEqual(['510101']);

    // When a province has no grid data at all, grid mode falls back to all province subdistricts for panning
    const chiangMaiOnly = [mockDistricts[0], mockDistricts[2]];
    expect(
      filterSearchableDistricts(chiangMaiOnly, 'grid').map((d) => d.tam_code),
    ).toEqual(['500101', '510201']);
  });
});
