import type { ExpressionSpecification } from 'maplibre-gl';
import { FIXED_CLUSTER_STOPS, FIXED_TRAVEL_STOPS } from './geoserver';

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

export function buildClusterCircleColorExpr(
  envScale: number,
): ExpressionSpecification {
  const scaled = ['*', ['coalesce', ['get', 'density'], 0], envScale];
  const s = FIXED_CLUSTER_STOPS;
  return [
    'interpolate',
    ['linear'],
    scaled,
    s[0],
    '#e0f2fe',
    s[1],
    '#7dd3fc',
    s[2],
    '#38bdf8',
    s[3],
    '#3b82f6',
    s[4],
    '#6366f1',
    s[5],
    '#7c3aed',
    s[6],
    '#5b21b6',
  ] as unknown as ExpressionSpecification;
}

export function buildClusterCircleRadiusExpr(
  envScale: number,
): ExpressionSpecification {
  const scaled = ['*', ['coalesce', ['get', 'density'], 0], envScale];
  const radiusByDensity = (r1: number, r2: number, r3: number, r4: number) => [
    'step',
    scaled,
    r1,
    300,
    r2,
    1500,
    r3,
    5000,
    r4,
  ];
  return [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    10,
    radiusByDensity(2.0, 2.8, 3.6, 4.5),
    12,
    radiusByDensity(8.0, 11.2, 14.4, 18.0),
    14,
    radiusByDensity(32.0, 44.8, 57.6, 72.0),
  ] as unknown as ExpressionSpecification;
}

export function buildClusterCircleOpacityExpr(
  envScale: number,
): ExpressionSpecification {
  const scaled = ['*', ['coalesce', ['get', 'density'], 0], envScale];
  const byDensity = [
    'interpolate',
    ['linear'],
    scaled,
    100,
    0.35,
    800,
    0.65,
    3000,
    0.82,
    15000,
    0.92,
  ];
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    13.2,
    byDensity,
    14.2,
    0,
  ] as unknown as ExpressionSpecification;
}

export function buildClusterCircleStrokeWidthExpr(
  envScale: number,
): ExpressionSpecification {
  const scaled = ['*', ['coalesce', ['get', 'density'], 0], envScale];
  return [
    'case',
    ['>=', scaled, 500],
    1.2,
    0,
  ] as unknown as ExpressionSpecification;
}
