'use client';

import { useCallback, useEffect, type RefObject } from 'react';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeoServerDistrictProps, MenuTab } from '../types/geo';
import type { MobilitySliceState } from '../utils/dataSources';
import {
  buildSingleSubdistrictHighlightWfsUrl,
  resolveEffectiveMigrationParam,
} from '../utils/geoserver';

interface UseDistrictHighlightParams {
  mapRef: RefObject<MapLibreMap | null>;
  activeTabRef: RefObject<MenuTab>;
  mobilitySliceRef: RefObject<MobilitySliceState>;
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
  highlightDistrictByCodeRef,
  selectedDistrict,
  comparePrimary,
  compareSecondary,
}: UseDistrictHighlightParams) {
  const highlightDistrictByCode = useCallback(
    async (tamCode: string, sourceId = 'selected-district-highlight') => {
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
        );
        if (!res.ok) return;
        const fc = (await res.json()) as FeatureCollection<Geometry>;
        const source = mapRef.current?.getSource(sourceId) as
          | GeoJSONSource
          | undefined;
        source?.setData(fc);
      } catch {
        // Ignore single-subdistrict highlight fetch errors
      }
    },
    [mapRef, activeTabRef, mobilitySliceRef],
  );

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
    const source = mapRef.current?.getSource('selected-district-highlight') as
      | GeoJSONSource
      | undefined;
    source?.setData({ type: 'FeatureCollection', features: [] });
  }, [selectedDistrict, comparePrimary, highlightDistrictByCode, mapRef]);

  useEffect(() => {
    if (!comparePrimary || !compareSecondary) {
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
  }, [comparePrimary, compareSecondary, highlightDistrictByCode, mapRef]);

  return { highlightDistrictByCode };
}
