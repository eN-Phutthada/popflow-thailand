import type { ExpressionSpecification } from 'maplibre-gl';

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
  return [
    'interpolate',
    ['linear'],
    scaled,
    0,
    '#38bdf8',
    20000,
    '#3b82f6',
    50000,
    '#a855f7',
    90000,
    '#f43f5e',
    120000,
    '#e11d48',
  ] as unknown as ExpressionSpecification;
}

export function buildTravelLineWidthExpr(
  multiplier: number,
  isCasing: boolean,
): ExpressionSpecification {
  const scaled = ['*', ['coalesce', ['get', 'commuters'], 0], multiplier];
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
    0,
    widths[0],
    20000,
    widths[1],
    50000,
    widths[2],
    90000,
    widths[3],
    120000,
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
