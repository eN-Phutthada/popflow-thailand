import type { Feature, FeatureCollection, Geometry, Point } from 'geojson';

interface RouteEndpointProps {
  role: 'origin' | 'destination' | 'focus';
  name: string;
  label: string;
}

interface RouteLineProperties {
  id?: string | number;
  commuters?: number;
  from_th?: string;
  to_th?: string;
  from_name?: string;
  to_name?: string;
}

export interface RouteEndpointLabels {
  originPrefix?: string;
  destinationPrefix?: string;
}

/**
 * Extract the origin (first) and destination (last) coordinates from a route feature.
 */
export function extractRouteEndpoints(
  feature: Feature<Geometry> | null | undefined,
  fromName: string,
  toName: string,
  labels?: RouteEndpointLabels,
): FeatureCollection<Point, RouteEndpointProps> {
  if (!feature?.geometry) {
    return { type: 'FeatureCollection', features: [] };
  }

  let coords: [number, number][] = [];
  if (feature.geometry.type === 'LineString') {
    coords = feature.geometry.coordinates as [number, number][];
  } else if (feature.geometry.type === 'MultiLineString') {
    const parts = feature.geometry.coordinates as [number, number][][];
    for (const part of parts) {
      if (part.length > 0) {
        coords = coords.concat(part);
      }
    }
  }

  if (coords.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }

  const originCoord = coords[0];
  const destCoord = coords[coords.length - 1];
  const originPrefix = labels?.originPrefix ?? 'ต้นทาง';
  const destinationPrefix = labels?.destinationPrefix ?? 'ปลายทาง';
  const safeFrom = fromName.trim() || originPrefix;
  const safeTo = toName.trim() || destinationPrefix;

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: originCoord },
        properties: {
          role: 'origin',
          name: safeFrom,
          label: `${originPrefix}: ${safeFrom}`,
        },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: destCoord },
        properties: {
          role: 'destination',
          name: safeTo,
          label: `${destinationPrefix}: ${safeTo}`,
        },
      },
    ],
  };
}

export type TravelFocusDirection = 'all' | 'in' | 'out';

/**
 * Select route IDs matching optional subdistrict focus, minimum commuters, and Top-N cap.
 * Returns null if all routes should be shown without an ID filter.
 */
export function selectTopRouteIds(
  features: Feature<Geometry>[],
  limit: number,
  multiplier: number,
  minCommuters: number,
  focusedSubdistrict: string | null = null,
  focusDirection: TravelFocusDirection = 'all',
): Set<string> | null {
  const focus = focusedSubdistrict?.trim() || null;
  if (limit <= 0 && !focus) {
    return null;
  }

  const scored: Array<{ id: string; value: number }> = [];
  for (const f of features) {
    const p = (f.properties ?? {}) as RouteLineProperties;
    const id = String(p.id ?? f.id ?? '');
    if (!id) continue;

    if (focus) {
      const fromLabel = String(p.from_th || p.from_name || '').trim();
      const toLabel = String(p.to_th || p.to_name || '').trim();
      const matches =
        focusDirection === 'in'
          ? toLabel === focus
          : focusDirection === 'out'
            ? fromLabel === focus
            : fromLabel === focus || toLabel === focus;
      if (!matches) {
        continue;
      }
    }

    const value = Number(p.commuters ?? 0) * multiplier;
    if (minCommuters > 0 && value < minCommuters) {
      continue;
    }

    scored.push({ id, value });
  }

  scored.sort((a, b) => b.value - a.value);
  const sliced = limit > 0 ? scored.slice(0, limit) : scored;
  return new Set(sliced.map((item) => item.id));
}

/**
 * Build a crisp right-pointing directional arrow icon (RGBA buffer) for MapLibre line symbols.
 */
export function createRouteArrowImage(size = 24): {
  width: number;
  height: number;
  data: Uint8Array;
} {
  const data = new Uint8Array(size * size * 4);
  const half = size / 2;

  const insideChevron = (x: number, y: number, pad: number): boolean => {
    const nx = (x - half) / half; // -1..1
    const ny = Math.abs(y - half) / half; // 0..1
    const tip = 0.72 + pad;
    const tail = -0.35 - pad;
    const backOffset = 0.25 + pad;
    if (nx > tip || nx < tail) return false;
    const maxY = (tip - nx) * 0.78;
    if (ny > maxY) return false;
    // Slight notch at back for a sleek directional arrowhead
    const notch = -0.05 - pad + ny * 0.45;
    if (nx < notch - backOffset * 0.2) return false;
    return true;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const inFill = insideChevron(x + 0.5, y + 0.5, 0);
      const inStroke = !inFill && insideChevron(x + 0.5, y + 0.5, 0.14);
      if (inFill) {
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = 255;
      } else if (inStroke) {
        data[idx] = 15;
        data[idx + 1] = 23;
        data[idx + 2] = 42;
        data[idx + 3] = 215;
      }
    }
  }

  return { width: size, height: size, data };
}

/**
 * Find a representative coordinate for a focused subdistrict from route endpoints.
 */
export function extractFocusedSubdistrictPoint(
  features: Feature<Geometry>[],
  focusedSubdistrict: string | null,
  fallbackCenter?: [number, number] | null,
  displayName?: string,
  focusPrefix = 'โฟกัส',
): FeatureCollection<Point, RouteEndpointProps> {
  const focus = focusedSubdistrict?.trim();
  if (!focus) {
    return { type: 'FeatureCollection', features: [] };
  }

  let coord: [number, number] | null = null;
  for (const f of features) {
    const p = (f.properties ?? {}) as RouteLineProperties;
    const fromLabel = String(p.from_th || p.from_name || '').trim();
    const toLabel = String(p.to_th || p.to_name || '').trim();
    if (fromLabel !== focus && toLabel !== focus) continue;

    let coords: [number, number][] = [];
    if (f.geometry?.type === 'LineString') {
      coords = f.geometry.coordinates as [number, number][];
    } else if (f.geometry?.type === 'MultiLineString') {
      for (const part of f.geometry.coordinates as [number, number][][]) {
        coords = coords.concat(part);
      }
    }
    if (coords.length >= 2) {
      coord = fromLabel === focus ? coords[0] : coords[coords.length - 1];
      break;
    }
  }

  if (!coord) {
    coord = fallbackCenter ?? null;
  }

  if (!coord) {
    return { type: 'FeatureCollection', features: [] };
  }

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: coord },
        properties: {
          role: 'focus',
          name: focus,
          label: `${focusPrefix}: ${displayName?.trim() || focus}`,
        },
      },
    ],
  };
}
