import type { Locale } from '../i18n/types';
import type { GeoServerDistrictProps, ProvinceOption } from '../types/geo';

export const MAX_SEARCH_LENGTH = 50;
export type DistrictSearchScope = 'migration' | 'grid' | 'od';

const ADMIN_PREFIX_RE =
  /^(?:จังหวัด|จ\.|อำเภอ|อ\.|ตำบล|ต\.|sub-?district\b|subdistrict\b|district\b|amphoe\b|tambon\b|province\b)\s*/i;

function normalizeText(raw: string | undefined | null): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Normalizes an area search query by trimming, collapsing whitespace,
 * lowercasing, and stripping common Thai/English administrative prefixes
 * (e.g., `ต.สุเทพ` -> `สุเทพ`, `อ.เมืองเชียงใหม่` -> `เมืองเชียงใหม่`,
 * `Province Chiang Mai` -> `chiang mai`).
 */
export function normalizeAreaQuery(raw: string): string {
  const collapsed = normalizeText(sanitizeSearchQuery(raw));
  if (!collapsed) return '';
  const stripped = collapsed.replace(ADMIN_PREFIX_RE, '').trim();
  return stripped.length > 0 ? stripped : collapsed;
}

function normalizeQueryTokens(raw: string): string[] {
  const collapsed = normalizeText(sanitizeSearchQuery(raw));
  if (!collapsed) return [];
  const rawTokens = collapsed.split(' ').filter(Boolean);
  const tokens: string[] = [];
  for (const token of rawTokens) {
    const cleaned = token.replace(ADMIN_PREFIX_RE, '').trim();
    if (cleaned) tokens.push(cleaned);
  }
  return tokens;
}

export function matchesProvinceQuery(
  province: Pick<ProvinceOption, 'pro_code' | 'pro_th' | 'pro_en'>,
  rawQuery: string,
): boolean {
  const q = normalizeAreaQuery(rawQuery);
  if (!q) return false;
  const th = normalizeText(province.pro_th);
  const en = normalizeText(province.pro_en);
  const code = normalizeText(province.pro_code);
  return th.includes(q) || en.includes(q) || code === q;
}

export function searchProvinces(
  provinces: ProvinceOption[],
  rawQuery: string,
  locale: Locale,
  limit = 4,
): ProvinceOption[] {
  const q = normalizeAreaQuery(rawQuery);
  if (!q) return [];
  return provinces
    .filter((p) => matchesProvinceQuery(p, q))
    .sort((a, b) => {
      const aTh = normalizeText(a.pro_th);
      const aEn = normalizeText(a.pro_en);
      const bTh = normalizeText(b.pro_th);
      const bEn = normalizeText(b.pro_en);
      const aStarts = aTh.startsWith(q) || aEn.startsWith(q);
      const bStarts = bTh.startsWith(q) || bEn.startsWith(q);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      const aLabel = locale === 'en' ? a.pro_en || a.pro_th : a.pro_th || a.pro_en;
      const bLabel = locale === 'en' ? b.pro_en || b.pro_th : b.pro_th || b.pro_en;
      return aLabel.localeCompare(bLabel, locale);
    })
    .slice(0, limit);
}

export function matchesDistrictQuery(
  district: Pick<
    GeoServerDistrictProps,
    | 'tam_code'
    | 'amp_code'
    | 'pro_code'
    | 'tam_th'
    | 'tam_en'
    | 'amp_th'
    | 'amp_en'
    | 'pro_th'
    | 'pro_en'
  >,
  rawQuery: string,
): boolean {
  const q = normalizeAreaQuery(rawQuery);
  if (!q) return false;

  const fields = [
    normalizeText(district.tam_th),
    normalizeText(district.tam_en),
    normalizeText(district.amp_th),
    normalizeText(district.amp_en),
    normalizeText(district.pro_th),
    normalizeText(district.pro_en),
    normalizeText(district.tam_code),
    normalizeText(district.amp_code),
  ];

  if (fields.some((field) => field.includes(q))) {
    return true;
  }

  const tokens = normalizeQueryTokens(rawQuery);
  if (tokens.length > 1) {
    const haystack = fields.join(' ');
    return tokens.every((token) => haystack.includes(token));
  }

  return false;
}

function scoreDistrictMatch(
  district: Pick<
    GeoServerDistrictProps,
    'tam_code' | 'tam_th' | 'tam_en' | 'amp_th' | 'amp_en'
  >,
  q: string,
): number {
  const tamTh = normalizeText(district.tam_th);
  const tamEn = normalizeText(district.tam_en);
  const tamCode = normalizeText(district.tam_code);
  const ampTh = normalizeText(district.amp_th);
  const ampEn = normalizeText(district.amp_en);

  if (tamTh === q || tamEn === q || tamCode === q) return 0;
  if (tamTh.startsWith(q) || tamEn.startsWith(q)) return 1;
  if (tamTh.includes(q) || tamEn.includes(q)) return 2;
  if (ampTh.startsWith(q) || ampEn.startsWith(q)) return 3;
  if (ampTh.includes(q) || ampEn.includes(q)) return 4;
  return 5;
}

export function searchDistricts(
  districts: GeoServerDistrictProps[],
  rawQuery: string,
  scope: DistrictSearchScope,
  locale: Locale,
  limit = 6,
): GeoServerDistrictProps[] {
  const q = normalizeAreaQuery(rawQuery);
  if (!q) return [];
  const searchable = filterSearchableDistricts(districts, scope);
  return searchable
    .filter((d) => matchesDistrictQuery(d, rawQuery))
    .sort((a, b) => {
      const scoreDiff = scoreDistrictMatch(a, q) - scoreDistrictMatch(b, q);
      if (scoreDiff !== 0) return scoreDiff;
      const aLabel = locale === 'en' ? a.tam_en || a.tam_th : a.tam_th;
      const bLabel = locale === 'en' ? b.tam_en || b.tam_th : b.tam_th;
      return aLabel.localeCompare(bLabel, locale);
    })
    .slice(0, limit);
}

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
