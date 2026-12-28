'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeoServerDistrictProps, MenuTab } from '../types/geo';
import type { MobilitySliceState } from '../utils/dataSources';
import {
  buildSingleSubdistrictHighlightWfsUrl,
  resolveEffectiveMigrationParam,
} from '../utils/geoserver';
import {
  computeGeometryBounds,
  type LngLatBoundsTuple,
  mergeBounds,
} from '../utils/mapFocus';

interface UseDistrictHighlightParams {
  mapRef: RefObject<MapLibreMap | null>;
  activeTabRef: RefObject<MenuTab>;
  mobilitySliceRef: RefObject<MobilitySliceState>;
  districtBoundsRef?: RefObject<Map<string, LngLatBoundsTuple>>;
  highlightDistrictByCodeRef: RefObject<
    (tamCode: string, sourceId?: string) => Promise<void>
  >;
  selectedDistrict: GeoServerDistrictProps | null;
  comparePrimary: GeoServerDistrictProps | null;
  compareSecondary: GeoServerDistrictProps | null;
}

export function useDistrictHighlight({
  mapRef,
  activeTabRef,
  mobilitySliceRef,
  districtBoundsRef,
  highlightDistrictByCodeRef,
  selectedDistrict,
  comparePrimary,
  compareSecondary,
}: UseDistrictHighlightParams) {
  const abortBySourceRef = useRef<Map<string, AbortController>>(new Map());

  const abortHighlightForSource = useCallback((sourceId: string) => {
    const prev = abortBySourceRef.current.get(sourceId);
    if (prev) {
      prev.abort();
      abortBySourceRef.current.delete(sourceId);
    }
  }, []);

  const highlightDistrictByCode = useCallback(
    async (tamCode: string, sourceId = 'selected-district-highlight') => {
      abortHighlightForSource(sourceId);
      const controller = new AbortController();
      abortBySourceRef.current.set(sourceId, controller);

      try {
        const res = await fetch(
          buildSingleSubdistrictHighlightWfsUrl(
            tamCode,
            mobilitySliceRef.current,
            resolveEffectiveMigrationParam(
              activeTabRef.current,
              mobilitySliceRef.current,
            ),
          ),
          { signal: controller.signal },
        );
        if (!res.ok || controller.signal.aborted) return;
        const fc = (await res.json()) as FeatureCollection<Geometry>;
        if (controller.signal.aborted) return;
        if (districtBoundsRef?.current) {
          const bbox = mergeBounds(
            fc.features.map((f) => computeGeometryBounds(f.geometry)),
          );
          if (bbox) {
            if (districtBoundsRef.current.size >= 60) {
              const firstKey = districtBoundsRef.current.keys().next().value;
              if (firstKey !== undefined) {
                districtBoundsRef.current.delete(firstKey);
              }
            }
            districtBoundsRef.current.set(tamCode, bbox);
          }
        }
        const source = mapRef.current?.getSource(sourceId) as
          | GeoJSONSource
          | undefined;
        source?.setData(fc);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        // Ignore single-subdistrict highlight fetch errors
      } finally {
        if (abortBySourceRef.current.get(sourceId) === controller) {
          abortBySourceRef.current.delete(sourceId);
        }
      }
    },
    [
      mapRef,
      activeTabRef,
      mobilitySliceRef,
      districtBoundsRef,
      abortHighlightForSource,
    ],
  );

  useEffect(() => {
    const map = abortBySourceRef.current;
    return () => {
      for (const controller of map.values()) {
        controller.abort();
      }
      map.clear();
    };
  }, []);

  useEffect(() => {
    highlightDistrictByCodeRef.current = highlightDistrictByCode;
  }, [highlightDistrictByCode, highlightDistrictByCodeRef]);

  useEffect(() => {
    if (comparePrimary) {
      void highlightDistrictByCode(
        comparePrimary.tam_code,
        'selected-district-highlight',
      );
      return;
    }
    if (selectedDistrict) return;
    abortHighlightForSource('selected-district-highlight');
    const source = mapRef.current?.getSource('selected-district-highlight') as
      | GeoJSONSource
      | undefined;
    source?.setData({ type: 'FeatureCollection', features: [] });
  }, [
    selectedDistrict,
    comparePrimary,
    highlightDistrictByCode,
    abortHighlightForSource,
    mapRef,
  ]);

  useEffect(() => {
    if (!comparePrimary || !compareSecondary) {
      abortHighlightForSource('compare-district-highlight');
      const source = mapRef.current?.getSource('compare-district-highlight') as
        | GeoJSONSource
        | undefined;
      source?.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    void highlightDistrictByCode(
      compareSecondary.tam_code,
      'compare-district-highlight',
    );
  }, [
    comparePrimary,
    compareSecondary,
    highlightDistrictByCode,
    abortHighlightForSource,
    mapRef,
  ]);

  return { highlightDistrictByCode };
}
