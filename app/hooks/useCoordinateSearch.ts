'use client';

import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import {
  computeHotspotRadiusMeters,
  MAP_DEFAULTS,
} from '../config/map.config';
import { type CoordSearchErrorKey, useLocale } from '../i18n';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  MobilitySliceState,
} from '../types/geo';
import {
  buildDistrictAtPointWfsUrl,
  buildHotspotNearPointWfsUrl,
  easeOutCubic,
  type HotspotProps,
  parseHotspotFeatureInfo,
  resolveEffectiveMigrationParam,
} from '../utils/geoserver';
import { moveCameraSmooth } from '../utils/mapLayers';
import {
  findGridProvinceAtCoordinate,
  type ParsedCoordinate,
} from '../utils/searchParser';
import { getSoftBoundsForProCode } from './useProvinceData';

const THAILAND_MAX_BOUNDS = MAP_DEFAULTS.thailandMaxBounds;

interface UseCoordinateSearchParams {
  mapRef: MutableRefObject<MapLibreMap | null>;
  softwareWebGLRef: MutableRefObject<boolean>;
  activeTabRef: MutableRefObject<MenuTab>;
  densityViewModeRef: MutableRefObject<'polygon' | 'circles'>;
  selectedProvinceCodeRef: MutableRefObject<string>;
  mobilitySliceRef: MutableRefObject<MobilitySliceState>;
  filterRef: MutableRefObject<DemographicFilter>;
  setSelectedProvinceCode: Dispatch<SetStateAction<string>>;
  setDensityViewMode: Dispatch<SetStateAction<'polygon' | 'circles'>>;
  setSelectedDistrict: Dispatch<SetStateAction<GeoServerDistrictProps | null>>;
  setShowRanking: Dispatch<SetStateAction<boolean>>;
  markHotspotSliceSynced: (month: string, hour: number) => void;
  setOverlappingHotspots: (hits: HotspotProps[]) => void;
  setSelectedHotspot: (hotspot: HotspotProps | null) => void;
  clearHotspotSelection: () => void;
  highlightDistrictByCode: (
    tamCode: string,
    sourceId?: string,
  ) => Promise<void>;
}

export function useCoordinateSearch({
  mapRef,
  softwareWebGLRef,
  activeTabRef,
  densityViewModeRef,
  selectedProvinceCodeRef,
  mobilitySliceRef,
  filterRef,
  setSelectedProvinceCode,
  setDensityViewMode,
  setSelectedDistrict,
  setShowRanking,
  markHotspotSliceSynced,
  setOverlappingHotspots,
  setSelectedHotspot,
  clearHotspotSelection,
  highlightDistrictByCode,
}: UseCoordinateSearchParams) {
  const { t } = useLocale();
  const [searchingCoord, setSearchingCoord] = useState(false);
  const [coordSearchErrorKey, setCoordSearchErrorKey] =
    useState<CoordSearchErrorKey | null>(null);
  const coordSearchAbortRef = useRef<AbortController | null>(null);

  const clearCoordinateSearch = useCallback(() => {
    coordSearchAbortRef.current?.abort();
    coordSearchAbortRef.current = null;
    setSearchingCoord(false);
    setCoordSearchErrorKey(null);
  }, []);

  useEffect(() => {
    return () => {
      coordSearchAbortRef.current?.abort();
      coordSearchAbortRef.current = null;
    };
  }, []);

  const handleSelectCoordinate = useCallback(
    async (coord: ParsedCoordinate) => {
      const map = mapRef.current;
      if (!map) return;

      coordSearchAbortRef.current?.abort();
      const controller = new AbortController();
      coordSearchAbortRef.current = controller;
      setSearchingCoord(true);
      setCoordSearchErrorKey(null);
      setShowRanking(false);

      const gridProCode = findGridProvinceAtCoordinate(coord.lat, coord.lng);

      const lookupAndOpenHotspot = async (
        targetProCode: string,
        switchToCirclesMode: boolean,
      ) => {
        const hUrl = buildHotspotNearPointWfsUrl(
          targetProCode,
          coord.lat,
          coord.lng,
          mobilitySliceRef.current,
        );
        const hRes = await fetch(hUrl, { signal: controller.signal });
        if (!hRes.ok || controller.signal.aborted) {
          return 'error' as const;
        }
        const hInfo = (await hRes.json()) as FeatureCollection<
          Geometry,
          HotspotProps
        >;
        if (controller.signal.aborted) {
          return 'error' as const;
        }
        const parsed = parseHotspotFeatureInfo(
          hInfo,
          { lng: coord.lng, lat: coord.lat },
          filterRef.current,
        );
        if (!parsed) {
          return 'not-found' as const;
        }

        const cosLat = Math.cos((coord.lat * Math.PI) / 180);
        const distMeters = (
          a: { lat: number; lng: number },
          b: { lat: number; lng: number },
        ) => {
          const dy = (a.lat - b.lat) * 111320;
          const dx = (a.lng - b.lng) * 111320 * cosLat;
          return Math.hypot(dx, dy);
        };
        const sortedByDistance = [...parsed.overlappingHotspots].sort(
          (a, b) => distMeters(a, coord) - distMeters(b, coord),
        );
        const nearest = sortedByDistance[0] ?? parsed.hotspotData;
        const trulyOverlapping = sortedByDistance.filter((p) => {
          const d = distMeters(p, nearest);
          if (d < 1) return true;
          const radiusM = computeHotspotRadiusMeters(Number(p.density ?? 0));
          return radiusM >= d;
        });

        if (selectedProvinceCodeRef.current !== targetProCode) {
          setSelectedProvinceCode(targetProCode);
        }
        if (switchToCirclesMode) {
          setDensityViewMode('circles');
        }
        setSelectedDistrict(null);
        markHotspotSliceSynced(
          mobilitySliceRef.current.densityMonth,
          mobilitySliceRef.current.hour,
        );
        setOverlappingHotspots(trulyOverlapping);
        setSelectedHotspot(nearest);
        map.setMaxBounds(THAILAND_MAX_BOUNDS);
        map.once('moveend', () => {
          if (selectedProvinceCodeRef.current === targetProCode) {
            map.setMaxBounds(getSoftBoundsForProCode(targetProCode));
          }
        });
        moveCameraSmooth(
          map,
          {
            center: [nearest.lng, nearest.lat],
            zoom: Math.max(map.getZoom(), 15),
            duration: 900,
            easing: easeOutCubic,
          },
          softwareWebGLRef.current,
        );
        return 'ok' as const;
      };

      try {
        if (
          activeTabRef.current === 'density' &&
          densityViewModeRef.current === 'circles'
        ) {
          if (!gridProCode) {
            setCoordSearchErrorKey('grid_not_found');
            return;
          }
          const status = await lookupAndOpenHotspot(gridProCode, false);
          if (status === 'error' && !controller.signal.aborted) {
            setCoordSearchErrorKey('lookup_failed');
          } else if (status === 'not-found' && !controller.signal.aborted) {
            setCoordSearchErrorKey('grid_not_found');
          }
          return;
        }

        const migrationParam = resolveEffectiveMigrationParam(
          activeTabRef.current,
          mobilitySliceRef.current,
        );
        const dUrl = buildDistrictAtPointWfsUrl(
          'ALL',
          coord.lat,
          coord.lng,
          mobilitySliceRef.current,
          migrationParam,
        );
        const dRes = await fetch(dUrl, { signal: controller.signal });
        if (!dRes.ok || controller.signal.aborted) {
          if (!controller.signal.aborted) {
            setCoordSearchErrorKey('lookup_failed');
          }
          return;
        }
        const dInfo = (await dRes.json()) as FeatureCollection<
          Geometry,
          GeoServerDistrictProps
        >;
        if (controller.signal.aborted) return;
        const feat = dInfo.features?.[0];
        if (feat?.properties?.tam_code) {
          const hitProCode = feat.properties.pro_code;
          if (hitProCode && hitProCode !== selectedProvinceCodeRef.current) {
            setSelectedProvinceCode(hitProCode);
          }
          clearHotspotSelection();
          setSelectedDistrict(feat.properties);
          void highlightDistrictByCode(feat.properties.tam_code);
          const targetBoundsPro = hitProCode || selectedProvinceCodeRef.current;
          map.setMaxBounds(THAILAND_MAX_BOUNDS);
          map.once('moveend', () => {
            if (selectedProvinceCodeRef.current === targetBoundsPro) {
              map.setMaxBounds(getSoftBoundsForProCode(targetBoundsPro));
            }
          });
          moveCameraSmooth(
            map,
            {
              center: [coord.lng, coord.lat],
              zoom: Math.max(map.getZoom(), 13.5),
              duration: 900,
              easing: easeOutCubic,
            },
            softwareWebGLRef.current,
          );
          return;
        }

        // If on density (polygon) tab and coordinate falls in a province with 100m Grid,
        // auto-switch to that province and Grid 100m view mode.
        if (activeTabRef.current === 'density' && gridProCode) {
          const status = await lookupAndOpenHotspot(gridProCode, true);
          if (status === 'ok') return;
        }

        if (!controller.signal.aborted) {
          setCoordSearchErrorKey('district_not_found');
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err as { name?: string })?.name === 'AbortError'
        ) {
          return;
        }
        setCoordSearchErrorKey('lookup_failed');
      } finally {
        if (coordSearchAbortRef.current === controller) {
          coordSearchAbortRef.current = null;
          setSearchingCoord(false);
        }
      }
    },
    [
      activeTabRef,
      clearHotspotSelection,
      densityViewModeRef,
      filterRef,
      highlightDistrictByCode,
      mapRef,
      markHotspotSliceSynced,
      mobilitySliceRef,
      selectedProvinceCodeRef,
      setDensityViewMode,
      setOverlappingHotspots,
      setSelectedDistrict,
      setSelectedHotspot,
      setSelectedProvinceCode,
      setShowRanking,
      softwareWebGLRef,
    ],
  );

  const coordSearchError =
    coordSearchErrorKey === 'grid_not_found'
      ? t.errors.coordGridNotFound
      : coordSearchErrorKey === 'district_not_found'
        ? t.errors.coordDistrictNotFound
        : coordSearchErrorKey === 'lookup_failed'
          ? t.errors.coordLookupFailed
          : null;

  return {
    searchingCoord,
    coordSearchError,
    handleSelectCoordinate,
    clearCoordinateSearch,
  };
}
