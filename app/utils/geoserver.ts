import type { Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import type {
  DataTimeFilter,
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  PeakHourBucket,
} from '../types/geo';
import { buildGeoServerViewParams } from './dataSources';

export interface HotspotProps {
  hotspot_id?: string;
  amp_code?: string;
  amp_th: string;
  pro_code?: string;
  pro_th: string;
  lat: number;
  lng: number;
  density: number;
  raw_density?: number;
}

const SESSION_CACHE_PREFIX = 'geonext:wfs:v2:';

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

export const GEOSERVER_BASE_URL = process.env.NEXT_PUBLIC_GEOSERVER_URL ?? 'http://localhost:8080/geoserver';
export const SATELLITE_TILE_URL = process.env.NEXT_PUBLIC_SATELLITE_TILE_URL ??
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export const LABELS_TILE_URL = process.env.NEXT_PUBLIC_LABELS_TILE_URL ??
  `${GEOSERVER_BASE_URL}/geonext/wms?service=WMS&version=1.1.1&request=GetMap&layers=geonext:labels&styles=&srs=EPSG:3857&width=512&height=512&format=image/png&transparent=true&buffer=64&format_options=antialiasing:on&bbox={bbox-epsg-3857}`;

export const GEOSERVER_PROVINCES_WFS_URL = `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:thailand_provinces&outputFormat=application/json&propertyName=pro_code,pro_th,pro_en`;

export const FIXED_POPULATION_STOPS = [0, 30000, 60000, 100000, 200000, 400000, 700000, 1390000,];
export const FIXED_HOTSPOT_STOPS = [500, 3000, 10000, 25000, 65000, 140000, 180000];
export const FIXED_ENTRY_EXIT_STOPS = [-15000, -8000, -3000, 0, 3000, 8000, 15000,];
export const FIXED_TRAVEL_STOPS = [0, 20000, 50000, 90000, 120000];

function buildHotspotsCqlFilter(
  proCode: string,
  envScale = 1,
  minDensity = 0,
): string | null {
  const parts: string[] = [];
  if (proCode !== 'ALL') {
    parts.push(`pro_code='${proCode}'`);
  }
  if (minDensity > 0) {
    const rawThreshold = Math.round(minDensity / Math.max(0.01, envScale));
    parts.push(`density>=${rawThreshold}`);
  }
  return parts.length > 0 ? parts.join(' AND ') : null;
}

export function classifyPeakHour(
  peakHour: string,
  routeId = '',
): Exclude<PeakHourBucket, 'all'> {
  if (routeId.startsWith('tour-')) return 'midday';
  const match = peakHour.match(/^(\d{1,2}):/);
  const startHour = match ? Number(match[1]) : 8;
  if (startHour < 10) return 'morning';
  if (startHour < 16) return 'midday';
  return 'evening';
}

export function buildHotspotsWmsUrl(
  proCode: string,
  envScale = 1,
  minDensity = 0,
  timeFilter?: DataTimeFilter,
): string {
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: 'geonext:population_hotspots',
    styles: 'geonext:population_hotspots_style',
    srs: 'EPSG:3857',
    width: '512',
    height: '512',
    format: 'image/png',
    transparent: 'true',
    buffer: '256',
    format_options: 'antialiasing:on',
  });
  const cql = buildHotspotsCqlFilter(proCode, envScale, minDensity);
  if (cql) {
    params.set('cql_filter', cql);
  }
  if (Math.abs(envScale - 1) > 0.005) {
    params.set('env', `scale:${envScale.toFixed(2)}`);
  }
  const viewParams = timeFilter ? buildGeoServerViewParams(timeFilter) : null;
  if (viewParams) {
    params.set('viewparams', viewParams);
  }
  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
}

function buildWmsFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
  layers: string,
  styles: string,
  proCode: string,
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
  if (proCode !== 'ALL' && !extra?.cql_filter) {
    params.set('cql_filter', `pro_code='${proCode}'`);
  }
  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}`;
}

export function buildHotspotsFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
  proCode: string,
  envScale = 1,
  minDensity = 0,
): string {
  const cql = buildHotspotsCqlFilter(proCode, envScale, minDensity);
  return buildWmsFeatureInfoUrl(
    map,
    point,
    'geonext:population_hotspots',
    'geonext:population_hotspots_style',
    proCode,
    cql ? { cql_filter: cql } : undefined,
  );
}

export function parseHotspotFeatureInfo(
  info: FeatureCollection<Geometry, HotspotProps>,
  fallbackLngLat: { lng: number; lat: number },
  ratios: { mapByCode: Map<string, number>; mapByName: Map<string, number> },
): { key: string; hotspotData: HotspotProps } | null {
  const feature = info.features?.[0];
  const pt = feature?.properties;
  if (!pt) return null;

  const geomCoords =
    feature.geometry?.type === 'Point'
      ? (feature.geometry.coordinates as [number, number])
      : null;
  const lng = Number(pt.lng ?? geomCoords?.[0] ?? fallbackLngLat.lng);
  const lat = Number(pt.lat ?? geomCoords?.[1] ?? fallbackLngLat.lat);
  const rawDensity = Number(pt.density ?? 0);
  const multiplier =
    (pt.amp_code ? ratios.mapByCode.get(pt.amp_code) : undefined) ??
    ratios.mapByName.get(`${pt.pro_th}:${pt.amp_th}`) ??
    ratios.mapByName.get(pt.amp_th) ??
    1;
  const liveDensity = Math.round(rawDensity * multiplier);
  const key = pt.hotspot_id ?? `${pt.amp_code ?? pt.amp_th}-${lat}-${lng}`;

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

export function buildHotspotPopupHtml(hotspotData: HotspotProps): string {
  return `<div style="color:#111827;font-size:12px;">
    <strong>${hotspotData.amp_th}</strong> <span style="color:#6b7280;">${hotspotData.pro_th}</span><br/>
    ความหนาแน่น: <strong>${hotspotData.density.toLocaleString()}</strong> คน/จุด<br/>
    <span style="color:#6b7280;">พิกัด: ${hotspotData.lat.toFixed(5)}, ${hotspotData.lng.toFixed(5)}</span>
  </div>`;
}

export function buildTravelCorridorsFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
  proCode: string,
): string {
  return buildWmsFeatureInfoUrl(
    map,
    point,
    'geonext:travel_corridors',
    'geonext:travel_corridors_style',
    proCode,
    { buffer: '24', feature_count: '8' },
  );
}

export function buildTravelCorridorsWfsUrl(
  proCode: string,
  timeFilter?: DataTimeFilter,
): string {
  const filter =
    proCode && proCode !== 'ALL'
      ? `&cql_filter=${encodeURIComponent(`pro_code='${proCode}'`)}`
      : '';
  const viewParams = timeFilter ? buildGeoServerViewParams(timeFilter) : null;
  const vpParam = viewParams
    ? `&viewparams=${encodeURIComponent(viewParams)}`
    : '';
  return `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:travel_corridors&outputFormat=application/json${filter}${vpParam}`;
}

const DISTRICT_WFS_PROPS =
  'csv_id,amp_code,amp_th,amp_en,pro_code,pro_th,area_sqkm,has_data,population,male_percent,female_percent,male_count,female_count,age_0_14_percent,age_15_24_percent,age_25_59_percent,age_60_plus_percent,age_0_14_count,age_15_24_count,age_25_59_count,age_60_plus_count,daily_entry,daily_exit,sub_districts,center_lng,center_lat';

export function buildDistrictsWmsUrl(
  proCode: string,
  activeTab: MenuTab,
  densityViewMode: 'polygon' | 'circles',
  filter: DemographicFilter,
  timeFilter?: DataTimeFilter,
): string {
  const isOutlineOnly =
    activeTab === 'travel' ||
    (activeTab === 'density' && densityViewMode === 'circles');

  const style = isOutlineOnly
    ? 'geonext:districts_outline_style'
    : activeTab === 'entry-exit'
      ? 'geonext:districts_entry_exit_style'
      : 'geonext:districts_density_style';

  const envParts = isOutlineOnly
    ? [`op:${activeTab === 'travel' ? '0.55' : '0.95'}`]
    : [
      `m:${filter.male ? 1 : 0}`,
      `f:${filter.female ? 1 : 0}`,
      `a0:${filter.age0To14 ? 1 : 0}`,
      `a15:${filter.age15To24 ? 1 : 0}`,
      `a25:${filter.age25To59 ? 1 : 0}`,
      `a60:${filter.age60Plus ? 1 : 0}`,
    ];

  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: 'geonext:districts_population_web',
    styles: style,
    srs: 'EPSG:3857',
    width: '512',
    height: '512',
    format: 'image/png',
    transparent: 'true',
    format_options: 'antialiasing:on',
    cql_filter: proCode === 'ALL' ? 'has_data=true' : `pro_code='${proCode}'`,
    env: envParts.join(';'),
  });

  const viewParams = timeFilter ? buildGeoServerViewParams(timeFilter) : null;
  if (viewParams) {
    params.set('viewparams', viewParams);
  }

  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
}

export function buildDistrictsFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
  proCode: string,
): string {
  return buildWmsFeatureInfoUrl(
    map,
    point,
    'geonext:districts_population_web',
    'geonext:districts_density_style',
    proCode,
  );
}

export function buildProvinceFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
): string {
  return buildWmsFeatureInfoUrl(
    map,
    point,
    'geonext:thailand_provinces',
    'geonext:thailand_provinces_style',
    'ALL',
  );
}

export function buildDistrictsWfsUrl(
  proCode: string,
  timeFilter?: DataTimeFilter,
): string {
  const typeName = 'geonext:districts_population_web';
  const filter =
    proCode === 'ALL'
      ? 'has_data%3Dtrue'
      : encodeURIComponent(`pro_code='${proCode}'`);
  const outputFormat = proCode === 'ALL' ? 'csv' : 'application/json';
  const viewParams = timeFilter ? buildGeoServerViewParams(timeFilter) : null;
  const vpParam = viewParams
    ? `&viewparams=${encodeURIComponent(viewParams)}`
    : '';
  return `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=${typeName}&outputFormat=${outputFormat}&propertyName=${DISTRICT_WFS_PROPS}&cql_filter=${filter}${vpParam}`;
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
      csv_id: row.csv_id ?? '',
      amp_code: row.amp_code ?? '',
      amp_th: row.amp_th ?? '',
      amp_en: row.amp_en ?? '',
      pro_code: row.pro_code ?? '',
      pro_th: row.pro_th ?? '',
      pro_en: row.pro_en ?? '',
      area_sqkm: Number(row.area_sqkm ?? 0),
      has_data: row.has_data === 'true',
      population: Number(row.population ?? 0),
      male_percent: Number(row.male_percent ?? 0),
      female_percent: Number(row.female_percent ?? 0),
      male_count: Number(row.male_count ?? 0),
      female_count: Number(row.female_count ?? 0),
      age_0_14_percent: Number(row.age_0_14_percent ?? 0),
      age_15_24_percent: Number(row.age_15_24_percent ?? 0),
      age_25_59_percent: Number(row.age_25_59_percent ?? 0),
      age_60_plus_percent: Number(row.age_60_plus_percent ?? 0),
      age_0_14_count: Number(row.age_0_14_count ?? 0),
      age_15_24_count: Number(row.age_15_24_count ?? 0),
      age_25_59_count: Number(row.age_25_59_count ?? 0),
      age_60_plus_count: Number(row.age_60_plus_count ?? 0),
      daily_entry: Number(row.daily_entry ?? 0),
      daily_exit: Number(row.daily_exit ?? 0),
      sub_districts: row.sub_districts ?? '',
      center_lng: centerLng,
      center_lat: centerLat,
    };

    features.push({
      type: 'Feature',
      id: row.FID || props.amp_code,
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
  timeFilter?: DataTimeFilter,
): Promise<FeatureCollection<Geometry, GeoServerDistrictProps>> {
  const res = await fetchWithRetry(buildDistrictsWfsUrl(proCode, timeFilter));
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

export function computeCollectionBbox(
  fc: FeatureCollection<Geometry, GeoServerDistrictProps>,
): [[number, number], [number, number]] | null {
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

  for (const f of fc.features) {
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
  const padLng = maxLng - minLng < 0.25 ? 0.14 : 0.08;
  const padLat = maxLat - minLat < 0.25 ? 0.14 : 0.08;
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
  vertical = 72,
  horizontal = 48,
): { top: number; bottom: number; left: number; right: number } {
  const isDesktop =
    typeof window !== 'undefined' && window.innerWidth > 767;

  return {
    top: vertical,
    bottom: isDesktop ? 84 : 110,
    left: isDesktop ? 330 : horizontal,
    right: horizontal,
  };
}
