'use client';

import {
  type MutableRefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
} from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  TravelRouteStats,
} from '../types/geo';
import { CACHE_LIMITS } from '../config/map.config';
import {
  formatMobilityProvinceTh,
  MOBILITY_PROVINCE_CODE_BY_EN,
  type MobilitySliceState,
} from '../utils/dataSources';
import {
  buildTravelCorridorsWfsUrl,
  fetchWithRetry,
  setBoundedCache,
  formatHourRange,
} from '../utils/geoserver';
import {
  buildTravelLineColorExpr,
  buildTravelLineWidthExpr,
  setHoveredRouteFilter,
} from '../utils/mapLayers';
import {
  computeFilteredCountFromBreakdown,
  computeFilteredPopulation,
} from '../utils/population';
import {
  selectTopRouteIds,
  type TravelFocusDirection,
} from '../utils/routeGeometry';
import {
  buildTravelRouteCacheKey,
  resolveTravelPrefetchPlan,
} from '../utils/timelapsePrefetch';

interface UseTravelRoutesParams {
  mapRef: MutableRefObject<MapLibreMap | null>;
  hoveredRouteIdRef: MutableRefObject<string | null>;
  activeTab: MenuTab;
  selectedProvinceCode: string;
  mobilitySlice: MobilitySliceState;
  districts: GeoServerDistrictProps[];
  filter: DemographicFilter;
  routeMinCommuters: number;
  routeTopLimit: number;
  focusedTravelSubdistrict: string | null;
  focusedTravelDirection: TravelFocusDirection;
  isTimelapsePlaying: boolean;
  onGeoserverError: (msg: string | null) => void;
}

export function useTravelRoutes({
  mapRef,
  hoveredRouteIdRef,
  activeTab,
  selectedProvinceCode,
  mobilitySlice,
  districts,
  filter,
  routeMinCommuters,
  routeTopLimit,
  focusedTravelSubdistrict,
  focusedTravelDirection,
  isTimelapsePlaying,
  onGeoserverError,
}: UseTravelRoutesParams) {
  const [travelFeatures, setTravelFeatures] = useState<
    FeatureCollection<Geometry>['features']
  >([]);
  const [loadedCacheKey, setLoadedCacheKey] = useState<string>('');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedRouteBase, setSelectedRouteBase] =
    useState<TravelRouteStats | null>(null);
  const [overlappingRouteIds, setOverlappingRouteIds] = useState<string[]>([]);

  const travelRoutesCacheRef = useRef<
    Map<string, FeatureCollection<Geometry>>
  >(new Map());
  const inFlightPrefetchKeysRef = useRef<Set<string>>(new Set());
  const travelRoutesByIdRef = useRef<
    Map<string, FeatureCollection<Geometry>['features'][number]>
  >(new Map());
  const routeFilterMultiplierRef = useRef<number>(1);
  const wasTravelTabRef = useRef<boolean>(false);
  const appliedTravelSourceRef = useRef<{
    map: MapLibreMap | null;
    source: GeoJSONSource | null;
    cacheKey: string;
  }>({ map: null, source: null, cacheKey: '' });

  const routeFilterMultiplier = useMemo(() => {
    const active = districts.filter((d) => d.has_data);
    if (active.length === 0) return 1;
    const totalAll = active.reduce((s, d) => s + Number(d.population), 0);
    if (totalAll <= 0) return 1;
    const totalFiltered = active.reduce(
      (s, d) => s + computeFilteredPopulation(d, filter),
      0,
    );
    return totalFiltered / totalAll;
  }, [districts, filter]);

  useEffect(() => {
    routeFilterMultiplierRef.current = routeFilterMultiplier;
  }, [routeFilterMultiplier]);

  const allTravelRoutes = useMemo<
    Array<TravelRouteStats & { filteredCommuters: number }>
  >(() => {
    const out: Array<TravelRouteStats & { filteredCommuters: number }> = [];
    for (const f of travelFeatures) {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const id = String(p.id ?? f.id ?? '');
      if (!id) continue;
      const commuters = Number(p.commuters ?? 0);
      const filteredCommuters = computeFilteredCountFromBreakdown(
        commuters,
        p,
        filter,
      );
      const hourNum = Number(p.hour ?? mobilitySlice.hour);
      const provEn = String(p.province ?? '');
      let coordinates: [number, number][] = [];
      if (f.geometry?.type === 'LineString') {
        coordinates = f.geometry.coordinates as [number, number][];
      } else if (f.geometry?.type === 'MultiLineString') {
        coordinates = (f.geometry.coordinates[0] ?? []) as [number, number][];
      }
      out.push({
        id,
        proCode:
          String(p.pro_code ?? '') ||
          MOBILITY_PROVINCE_CODE_BY_EN[provEn] ||
          '',
        city: String(p.pro_th ?? '') || formatMobilityProvinceTh(provEn),
        fromName: String(p.from_th || p.from_name || ''),
        toName: String(p.to_th || p.to_name || ''),
        commuters,
        filteredCommuters,
        peakHour: formatHourRange(hourNum),
        hour: hourNum,
        distanceKm: Number(p.distance_km ?? 0),
        durationMin: Number(p.duration_min ?? 0),
        coordinates,
      });
    }
    return out;
  }, [travelFeatures, filter, mobilitySlice.hour]);

  const allTravelRoutesById = useMemo(() => {
    const mapById = new Map<
      string,
      TravelRouteStats & { filteredCommuters: number }
    >();
    for (const r of allTravelRoutes) {
      mapById.set(r.id, r);
    }
    return mapById;
  }, [allTravelRoutes]);

  const selectedRoute = useMemo(() => {
    if (!selectedRouteId) return null;
    const live = allTravelRoutesById.get(selectedRouteId);
    if (live) return live;
    if (!selectedRouteBase) return null;
    return {
      ...selectedRouteBase,
      filteredCommuters: Math.round(
        selectedRouteBase.commuters * routeFilterMultiplier,
      ),
    };
  }, [
    selectedRouteId,
    allTravelRoutesById,
    selectedRouteBase,
    routeFilterMultiplier,
  ]);

  const overlappingRoutes = useMemo(() => {
    if (overlappingRouteIds.length <= 1) return [];
    const list: Array<TravelRouteStats & { filteredCommuters: number }> = [];
    for (const id of overlappingRouteIds) {
      const live = allTravelRoutesById.get(id);
      if (live) list.push(live);
    }
    list.sort((a, b) => b.filteredCommuters - a.filteredCommuters);
    return list;
  }, [overlappingRouteIds, allTravelRoutesById]);

  const filteredTravelRoutes = useMemo<TravelRouteStats[]>(() => {
    const focus = focusedTravelSubdistrict?.trim() || null;
    const out = allTravelRoutes.filter((r) => {
      if (focus) {
        const matches =
          focusedTravelDirection === 'in'
            ? r.toName === focus
            : focusedTravelDirection === 'out'
              ? r.fromName === focus
              : r.fromName === focus || r.toName === focus;
        if (!matches) return false;
      }
      if (routeMinCommuters > 0 && r.filteredCommuters < routeMinCommuters) {
        return false;
      }
      return true;
    });
    out.sort((a, b) => b.filteredCommuters - a.filteredCommuters);
    return routeTopLimit > 0 ? out.slice(0, routeTopLimit) : out;
  }, [
    allTravelRoutes,
    routeMinCommuters,
    routeTopLimit,
    focusedTravelSubdistrict,
    focusedTravelDirection,
  ]);

  const clearRouteSelection = useCallback(() => {
    setSelectedRouteId(null);
    setSelectedRouteBase(null);
    setOverlappingRouteIds([]);
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('travel-routes-line')) return;

    const visible = activeTab === 'travel' ? 'visible' : 'none';
    for (const layerId of [
      'travel-routes-casing',
      'travel-routes-line',
      'travel-routes-arrows',
      'travel-routes-selected',
      'travel-routes-selected-arrows',
      'travel-route-endpoints-circle',
      'travel-routes-hover',
      'travel-routes-hit',
    ]) {
      if (map.getLayer(layerId)) {
        const currentVis =
          map.getLayoutProperty(layerId, 'visibility') ?? 'visible';
        if (currentVis !== visible) {
          map.setLayoutProperty(layerId, 'visibility', visible);
        }
      }
    }

    if (activeTab !== 'travel') {
      if (wasTravelTabRef.current || hoveredRouteIdRef.current !== null) {
        wasTravelTabRef.current = false;
        hoveredRouteIdRef.current = null;
        (
          map.getSource('selected-route-highlight') as GeoJSONSource | undefined
        )?.setData({ type: 'FeatureCollection', features: [] });
        setHoveredRouteFilter(map, null);
      }
      return;
    }

    wasTravelTabRef.current = true;
    const controller = new AbortController();
    const hitSource = map.getSource('travel-routes-hit-source') as
      | GeoJSONSource
      | undefined;

    const applyTravelHitGeoJson = (
      fc: FeatureCollection<Geometry>,
      key: string,
    ) => {
      const enrichedFeatures = fc.features.map((f) => {
        const p = (f.properties ?? {}) as Record<string, unknown>;
        return {
          ...f,
          properties: {
            ...p,
            lane_index: Number(p.lane_index ?? 1) || 1,
          },
        };
      });
      const enrichedFc: FeatureCollection<Geometry> = {
        ...fc,
        features: enrichedFeatures,
      };
      const byId = new Map<
        string,
        FeatureCollection<Geometry>['features'][number]
      >();
      for (const f of enrichedFeatures) {
        const rid = String(
          (f.properties as { id?: string } | null)?.id ?? f.id ?? '',
        );
        if (rid) byId.set(rid, f);
      }
      hoveredRouteIdRef.current = null;
      setHoveredRouteFilter(map, null);
      travelRoutesByIdRef.current = byId;
      setTravelFeatures(enrichedFeatures);
      hitSource?.setData(enrichedFc);
      appliedTravelSourceRef.current = {
        map,
        source: hitSource ?? null,
        cacheKey: key,
      };
    };

    const cacheKey = buildTravelRouteCacheKey(
      selectedProvinceCode,
      mobilitySlice.tripDate,
      mobilitySlice.hour,
    );
    const cached = travelRoutesCacheRef.current.get(cacheKey);
    if (cached) {
      const applied = appliedTravelSourceRef.current;
      const alreadyApplied =
        Boolean(hitSource) &&
        applied.map === map &&
        applied.source === hitSource &&
        applied.cacheKey === cacheKey;
      if (alreadyApplied) {
        const frame = requestAnimationFrame(() => {
          if (!controller.signal.aborted) {
            setLoadedCacheKey((prev) => (prev === cacheKey ? prev : cacheKey));
          }
        });
        return () => {
          controller.abort();
          cancelAnimationFrame(frame);
        };
      }
      const frame = requestAnimationFrame(() => {
        if (!controller.signal.aborted) {
          applyTravelHitGeoJson(cached, cacheKey);
          setLoadedCacheKey(cacheKey);
        }
      });
      return () => {
        controller.abort();
        cancelAnimationFrame(frame);
      };
    }

    (async () => {
      try {
        const wfsUrl = buildTravelCorridorsWfsUrl(
          selectedProvinceCode,
          mobilitySlice,
        );
        const res = await fetchWithRetry(wfsUrl, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setLoadedCacheKey(cacheKey);
          onGeoserverError('routes_load_failed');
          return;
        }
        const fc = (await res.json()) as FeatureCollection<Geometry>;
        if (controller.signal.aborted) return;
        setBoundedCache(
          travelRoutesCacheRef.current,
          cacheKey,
          fc,
          CACHE_LIMITS.travelRoutes,
        );
        applyTravelHitGeoJson(fc, cacheKey);
        setLoadedCacheKey(cacheKey);
        onGeoserverError(null);
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err as { name?: string })?.name === 'AbortError'
        ) {
          return;
        }
        if (process.env.NODE_ENV !== 'production') {
          console.error('Error loading travel corridors WFS:', err);
        }
        setLoadedCacheKey(cacheKey);
        onGeoserverError('geoserver_unreachable');
      }
    })();

    return () => {
      controller.abort();
    };
  }, [
    mapRef,
    hoveredRouteIdRef,
    activeTab,
    selectedProvinceCode,
    mobilitySlice,
    onGeoserverError,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'travel' || !map.getLayer('travel-routes-line')) {
      return;
    }
    map.setPaintProperty(
      'travel-routes-casing',
      'line-width',
      buildTravelLineWidthExpr(routeFilterMultiplier, true),
    );
    map.setPaintProperty(
      'travel-routes-line',
      'line-color',
      buildTravelLineColorExpr(routeFilterMultiplier),
    );
    map.setPaintProperty(
      'travel-routes-line',
      'line-width',
      buildTravelLineWidthExpr(routeFilterMultiplier, false),
    );

    const isDimmed = Boolean(selectedRouteId);
    map.setPaintProperty(
      'travel-routes-casing',
      'line-opacity',
      isDimmed ? 0.08 : 0.83,
    );
    map.setPaintProperty(
      'travel-routes-line',
      'line-opacity',
      isDimmed ? 0.14 : 0.94,
    );
    if (map.getLayer('travel-routes-arrows')) {
      map.setPaintProperty(
        'travel-routes-arrows',
        'icon-opacity',
        isDimmed ? 0.12 : 0.92,
      );
    }

    const conditions: ExpressionSpecification[] = [];
    if (routeMinCommuters > 0) {
      conditions.push([
        '>=',
        ['*', ['coalesce', ['get', 'commuters'], 0], routeFilterMultiplier],
        routeMinCommuters,
      ] as unknown as ExpressionSpecification);
    }
    const allowedIds = selectTopRouteIds(
      travelFeatures,
      routeTopLimit,
      routeFilterMultiplier,
      routeMinCommuters,
      focusedTravelSubdistrict,
      focusedTravelDirection,
    );
    if (allowedIds !== null) {
      if (allowedIds.size === 0) {
        conditions.push([
          '==',
          ['to-string', ['coalesce', ['get', 'id'], '']],
          '__none__',
        ] as unknown as ExpressionSpecification);
      } else {
        conditions.push([
          'in',
          ['to-string', ['coalesce', ['get', 'id'], ['id']]],
          ['literal', Array.from(allowedIds)],
        ] as unknown as ExpressionSpecification);
      }
    }
    const filterExpr =
      conditions.length > 0
        ? (['all', ...conditions] as unknown as ExpressionSpecification)
        : null;
    for (const layerId of [
      'travel-routes-casing',
      'travel-routes-line',
      'travel-routes-hit',
      'travel-routes-arrows',
    ]) {
      if (map.getLayer(layerId)) {
        map.setFilter(layerId, filterExpr);
      }
    }
  }, [
    mapRef,
    activeTab,
    travelFeatures,
    routeFilterMultiplier,
    routeMinCommuters,
    routeTopLimit,
    focusedTravelSubdistrict,
    focusedTravelDirection,
    selectedRouteId,
  ]);

  const currentCacheKey = buildTravelRouteCacheKey(
    selectedProvinceCode,
    mobilitySlice.tripDate,
    mobilitySlice.hour,
  );
  const loadingTravelRoutes =
    activeTab === 'travel' && loadedCacheKey !== currentCacheKey;

  // Lookahead prefetch (h + 1) while Tab 2 Time-Lapse is actively playing
  useEffect(() => {
    const plan = resolveTravelPrefetchPlan({
      activeTab,
      isTimelapsePlaying,
      isCurrentHourLoading: loadingTravelRoutes,
      provinceCode: selectedProvinceCode,
      tripDate: mobilitySlice.tripDate,
      currentHour: mobilitySlice.hour,
      hasCachedKey: (key) => travelRoutesCacheRef.current.has(key),
      isInFlightKey: (key) => inFlightPrefetchKeysRef.current.has(key),
    });
    if (!plan.shouldPrefetch) return;

    const prefetchController = new AbortController();
    const inFlightKeys = inFlightPrefetchKeysRef.current;
    inFlightKeys.add(plan.nextCacheKey);

    const wfsUrl = buildTravelCorridorsWfsUrl(selectedProvinceCode, {
      ...mobilitySlice,
      hour: plan.nextHour,
    });

    (async () => {
      try {
        const res = await fetch(wfsUrl, { signal: prefetchController.signal });
        if (prefetchController.signal.aborted || !res.ok) return;
        const fc = (await res.json()) as FeatureCollection<Geometry>;
        if (prefetchController.signal.aborted) return;
        setBoundedCache(
          travelRoutesCacheRef.current,
          plan.nextCacheKey,
          fc,
          CACHE_LIMITS.travelRoutes,
        );
      } catch {
        // Speculative prefetch must fail silently without disrupting playback or UI banners
      } finally {
        inFlightKeys.delete(plan.nextCacheKey);
      }
    })();

    return () => {
      prefetchController.abort();
      inFlightKeys.delete(plan.nextCacheKey);
    };
  }, [
    activeTab,
    isTimelapsePlaying,
    loadingTravelRoutes,
    selectedProvinceCode,
    mobilitySlice,
    filter,
  ]);

  return {
    travelFeatures,
    loadingTravelRoutes,
    travelRoutesByIdRef,
    routeFilterMultiplier,
    routeFilterMultiplierRef,
    selectedRouteId,
    setSelectedRouteId,
    setSelectedRouteBase,
    setOverlappingRouteIds,
    selectedRoute,
    overlappingRoutes,
    filteredTravelRoutes,
    clearRouteSelection,
  };
}
