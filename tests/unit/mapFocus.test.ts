import { describe, expect, it } from 'vitest';
import type { Geometry } from 'geojson';
import {
  boundsFromCoordinates,
  clampMapPadding,
  computeGeometryBounds,
  getFocusMapPadding,
  isTargetOutsideViewport,
  type LngLatBoundsTuple,
  mergeBounds,
} from '../../app/utils/mapFocus';

describe('mapFocus utilities', () => {
  it('computes bounding boxes across Polygon, MultiPolygon, and LineString geometries', () => {
    const polygon: Geometry = {
      type: 'Polygon',
      coordinates: [
        [
          [98.9, 18.75],
          [98.98, 18.75],
          [98.98, 18.82],
          [98.9, 18.82],
          [98.9, 18.75],
        ],
      ],
    };
    expect(computeGeometryBounds(polygon)).toEqual([
      [98.9, 18.75],
      [98.98, 18.82],
    ]);

    const multiPolygon: Geometry = {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [99.0, 18.5],
            [99.1, 18.6],
            [99.0, 18.6],
            [99.0, 18.5],
          ],
        ],
        [
          [
            [99.2, 18.4],
            [99.3, 18.45],
            [99.2, 18.45],
            [99.2, 18.4],
          ],
        ],
      ],
    };
    expect(computeGeometryBounds(multiPolygon)).toEqual([
      [99.0, 18.4],
      [99.3, 18.6],
    ]);

    expect(computeGeometryBounds(null)).toBeNull();
  });

  it('builds and merges bounds while ignoring null or invalid entries', () => {
    const a = boundsFromCoordinates([
      [98.9, 18.7],
      [98.95, 18.75],
    ]);
    const b = boundsFromCoordinates([
      [99.05, 18.8],
      [99.1, 18.85],
    ]);
    expect(mergeBounds([a, null, undefined, b])).toEqual([
      [98.9, 18.7],
      [99.1, 18.85],
    ]);
    expect(boundsFromCoordinates([])).toBeNull();
    expect(mergeBounds([null, undefined])).toBeNull();
  });

  it('detects whether a point target is inside or outside the viewport', () => {
    const viewport: LngLatBoundsTuple = [
      [98.8, 18.7],
      [99.1, 18.9],
    ];

    expect(
      isTargetOutsideViewport(
        { kind: 'point', lng: 98.95, lat: 18.8, minZoom: 14.5 },
        viewport,
      ),
    ).toBe(false);

    expect(
      isTargetOutsideViewport(
        { kind: 'point', lng: 100.5, lat: 13.75, minZoom: 14.5 },
        viewport,
      ),
    ).toBe(true);

    expect(
      isTargetOutsideViewport(
        { kind: 'point', lng: Number.NaN, lat: 18.8, minZoom: 14.5 },
        viewport,
      ),
    ).toBe(false);
  });

  it('detects whether a bounds target intersects or lies outside the viewport', () => {
    const viewport: LngLatBoundsTuple = [
      [98.8, 18.7],
      [99.1, 18.9],
    ];

    // Fully inside
    expect(
      isTargetOutsideViewport(
        {
          kind: 'bounds',
          bounds: [
            [98.85, 18.75],
            [99.0, 18.85],
          ],
          maxZoom: 13.5,
        },
        viewport,
      ),
    ).toBe(false);

    // Partially overlapping edge -> still visible
    expect(
      isTargetOutsideViewport(
        {
          kind: 'bounds',
          bounds: [
            [99.05, 18.85],
            [99.3, 19.1],
          ],
          maxZoom: 13.5,
        },
        viewport,
      ),
    ).toBe(false);

    // Completely outside east
    expect(
      isTargetOutsideViewport(
        {
          kind: 'bounds',
          bounds: [
            [99.5, 18.75],
            [99.8, 18.85],
          ],
          maxZoom: 13.5,
        },
        viewport,
      ),
    ).toBe(true);

    // Completely outside south
    expect(
      isTargetOutsideViewport(
        {
          kind: 'bounds',
          bounds: [
            [98.85, 18.1],
            [99.0, 18.4],
          ],
          maxZoom: 13.5,
        },
        viewport,
      ),
    ).toBe(true);
  });

  it('returns responsive padding that clears desktop sidebars, mobile bottom sheets, and short viewports', () => {
    const desktop = getFocusMapPadding(1440, 900);
    expect(desktop.left).toBeGreaterThanOrEqual(300);
    expect(desktop.right).toBeGreaterThanOrEqual(400);

    const mobile = getFocusMapPadding(390, 844);
    expect(mobile.top).toBeGreaterThanOrEqual(60);
    expect(mobile.top).toBeLessThan(100);
    expect(mobile.bottom).toBeGreaterThanOrEqual(380);

    const shortLandscape = getFocusMapPadding(667, 375);
    expect(shortLandscape.top).toBeLessThan(80);
    expect(shortLandscape.left).toBeGreaterThanOrEqual(280);
    expect(shortLandscape.right).toBeGreaterThanOrEqual(40);
  });

  it('reduces mobile portrait bottom padding when mobileSheetSnap is peek and clamps padding to keep viewport valid', () => {
    const halfPad = getFocusMapPadding(390, 844, { mobileSheetSnap: 'half' });
    const peekPad = getFocusMapPadding(390, 844, { mobileSheetSnap: 'peek' });
    expect(peekPad.bottom).toBeLessThan(halfPad.bottom);
    expect(peekPad.bottom).toBeGreaterThanOrEqual(210);
    expect(peekPad.top + peekPad.bottom).toBeLessThan(844);
    expect(peekPad.left + peekPad.right).toBeLessThan(390);

    // Compact portrait (360x800) and extreme tiny viewport safety clamp
    const compactPeek = getFocusMapPadding(360, 800, {
      mobileSheetSnap: 'peek',
    });
    expect(compactPeek.left + compactPeek.right).toBeLessThan(360);
    expect(compactPeek.top + compactPeek.bottom).toBeLessThan(800);

    const clamped = clampMapPadding(
      { top: 200, bottom: 500, left: 300, right: 200 },
      320,
      360,
    );
    expect(clamped.left + clamped.right).toBeLessThanOrEqual(320 - 80);
    expect(clamped.top + clamped.bottom).toBeLessThanOrEqual(360 - 80);
  });
});
