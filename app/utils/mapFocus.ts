import type { Geometry, Position } from 'geojson';
import type { PaddingOptions } from 'maplibre-gl';

export type LngLatBoundsTuple = [[number, number], [number, number]];

export type FocusTargetGeometry =
  | {
      kind: 'point';
      lng: number;
      lat: number;
      minZoom: number;
    }
  | {
      kind: 'bounds';
      bounds: LngLatBoundsTuple;
      maxZoom: number;
    };

function isValidLngLat(lng: number, lat: number): boolean {
  return (
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

function extendWithPosition(
  acc: { minLng: number; minLat: number; maxLng: number; maxLat: number },
  pos: Position,
): void {
  const lng = Number(pos[0]);
  const lat = Number(pos[1]);
  if (!isValidLngLat(lng, lat)) return;
  if (lng < acc.minLng) acc.minLng = lng;
  if (lat < acc.minLat) acc.minLat = lat;
  if (lng > acc.maxLng) acc.maxLng = lng;
  if (lat > acc.maxLat) acc.maxLat = lat;
}

function walkGeometry(
  geometry: Geometry,
  acc: { minLng: number; minLat: number; maxLng: number; maxLat: number },
): void {
  switch (geometry.type) {
    case 'Point':
      extendWithPosition(acc, geometry.coordinates);
      break;
    case 'MultiPoint':
    case 'LineString':
      for (const pos of geometry.coordinates) extendWithPosition(acc, pos);
      break;
    case 'MultiLineString':
    case 'Polygon':
      for (const ring of geometry.coordinates) {
        for (const pos of ring) extendWithPosition(acc, pos);
      }
      break;
    case 'MultiPolygon':
      for (const poly of geometry.coordinates) {
        for (const ring of poly) {
          for (const pos of ring) extendWithPosition(acc, pos);
        }
      }
      break;
    case 'GeometryCollection':
      for (const child of geometry.geometries) walkGeometry(child, acc);
      break;
  }
}

export function computeGeometryBounds(
  geometry: Geometry | null | undefined,
): LngLatBoundsTuple | null {
  if (!geometry) return null;
  const acc = {
    minLng: Infinity,
    minLat: Infinity,
    maxLng: -Infinity,
    maxLat: -Infinity,
  };
  walkGeometry(geometry, acc);
  if (!Number.isFinite(acc.minLng) || !Number.isFinite(acc.minLat)) return null;
  return [
    [acc.minLng, acc.minLat],
    [acc.maxLng, acc.maxLat],
  ];
}

export function boundsFromCoordinates(
  coords: ReadonlyArray<[number, number]>,
): LngLatBoundsTuple | null {
  const acc = {
    minLng: Infinity,
    minLat: Infinity,
    maxLng: -Infinity,
    maxLat: -Infinity,
  };
  for (const pos of coords) {
    extendWithPosition(acc, pos);
  }
  if (!Number.isFinite(acc.minLng) || !Number.isFinite(acc.minLat)) return null;
  return [
    [acc.minLng, acc.minLat],
    [acc.maxLng, acc.maxLat],
  ];
}

export function mergeBounds(
  items: ReadonlyArray<LngLatBoundsTuple | null | undefined>,
): LngLatBoundsTuple | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const item of items) {
    if (!item) continue;
    const [[swLng, swLat], [neLng, neLat]] = item;
    if (!isValidLngLat(swLng, swLat) || !isValidLngLat(neLng, neLat)) continue;
    if (swLng < minLng) minLng = swLng;
    if (swLat < minLat) minLat = swLat;
    if (neLng > maxLng) maxLng = neLng;
    if (neLat > maxLat) maxLat = neLat;
  }

  if (!Number.isFinite(minLng) || !Number.isFinite(minLat)) return null;
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

export function isValidBoundsTuple(bounds: LngLatBoundsTuple): boolean {
  const [[swLng, swLat], [neLng, neLat]] = bounds;
  return (
    isValidLngLat(swLng, swLat) &&
    isValidLngLat(neLng, neLat) &&
    swLng <= neLng &&
    swLat <= neLat
  );
}

/**
 * Returns true when the focused target does not intersect the current map viewport.
 * Non-finite coordinates return false so floating controls never flicker spuriously.
 */
export function isTargetOutsideViewport(
  target: FocusTargetGeometry | null | undefined,
  viewport: LngLatBoundsTuple | null | undefined,
): boolean {
  if (!target || !viewport || !isValidBoundsTuple(viewport)) return false;

  const [[vpMinLng, vpMinLat], [vpMaxLng, vpMaxLat]] = viewport;

  if (target.kind === 'point') {
    if (!isValidLngLat(target.lng, target.lat)) return false;
    return (
      target.lng < vpMinLng ||
      target.lng > vpMaxLng ||
      target.lat < vpMinLat ||
      target.lat > vpMaxLat
    );
  }

  if (!isValidBoundsTuple(target.bounds)) return false;
  const [[tMinLng, tMinLat], [tMaxLng, tMaxLat]] = target.bounds;
  return (
    tMaxLng < vpMinLng ||
    tMinLng > vpMaxLng ||
    tMaxLat < vpMinLat ||
    tMinLat > vpMaxLat
  );
}

/**
 * Computes safe map padding when focusing a selected target so it clears
 * desktop side panels, short-landscape floating cards, and mobile bottom sheets.
 */
export function getFocusMapPadding(
  viewportWidth: number,
  viewportHeight: number,
): PaddingOptions {
  if (viewportHeight <= 520) {
    return {
      top: 44,
      bottom: 88,
      left: Math.min(240, Math.round(viewportWidth * 0.36)),
      right: Math.min(308, Math.round(viewportWidth * 0.46)),
    };
  }

  if (viewportWidth < 768) {
    return {
      top: 152,
      bottom: Math.min(380, Math.round(viewportHeight * 0.44)),
      left: 28,
      right: 56,
    };
  }

  if (viewportWidth < 1024) {
    return {
      top: 64,
      bottom: 96,
      left: 304,
      right: 316,
    };
  }

  return {
    top: 64,
    bottom: 96,
    left: 316,
    right: 416,
  };
}
