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
import type { Locale } from '../i18n/types';
import { fetchWithRetry } from './clientCache';
import {
  DEFAULT_MOBILITY_SLICE,
  proCodeToMobilityProvince,
} from './dataSources';
import {
  normalizeDistrictsCollection,
  parseDistrictsWfsCsv,
} from './geoserverParsers';

export const SCOPED_PROVINCE_CODES = ['50', '51', '45'] as const;
const SCOPED_PROVINCES_CQL = `pro_code IN (${SCOPED_PROVINCE_CODES.map((c) => `'${c}'`).join(',')})`;

export type BasemapMode = 'dark' | 'satellite';

const GEOSERVER_BASE_URL =
  process.env.NEXT_PUBLIC_GEOSERVER_PROXY_PATH ?? '/api/geo';

export function resolveSatelliteTileUrl(
  envUrl?: string,
  proxyBase = GEOSERVER_BASE_URL,
): string {
  const trimmed = envUrl?.trim();
  if (trimmed) return trimmed;
  return `${proxyBase.replace(/\/+$/, '')}/tiles/satellite/{z}/{y}/{x}`;
}

export const SATELLITE_TILE_URL = resolveSatelliteTileUrl(
  process.env.NEXT_PUBLIC_SATELLITE_TILE_URL,
);
export const SATELLITE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_SATELLITE_ATTRIBUTION ?? '';

export const LABELS_TILE_URL =
  process.env.NEXT_PUBLIC_LABELS_TILE_URL ??
  `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/wms?service=WMS&version=1.1.1&request=GetMap&layers=${GEOSERVER_LAYERS.labels}&styles=&srs=EPSG:3857&width=512&height=512&format=image/png&transparent=true&buffer=128&format_options=antialiasing:on&bbox={bbox-epsg-3857}`;

export function buildLabelsTileUrl(
  proCode: string,
  locale: Locale = 'th',
): string {
  if (!LABELS_TILE_URL) return '';
  const cql =
    proCode === 'ALL' ? SCOPED_PROVINCES_CQL : `pro_code='${proCode}'`;
  const groupedCql = encodeURIComponent(`${cql};${cql};${cql}`);
  const lang = locale === 'en' ? 'en' : 'th';
  const sep = LABELS_TILE_URL.includes('?') ? '&' : '?';
  return `${LABELS_TILE_URL}${sep}cql_filter=${groupedCql}&env=lang:${lang}`;
}

export const GEOSERVER_PROVINCES_WFS_URL = `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=${GEOSERVER_LAYERS.provinces}&outputFormat=application/json&propertyName=pro_code,pro_th,pro_en&cql_filter=${encodeURIComponent(SCOPED_PROVINCES_CQL)}`;

export const FIXED_POPULATION_STOPS = [
  0, 2000, 5000, 10000, 18000, 30000, 45000, 65000,
];
export const FIXED_HOTSPOT_STOPS = [50, 150, 400, 1200, 4000, 15000, 50000];
export const FIXED_ENTRY_EXIT_STOPS = [-6000, -3000, -1000, 0, 1000, 3000, 6000];
export const FIXED_TRAVEL_STOPS = [0, 1000, 3000, 10000, 40000];

const DISTRICT_WFS_PROPS =
  'fid,tam_code,amp_code,pro_code,tam_th,amp_th,pro_th,tam_en,amp_en,pro_en,area_sqkm,has_data,has_grid_data,has_od_data,migration,month,population,daily_entry,daily_exit,male_count,female_count,male_percent,female_percent,age_lessthan_18,age_18to25,age_26to35,age_36to45,age_46to60,age_morethan_60,age_lessthan_18_percent,age_18to25_percent,age_26to35_percent,age_36to45_percent,age_46to60_percent,age_morethan_60_percent,affordability_veryhigh,affordability_high,affordability_medium,affordability_low,affordability_veryhigh_percent,affordability_high_percent,affordability_medium_percent,affordability_low_percent,center_lng,center_lat';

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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/wms?${params.toString()}`;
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
    viewparamParts.push(...buildDemographicEnvParts(filter));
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
  const cql = buildHotspotsCqlFilter(
    filter ? 1 : envScale,
    minDensity,
    isZoomedOut,
  );
  if (cql) {
    params.set('cql_filter', cql);
  }
  if (!filter && Math.abs(envScale - 1) > 0.005) {
    params.set('env', `scale:${envScale.toFixed(2)}`);
  }
  params.set('v', '1');
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
}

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

  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/wms?${params.toString()}&bbox={bbox-epsg-3857}`;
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
}

export async function fetchDistrictsCollection(
  proCode: string,
  slice: MobilitySliceState = DEFAULT_MOBILITY_SLICE,
  migrationParam: MigrationType = 'present',
  signal?: AbortSignal,
): Promise<FeatureCollection<Geometry, GeoServerDistrictProps>> {
  const res = await fetchWithRetry(
    buildDistrictsWfsUrl(proCode, slice, migrationParam),
    signal ? { signal } : undefined,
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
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
  return `${GEOSERVER_BASE_URL}/${GEOSERVER_WORKSPACE}/ows?${params.toString()}`;
}
