import { describe, expect, it } from 'vitest';
import type { GeoServerDistrictProps, ProvinceOption } from '../../app/types/geo';
import {
  filterSearchableDistricts,
  MAX_SEARCH_LENGTH,
  normalizeAreaQuery,
  parseCoordinateInput,
  sanitizeSearchQuery,
  searchDistricts,
  searchProvinces,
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

  it('normalizes Thai and English administrative prefixes and whitespace', () => {
    expect(normalizeAreaQuery('  ต.สุเทพ  ')).toBe('สุเทพ');
    expect(normalizeAreaQuery('ตำบล สุเทพ')).toBe('สุเทพ');
    expect(normalizeAreaQuery('อ.เมืองเชียงใหม่')).toBe('เมืองเชียงใหม่');
    expect(normalizeAreaQuery('จ.เชียงใหม่')).toBe('เชียงใหม่');
    expect(normalizeAreaQuery('Subdistrict  Suthep')).toBe('suthep');
    expect(normalizeAreaQuery('Province Chiang   Mai')).toBe('chiang mai');
  });

  it('supports bidirectional cross-language province search (TH <-> EN and code)', () => {
    const provinces: ProvinceOption[] = [
      { pro_code: '50', pro_th: 'เชียงใหม่', pro_en: 'Chiang Mai' },
      { pro_code: '51', pro_th: 'ลำพูน', pro_en: 'Lamphun' },
      { pro_code: '45', pro_th: 'ร้อยเอ็ด', pro_en: 'Roi Et' },
    ];

    // TH UI + EN queries
    expect(searchProvinces(provinces, 'Chiang Mai', 'th').map((p) => p.pro_code)).toEqual(['50']);
    expect(searchProvinces(provinces, 'lamphun', 'th').map((p) => p.pro_code)).toEqual(['51']);
    expect(searchProvinces(provinces, 'Roi Et', 'th').map((p) => p.pro_code)).toEqual(['45']);

    // EN UI + TH queries (with and without Thai prefix)
    expect(searchProvinces(provinces, 'เชียงใหม่', 'en').map((p) => p.pro_code)).toEqual(['50']);
    expect(searchProvinces(provinces, 'จ.เชียงใหม่', 'en').map((p) => p.pro_code)).toEqual(['50']);
    expect(searchProvinces(provinces, 'ลำพูน', 'en').map((p) => p.pro_code)).toEqual(['51']);
    expect(searchProvinces(provinces, 'ร้อยเอ็ด', 'en').map((p) => p.pro_code)).toEqual(['45']);

    // Province code lookup
    expect(searchProvinces(provinces, '50', 'en').map((p) => p.pro_code)).toEqual(['50']);
  });

  it('supports bidirectional cross-language subdistrict search across migration, grid, and OD modes', () => {
    const districts = [
      {
        tam_code: '500109',
        amp_code: '5001',
        pro_code: '50',
        tam_th: 'สุเทพ',
        tam_en: 'SUTHEP',
        amp_th: 'เมืองเชียงใหม่',
        amp_en: 'MUEANG CHIANG MAI',
        pro_th: 'เชียงใหม่',
        pro_en: 'CHIANG MAI',
        has_data: true,
        has_grid_data: false,
        has_od_data: true,
      },
      {
        tam_code: '510101',
        amp_code: '5101',
        pro_code: '51',
        tam_th: 'ในเมือง',
        tam_en: 'NAI MUEANG',
        amp_th: 'เมืองลำพูน',
        amp_en: 'MUEANG LAMPHUN',
        pro_th: 'ลำพูน',
        pro_en: 'LAMPHUN',
        has_data: false,
        has_grid_data: true,
        has_od_data: true,
      },
    ] as GeoServerDistrictProps[];

    // TH UI + EN queries (case-insensitive & district name)
    expect(searchDistricts(districts, 'Suthep', 'migration', 'th').map((d) => d.tam_code)).toEqual(['500109']);
    expect(searchDistricts(districts, 'suthep', 'migration', 'th').map((d) => d.tam_code)).toEqual(['500109']);
    expect(searchDistricts(districts, 'Mueang Chiang Mai', 'migration', 'th').map((d) => d.tam_code)).toEqual(['500109']);
    expect(searchDistricts(districts, 'Nai Mueang', 'od', 'th').map((d) => d.tam_code)).toEqual(['510101']);

    // EN UI + TH queries (with and without ต. / อ. prefixes)
    expect(searchDistricts(districts, 'สุเทพ', 'migration', 'en').map((d) => d.tam_code)).toEqual(['500109']);
    expect(searchDistricts(districts, 'ต.สุเทพ', 'migration', 'en').map((d) => d.tam_code)).toEqual(['500109']);
    expect(searchDistricts(districts, 'เมืองเชียงใหม่', 'migration', 'en').map((d) => d.tam_code)).toEqual(['500109']);
    expect(searchDistricts(districts, 'อ.เมืองเชียงใหม่', 'migration', 'en').map((d) => d.tam_code)).toEqual(['500109']);
    expect(searchDistricts(districts, 'ต.ในเมือง', 'grid', 'en').map((d) => d.tam_code)).toEqual(['510101']);

    // Multi-token cross-field & area code search
    expect(searchDistricts(districts, 'ต.สุเทพ อ.เมืองเชียงใหม่', 'migration', 'en').map((d) => d.tam_code)).toEqual(['500109']);
    expect(searchDistricts(districts, 'suthep chiang mai', 'migration', 'th').map((d) => d.tam_code)).toEqual(['500109']);
    expect(searchDistricts(districts, '500109', 'migration', 'en').map((d) => d.tam_code)).toEqual(['500109']);
  });
});
