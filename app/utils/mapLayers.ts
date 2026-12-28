import type {
  ExpressionSpecification,
  Map as MapLibreMap,
  PaddingOptions,
} from 'maplibre-gl';
import { computeHotspotRadiusMeters } from '../config/map.config';
import { FIXED_HOTSPOT_STOPS, FIXED_TRAVEL_STOPS } from './geoserver';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getMotionDuration(
  durationMs: number,
  softwareWebGL: boolean,
): number {
  if (softwareWebGL || prefersReducedMotion()) return 0;
  return durationMs;
}

/**
 * Moves the MapLibre camera smoothly: uses `jumpTo` when reduced-motion or
 * Software WebGL is active, `easeTo` for short local hops, and `flyTo` for
 * longer distances.
 */
export function moveCameraSmooth(
  map: MapLibreMap,
  options: {
    center: [number, number];
    zoom: number;
    duration?: number;
    padding?: PaddingOptions;
    easing?: (t: number) => number;
  },
  softwareWebGL: boolean,
): void {
  const duration = getMotionDuration(options.duration ?? 900, softwareWebGL);
  if (duration === 0) {
    map.jumpTo({
      center: options.center,
      zoom: options.zoom,
      padding: options.padding,
    });
    return;
  }

  const currentCenter = map.getCenter();
  const isShortHop =
    Math.abs(currentCenter.lng - options.center[0]) < 0.15 &&
    Math.abs(currentCenter.lat - options.center[1]) < 0.15 &&
    map.getZoom() >= 10.5;

  if (isShortHop) {
    map.easeTo({
      center: options.center,
      zoom: options.zoom,
      padding: options.padding,
      duration: Math.min(duration, 650),
      easing: options.easing,
    });
    return;
  }

  map.flyTo({
    center: options.center,
    zoom: options.zoom,
    padding: options.padding,
    curve: 1.15,
    speed: 1.1,
    duration,
    easing: options.easing,
  });
}

export function isSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl || !('getParameter' in gl)) return false;
    const webgl = gl as WebGLRenderingContext;
    const dbg = webgl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      (dbg ? webgl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null) ??
      webgl.getParameter(webgl.RENDERER) ??
      '',
    );
    return /swiftshader|llvmpipe|software|microsoft basic render/i.test(
      renderer,
    );
  } catch {
    return false;
  }
}

export function buildTravelLineColorExpr(
  multiplier: number,
): ExpressionSpecification {
  const scaled = ['*', ['coalesce', ['get', 'commuters'], 0], multiplier];
  const s = FIXED_TRAVEL_STOPS;
  return [
    'interpolate',
    ['linear'],
    scaled,
    s[0],
    '#38bdf8',
    s[1],
    '#3b82f6',
    s[2],
    '#a855f7',
    s[3],
    '#f43f5e',
    s[4],
    '#e11d48',
  ] as unknown as ExpressionSpecification;
}

export function buildTravelLineWidthExpr(
  multiplier: number,
  isCasing: boolean,
): ExpressionSpecification {
  const scaled = ['*', ['coalesce', ['get', 'commuters'], 0], multiplier];
  const s = FIXED_TRAVEL_STOPS;
  const w = isCasing
    ? [
      [2.2, 3.0, 3.8, 4.5, 5.2],
      [3.5, 4.5, 5.5, 6.5, 7.5],
      [5.5, 6.8, 8.2, 9.5, 11.0],
    ]
    : [
      [1.2, 1.8, 2.4, 3.0, 3.6],
      [2.2, 3.0, 3.8, 4.5, 5.2],
      [3.6, 4.8, 5.8, 6.8, 8.0],
    ];
  const byStop = (widths: number[]) => [
    'interpolate',
    ['linear'],
    scaled,
    s[0],
    widths[0],
    s[1],
    widths[1],
    s[2],
    widths[2],
    s[3],
    widths[3],
    s[4],
    widths[4],
  ];
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    10,
    byStop(w[0]),
    12,
    byStop(w[1]),
    14,
    byStop(w[2]),
  ] as unknown as ExpressionSpecification;
}

/**
 * Builds a zoom-dependent MapLibre circle-radius expression that matches the
 * GeoServer SLD ScaleDenominator breakpoints for selected 100m grid hotspots.
 */
export function buildHotspotHighlightRadiusExpr(
  density: number,
  lat: number,
): ExpressionSpecification {
  const d = Math.max(0, density);
  const farStops = [...FIXED_HOTSPOT_STOPS, 150000, 300000];
  const interpPx = (stops: readonly number[], sizes: readonly number[]) => {
    if (d >= stops[stops.length - 1]) return sizes[sizes.length - 1];
    if (d <= stops[0]) return sizes[0];
    for (let i = 0; i < stops.length - 1; i++) {
      if (d >= stops[i] && d <= stops[i + 1]) {
        const t = (d - stops[i]) / (stops[i + 1] - stops[i]);
        return sizes[i] + t * (sizes[i + 1] - sizes[i]);
      }
    }
    return sizes[0];
  };
  const rFar =
    interpPx(farStops, [1.5, 2.0, 2.8, 4.2, 6.5, 10.0, 15.0, 26.0, 36.7]) / 2 +
    0.5;
  const rMid =
    interpPx(farStops, [1.5, 2.0, 2.8, 4.2, 7.0, 12.0, 22.0, 36.0, 48.0]) / 2 +
    0.5;

  const radiusMeters = computeHotspotRadiusMeters(d);
  const cosLat = Math.cos((lat * Math.PI) / 180);
  // Match GeoServer SLD ScaleDenominator breakpoints (0.00028 m/px, 512px MapLibre tiles)
  const mPerPxZoom0 = 78271.51696 * cosLat;
  const zMid = Math.log2(mPerPxZoom0 / (60000 * 0.00028));
  const zMeter = Math.log2(mPerPxZoom0 / (20000 * 0.00028));
  const rAtMeter = radiusMeters / (mPerPxZoom0 / Math.pow(2, zMeter));
  const rAt18 = radiusMeters / (mPerPxZoom0 / Math.pow(2, 18));

  return [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    10,
    rFar,
    zMid - 0.01,
    rFar,
    zMid,
    rMid,
    zMeter - 0.01,
    rMid,
    zMeter,
    rAtMeter + 0,
    18,
    rAt18 + 0,
  ] as unknown as ExpressionSpecification;
}

/**
 * Updates the GPU-side filter on `travel-routes-hover` (which shares
 * `travel-routes-hit-source`) without calling `GeoJSONSource.setData()`.
 */
export function setHoveredRouteFilter(
  map: MapLibreMap | null | undefined,
  routeId: string | number | null,
): void {
  if (!map || !map.getLayer('travel-routes-hover')) return;
  const normalized = routeId !== null ? String(routeId) : '';
  const target = normalized.length > 0 ? normalized : '__none__';
  map.setFilter('travel-routes-hover', [
    '==',
    ['to-string', ['coalesce', ['get', 'id'], ['id']]],
    target,
  ] as unknown as ExpressionSpecification);
}
