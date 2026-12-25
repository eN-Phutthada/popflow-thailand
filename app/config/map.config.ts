export const DEFAULT_PROVINCE_CODE = '50';

export const GEOSERVER_WORKSPACE =
  process.env.NEXT_PUBLIC_GEOSERVER_WORKSPACE ?? 'geonext';

export const GEOSERVER_LAYERS = {
  labels: `${GEOSERVER_WORKSPACE}:labels`,
  provinces: `${GEOSERVER_WORKSPACE}:thailand_provinces`,
  migration: `${GEOSERVER_WORKSPACE}:mobility_migration`,
  migrationMonthly: `${GEOSERVER_WORKSPACE}:mobility_migration_monthly`,
  odTrips: `${GEOSERVER_WORKSPACE}:mobility_od_trips`,
  odHourly: `${GEOSERVER_WORKSPACE}:mobility_od_hourly`,
  gridHourly: `${GEOSERVER_WORKSPACE}:mobility_grid_hourly`,
  densityGrid: `${GEOSERVER_WORKSPACE}:mobility_density_grid`,
} as const;

export const GEOSERVER_STYLES = {
  populationHotspots: `${GEOSERVER_WORKSPACE}:population_hotspots_style`,
  travelCorridors: `${GEOSERVER_WORKSPACE}:travel_corridors_style`,
  districtsOutline: `${GEOSERVER_WORKSPACE}:districts_outline_style`,
  districtsEntryExit: `${GEOSERVER_WORKSPACE}:districts_entry_exit_style`,
  districtsDensity: `${GEOSERVER_WORKSPACE}:districts_density_style`,
  provinces: `${GEOSERVER_WORKSPACE}:thailand_provinces_style`,
} as const;

export const MAP_DEFAULTS = {
  center: [98.985, 18.788] as [number, number],
  zoom: 11.4,
  minZoom: 10,
  maxZoom: 16,
  thailandMaxBounds: [
    [97.0, 5.5],
    [106.0, 21.0],
  ] as [[number, number], [number, number]],
  provincePanMarginDeg: 0.45,
  hotspotZoomOutThreshold: 12.5,
  hoverDebounceMs: 150,
  vectorTransitionMs: 150,
  wfsRateLimitMax: 120,
  wfsRateLimitWindowMs: 60_000,
  proxyTimeoutMs: 15_000,
  maxDensityGridWfsFeatures: 50,
} as const;

export const CACHE_LIMITS = {
  provinces: 24,
  travelRoutes: 24,
  hotspots: 32,
  hourlyTrend: 48,
  monthlyTrend: 48,
} as const;

const HOTSPOT_METER_STOPS = [
  50, 150, 400, 1200, 4000, 15000, 50000, 150000, 300000,
] as const;
const HOTSPOT_METER_RADII = [
  6, 6, 8.5, 14.7, 26.85, 51.95, 130, 210, 280,
] as const;

export function computeHotspotRadiusMeters(density: number): number {
  const d = Math.max(0, density);
  if (d <= HOTSPOT_METER_STOPS[0]) return HOTSPOT_METER_RADII[0];
  const lastIdx = HOTSPOT_METER_STOPS.length - 1;
  if (d >= HOTSPOT_METER_STOPS[lastIdx]) return HOTSPOT_METER_RADII[lastIdx];
  for (let i = 0; i < lastIdx; i += 1) {
    const lo = HOTSPOT_METER_STOPS[i];
    const hi = HOTSPOT_METER_STOPS[i + 1];
    if (d >= lo && d <= hi) {
      const t = (d - lo) / (hi - lo);
      return (
        HOTSPOT_METER_RADII[i] +
        t * (HOTSPOT_METER_RADII[i + 1] - HOTSPOT_METER_RADII[i])
      );
    }
  }
  return HOTSPOT_METER_RADII[0];
}
