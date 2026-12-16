import type { Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeoServerDistrictProps } from '../types/geo';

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

export const GEOSERVER_BASE_URL = process.env.NEXT_PUBLIC_GEOSERVER_URL ?? 'http://localhost:8080/geoserver';
export const SATELLITE_TILE_URL = process.env.NEXT_PUBLIC_SATELLITE_TILE_URL ??
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export const LABELS_TILE_URL = process.env.NEXT_PUBLIC_LABELS_TILE_URL ?? '';

export const GEOSERVER_PROVINCES_WFS_URL = `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:thailand_provinces&outputFormat=application/json&propertyName=pro_code,pro_th,pro_en`;

export const GEOSERVER_BASEMAP_WMS_URL = `${GEOSERVER_BASE_URL}/geonext/wms?service=WMS&version=1.1.1&request=GetMap&layers=geonext:basemap&bbox={bbox-epsg-3857}&width=256&height=256&srs=EPSG:3857&format=image/png&transparent=true`;

export const FIXED_POPULATION_STOPS = [0, 30000, 60000, 90000, 120000, 150000, 180000,];
export const FIXED_HOTSPOT_STOPS = [1000, 5000, 12000, 22000, 35000, 65000];
export const FIXED_ENTRY_EXIT_STOPS = [-15000, -8000, -3000, 0, 3000, 8000, 15000,];
export const FIXED_TRAVEL_STOPS = [0, 20000, 50000, 90000, 120000];

export function buildHotspotsWmsUrl(proCode: string, envScale = 1): string {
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
    buffer: '512',
    format_options: 'antialiasing:on',
  });
  if (proCode !== 'ALL') {
    params.set('cql_filter', `pro_code='${proCode}'`);
  }
  if (Math.abs(envScale - 1) > 0.005) {
    params.set('env', `scale:${envScale.toFixed(2)}`);
  }
  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
}

export function buildHotspotsFeatureInfoUrl(
  map: MapLibreMap,
  point: { x: number; y: number },
  proCode: string,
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
    layers: 'geonext:population_hotspots',
    query_layers: 'geonext:population_hotspots',
    styles: 'geonext:population_hotspots_style',
    srs: 'EPSG:4326',
    bbox,
    width: String(width),
    height: String(height),
    x: String(x),
    y: String(y),
    info_format: 'application/json',
    feature_count: '1',
  });
  if (proCode !== 'ALL') {
    params.set('cql_filter', `pro_code='${proCode}'`);
  }
  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}`;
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

export function buildTravelCorridorsMvtUrl(proCode?: string): string {
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: 'geonext:travel_corridors',
    srs: 'EPSG:3857',
    width: '512',
    height: '512',
    format: 'application/vnd.mapbox-vector-tile',
    buffer: '32',
  });
  if (proCode && proCode !== 'ALL') {
    params.set('cql_filter', `pro_code='${proCode}'`);
  }
  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
}

const DISTRICT_WFS_PROPS =
  'csv_id,amp_code,amp_th,amp_en,pro_code,pro_th,area_sqkm,has_data,population,male_percent,female_percent,male_count,female_count,age_0_14_percent,age_15_24_percent,age_25_59_percent,age_60_plus_percent,age_0_14_count,age_15_24_count,age_25_59_count,age_60_plus_count,daily_entry,daily_exit,sub_districts,center_lng,center_lat';

export function buildDistrictsMvtUrl(proCode: string): string {
  if (proCode === 'ALL') {
    return `${GEOSERVER_BASE_URL}/gwc/service/wmts?REQUEST=GetTile&SERVICE=WMTS&VERSION=1.0.0&LAYER=geonext:districts_mvt&STYLE=&TILEMATRIX={z}&TILEMATRIXSET=WebMercatorQuad&FORMAT=application/vnd.mapbox-vector-tile&TILECOL={x}&TILEROW={y}`;
  }

  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: 'geonext:districts_mvt',
    srs: 'EPSG:3857',
    width: '512',
    height: '512',
    format: 'application/vnd.mapbox-vector-tile',
    buffer: '16',
    cql_filter: `pro_code='${proCode}'`,
  });
  return `${GEOSERVER_BASE_URL}/geonext/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
}

export function buildDistrictsWfsUrl(proCode: string): string {
  const typeName = 'geonext:districts_population_web';
  const filter =
    proCode === 'ALL'
      ? 'has_data%3Dtrue'
      : encodeURIComponent(`pro_code='${proCode}'`);
  return `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=${typeName}&outputFormat=application/json&propertyName=${DISTRICT_WFS_PROPS}&cql_filter=${filter}`;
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
