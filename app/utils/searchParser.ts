import type { GeoServerDistrictProps } from '../types/geo';

export const MAX_SEARCH_LENGTH = 50;
export type DistrictSearchScope = 'migration' | 'grid' | 'od';

/**
 * Filters loaded subdistricts eligible for search autocomplete based on the
 * active map mode:
 * - `migration`: subdistricts with population/migration data (`has_data`)
 * - `od`: subdistricts with ODTrip corridors (`has_od_data`), enabling Lamphun OD search
 * - `grid`: subdistricts with 100m Grid coverage (`has_grid_data`), falling back to
 *   all subdistricts in the selected province when that province has no 100m grid data
 */
export function filterSearchableDistricts(
  districts: GeoServerDistrictProps[],
  scope: DistrictSearchScope = 'migration',
): GeoServerDistrictProps[] {
  if (scope === 'od') {
    const withOd = districts.filter((d) => d.has_od_data === true);
    if (withOd.length > 0) return withOd;
    return districts.filter((d) => d.has_data);
  }
  if (scope === 'grid') {
    const withGrid = districts.filter((d) => d.has_grid_data === true);
    return withGrid.length > 0 ? withGrid : districts;
  }
  return districts.filter((d) => d.has_data);
}

/** Thailand bounding box (EPSG:4326) */
const THAILAND_SEARCH_BBOX = {
  minLat: 5.6,
  maxLat: 20.5,
  minLng: 97.3,
  maxLng: 105.7,
} as const;

export type CoordinateSearchScope = 'all' | 'grid';

export interface GeoBBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface ProvinceBounds extends GeoBBox {
  proCode: string;
}

/** Checks whether a `(lat, lng)` point falls inside a bounding box. */
function isWithinBbox(lat: number, lng: number, bbox: GeoBBox): boolean {
  return (
    lat >= bbox.minLat &&
    lat <= bbox.maxLat &&
    lng >= bbox.minLng &&
    lng <= bbox.maxLng
  );
}

/** Exact bounding boxes of scoped provinces with data */
export const DATA_PROVINCE_BOUNDS: ReadonlyArray<ProvinceBounds> = [
  { proCode: '50', minLat: 17.242, maxLat: 20.147, minLng: 98.008, maxLng: 99.573 },
  { proCode: '51', minLat: 17.426, maxLat: 18.708, minLng: 98.671, maxLng: 99.322 },
  { proCode: '45', minLat: 15.405, maxLat: 16.473, minLng: 103.267, maxLng: 104.348 },
];

/** Exact bounding boxes of provinces that have 100m Grid data */
const GRID_PROVINCE_BOUNDS: ReadonlyArray<ProvinceBounds> = [
  { proCode: '51', minLat: 18.43, maxLat: 18.673, minLng: 98.932, maxLng: 99.225 },
];

export function findGridProvinceAtCoordinate(
  lat: number,
  lng: number,
): string | undefined {
  return GRID_PROVINCE_BOUNDS.find((b) => isWithinBbox(lat, lng, b))?.proCode;
}

export interface ParsedCoordinate {
  lat: number;
  lng: number;
  formatted: string;
  matchedProCode?: string;
}

type CoordinateParseResult =
  | { status: 'not-coordinate' }
  | { status: 'valid'; coord: ParsedCoordinate }
  | { status: 'no-data-bounds'; scope: CoordinateSearchScope; lat: number; lng: number }
  | { status: 'out-of-bounds'; lat: number; lng: number };

export function sanitizeSearchQuery(raw: string): string {
  return raw.slice(0, MAX_SEARCH_LENGTH);
}

/**
 * Parses `lat, lng` or `lat lng` strings (with optional degree sign)
 * and checks whether the coordinate falls within Thailand and supported data areas.
 */
export function parseCoordinateInput(
  raw: string,
  scope: CoordinateSearchScope = 'all',
): CoordinateParseResult {
  const trimmed = sanitizeSearchQuery(raw).trim();
  if (!trimmed) return { status: 'not-coordinate' };

  const match = trimmed.match(
    /^([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*[,\s]\s*([+-]?\d{1,3}(?:\.\d+)?)\s*°?$/,
  );
  if (!match) return { status: 'not-coordinate' };

  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { status: 'not-coordinate' };
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { status: 'not-coordinate' };
  }

  if (!isWithinBbox(lat, lng, THAILAND_SEARCH_BBOX)) {
    return { status: 'out-of-bounds', lat, lng };
  }

  const matchedProCode =
    scope === 'grid'
      ? findGridProvinceAtCoordinate(lat, lng)
      : DATA_PROVINCE_BOUNDS.find((b) => isWithinBbox(lat, lng, b))?.proCode;

  if (!matchedProCode) {
    return { status: 'no-data-bounds', scope, lat, lng };
  }

  const roundedLat = Number(lat.toFixed(5));
  const roundedLng = Number(lng.toFixed(5));
  return {
    status: 'valid',
    coord: {
      lat: roundedLat,
      lng: roundedLng,
      formatted: `${roundedLat.toFixed(4)}, ${roundedLng.toFixed(4)}`,
      matchedProCode,
    },
  };
}
