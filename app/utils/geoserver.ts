import type { Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  MigrationType,
  MobilitySliceState,
} from '../types/geo';
import {
  GEOSERVER_LAYERS,
  GEOSERVER_STYLES,
  GEOSERVER_WORKSPACE,
} from '../config/map.config';
import {
  DEFAULT_MOBILITY_SLICE,
  proCodeToMobilityProvince,
} from './dataSources';
import {
  computeFilteredCountFromBreakdown,
  type MobilityRawBreakdown,
} from './population';

export interface HotspotProps extends MobilityRawBreakdown {
  hotspot_id?: string;
  province?: string;
  month?: string;
  hour?: number;
  tam_code?: string;
  amp_code?: string;
  amp_th?: string;
  pro_code?: string;
  pro_th?: string;
  lat: number;
  lng: number;
  density: number;
  raw_density?: number;
}

const SESSION_CACHE_PREFIX = 'geonext:wfs:v5:';

export const SCOPED_PROVINCE_CODES = ['50', '51', '45'] as const;
const SCOPED_PROVINCES_CQL = `pro_code IN (${SCOPED_PROVINCE_CODES.map((c) => `'${c}'`).join(',')})`;

export function readSessionCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeSessionCache<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `${SESSION_CACHE_PREFIX}${key}`,
      JSON.stringify(value),
    );
  } catch {
    // Ignore sessionStorage quota or privacy-mode errors
  }
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Inserts/refreshes a key in an in-memory Map and evicts the oldest entries
 * when `maxEntries` is exceeded to prevent unbounded memory growth.
 */
export function setBoundedCache<K, V>(
  cache: Map<K, V>,
  key: K,
  value: V,
  maxEntries = 32,
): void {
  if (cache.has(key)) {
    cache.delete(key);
  }
  cache.set(key, value);
  while (cache.size > maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

/** Escapes HTML special characters before interpolating strings into MapLibre Popup HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function fetchWithRetry(
  url: string,
  options: RequestInit & { retries?: number; retryDelayMs?: number } = {},
): Promise<Response> {
  const { retries = 2, retryDelayMs = 800, ...fetchOptions } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, fetchOptions);
      if (res.ok || (res.status >= 400 && res.status < 500) || attempt === retries) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (fetchOptions.signal?.aborted) throw err;
      lastError = err;
      if (attempt === retries) throw err;
    }

    const delay = retryDelayMs * Math.pow(2, attempt);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, delay);
      fetchOptions.signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        },
        { once: true },
      );
    });
  }

  throw lastError instanceof Error ? lastError : new Error('Network error');
}

export type BasemapMode = 'dark' | 'satellite';

const GEOSERVER_BASE_URL =
  process.env.NEXT_PUBLIC_GEOSERVER_PROXY_PATH ?? '/api/geo';
export const SATELLITE_TILE_URL =
  process.env.NEXT_PUBLIC_SATELLITE_TILE_URL ?? '';
export const SATELLITE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_SATELLITE_ATTRIBUTION ?? '';

export const LABELS_TILE_URL =
  process.env.NEXT_PUBLIC_LABELS_TILE_URL ??
  `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/wms?service=WMS&version=1.1.1&request=GetMap&layers=${GEOSERVER_LAYERS.labels}&styles=&srs=EPSG:3857&width=512&height=512&format=image/png&transparent=true&buffer=64&format_options=antialiasing:on&bbox={bbox-epsg-3857}`;

export function buildLabelsTileUrl(proCode: string): string {
  if (!LABELS_TILE_URL) return '';
  const cql =
    proCode === 'ALL' ? SCOPED_PROVINCES_CQL : `pro_code='${proCode}'`;
  const groupedCql = encodeURIComponent(`${cql};${cql};${cql}`);
  const sep = LABELS_TILE_URL.includes('?') ? '&' : '?';
  return `${LABELS_TILE_URL}${sep}cql_filter=${groupedCql}`;
}

export const GEOSERVER_PROVINCES_WFS_URL = `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=${GEOSERVER_LAYERS.provinces}&outputFormat=application/json&propertyName=pro_code,pro_th,pro_en&cql_filter=${encodeURIComponent(SCOPED_PROVINCES_CQL)}`;

export const FIXED_POPULATION_STOPS = [0, 2000, 5000, 10000, 18000, 30000, 45000, 65000];
export const FIXED_HOTSPOT_STOPS = [50, 150, 400, 1200, 4000, 15000, 50000];
export const FIXED_ENTRY_EXIT_STOPS = [-6000, -3000, -1000, 0, 1000, 3000, 6000];
export const FIXED_TRAVEL_STOPS = [0, 1000, 3000, 10000, 40000];

export function resolveEffectiveMigrationParam(
  activeTab: MenuTab,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
): MigrationType {
  if (activeTab === 'entry-exit') {
    return slice.entryExitMode === 'net' ? 'present' : slice.entryExitMode;
  }
  return 'present';
}

export function formatHourRange(hour: number): string {
  const safeHour = Math.min(23, Math.max(0, Math.round(hour)));
  const next = (safeHour + 1) % 24;
  return `${String(safeHour).padStart(2, '0')}:00–${String(next).padStart(2, '0')}:00 น.`;
}

function buildHotspotsCqlFilter(
  envScale = 1,
  minDensity = 0,
  isZoomedOut = false,
): string | null {
  const effectiveMin = Math.max(minDensity, isZoomedOut ? 150 : 0);
  if (effectiveMin <= 0) return null;
  const rawThreshold = Math.round(effectiveMin / Math.max(0.01, envScale));
  return `density>=${rawThreshold}`;
}

function buildWmsFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
  layers: string,
  styles: string,
  extra?: Record<string, string>,
): string {
  const bounds = map.getBounds();
  const canvas = map.getCanvas();
  const width = Math.max(1, Math.round(canvas.clientWidth));
  const height = Math.max(1, Math.round(canvas.clientHeight));
  const x = Math.min(width - 1, Math.max(0, Math.round(point.x)));
  const y = Math.min(height - 1, Math.max(0, Math.round(point.y)));
  const bbox = `${bounds.getWest()},${bounds.getSouth()},${bounds.getEast()},${bounds.getNorth()}`;

  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetFeatureInfo',
    layers,
    query_layers: layers,
    styles,
    srs: 'EPSG:4326',
    bbox,
    width: String(width),
    height: String(height),
    x: String(x),
    y: String(y),
    info_format: 'application/json',
    feature_count: '1',
    ...extra,
  });
  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}`;
}

function buildDemographicEnvParts(filter: DemographicFilter): string[] {
  return [
    `m:${filter.male ? 1 : 0}`,
    `f:${filter.female ? 1 : 0}`,
    `a1:${filter.ageLessthan18 ? 1 : 0}`,
    `a2:${filter.age18To25 ? 1 : 0}`,
    `a3:${filter.age26To35 ? 1 : 0}`,
    `a4:${filter.age36To45 ? 1 : 0}`,
    `a5:${filter.age46To60 ? 1 : 0}`,
    `a6:${filter.ageMorethan60 ? 1 : 0}`,
    `af1:${filter.affVeryHigh ? 1 : 0}`,
    `af2:${filter.affHigh ? 1 : 0}`,
    `af3:${filter.affMedium ? 1 : 0}`,
    `af4:${filter.affLow ? 1 : 0}`,
  ];
}

export function buildHotspotsWmsUrl(
  proCode: string,
  envScale = 1,
  minDensity = 0,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
  isZoomedOut = false,
  filter?: DemographicFilter,
): string {
  const province = proCodeToMobilityProvince(proCode);
  const safeHour = Math.min(23, Math.max(0, Math.round(slice.hour)));
  const viewparamParts = [
    `province:${province}`,
    `month:${slice.densityMonth}`,
    `hour:${safeHour}`,
  ];
  if (filter) {
    viewparamParts.push(
      `m:${filter.male ? 1 : 0}`,
      `f:${filter.female ? 1 : 0}`,
      `a1:${filter.ageLessthan18 ? 1 : 0}`,
      `a2:${filter.age18To25 ? 1 : 0}`,
      `a3:${filter.age26To35 ? 1 : 0}`,
      `a4:${filter.age36To45 ? 1 : 0}`,
      `a5:${filter.age46To60 ? 1 : 0}`,
      `a6:${filter.ageMorethan60 ? 1 : 0}`,
      `af1:${filter.affVeryHigh ? 1 : 0}`,
      `af2:${filter.affHigh ? 1 : 0}`,
      `af3:${filter.affMedium ? 1 : 0}`,
      `af4:${filter.affLow ? 1 : 0}`,
    );
  }
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: GEOSERVER_LAYERS.densityGrid,
    styles: GEOSERVER_STYLES.populationHotspots,
    srs: 'EPSG:3857',
    width: '512',
    height: '512',
    format: 'image/png',
    transparent: 'true',
    buffer: isZoomedOut ? '128' : '256',
    format_options: 'antialiasing:on',
    viewparams: viewparamParts.join(';'),
  });
  const cql = buildHotspotsCqlFilter(filter ? 1 : envScale, minDensity, isZoomedOut);
  if (cql) {
    params.set('cql_filter', cql);
  }
  if (!filter && Math.abs(envScale - 1) > 0.005) {
    params.set('env', `scale:${envScale.toFixed(2)}`);
  }
  params.set('v', '1');
  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
}

export function buildTopHotspotsWfsUrl(
  proCode: string,
  minDensity = 0,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
  filter?: DemographicFilter,
): string {
  const province = proCodeToMobilityProvince(proCode);
  const safeHour = Math.min(23, Math.max(0, Math.round(slice.hour)));
  const viewparamParts = [
    `province:${province}`,
    `month:${slice.densityMonth}`,
    `hour:${safeHour}`,
    ...(filter ? buildDemographicEnvParts(filter) : []),
  ];
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.densityGrid,
    outputFormat: 'application/json',
    maxFeatures: '10',
    sortBy: 'density D',
    viewparams: viewparamParts.join(';'),
  });
  const cql = buildHotspotsCqlFilter(1, minDensity, false);
  if (cql) {
    params.set('cql_filter', cql);
  }
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

export interface HourlyTrendRawPoint extends MobilityRawBreakdown {
  hour: number;
  rawCount: number;
}

export function buildHotspotNearPointWfsUrl(
  proCode: string,
  lat: number,
  lng: number,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
): string {
  const province = proCodeToMobilityProvince(proCode);
  const safeHour = Math.min(23, Math.max(0, Math.round(slice.hour)));
  const delta = 0.0009;
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.densityGrid,
    outputFormat: 'application/json',
    maxFeatures: '20',
    viewparams: `province:${province};month:${slice.densityMonth};hour:${safeHour}`,
    cql_filter: `BBOX(geom, ${(lng - delta).toFixed(5)}, ${(lat - delta).toFixed(5)}, ${(lng + delta).toFixed(5)}, ${(lat + delta).toFixed(5)})`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

export function buildDistrictAtPointWfsUrl(
  proCode: string,
  lat: number,
  lng: number,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
  migrationParam: MigrationType = 'present',
): string {
  const province = proCodeToMobilityProvince(proCode);
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.migration,
    outputFormat: 'application/json',
    maxFeatures: '1',
    propertyName: DISTRICT_WFS_PROPS,
    viewparams: `province:${province};month:${slice.migrationMonth};migration:${migrationParam}`,
    cql_filter: `INTERSECTS(geom, POINT(${lng.toFixed(5)} ${lat.toFixed(5)})) AND has_data=true`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

export function buildHotspotByIdWfsUrl(
  proCode: string,
  hotspotId: string,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
): string {
  const province = proCodeToMobilityProvince(proCode);
  const safeHour = Math.min(23, Math.max(0, Math.round(slice.hour)));
  const safeId = hotspotId.replace(/'/g, "''");
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.densityGrid,
    outputFormat: 'application/json',
    maxFeatures: '1',
    viewparams: `province:${province};month:${slice.densityMonth};hour:${safeHour}`,
    cql_filter: `hotspot_id='${safeId}'`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

export function buildHotspotHourlyWfsUrl(
  proCode: string,
  gridId: string,
  month: string,
): string {
  const province = proCodeToMobilityProvince(proCode);
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.gridHourly,
    outputFormat: 'application/json',
    viewparams: `province:${province};month:${month};grid_id:${gridId}`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

export function buildRouteHourlyWfsUrl(
  proCode: string,
  routeId: string,
  tripDate: string,
): string {
  const province = proCodeToMobilityProvince(proCode);
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.odHourly,
    outputFormat: 'application/json',
    viewparams: `province:${province};trip_date:${tripDate};route_id:${routeId}`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

export function buildHotspotsFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
  proCode: string,
  envScale = 1,
  minDensity = 0,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
  isZoomedOut = false,
): string {
  const province = proCodeToMobilityProvince(proCode);
  const safeHour = Math.min(23, Math.max(0, Math.round(slice.hour)));
  const viewparamParts = [
    `province:${province}`,
    `month:${slice.densityMonth}`,
    `hour:${safeHour}`,
  ];
  const extra: Record<string, string> = {
    feature_count: '12',
    viewparams: viewparamParts.join(';'),
  };
  const cql = buildHotspotsCqlFilter(envScale, minDensity, isZoomedOut);
  if (cql) {
    extra.cql_filter = cql;
  }
  return buildWmsFeatureInfoUrl(
    map,
    point,
    GEOSERVER_LAYERS.densityGrid,
    GEOSERVER_STYLES.populationHotspots,
    extra,
  );
}

function normalizeHotspotFeature(
  feature: GeoJSON.Feature<Geometry, HotspotProps>,
  fallbackLngLat: { lng: number; lat: number },
  filter: DemographicFilter,
): { key: string; hotspotData: HotspotProps } | null {
  const pt = feature?.properties;
  if (!feature || !pt) return null;

  const geomCoords =
    feature.geometry?.type === 'Point'
      ? (feature.geometry.coordinates as [number, number])
      : null;
  const lng = Number(pt.lng ?? geomCoords?.[0] ?? fallbackLngLat.lng);
  const lat = Number(pt.lat ?? geomCoords?.[1] ?? fallbackLngLat.lat);
  const rawDensity = Number(pt.density ?? 0);
  const liveDensity = computeFilteredCountFromBreakdown(rawDensity, pt, filter);
  const key = pt.hotspot_id ?? `${pt.province ?? 'GRID'}-${lat}-${lng}`;

  return {
    key,
    hotspotData: {
      ...pt,
      lng,
      lat,
      raw_density: rawDensity,
      density: liveDensity,
    },
  };
}

export function parseHotspotFeatureInfo(
  info: FeatureCollection<Geometry, HotspotProps>,
  fallbackLngLat: { lng: number; lat: number },
  filter: DemographicFilter,
  preferredHotspotId?: string,
): {
  key: string;
  hotspotData: HotspotProps;
  overlappingHotspots: HotspotProps[];
} | null {
  const features = info.features ?? [];
  const seenKeys = new Set<string>();
  const normalizedList: Array<{ key: string; hotspotData: HotspotProps }> = [];
  for (const f of features) {
    const item = normalizeHotspotFeature(f, fallbackLngLat, filter);
    if (!item || seenKeys.has(item.key)) continue;
    seenKeys.add(item.key);
    normalizedList.push(item);
  }
  if (normalizedList.length === 0) return null;

  normalizedList.sort(
    (a, b) => Number(b.hotspotData.density) - Number(a.hotspotData.density),
  );

  const chosen =
    (preferredHotspotId
      ? normalizedList.find(
        (item) => item.hotspotData.hotspot_id === preferredHotspotId,
      )
      : undefined) ?? normalizedList[0];

  return {
    key: chosen.key,
    hotspotData: chosen.hotspotData,
    overlappingHotspots: normalizedList.map((item) => item.hotspotData),
  };
}

export function buildTravelCorridorsFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
  proCode: string,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
): string {
  const province = proCodeToMobilityProvince(proCode);
  const safeHour = Math.min(23, Math.max(0, Math.round(slice.hour)));
  return buildWmsFeatureInfoUrl(
    map,
    point,
    GEOSERVER_LAYERS.odTrips,
    GEOSERVER_STYLES.travelCorridors,
    {
      buffer: '24',
      feature_count: '8',
      viewparams: `province:${province};trip_date:${slice.tripDate};hour:${safeHour}`,
    },
  );
}

export function buildTravelCorridorsWfsUrl(
  proCode: string,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
): string {
  const province = proCodeToMobilityProvince(proCode);
  const safeHour = Math.min(23, Math.max(0, Math.round(slice.hour)));
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.odTrips,
    outputFormat: 'application/json',
    viewparams: `province:${province};trip_date:${slice.tripDate};hour:${safeHour}`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

const DISTRICT_WFS_PROPS =
  'fid,tam_code,amp_code,pro_code,tam_th,amp_th,pro_th,tam_en,amp_en,pro_en,area_sqkm,has_data,migration,month,population,daily_entry,daily_exit,male_count,female_count,male_percent,female_percent,age_lessthan_18,age_18to25,age_26to35,age_36to45,age_46to60,age_morethan_60,age_lessthan_18_percent,age_18to25_percent,age_26to35_percent,age_36to45_percent,age_46to60_percent,age_morethan_60_percent,affordability_veryhigh,affordability_high,affordability_medium,affordability_low,affordability_veryhigh_percent,affordability_high_percent,affordability_medium_percent,affordability_low_percent,center_lng,center_lat';

export function buildDistrictsWmsUrl(
  proCode: string,
  activeTab: MenuTab,
  densityViewMode: 'polygon' | 'circles',
  filter: DemographicFilter,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
): string {
  const isOutlineOnly =
    activeTab === 'travel' ||
    (activeTab === 'density' && densityViewMode === 'circles');

  const isNetFlow =
    activeTab === 'entry-exit' && slice.entryExitMode === 'net';

  const style = isOutlineOnly
    ? GEOSERVER_STYLES.districtsOutline
    : isNetFlow
      ? GEOSERVER_STYLES.districtsEntryExit
      : GEOSERVER_STYLES.districtsDensity;

  const envParts = isOutlineOnly
    ? [`op:${activeTab === 'travel' ? '0.85' : '0.95'}`]
    : buildDemographicEnvParts(filter);

  const province = proCodeToMobilityProvince(proCode);
  const migrationParam = resolveEffectiveMigrationParam(activeTab, slice);
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: GEOSERVER_LAYERS.migration,
    styles: style,
    srs: 'EPSG:3857',
    width: '512',
    height: '512',
    format: 'image/png',
    transparent: 'true',
    format_options: 'antialiasing:on',
    env: envParts.join(';'),
    viewparams: `province:${province};month:${slice.migrationMonth};migration:${migrationParam}`,
  });

  if (activeTab === 'travel') {
    params.set('cql_filter', 'has_od_data=true');
  } else if (activeTab === 'density' && densityViewMode === 'circles') {
    params.set('cql_filter', 'has_grid_data=true');
  }

  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
}

export function buildDistrictsFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
  proCode: string,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
  migrationParam: MigrationType = 'present',
): string {
  const province = proCodeToMobilityProvince(proCode);
  return buildWmsFeatureInfoUrl(
    map,
    point,
    GEOSERVER_LAYERS.migration,
    GEOSERVER_STYLES.districtsDensity,
    {
      viewparams: `province:${province};month:${slice.migrationMonth};migration:${migrationParam}`,
    },
  );
}

export function buildProvinceFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
): string {
  return buildWmsFeatureInfoUrl(
    map,
    point,
    GEOSERVER_LAYERS.provinces,
    GEOSERVER_STYLES.provinces,
    { cql_filter: SCOPED_PROVINCES_CQL },
  );
}

export function buildDistrictsWfsUrl(
  proCode: string,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
  migrationParam: MigrationType = 'present',
): string {
  const province = proCodeToMobilityProvince(proCode);
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.migration,
    outputFormat: proCode === 'ALL' ? 'csv' : 'application/json',
    propertyName: DISTRICT_WFS_PROPS,
    viewparams: `province:${province};month:${slice.migrationMonth};migration:${migrationParam}`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

function parseCsvRow(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current);
  return values;
}

export function parseDistrictsWfsCsv(
  csvText: string,
): FeatureCollection<Geometry, GeoServerDistrictProps> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter(Boolean);
  if (lines.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }

  const headers = parseCsvRow(lines[0]);
  const features: FeatureCollection<Geometry, GeoServerDistrictProps>['features'] =
    [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvRow(lines[i]);
    if (cols.length !== headers.length) continue;

    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = cols[j] ?? '';
    }

    const centerLng = Number(row.center_lng ?? 0);
    const centerLat = Number(row.center_lat ?? 0);
    const props: GeoServerDistrictProps = {
      fid: Number(row.fid) || i,
      tam_code: row.tam_code ?? '',
      amp_code: row.amp_code ?? '',
      pro_code: row.pro_code ?? '',
      tam_th: row.tam_th ?? '',
      amp_th: row.amp_th ?? '',
      pro_th: row.pro_th ?? '',
      tam_en: row.tam_en ?? '',
      amp_en: row.amp_en ?? '',
      pro_en: row.pro_en ?? '',
      area_sqkm: Number(row.area_sqkm ?? 0),
      has_data: row.has_data === 'true',
      migration: row.migration ?? '',
      month: row.month ?? '',
      population: Number(row.population ?? 0),
      daily_entry: Number(row.daily_entry ?? 0),
      daily_exit: Number(row.daily_exit ?? 0),
      male_count: Number(row.male_count ?? 0),
      female_count: Number(row.female_count ?? 0),
      male_percent: Number(row.male_percent ?? 0),
      female_percent: Number(row.female_percent ?? 0),
      age_lessthan_18: Number(row.age_lessthan_18 ?? 0),
      age_18to25: Number(row.age_18to25 ?? 0),
      age_26to35: Number(row.age_26to35 ?? 0),
      age_36to45: Number(row.age_36to45 ?? 0),
      age_46to60: Number(row.age_46to60 ?? 0),
      age_morethan_60: Number(row.age_morethan_60 ?? 0),
      age_lessthan_18_percent: Number(row.age_lessthan_18_percent ?? 0),
      age_18to25_percent: Number(row.age_18to25_percent ?? 0),
      age_26to35_percent: Number(row.age_26to35_percent ?? 0),
      age_36to45_percent: Number(row.age_36to45_percent ?? 0),
      age_46to60_percent: Number(row.age_46to60_percent ?? 0),
      age_morethan_60_percent: Number(row.age_morethan_60_percent ?? 0),
      affordability_veryhigh: Number(row.affordability_veryhigh ?? 0),
      affordability_high: Number(row.affordability_high ?? 0),
      affordability_medium: Number(row.affordability_medium ?? 0),
      affordability_low: Number(row.affordability_low ?? 0),
      affordability_veryhigh_percent: Number(row.affordability_veryhigh_percent ?? 0),
      affordability_high_percent: Number(row.affordability_high_percent ?? 0),
      affordability_medium_percent: Number(row.affordability_medium_percent ?? 0),
      affordability_low_percent: Number(row.affordability_low_percent ?? 0),
      center_lng: centerLng,
      center_lat: centerLat,
    };

    features.push({
      type: 'Feature',
      id: row.FID || props.tam_code,
      geometry: {
        type: 'Point',
        coordinates: [centerLng, centerLat],
      },
      properties: props,
    });
  }

  return { type: 'FeatureCollection', features };
}

export async function fetchDistrictsCollection(
  proCode: string,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
  migrationParam: MigrationType = 'present',
): Promise<FeatureCollection<Geometry, GeoServerDistrictProps>> {
  const res = await fetchWithRetry(
    buildDistrictsWfsUrl(proCode, slice, migrationParam),
  );
  if (!res.ok) throw new Error(`GeoServer WFS error (${res.status})`);
  if (proCode === 'ALL') {
    const csvText = await res.text();
    return parseDistrictsWfsCsv(csvText);
  }
  const data = (await res.json()) as FeatureCollection<
    Geometry,
    GeoServerDistrictProps
  >;
  return normalizeDistrictsCollection(data);
}

export function buildSingleSubdistrictHighlightWfsUrl(
  tamCode: string,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
  migrationParam: MigrationType = 'present',
): string {
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.migration,
    outputFormat: 'application/json',
    viewparams: `province:ALL;month:${slice.migrationMonth};migration:${migrationParam}`,
    cql_filter: `tam_code='${tamCode}'`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

export function buildDistrictMonthlyWfsUrl(
  tamCode: string,
  migrationParam: MigrationType = 'present',
): string {
  const params = new URLSearchParams({
    service: 'WFS',
    version: '1.0.0',
    request: 'GetFeature',
    typeName: GEOSERVER_LAYERS.migrationMonthly,
    outputFormat: 'application/json',
    viewparams: `tam_code:${tamCode};migration:${migrationParam}`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/ows?${params.toString()}`;
}

export function computeCollectionBbox(
  fc: FeatureCollection<Geometry, GeoServerDistrictProps>,
): [[number, number], [number, number]] | null {
  const hasDataFeatures = fc.features.filter((f) => f.properties?.has_data);
  const capitalFeatures = fc.features.filter((f) =>
    String(f.properties?.amp_code ?? '').endsWith('01'),
  );
  const targetFeatures =
    hasDataFeatures.length > 0
      ? hasDataFeatures
      : capitalFeatures.length > 0
        ? capitalFeatures
        : fc.features;

  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visitRing = (ring: number[][]) => {
    for (const pt of ring) {
      if (pt[0] < minLng) minLng = pt[0];
      if (pt[1] < minLat) minLat = pt[1];
      if (pt[0] > maxLng) maxLng = pt[0];
      if (pt[1] > maxLat) maxLat = pt[1];
    }
  };

  for (const f of targetFeatures) {
    if (f.geometry?.type === 'Polygon') {
      visitRing(f.geometry.coordinates[0] ?? []);
    } else if (f.geometry?.type === 'MultiPolygon') {
      for (const poly of f.geometry.coordinates) {
        visitRing(poly[0] ?? []);
      }
    } else if (
      f.properties.center_lng !== undefined &&
      f.properties.center_lat !== undefined
    ) {
      const lng = Number(f.properties.center_lng);
      const lat = Number(f.properties.center_lat);
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        if (lng < minLng) minLng = lng;
        if (lat < minLat) minLat = lat;
        if (lng > maxLng) maxLng = lng;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  if (!Number.isFinite(minLng)) return null;
  const padLng = maxLng - minLng < 0.35 ? 0.03 : 0.08;
  const padLat = maxLat - minLat < 0.35 ? 0.03 : 0.08;
  return [
    [minLng - padLng, minLat - padLat],
    [maxLng + padLng, maxLat + padLat],
  ];
}

function computePolygonCenter(geometry: Geometry): [number, number] | null {
  const ring =
    geometry.type === 'Polygon'
      ? geometry.coordinates[0]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates[0]?.[0]
        : null;
  if (!ring || ring.length === 0) return null;

  let sumLng = 0;
  let sumLat = 0;
  for (const pt of ring) {
    sumLng += pt[0];
    sumLat += pt[1];
  }
  return [sumLng / ring.length, sumLat / ring.length];
}

export function normalizeDistrictsCollection(
  fc: FeatureCollection<Geometry, GeoServerDistrictProps>,
): FeatureCollection<Geometry, GeoServerDistrictProps> {
  return {
    ...fc,
    features: fc.features.map((f) => {
      const hasCenter =
        f.properties.center_lng !== undefined &&
        f.properties.center_lat !== undefined;
      const center = hasCenter
        ? null
        : f.geometry
          ? computePolygonCenter(f.geometry)
          : null;
      return {
        ...f,
        properties: {
          ...f.properties,
          center_lng: hasCenter ? Number(f.properties.center_lng) : center?.[0],
          center_lat: hasCenter ? Number(f.properties.center_lat) : center?.[1],
        },
      };
    }),
  };
}

export function getResponsiveMapPadding(
  vertical = 56,
  horizontal = 48,
): { top: number; bottom: number; left: number; right: number } {
  const isDesktop =
    typeof window !== 'undefined' && window.innerWidth > 767;

  return {
    top: vertical,
    bottom: isDesktop ? 92 : 110,
    left: isDesktop ? 320 : horizontal,
    right: horizontal,
  };
}
