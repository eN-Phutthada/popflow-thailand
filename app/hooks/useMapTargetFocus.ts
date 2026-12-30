'use client';

import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import { MAP_DEFAULTS } from '../config/map.config';
import {
  formatSubdistrictName,
  resolveSubdistrictNameByRaw,
  toTitleCase,
  useLocale,
} from '../i18n';
import type {
  GeoServerDistrictProps,
  MenuTab,
  TravelRouteStats,
} from '../types/geo';
import { easeOutCubic, type HotspotProps } from '../utils/geoserver';
import {
  boundsFromCoordinates,
  computeGeometryBounds,
  type FocusTargetGeometry,
  getFocusMapPadding,
  isTargetOutsideViewport,
  type LngLatBoundsTuple,
  mergeBounds,
} from '../utils/mapFocus';
import { getMotionDuration, moveCameraSmooth } from '../utils/mapLayers';

interface UseMapTargetFocusParams {
  mapRef: RefObject<MapLibreMap | null>;
  softwareWebGLRef: RefObject<boolean>;
  rawGeoJsonRef: RefObject<FeatureCollection<
    Geometry,
    GeoServerDistrictProps
  > | null>;
  districtBoundsRef: RefObject<Map<string, LngLatBoundsTuple>>;
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  showRanking: boolean;
  districts: GeoServerDistrictProps[];
  selectedDistrict: GeoServerDistrictProps | null;
  selectedRoute: (TravelRouteStats & { filteredCommuters: number }) | null;
  activeSelectedHotspot: HotspotProps | null;
  comparePrimary: GeoServerDistrictProps | null;
  compareSecondary: GeoServerDistrictProps | null;
  compareMonthsDistrict: GeoServerDistrictProps | null;
}

type ActiveTargetDescriptor =
  | {
      kind: 'months';
      key: string;
      label: string;
      district: GeoServerDistrictProps;
    }
  | {
      kind: 'compare';
      key: string;
      label: string;
      primary: GeoServerDistrictProps;
      secondary: GeoServerDistrictProps | null;
    }
  | {
      kind: 'district';
      key: string;
      label: string;
      district: GeoServerDistrictProps;
    }
  | {
      kind: 'route';
      key: string;
      label: string;
      coordinates: ReadonlyArray<[number, number]>;
    }
  | {
      kind: 'hotspot';
      key: string;
      label: string;
      lng: number;
      lat: number;
    };

function readViewportBounds(map: MapLibreMap): LngLatBoundsTuple {
  const b = map.getBounds();
  return [
    [b.getWest(), b.getSouth()],
    [b.getEast(), b.getNorth()],
  ];
}

export function useMapTargetFocus({
  mapRef,
  softwareWebGLRef,
  rawGeoJsonRef,
  districtBoundsRef,
  activeTab,
  densityViewMode,
  showRanking,
  districts,
  selectedDistrict,
  selectedRoute,
  activeSelectedHotspot,
  comparePrimary,
  compareSecondary,
  compareMonthsDistrict,
}: UseMapTargetFocusParams) {
  const { locale, t } = useLocale();
  const [isTargetOffScreen, setIsTargetOffScreen] = useState(false);

  const isGridCirclesMode =
    activeTab === 'density' && densityViewMode === 'circles';

  // Pure render-safe descriptor (no ref access during render)
  const activeTarget = useMemo<ActiveTargetDescriptor | null>(() => {
    if (showRanking) return null;

    if (!isGridCirclesMode && compareMonthsDistrict) {
      return {
        kind: 'months',
        key: `months:${compareMonthsDistrict.tam_code}`,
        label: formatSubdistrictName(compareMonthsDistrict, locale),
        district: compareMonthsDistrict,
      };
    }

    if (!isGridCirclesMode && comparePrimary) {
      return {
        kind: 'compare',
        key: compareSecondary
          ? `compare:${comparePrimary.tam_code}:${compareSecondary.tam_code}`
          : `compare:${comparePrimary.tam_code}`,
        label: compareSecondary
          ? `${formatSubdistrictName(comparePrimary, locale)} / ${formatSubdistrictName(compareSecondary, locale)}`
          : formatSubdistrictName(comparePrimary, locale),
        primary: comparePrimary,
        secondary: compareSecondary,
      };
    }

    if (activeTab !== 'travel' && !isGridCirclesMode && selectedDistrict) {
      return {
        kind: 'district',
        key: `district:${selectedDistrict.tam_code}`,
        label: formatSubdistrictName(selectedDistrict, locale),
        district: selectedDistrict,
      };
    }

    if (activeTab === 'travel' && selectedRoute) {
      if (selectedRoute.coordinates.length === 0) return null;
      const fromLabel = resolveSubdistrictNameByRaw(
        selectedRoute.fromName,
        districts,
        locale,
      );
      const toLabel = resolveSubdistrictNameByRaw(
        selectedRoute.toName,
        districts,
        locale,
      );
      return {
        kind: 'route',
        key: `route:${selectedRoute.id}`,
        label: `${fromLabel} → ${toLabel}`,
        coordinates: selectedRoute.coordinates,
      };
    }

    if (isGridCirclesMode && activeSelectedHotspot) {
      const lng = Number(activeSelectedHotspot.lng);
      const lat = Number(activeSelectedHotspot.lat);
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
      const matchedDist = activeSelectedHotspot.tam_code
        ? districts.find((d) => d.tam_code === activeSelectedHotspot.tam_code)
        : undefined;
      const label =
        (locale === 'en' && matchedDist?.amp_en
          ? toTitleCase(matchedDist.amp_en)
          : activeSelectedHotspot.amp_th) ??
        activeSelectedHotspot.amp_th ??
        (matchedDist
          ? formatSubdistrictName(matchedDist, locale)
          : t.map.hotspotFallbackName(lat.toFixed(4), lng.toFixed(4)));
      return {
        kind: 'hotspot',
        key: `hotspot:${activeSelectedHotspot.hotspot_id ?? `${lat.toFixed(5)},${lng.toFixed(5)}`}`,
        label,
        lng,
        lat,
      };
    }

    return null;
  }, [
    showRanking,
    isGridCirclesMode,
    compareMonthsDistrict,
    comparePrimary,
    compareSecondary,
    activeTab,
    selectedDistrict,
    selectedRoute,
    activeSelectedHotspot,
    districts,
    locale,
    t.map,
  ]);

  const activeTargetRef = useRef<ActiveTargetDescriptor | null>(activeTarget);
  useEffect(() => {
    activeTargetRef.current = activeTarget;
  }, [activeTarget]);

  const resolveDistrictBounds = useCallback(
    (district: GeoServerDistrictProps): LngLatBoundsTuple | null => {
      const cached = districtBoundsRef.current.get(district.tam_code);
      if (cached) return cached;

      const feat = rawGeoJsonRef.current?.features.find(
        (f) => f.properties.tam_code === district.tam_code,
      );
      const fromGeom = computeGeometryBounds(feat?.geometry);
      if (fromGeom) {
        const [[swLng, swLat], [neLng, neLat]] = fromGeom;
        if (Math.abs(neLng - swLng) > 1e-4 || Math.abs(neLat - swLat) > 1e-4) {
          return fromGeom;
        }
      }
      return null;
    },
    [districtBoundsRef, rawGeoJsonRef],
  );

  const resolveDistrictTarget = useCallback(
    (district: GeoServerDistrictProps): FocusTargetGeometry | null => {
      const bbox = resolveDistrictBounds(district);
      if (bbox) {
        return { kind: 'bounds', bounds: bbox, maxZoom: 13.5 };
      }
      const lng = Number(district.center_lng);
      const lat = Number(district.center_lat);
      if (
        Number.isFinite(lng) &&
        Number.isFinite(lat) &&
        (lng !== 0 || lat !== 0)
      ) {
        return { kind: 'point', lng, lat, minZoom: 12 };
      }
      return null;
    },
    [resolveDistrictBounds],
  );

  const resolveDescriptorGeometry = useCallback(
    (descriptor: ActiveTargetDescriptor): FocusTargetGeometry | null => {
      switch (descriptor.kind) {
        case 'months':
        case 'district':
          return resolveDistrictTarget(descriptor.district);
        case 'compare': {
          if (descriptor.secondary) {
            const bA =
              resolveDistrictBounds(descriptor.primary) ??
              boundsFromCoordinates([
                [
                  Number(descriptor.primary.center_lng),
                  Number(descriptor.primary.center_lat),
                ],
              ]);
            const bB =
              resolveDistrictBounds(descriptor.secondary) ??
              boundsFromCoordinates([
                [
                  Number(descriptor.secondary.center_lng),
                  Number(descriptor.secondary.center_lat),
                ],
              ]);
            const merged = mergeBounds([bA, bB]);
            return merged
              ? { kind: 'bounds', bounds: merged, maxZoom: 13 }
              : null;
          }
          return resolveDistrictTarget(descriptor.primary);
        }
        case 'route': {
          const bounds = boundsFromCoordinates(descriptor.coordinates);
          return bounds
            ? { kind: 'bounds', bounds, maxZoom: 13.5 }
            : null;
        }
        case 'hotspot':
          return {
            kind: 'point',
            lng: descriptor.lng,
            lat: descriptor.lat,
            minZoom: 14.5,
          };
      }
    },
    [resolveDistrictBounds, resolveDistrictTarget],
  );

  const applyCameraFocus = useCallback(
    (target: FocusTargetGeometry) => {
      const map = mapRef.current;
      if (!map) return;

      const canvas = map.getCanvas();
      const viewportW =
        canvas?.clientWidth ||
        (typeof window !== 'undefined' ? window.innerWidth : 1280);
      const viewportH =
        canvas?.clientHeight ||
        (typeof window !== 'undefined' ? window.innerHeight : 800);
      const isMobilePortrait = viewportW < 768 && viewportH > 520;
      const padding = getFocusMapPadding(viewportW, viewportH, {
        mobileSheetSnap: isMobilePortrait ? 'peek' : undefined,
      });
      const duration = getMotionDuration(750, softwareWebGLRef.current);

      // If the focused target (e.g. cross-province OD route or border subdistrict)
      // falls outside the current soft province maxBounds, relax to Thailand bounds
      // so fitBounds/easeTo is never clamped short of the target.
      const currentMaxBounds = map.getMaxBounds();
      if (currentMaxBounds) {
        const targetOutsideMaxBounds =
          target.kind === 'point'
            ? target.lng < currentMaxBounds.getWest() ||
              target.lng > currentMaxBounds.getEast() ||
              target.lat < currentMaxBounds.getSouth() ||
              target.lat > currentMaxBounds.getNorth()
            : target.bounds[0][0] < currentMaxBounds.getWest() ||
              target.bounds[1][0] > currentMaxBounds.getEast() ||
              target.bounds[0][1] < currentMaxBounds.getSouth() ||
              target.bounds[1][1] > currentMaxBounds.getNorth();
        if (targetOutsideMaxBounds) {
          map.setMaxBounds(MAP_DEFAULTS.thailandMaxBounds);
        }
      }

      if (target.kind === 'bounds') {
        const [[swLng, swLat], [neLng, neLat]] = target.bounds;
        if (Math.abs(neLng - swLng) < 1e-5 && Math.abs(neLat - swLat) < 1e-5) {
          moveCameraSmooth(
            map,
            {
              center: [swLng, swLat],
              zoom: Math.max(map.getZoom(), Math.min(target.maxZoom, 13)),
              padding,
              duration,
              easing: easeOutCubic,
            },
            softwareWebGLRef.current,
          );
          return;
        }
        // Clear any lingering transform padding left by prior easeTo/jumpTo calls
        // (e.g. Grid 100m point focus) so fitBounds never double-applies padding
        // and collapses the viewport on compact mobile/landscape screens.
        map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
        map.fitBounds(target.bounds, {
          padding,
          maxZoom: target.maxZoom,
          duration,
          easing: easeOutCubic,
        });
        return;
      }

      moveCameraSmooth(
        map,
        {
          center: [target.lng, target.lat],
          zoom: Math.max(map.getZoom(), target.minZoom),
          padding,
          duration,
          easing: easeOutCubic,
        },
        softwareWebGLRef.current,
      );
    },
    [mapRef, softwareWebGLRef],
  );

  const focusSelectedTarget = useCallback(() => {
    const current = activeTargetRef.current;
    if (!current) return;
    const geom = resolveDescriptorGeometry(current);
    if (geom) applyCameraFocus(geom);
  }, [resolveDescriptorGeometry, applyCameraFocus]);

  const focusDistrict = useCallback(
    (district: GeoServerDistrictProps) => {
      const geom = resolveDistrictTarget(district);
      if (geom) applyCameraFocus(geom);
    },
    [resolveDistrictTarget, applyCameraFocus],
  );

  // Listen strictly to `moveend` (never `move`) to avoid per-frame React re-renders
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleMoveEnd = () => {
      const current = activeTargetRef.current;
      if (!current) {
        setIsTargetOffScreen(false);
        return;
      }
      const geom = resolveDescriptorGeometry(current);
      setIsTargetOffScreen(
        isTargetOutsideViewport(geom, readViewportBounds(map)),
      );
    };

    map.on('moveend', handleMoveEnd);
    return () => {
      map.off('moveend', handleMoveEnd);
    };
  }, [mapRef, resolveDescriptorGeometry]);

  // Sync off-screen flag when the selected target changes or clears
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!activeTarget) {
        setIsTargetOffScreen(false);
        return;
      }
      const map = mapRef.current;
      if (!map) {
        setIsTargetOffScreen(false);
        return;
      }
      const geom = resolveDescriptorGeometry(activeTarget);
      setIsTargetOffScreen(
        isTargetOutsideViewport(geom, readViewportBounds(map)),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTarget, mapRef, resolveDescriptorGeometry]);

  return {
    focusSelectedTarget,
    focusDistrict,
    activeTargetLabel: activeTarget?.label ?? null,
    activeTargetKind: activeTarget?.kind ?? null,
    isTargetOffScreen: Boolean(activeTarget) && isTargetOffScreen,
  };
}
