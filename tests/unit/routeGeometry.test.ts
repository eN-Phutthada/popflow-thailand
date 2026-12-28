import { describe, expect, it } from 'vitest';
import type { Feature, Geometry } from 'geojson';
import {
  createRouteArrowImage,
  extractFocusedSubdistrictPoint,
  extractRouteEndpoints,
  selectTopRouteIds,
} from '../../app/utils/routeGeometry';

function makeRoute(
  id: string,
  commuters: number,
  fromName: string,
  toName: string,
  coords: [number, number][] = [
    [98.9, 18.7],
    [99.0, 18.8],
  ],
): Feature<Geometry> {
  return {
    type: 'Feature',
    id,
    geometry: {
      type: 'LineString',
      coordinates: coords,
    },
    properties: {
      id,
      commuters,
      from_th: fromName,
      to_th: toName,
    },
  };
}

describe('routeGeometry utilities', () => {
  it('extracts origin and destination points from LineString', () => {
    const route = makeRoute('r1', 1200, 'ในเมือง', 'บ้านกลาง', [
      [99.0, 18.5],
      [99.02, 18.52],
      [99.05, 18.55],
    ]);

    const fc = extractRouteEndpoints(route, 'ในเมือง', 'บ้านกลาง');
    expect(fc.features).toHaveLength(2);
    expect(fc.features[0].geometry.coordinates).toEqual([99.0, 18.5]);
    expect(fc.features[0].properties.role).toBe('origin');
    expect(fc.features[0].properties.label).toBe('ต้นทาง: ในเมือง');
    expect(fc.features[1].geometry.coordinates).toEqual([99.05, 18.55]);
    expect(fc.features[1].properties.role).toBe('destination');
    expect(fc.features[1].properties.label).toBe('ปลายทาง: บ้านกลาง');
  });

  it('supports localized English labels for route endpoints and focus marker', () => {
    const route = makeRoute('r1', 1200, 'ในเมือง', 'บ้านกลาง', [
      [99.0, 18.5],
      [99.05, 18.55],
    ]);

    const endpointsFc = extractRouteEndpoints(route, 'Nai Mueang', 'Ban Klang', {
      originPrefix: 'Origin',
      destinationPrefix: 'Destination',
    });
    expect(endpointsFc.features[0].properties.label).toBe('Origin: Nai Mueang');
    expect(endpointsFc.features[1].properties.label).toBe(
      'Destination: Ban Klang',
    );

    const focusFc = extractFocusedSubdistrictPoint(
      [route],
      'ในเมือง',
      null,
      'Nai Mueang',
      'Focus',
    );
    expect(focusFc.features).toHaveLength(1);
    expect(focusFc.features[0].properties.role).toBe('focus');
    expect(focusFc.features[0].properties.label).toBe('Focus: Nai Mueang');
  });

  it('extracts endpoints across MultiLineString segments', () => {
    const route: Feature<Geometry> = {
      type: 'Feature',
      geometry: {
        type: 'MultiLineString',
        coordinates: [
          [
            [98.91, 18.71],
            [98.92, 18.72],
          ],
          [
            [98.93, 18.73],
            [98.99, 18.79],
          ],
        ],
      },
      properties: {},
    };

    const fc = extractRouteEndpoints(route, 'A', 'B');
    expect(fc.features).toHaveLength(2);
    expect(fc.features[0].geometry.coordinates).toEqual([98.91, 18.71]);
    expect(fc.features[1].geometry.coordinates).toEqual([98.99, 18.79]);
  });

  it('returns null from selectTopRouteIds when limit is 0 and no focus', () => {
    const routes = [makeRoute('r1', 100, 'A', 'B')];
    expect(selectTopRouteIds(routes, 0, 1, 0, null)).toBeNull();
  });

  it('caps routes by Top-N descending commuters after minCommuters and multiplier', () => {
    const routes = [
      makeRoute('r1', 500, 'A', 'B'),
      makeRoute('r2', 3000, 'B', 'C'),
      makeRoute('r3', 1500, 'C', 'D'),
      makeRoute('r4', 2000, 'A', 'D'),
    ];
    const top2 = selectTopRouteIds(routes, 2, 1, 1000, null);
    expect(top2).toEqual(new Set(['r2', 'r4']));

    const scaled = selectTopRouteIds(routes, 5, 0.5, 900, null);
    expect(scaled).toEqual(new Set(['r2', 'r4']));
  });

  it('filters routes connected to focusedSubdistrict and direction', () => {
    const routes = [
      makeRoute('r1', 1000, 'ในเมือง', 'บ้านกลาง'),
      makeRoute('r2', 2000, 'ป่าสัก', 'ศรีบัวบาน'),
      makeRoute('r3', 500, 'ศรีบัวบาน', 'ในเมือง'),
    ];
    expect(selectTopRouteIds(routes, 0, 1, 0, 'ในเมือง', 'all')).toEqual(
      new Set(['r1', 'r3']),
    );
    expect(selectTopRouteIds(routes, 0, 1, 0, 'ในเมือง', 'out')).toEqual(
      new Set(['r1']),
    );
    expect(selectTopRouteIds(routes, 0, 1, 0, 'ในเมือง', 'in')).toEqual(
      new Set(['r3']),
    );
  });

  it('builds a non-empty RGBA arrow buffer', () => {
    const img = createRouteArrowImage(24);
    expect(img.width).toBe(24);
    expect(img.height).toBe(24);
    expect(img.data.byteLength).toBe(24 * 24 * 4);
    const opaquePixels = Array.from(img.data).filter(
      (v, i) => i % 4 === 3 && v > 0,
    ).length;
    expect(opaquePixels).toBeGreaterThan(20);
  });
});
