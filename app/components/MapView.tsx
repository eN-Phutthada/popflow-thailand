'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ExpressionSpecification,
  type GeoJSONSource,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  ProvinceOption,
  TravelRouteStats,
} from '../types/geo';
import {
  computeEntryExitByGender,
  computeFilteredCountFromBreakdown,
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
  getFilterRatio,
  isFullDemographicFilter,
} from '../utils/population';
import {
  createRouteArrowImage,
  extractFocusedSubdistrictPoint,
  extractRouteEndpoints,
  selectTopRouteIds,
  type TravelFocusDirection,
} from '../utils/routeGeometry';
import {
  buildDistrictsFeatureInfoUrl,
  buildDistrictsWfsUrl,
  buildDistrictsWmsUrl,
  buildHotspotsFeatureInfoUrl,
  buildHotspotsWmsUrl,
  buildLabelsTileUrl,
  buildProvinceFeatureInfoUrl,
  buildTopHotspotsWfsUrl,
  buildTravelCorridorsFeatureInfoUrl,
  buildTravelCorridorsWfsUrl,
  computeCollectionBbox,
  easeOutCubic,
  fetchDistrictsCollection,
  fetchWithRetry,
  FIXED_ENTRY_EXIT_STOPS,
  FIXED_HOTSPOT_STOPS,
  FIXED_POPULATION_STOPS,
  FIXED_TRAVEL_STOPS,
  formatHourRange,
  GEOSERVER_PROVINCES_WFS_URL,
  getResponsiveMapPadding,
  type HotspotProps,
  LABELS_TILE_URL,
  normalizeDistrictsCollection,
  parseHotspotFeatureInfo,
  readSessionCache,
  resolveEffectiveMigrationParam,
  SATELLITE_TILE_URL,
  SCOPED_PROVINCE_CODES,
  writeSessionCache,
} from '../utils/geoserver';
import { useDistrictHighlight } from '../hooks/useDistrictHighlight';
import { useWmsLayerSync } from '../hooks/useWmsLayerSync';
import {
  buildTravelLineColorExpr,
  buildTravelLineWidthExpr,
  isSoftwareWebGL,
} from '../utils/mapLayers';
import {
  DEFAULT_MOBILITY_SLICE,
  formatMobilityProvinceTh,
  MOBILITY_PROVINCE_CODE_BY_EN,
  type MobilitySliceState,
} from '../utils/dataSources';
import CompareDistrictsCard from './CompareDistrictsCard';
import DetailCards from './DetailCards';
import FilterPanel from './FilterPanel';
import MapLegend from './MapLegend';
import MapBanners from './MapBanners';
import MapContextMenu, { type MapContextMenuState } from './MapContextMenu';
import RankingPanel from './RankingPanel';
import SecondaryFilterPanel from './SecondaryFilterPanel';
import SidebarPanel from './SidebarPanel';

export default function MapView() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const selectedTamCodeRef = useRef<string | null>(null);
  const selectedProvinceCodeRef = useRef<string>('50');
  const mobilitySliceRef = useRef<MobilitySliceState>(DEFAULT_MOBILITY_SLICE);
  const districtRatioMapRef = useRef<{
    mapByCode: Map<string, number>;
    mapByName: Map<string, number>;
  }>({ mapByCode: new Map(), mapByName: new Map() });
  const districtsByCodeRef = useRef<Map<string, GeoServerDistrictProps>>(
    new Map(),
  );
  const filterRef = useRef<DemographicFilter>(DEFAULT_DEMOGRAPHIC_FILTER);
  const activeTabRef = useRef<MenuTab>('density');
  const densityViewModeRef = useRef<'polygon' | 'circles'>('polygon');
  const provinceCacheRef = useRef<
    Map<string, FeatureCollection<Geometry, GeoServerDistrictProps>>
  >(new Map());
  const selectedRouteIdRef = useRef<string | null>(null);
  const hotspotMinDensityRef = useRef<number>(0);
  const isHotspotZoomedOutRef = useRef<boolean>(true);
  const mergeHotspotsRef = useRef<boolean>(true);
  const comparePrimaryRef = useRef<GeoServerDistrictProps | null>(null);
  const hoveredRouteIdRef = useRef<string | null>(null);
  const travelRoutesCacheRef = useRef<Map<string, FeatureCollection<Geometry>>>(
    new Map(),
  );
  const travelRoutesByIdRef = useRef<
    Map<string, FeatureCollection<Geometry>['features'][number]>
  >(new Map());
  const handleSelectProvinceRef = useRef<(proCode: string) => void>(() => { });
  const highlightDistrictByCodeRef = useRef<
    (tamCode: string, sourceId?: string) => Promise<void>
  >(async () => { });
  const lastWmsUrlsRef = useRef({
    districts: '',
    hotspots: '',
    labels: '',
  });
  const failedWmsSourcesRef = useRef<Set<string>>(new Set());

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [secondaryFilterOpen, setSecondaryFilterOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<MapContextMenuState | null>(
    null,
  );
  const [softwareRendererNotice, setSoftwareRendererNotice] = useState(false);
  const [geoserverError, setGeoserverError] = useState<string | null>(null);
  const [retryingGeoserver, setRetryingGeoserver] = useState(false);
  const [hotspotMinDensity, setHotspotMinDensity] = useState<number>(0);
  const [loadingHotspots, setLoadingHotspots] = useState<boolean>(false);
  const [isHotspotZoomedOut, setIsHotspotZoomedOut] = useState<boolean>(true);
  const [mergeHotspots, setMergeHotspots] = useState<boolean>(true);
  const [mobilitySlice, setMobilitySlice] = useState<MobilitySliceState>(
    DEFAULT_MOBILITY_SLICE,
  );
  const [routeMinCommuters, setRouteMinCommuters] = useState<number>(0);
  const [routeTopLimit, setRouteTopLimit] = useState<number>(30);
  const [focusedTravelSubdistrict, setFocusedTravelSubdistrict] = useState<string | null>(null);
  const [focusedTravelDirection, setFocusedTravelDirection] = useState<TravelFocusDirection>('all');
  const [showRanking, setShowRanking] = useState<boolean>(false);
  const [comparePrimary, setComparePrimary] =
    useState<GeoServerDistrictProps | null>(null);
  const [compareSecondary, setCompareSecondary] =
    useState<GeoServerDistrictProps | null>(null);
  const [topHotspots, setTopHotspots] = useState<HotspotProps[]>([]);
  const [loadingHotspotsRanking, setLoadingHotspotsRanking] = useState(false);
  const [travelFeatures, setTravelFeatures] = useState<
    FeatureCollection<Geometry>['features']
  >([]);

  const [activeTab, setActiveTab] = useState<MenuTab>('density');
  const [densityViewMode, setDensityViewMode] = useState<'polygon' | 'circles'>(
    'polygon',
  );
  const [provinces, setProvinces] = useState<ProvinceOption[]>([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<string>('50');
  const [loadingProvince, setLoadingProvince] = useState<boolean>(false);
  const [filter, setFilter] = useState<DemographicFilter>(
    DEFAULT_DEMOGRAPHIC_FILTER,
  );
  const [rawGeoJson, setRawGeoJson] = useState<FeatureCollection<
    Geometry,
    GeoServerDistrictProps
  > | null>(null);
  const [selectedDistrict, setSelectedDistrict] =
    useState<GeoServerDistrictProps | null>(null);
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotProps | null>(
    null,
  );
  const [hotspotMissingInSlice, setHotspotMissingInSlice] =
    useState<boolean>(false);
  const hotspotLastSliceKeyRef = useRef<string>('');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedRouteBase, setSelectedRouteBase] =
    useState<TravelRouteStats | null>(null);
  const [overlappingRouteIds, setOverlappingRouteIds] = useState<string[]>([]);
  const routeFilterMultiplierRef = useRef<number>(1);
  const endpointMarkersRef = useRef<Marker[]>([]);

  const districts = useMemo(
    () => rawGeoJson?.features.map((f) => f.properties) ?? [],
    [rawGeoJson],
  );

  const districtRatioMap = useMemo(() => {
    const mapByCode = new Map<string, number>();
    const mapByName = new Map<string, number>();

    const allFull = isFullDemographicFilter(filter);
    const metricFilter: DemographicFilter = {
      ...filter,
      search: '',
    };

    for (const d of districts) {
      const multiplier = allFull
        ? 1
        : (() => {
          const { genderRatio, ageRatio, affordabilityRatio } = getFilterRatio(
            d,
            metricFilter,
          );
          return genderRatio * ageRatio * affordabilityRatio;
        })();

      if (d.tam_code) mapByCode.set(d.tam_code, multiplier);
      if (d.amp_code) mapByCode.set(d.amp_code, multiplier);
      mapByName.set(`${d.pro_th}:${d.amp_th}`, multiplier);
      mapByName.set(d.amp_th, multiplier);
    }

    return { mapByCode, mapByName };
  }, [districts, filter]);

  const hotspotEnvScale = useMemo(() => {
    const ratios = districts
      .filter((d) => d.has_data)
      .map((d) => districtRatioMap.mapByCode.get(d.tam_code) ?? 1);
    if (ratios.length === 0) return 1;
    const sum = ratios.reduce((acc, val) => acc + val, 0);
    return sum / ratios.length;
  }, [districts, districtRatioMap]);

  const activeSelectedDistrict = useMemo(() => {
    if (!selectedDistrict) return null;
    return (
      districts.find((d) => d.tam_code === selectedDistrict.tam_code) ??
      selectedDistrict
    );
  }, [selectedDistrict, districts]);

  const activeSelectedHotspot = useMemo(() => {
    if (!selectedHotspot) return null;
    const rawDensity = Number(
      selectedHotspot.raw_density ?? selectedHotspot.density ?? 0,
    );
    return {
      ...selectedHotspot,
      raw_density: rawDensity,
      density: computeFilteredCountFromBreakdown(
        rawDensity,
        selectedHotspot,
        filter,
      ),
    };
  }, [selectedHotspot, filter]);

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

  const legendStops = useMemo(() => {
    if (activeTab === 'travel') return FIXED_TRAVEL_STOPS;
    if (activeTab === 'entry-exit' && mobilitySlice.entryExitMode === 'net') {
      return FIXED_ENTRY_EXIT_STOPS;
    }
    if (activeTab === 'density' && densityViewMode === 'circles') {
      return FIXED_HOTSPOT_STOPS;
    }
    return FIXED_POPULATION_STOPS;
  }, [activeTab, densityViewMode, mobilitySlice.entryExitMode]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    setWorkerUrl('/maplibre-gl-worker.mjs');

    const softwareWebGL = isSoftwareWebGL();

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      attributionControl: false,
      dragRotate: false,
      dragPan: {
        linearity: 0.25,
        deceleration: 2200,
        maxSpeed: 1600,
      },
      scrollZoom: {
        around: 'center',
      },
      fadeDuration: softwareWebGL ? 0 : 150,
      maxTileCacheSize: softwareWebGL ? 80 : 150,
      pixelRatio: softwareWebGL
        ? 1
        : typeof window !== 'undefined'
          ? Math.min(window.devicePixelRatio, 1.5)
          : 1,
      style: {
        version: 8,
        sources: {
          ...(SATELLITE_TILE_URL
            ? {
              satellite: {
                type: 'raster' as const,
                tiles: [SATELLITE_TILE_URL],
                tileSize: 256,
                maxzoom: 19,
              },
            }
            : {}),
          ...(LABELS_TILE_URL
            ? {
              satelliteLabels: {
                type: 'raster' as const,
                tiles: [buildLabelsTileUrl('50')],
                bounds: [97.34, 5.61, 105.64, 20.47] as [
                  number,
                  number,
                  number,
                  number,
                ],
                tileSize: 512,
                maxzoom: 16,
              },
            }
            : {}),
        },
        layers: [
          {
            id: 'background-layer',
            type: 'background',
            paint: {
              'background-color': '#1e293b',
            },
            layout: {
              visibility: 'visible',
            },
          },
          {
            id: 'satellite-layer',
            type: 'raster',
            source: 'satellite',
          },
          ...(LABELS_TILE_URL
            ? [
              {
                id: 'satellite-labels-layer',
                type: 'raster' as const,
                source: 'satelliteLabels',
              },
            ]
            : []),
        ],
      },
      center: [98.985, 18.788],
      zoom: 11.4,
      minZoom: 10,
      maxZoom: 16,
      maxBounds: [
        [97.0, 5.5],
        [106.0, 21.0],
      ],
    });

    map.scrollZoom.setWheelZoomRate(1 / 600);
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    // map.addControl(new AttributionControl(), 'bottom-left');
    map.addControl(new ScaleControl(), 'bottom-left');

    const popup = new Popup({
      closeButton: false,
      closeOnClick: true,
      offset: 18,
    });
    popupRef.current = popup;

    map.on('sourcedataloading', (ev) => {
      const srcId = (ev as { sourceId?: string }).sourceId;
      if (
        srcId === 'hotspots-wms' &&
        activeTabRef.current === 'density' &&
        densityViewModeRef.current === 'circles'
      ) {
        setLoadingHotspots(true);
      }
    });

    map.on('sourcedata', (ev) => {
      const srcId = (ev as { sourceId?: string; isSourceLoaded?: boolean })
        .sourceId;
      if (srcId === 'hotspots-wms' && (ev as { isSourceLoaded?: boolean }).isSourceLoaded) {
        setLoadingHotspots(false);
      }
    });

    map.on('idle', () => {
      setLoadingHotspots(false);
    });

    map.on('error', (ev) => {
      const srcId = (ev as { sourceId?: string }).sourceId;
      if (
        srcId === 'districts-wms' ||
        srcId === 'hotspots-wms' ||
        srcId === 'satelliteLabels'
      ) {
        failedWmsSourcesRef.current.add(srcId);
        setGeoserverError(
          'ไม่สามารถเชื่อมต่อ GeoServer ได้ — ระบบจะลองเชื่อมต่อใหม่อัตโนมัติ',
        );
      }
    });

    map.on('load', async () => {
      if (softwareWebGL) {
        setSoftwareRendererNotice(true);
      }
      try {
        const cachedProvinces = readSessionCache<ProvinceOption[]>('provinces');
        if (cachedProvinces && cachedProvinces.length > 0) {
          setProvinces(cachedProvinces);
        }

        const initialCacheKey = `50:${DEFAULT_MOBILITY_SLICE.migrationMonth}:present`;
        const cachedInitial = readSessionCache<
          FeatureCollection<Geometry, GeoServerDistrictProps>
        >(`districts:${initialCacheKey}`);

        const initialDistricts: FeatureCollection<
          Geometry,
          GeoServerDistrictProps
        > = cachedInitial
            ? normalizeDistrictsCollection(cachedInitial)
            : { type: 'FeatureCollection', features: [] };

        if (cachedInitial) {
          provinceCacheRef.current.set(initialCacheKey, initialDistricts);
        }

        const initialDistrictsWmsUrl = buildDistrictsWmsUrl(
          '50',
          'density',
          'polygon',
          DEFAULT_DEMOGRAPHIC_FILTER,
          DEFAULT_MOBILITY_SLICE,
        );
        lastWmsUrlsRef.current.districts = initialDistrictsWmsUrl;

        map.addSource('districts-wms', {
          type: 'raster',
          tiles: [initialDistrictsWmsUrl],
          tileSize: 512,
          bounds: [97.34, 5.61, 105.64, 20.47],
        });

        map.addLayer({
          id: 'districts-wms-layer',
          type: 'raster',
          source: 'districts-wms',
          paint: {
            'raster-opacity': 1,
            'raster-fade-duration': 150,
          },
        });

        map.addSource('selected-district-highlight', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          tolerance: 0,
        });

        map.addLayer({
          id: 'districts-selected-casing',
          type: 'line',
          source: 'selected-district-highlight',
          paint: {
            'line-color': '#09090b',
            'line-opacity': 0.75,
            'line-width': 6.5,
          },
        });

        map.addLayer({
          id: 'districts-selected-outline',
          type: 'line',
          source: 'selected-district-highlight',
          paint: {
            'line-color': '#facc15',
            'line-opacity': 1,
            'line-width': 3.5,
          },
        });

        map.addSource('compare-district-highlight', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          tolerance: 0,
        });

        map.addLayer({
          id: 'districts-compare-casing',
          type: 'line',
          source: 'compare-district-highlight',
          paint: {
            'line-color': '#09090b',
            'line-opacity': 0.75,
            'line-width': 6.5,
          },
        });

        map.addLayer({
          id: 'districts-compare-outline',
          type: 'line',
          source: 'compare-district-highlight',
          paint: {
            'line-color': '#22d3ee',
            'line-opacity': 1,
            'line-width': 3.5,
            'line-dasharray': [3, 1.5],
          },
        });

        const initialHotspotsWmsUrl = buildHotspotsWmsUrl(
          '50',
          1,
          0,
          DEFAULT_MOBILITY_SLICE,
          true,
          DEFAULT_DEMOGRAPHIC_FILTER,
          true,
        );
        lastWmsUrlsRef.current.hotspots = initialHotspotsWmsUrl;

        map.addSource('hotspots-wms', {
          type: 'raster',
          tiles: [initialHotspotsWmsUrl],
          tileSize: 512,
          maxzoom: 18,
        });

        map.addLayer({
          id: 'hotspots-wms-layer',
          type: 'raster',
          source: 'hotspots-wms',
          layout: {
            visibility: 'none',
          },
          paint: {
            'raster-opacity': 1,
            'raster-fade-duration': 150,
          },
        });

        const routeLineOffsetExpr = [
          'step',
          ['zoom'],
          0,
          12,
          ['*', ['coalesce', ['get', 'lane_index'], 0], 3],
          13,
          ['*', ['coalesce', ['get', 'lane_index'], 0], 6],
        ] as unknown as ExpressionSpecification;

        const routeLineWidthExpr = [
          'interpolate',
          ['linear'],
          ['zoom'],
          8,
          3.5,
          10,
          5,
          12,
          8,
          14,
          12,
          16,
          15,
        ] as unknown as ExpressionSpecification;

        map.addSource('travel-routes-hit-source', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });

        if (!map.hasImage('route-arrow')) {
          map.addImage('route-arrow', createRouteArrowImage(24));
        }

        map.addLayer({
          id: 'travel-routes-casing',
          type: 'line',
          source: 'travel-routes-hit-source',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
            'line-sort-key': ['coalesce', ['get', 'commuters'], 0],
            visibility: 'none',
          },
          paint: {
            'line-color': '#0f172a',
            'line-opacity': 0.83,
            'line-offset': routeLineOffsetExpr,
            'line-width': buildTravelLineWidthExpr(1, true),
          },
        });

        map.addLayer({
          id: 'travel-routes-line',
          type: 'line',
          source: 'travel-routes-hit-source',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
            'line-sort-key': ['coalesce', ['get', 'commuters'], 0],
            visibility: 'none',
          },
          paint: {
            'line-color': buildTravelLineColorExpr(1),
            'line-opacity': 0.94,
            'line-offset': routeLineOffsetExpr,
            'line-width': buildTravelLineWidthExpr(1, false),
          },
        });

        map.addLayer({
          id: 'travel-routes-arrows',
          type: 'symbol',
          source: 'travel-routes-hit-source',
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 95,
            'icon-image': 'route-arrow',
            'icon-size': [
              'interpolate',
              ['linear'],
              ['zoom'],
              8,
              0.5,
              11,
              0.68,
              14,
              0.88,
            ],
            'icon-rotation-alignment': 'map',
            'icon-keep-upright': false,
            'icon-allow-overlap': false,
            'icon-ignore-placement': false,
            visibility: 'none',
          },
          paint: {
            'icon-opacity': 0.92,
          },
        });

        map.addLayer({
          id: 'travel-routes-hit',
          type: 'line',
          source: 'travel-routes-hit-source',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
            visibility: 'none',
          },
          paint: {
            'line-color': '#000000',
            'line-opacity': 0.001,
            'line-offset': routeLineOffsetExpr,
            'line-width': 16,
          },
        });

        map.addSource('hovered-route-highlight', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });

        map.addLayer({
          id: 'travel-routes-hover',
          type: 'line',
          source: 'hovered-route-highlight',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
            visibility: 'none',
          },
          paint: {
            'line-color': '#ffffff',
            'line-opacity': 0.7,
            'line-offset': routeLineOffsetExpr,
            'line-width': routeLineWidthExpr,
          },
        });

        map.addSource('selected-route-highlight', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });

        map.addLayer({
          id: 'travel-routes-selected',
          type: 'line',
          source: 'selected-route-highlight',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
            visibility: 'none',
          },
          paint: {
            'line-color': '#facc15',
            'line-opacity': 0.95,
            'line-offset': routeLineOffsetExpr,
            'line-width': routeLineWidthExpr,
          },
        });

        map.addLayer({
          id: 'travel-routes-selected-arrows',
          type: 'symbol',
          source: 'selected-route-highlight',
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 65,
            'icon-image': 'route-arrow',
            'icon-size': 0.95,
            'icon-rotation-alignment': 'map',
            'icon-keep-upright': false,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            visibility: 'none',
          },
          paint: {
            'icon-opacity': 1,
          },
        });

        map.addSource('selected-route-endpoints', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });

        map.addLayer({
          id: 'travel-route-endpoints-circle',
          type: 'circle',
          source: 'selected-route-endpoints',
          layout: {
            visibility: 'none',
          },
          paint: {
            'circle-radius': [
              'match',
              ['get', 'role'],
              'focus',
              8,
              7,
            ],
            'circle-color': [
              'match',
              ['get', 'role'],
              'origin',
              '#10b981',
              'destination',
              '#e11d48',
              'focus',
              '#f59e0b',
              '#2563eb',
            ],
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 2.5,
          },
        });

        if (map.getLayer('satellite-labels-layer')) {
          map.moveLayer('satellite-labels-layer');
        }
        for (const hlLayer of [
          'districts-selected-outline',
          'districts-compare-outline',
          'travel-routes-hover',
          'travel-routes-selected',
          'travel-routes-selected-arrows',
          'travel-route-endpoints-circle',
        ]) {
          if (map.getLayer(hlLayer)) {
            map.moveLayer(hlLayer);
          }
        }

        let lastAppliedRouteOffset: number | null = null;
        const syncSelectedRouteOffset = (m: MapLibreMap) => {
          const z = m.getZoom();
          const zTile = Math.floor(z);
          const baseOffset =
            zTile >= 13 ? 4.5 : zTile >= 11 ? 3 : zTile >= 9 ? 1.75 : 0;
          const stretch = baseOffset > 0 ? Math.pow(2, z - zTile) : 0;
          const nextOffset = Math.round(baseOffset * stretch * 4) / 4;
          if (nextOffset === lastAppliedRouteOffset) return;
          lastAppliedRouteOffset = nextOffset;

          const offsetExpr = [
            '*',
            ['coalesce', ['get', 'lane_index'], 0],
            nextOffset,
          ] as unknown as ExpressionSpecification;
          for (const layerId of [
            'travel-routes-casing',
            'travel-routes-line',
            'travel-routes-selected',
            'travel-routes-hover',
            'travel-routes-hit',
          ]) {
            if (m.getLayer(layerId)) {
              m.setPaintProperty(layerId, 'line-offset', offsetExpr);
            }
          }
        };

        const hoverPopup = new Popup({
          closeButton: false,
          closeOnClick: false,
          offset: 14,
          className: 'pointer-events-none',
        });
        let hoverTimer: ReturnType<typeof setTimeout> | null = null;
        let hoverAbort: AbortController | null = null;
        let hoverRafId: number | null = null;
        let latestHoverLngLat: { lng: number; lat: number } | null = null;
        const clearHoverPopup = () => {
          if (hoverRafId !== null) {
            cancelAnimationFrame(hoverRafId);
            hoverRafId = null;
          }
          if (hoverTimer) {
            clearTimeout(hoverTimer);
            hoverTimer = null;
          }
          if (hoverAbort) {
            hoverAbort.abort();
            hoverAbort = null;
          }
          hoverPopup.remove();
        };

        let isDraggingMap = false;
        let lastHoverCursor = '';
        const setMapCursor = (next: string) => {
          const canvas = map.getCanvas();
          if (canvas.style.cursor !== next) {
            canvas.style.cursor = next;
          }
        };

        map.on('dragstart', () => {
          isDraggingMap = true;
          clearHoverPopup();
          setMapCursor('grabbing');
        });

        map.on('dragend', () => {
          isDraggingMap = false;
          setMapCursor(lastHoverCursor || 'grab');
        });

        map.on('mousemove', (e) => {
          if (isDraggingMap) return;

          if (activeTabRef.current === 'travel' && map.getLayer('travel-routes-hit')) {
            if (hoverRafId !== null) return;
            const hoverPoint = e.point;
            const hoverLngLat = e.lngLat;
            hoverRafId = requestAnimationFrame(() => {
              hoverRafId = null;
              if (isDraggingMap || activeTabRef.current !== 'travel') return;
              const hits = map.queryRenderedFeatures(hoverPoint, {
                layers: ['travel-routes-hit'],
              });
              const top = hits[0];
              const hitId = top
                ? String((top.properties as { id?: string })?.id ?? top.id ?? '')
                : null;
              if (hitId !== hoveredRouteIdRef.current) {
                hoveredRouteIdRef.current = hitId;
                const hoverSource = map.getSource('hovered-route-highlight') as
                  | GeoJSONSource
                  | undefined;
                const full = hitId
                  ? (travelRoutesByIdRef.current.get(hitId) ?? top)
                  : null;
                hoverSource?.setData(
                  full
                    ? { type: 'FeatureCollection', features: [full] }
                    : { type: 'FeatureCollection', features: [] },
                );
              }
              if (top && !popup.isOpen()) {
                const p = top.properties as {
                  from_name?: string;
                  to_name?: string;
                  from_th?: string;
                  to_th?: string;
                  commuters?: number;
                  distance_km?: number;
                };
                const filteredCommuters = Math.round(
                  Number(p.commuters ?? 0) * routeFilterMultiplierRef.current,
                );
                const uniqueHitCount = new Set(
                  hits
                    .map((h) =>
                      String((h.properties as { id?: string })?.id ?? h.id ?? ''),
                    )
                    .filter(Boolean),
                ).size;
                hoverPopup
                  .setLngLat(hoverLngLat)
                  .setHTML(
                    `<div style="color:#111827;font-size:12px;">
                    <strong>${p.from_th || p.from_name || ''} → ${p.to_th || p.to_name || ''}</strong><br/>
                    ปริมาณเดินทาง: <strong>${filteredCommuters.toLocaleString()}</strong> เที่ยว/ชม.
                    ${uniqueHitCount > 1 ? `<div style="color:#2563eb;font-size:11px;margin-top:2px;">พบ ${uniqueHitCount} เส้นทางซ้อนกัน • คลิกเพื่อเลือก</div>` : ''}
                  </div>`,
                  )
                  .addTo(map);
              } else {
                hoverPopup.remove();
              }
              lastHoverCursor = hitId ? 'pointer' : 'grab';
              setMapCursor(lastHoverCursor);
            });
            return;
          }

          const inThailand =
            e.lngLat.lng >= 97.34 &&
            e.lngLat.lng <= 105.64 &&
            e.lngLat.lat >= 5.61 &&
            e.lngLat.lat <= 20.47;
          lastHoverCursor = inThailand ? 'pointer' : 'grab';
          setMapCursor(lastHoverCursor);

          if (!inThailand || popup.isOpen()) {
            clearHoverPopup();
            return;
          }

          latestHoverLngLat = e.lngLat;
          if (hoverPopup.isOpen()) {
            hoverPopup.setLngLat(e.lngLat);
          }

          if (hoverTimer) clearTimeout(hoverTimer);
          const hoverPoint = e.point;
          hoverTimer = setTimeout(async () => {
            if (isDraggingMap || popup.isOpen()) return;
            if (hoverAbort) hoverAbort.abort();
            const abort = new AbortController();
            hoverAbort = abort;
            const proCode = selectedProvinceCodeRef.current;
            const currentTab = activeTabRef.current;

            try {
              if (
                currentTab === 'density' &&
                densityViewModeRef.current === 'circles'
              ) {
                const hUrl = buildHotspotsFeatureInfoUrl(
                  map,
                  hoverPoint,
                  proCode,
                  1,
                  hotspotMinDensityRef.current,
                  mobilitySliceRef.current,
                  isHotspotZoomedOutRef.current,
                  mergeHotspotsRef.current,
                );
                const hRes = await fetch(hUrl, { signal: abort.signal });
                if (hRes.ok) {
                  const hInfo = (await hRes.json()) as FeatureCollection<
                    Geometry,
                    HotspotProps
                  >;
                  if (abort.signal.aborted) return;
                  const parsed = parseHotspotFeatureInfo(
                    hInfo,
                    latestHoverLngLat ?? e.lngLat,
                    filterRef.current,
                  );
                  if (parsed) {
                    const { hotspotData } = parsed;
                    hoverPopup
                      .setLngLat(latestHoverLngLat ?? e.lngLat)
                      .setHTML(
                        `<div style="color:#111827;font-size:12px;">
                          <strong>${hotspotData.amp_th ??
                        (Number(hotspotData.merged_count ?? 1) > 1
                          ? `กลุ่มความหนาแน่น (รวม ${Number(hotspotData.merged_count).toLocaleString()} จุด)`
                          : `จุดพิกัด ${hotspotData.hotspot_id ?? ''}`)
                        }</strong> <span style="color:#6b7280;">${formatMobilityProvinceTh(hotspotData.pro_th ?? hotspotData.province ?? 'LAMPHUN')}</span><br/>
                          ความหนาแน่นจุด: <strong>${Number(hotspotData.raw_density ?? hotspotData.density) === 0
                          ? '&lt; 30'
                          : hotspotData.density.toLocaleString()
                        }</strong> คน/ชม.
                        </div>`,
                      )
                      .addTo(map);
                    return;
                  }
                }
              }

              const dUrl = buildDistrictsFeatureInfoUrl(
                map,
                hoverPoint,
                proCode,
                mobilitySliceRef.current,
                resolveEffectiveMigrationParam(
                  currentTab,
                  mobilitySliceRef.current,
                ),
              );
              const dRes = await fetch(dUrl, { signal: abort.signal });
              if (!dRes.ok || abort.signal.aborted) {
                hoverPopup.remove();
                return;
              }
              const dInfo = (await dRes.json()) as FeatureCollection<
                Geometry,
                GeoServerDistrictProps
              >;
              if (abort.signal.aborted) return;
              const f = dInfo.features?.[0];
              const tamCode = String(f?.properties?.tam_code ?? f?.id ?? '');
              const props =
                districtsByCodeRef.current.get(tamCode) ?? f?.properties;
              if (!props?.tam_th) {
                hoverPopup.remove();
                return;
              }

              let metricLine = '';
              if (!props.has_data) {
                metricLine = '<span style="color:#b45309;">ยังไม่มีข้อมูลในเดือนที่เลือก</span>';
              } else if (currentTab === 'entry-exit') {
                const ee = computeEntryExitByGender(props, filterRef.current);
                const sign = ee.netFlow >= 0 ? '+' : '';
                metricLine = `เข้า–ออกสุทธิ: <strong>${sign}${ee.netFlow.toLocaleString()}</strong> คน`;
              } else {
                const pop = computeFilteredPopulation(props, filterRef.current);
                metricLine = `จำนวน: <strong>${pop.toLocaleString()}</strong> คน`;
              }

              hoverPopup
                .setLngLat(latestHoverLngLat ?? e.lngLat)
                .setHTML(
                  `<div style="color:#111827;font-size:12px;">
                    <strong>ต.${props.tam_th}</strong> <span style="color:#6b7280;">อ.${props.amp_th} • ${props.pro_th}</span><br/>
                    ${metricLine}
                  </div>`,
                )
                .addTo(map);
            } catch {
              // Ignore hover abort/network errors
            }
          }, 150);
        });

        map.on('mouseout', () => {
          isDraggingMap = false;
          lastHoverCursor = '';
          setMapCursor('');
          clearHoverPopup();
          if (hoveredRouteIdRef.current) {
            hoveredRouteIdRef.current = null;
            (
              map.getSource('hovered-route-highlight') as
              | GeoJSONSource
              | undefined
            )?.setData({ type: 'FeatureCollection', features: [] });
          }
        });

        map.on('zoom', () => {
          if (
            activeTabRef.current === 'density' &&
            densityViewModeRef.current === 'circles'
          ) {
            const nextZoomedOut = map.getZoom() < 12.5;
            setIsHotspotZoomedOut((prev) =>
              prev === nextZoomedOut ? prev : nextZoomedOut,
            );
          }
          if (activeTabRef.current === 'travel') {
            syncSelectedRouteOffset(map);
          }
        });

        let wmsClickAbort: AbortController | null = null;

        map.on('click', async (e) => {
          clearHoverPopup();
          if (wmsClickAbort) wmsClickAbort.abort();
          const controller = new AbortController();
          wmsClickAbort = controller;

          const currentTab = activeTabRef.current;
          const proCode = selectedProvinceCodeRef.current;

          const trySwitchClickedProvince = async () => {
            if (proCode === 'ALL') return false;
            try {
              const provUrl = buildProvinceFeatureInfoUrl(map, e.point);
              const provRes = await fetch(provUrl, {
                signal: controller.signal,
              });
              if (!provRes.ok) return false;
              const provInfo = (await provRes.json()) as FeatureCollection<
                Geometry,
                { pro_code?: string }
              >;
              if (controller.signal.aborted) return true;
              const clickedProCode = String(
                provInfo.features?.[0]?.properties?.pro_code ?? '',
              );
              if (
                clickedProCode &&
                clickedProCode !== proCode &&
                (SCOPED_PROVINCE_CODES as readonly string[]).includes(
                  clickedProCode,
                )
              ) {
                handleSelectProvinceRef.current(clickedProCode);
                return true;
              }
            } catch (err) {
              if ((err as { name?: string })?.name === 'AbortError') {
                return true;
              }
            }
            return false;
          };

          if (currentTab === 'travel') {
            try {
              const localHits = map.getLayer('travel-routes-hit')
                ? map.queryRenderedFeatures(e.point, {
                  layers: ['travel-routes-hit'],
                })
                : [];

              let candidateFeatures: FeatureCollection<Geometry>['features'] =
                localHits;

              if (candidateFeatures.length === 0 && travelRoutesByIdRef.current.size === 0) {
                const url = buildTravelCorridorsFeatureInfoUrl(
                  map,
                  e.point,
                  proCode,
                  mobilitySliceRef.current,
                );
                const res = await fetch(url, { signal: controller.signal });
                if (res.ok) {
                  const info = (await res.json()) as FeatureCollection<Geometry>;
                  if (controller.signal.aborted) return;
                  candidateFeatures = info.features ?? [];
                }
              }

              type TravelFeatureProps = {
                id?: string;
                province?: string;
                pro_code?: string;
                pro_th?: string;
                trip_date?: string;
                hour?: number;
                from_name?: string;
                to_name?: string;
                from_th?: string;
                to_th?: string;
                commuters?: number;
                distance_km?: number;
                duration_min?: number;
                gender_male?: number;
                gender_female?: number;
                age_lessthan_18?: number;
                age_18to25?: number;
                age_26to35?: number;
                age_36to45?: number;
                age_46to60?: number;
                age_morethan_60?: number;
                affordability_veryhigh?: number;
                affordability_high?: number;
                affordability_medium?: number;
                affordability_low?: number;
              };

              const uniqueFeatures: Array<{
                feature: FeatureCollection<Geometry>['features'][number];
                props: TravelFeatureProps;
                routeId: string;
              }> = [];
              const seenIds = new Set<string>();
              for (const f of candidateFeatures) {
                const props = f.properties as TravelFeatureProps | undefined;
                if (!props) continue;
                const routeId = String(props.id ?? f.id ?? '');
                if (!routeId || seenIds.has(routeId)) continue;
                seenIds.add(routeId);
                const fullFeature =
                  travelRoutesByIdRef.current.get(routeId) ?? f;
                uniqueFeatures.push({
                  feature: fullFeature,
                  props,
                  routeId,
                });
              }

              if (uniqueFeatures.length > 0) {
                const buildRouteStats = (
                  u: (typeof uniqueFeatures)[number],
                ): TravelRouteStats & { filteredCommuters: number } => {
                  const p = u.props;
                  const commuters = Number(p.commuters ?? 0);
                  const filteredCommuters = computeFilteredCountFromBreakdown(
                    commuters,
                    p,
                    filterRef.current,
                  );
                  const hourNum = Number(
                    p.hour ?? mobilitySliceRef.current.hour,
                  );
                  const provEn = String(p.province ?? '');
                  return {
                    id: u.routeId,
                    proCode:
                      String(p.pro_code ?? '') ||
                      MOBILITY_PROVINCE_CODE_BY_EN[provEn] ||
                      '',
                    city:
                      String(p.pro_th ?? '') ||
                      formatMobilityProvinceTh(provEn),
                    fromName: String(p.from_th || p.from_name || ''),
                    toName: String(p.to_th || p.to_name || ''),
                    commuters,
                    filteredCommuters,
                    peakHour: formatHourRange(hourNum),
                    hour: hourNum,
                    distanceKm: Number(p.distance_km ?? 0),
                    durationMin: Number(p.duration_min ?? 0),
                    coordinates: [],
                  };
                };

                const allRouteStats = uniqueFeatures
                  .map(buildRouteStats)
                  .sort((a, b) => b.filteredCommuters - a.filteredCommuters);
                const featureById = new Map(
                  uniqueFeatures.map((u) => [u.routeId, u.feature]),
                );

                const selectRouteAt = (idx: number) => {
                  const routeStats = allRouteStats[idx];
                  const feature = routeStats
                    ? featureById.get(routeStats.id)
                    : undefined;
                  if (!routeStats || !feature) return;

                  (
                    map.getSource('selected-route-highlight') as
                    | GeoJSONSource
                    | undefined
                  )?.setData({
                    type: 'FeatureCollection',
                    features: [feature],
                  });
                  syncSelectedRouteOffset(map);

                  setSelectedDistrict(null);
                  setSelectedRouteId(routeStats.id);
                  setSelectedRouteBase(routeStats);
                  setOverlappingRouteIds(
                    allRouteStats.length > 1
                      ? allRouteStats.map((r) => r.id)
                      : [],
                  );
                  setMobileFilterOpen(false);
                  popup.remove();
                };

                selectRouteAt(0);
                return;
              }
            } catch (err) {
              if ((err as { name?: string })?.name === 'AbortError') return;
              console.error('Travel WMS GetFeatureInfo error:', err);
            }

            if (await trySwitchClickedProvince()) return;

            (
              map.getSource('selected-route-highlight') as
              | GeoJSONSource
              | undefined
            )?.setData({ type: 'FeatureCollection', features: [] });
            setSelectedRouteId(null);
            setSelectedRouteBase(null);
            popup.remove();
            return;
          }

          if (
            currentTab === 'density' &&
            densityViewModeRef.current === 'circles'
          ) {
            try {
              const url = buildHotspotsFeatureInfoUrl(
                map,
                e.point,
                proCode,
                1,
                hotspotMinDensityRef.current,
                mobilitySliceRef.current,
                isHotspotZoomedOutRef.current,
                mergeHotspotsRef.current,
              );
              const res = await fetch(url, { signal: controller.signal });
              if (res.ok) {
                const info = (await res.json()) as FeatureCollection<
                  Geometry,
                  HotspotProps
                >;
                if (controller.signal.aborted) return;

                const parsed = parseHotspotFeatureInfo(
                  info,
                  e.lngLat,
                  filterRef.current,
                );
                if (parsed) {
                  const { hotspotData } = parsed;
                  (
                    map.getSource('selected-district-highlight') as
                    | GeoJSONSource
                    | undefined
                  )?.setData({ type: 'FeatureCollection', features: [] });
                  setSelectedDistrict(null);
                  hotspotLastSliceKeyRef.current = `${mobilitySliceRef.current.densityMonth}:${mobilitySliceRef.current.hour}:${mergeHotspotsRef.current}`;
                  setHotspotMissingInSlice(false);
                  setSelectedHotspot(hotspotData);
                  setMobileFilterOpen(false);
                  popup.remove();
                  return;
                }
              }
            } catch (err) {
              if ((err as { name?: string })?.name === 'AbortError') return;
              console.error('Hotspot WMS GetFeatureInfo error:', err);
            }
          }

          try {
            const distUrl = buildDistrictsFeatureInfoUrl(
              map,
              e.point,
              proCode,
              mobilitySliceRef.current,
              resolveEffectiveMigrationParam(
                currentTab,
                mobilitySliceRef.current,
              ),
            );
            const res = await fetch(distUrl, { signal: controller.signal });
            if (res.ok) {
              const info = (await res.json()) as FeatureCollection<
                Geometry,
                GeoServerDistrictProps
              >;
              if (controller.signal.aborted) return;

              const feature = info.features?.[0];
              const tamCode = String(
                feature?.properties?.tam_code ?? feature?.id ?? '',
              );
              const props =
                districtsByCodeRef.current.get(tamCode) ?? feature?.properties;
              if (feature && props?.tam_th) {
                if (comparePrimaryRef.current) {
                  if (props.tam_code !== comparePrimaryRef.current.tam_code) {
                    setCompareSecondary(props);
                  }
                  popup.remove();
                  return;
                }
                (
                  map.getSource('selected-district-highlight') as
                  | GeoJSONSource
                  | undefined
                )?.setData({
                  type: 'FeatureCollection',
                  features: [feature],
                });
                void highlightDistrictByCodeRef.current(
                  props.tam_code || tamCode,
                );
                popup.remove();
                setSelectedHotspot(null);
                setSelectedDistrict(props);
                return;
              }
            }
          } catch (err) {
            if ((err as { name?: string })?.name === 'AbortError') return;
            console.error('District WMS GetFeatureInfo error:', err);
          }

          if (await trySwitchClickedProvince()) return;

          (
            map.getSource('selected-district-highlight') as
            | GeoJSONSource
            | undefined
          )?.setData({ type: 'FeatureCollection', features: [] });
          setSelectedDistrict(null);
          popup.remove();
        });

        if (cachedInitial) {
          setRawGeoJson(initialDistricts);
        }
        map.setPadding(getResponsiveMapPadding());

        const [provRes, distRes] = await Promise.all([
          fetchWithRetry(GEOSERVER_PROVINCES_WFS_URL),
          fetchWithRetry(
            buildDistrictsWfsUrl('50', DEFAULT_MOBILITY_SLICE),
          ),
        ]);

        if (provRes.ok) {
          const provJson = (await provRes.json()) as FeatureCollection<
            Geometry,
            ProvinceOption
          >;
          const list = provJson.features
            .map((f) => f.properties)
            .filter((p) =>
              (SCOPED_PROVINCE_CODES as readonly string[]).includes(p.pro_code),
            )
            .sort((a, b) => a.pro_th.localeCompare(b.pro_th, 'th'));
          writeSessionCache('provinces', list);
          setProvinces(list);
        }

        if (distRes.ok) {
          const data = (await distRes.json()) as FeatureCollection<
            Geometry,
            GeoServerDistrictProps
          >;
          const withCenters = normalizeDistrictsCollection(data);
          provinceCacheRef.current.set(initialCacheKey, withCenters);
          writeSessionCache(`districts:${initialCacheKey}`, withCenters);
          setRawGeoJson(withCenters);
          setGeoserverError(null);
        } else if (!cachedInitial) {
          throw new Error(`GeoServer WFS error (${distRes.status})`);
        }
      } catch (err) {
        console.error('Error loading GeoServer WFS data:', err);
        setGeoserverError(
          'ไม่สามารถเชื่อมต่อ GeoServer ได้ — ระบบจะลองเชื่อมต่อใหม่อัตโนมัติ',
        );
      }
    });

    map.on('movestart', () => {
      setContextMenu(null);
    });

    map.on('contextmenu', async (e) => {
      e.preventDefault();
      const baseMenu: MapContextMenuState = {
        x: e.originalEvent.clientX,
        y: e.originalEvent.clientY,
        lng: e.lngLat.lng,
        lat: e.lngLat.lat,
        district: null,
      };
      setContextMenu(baseMenu);

      if (activeTabRef.current === 'travel') return;
      try {
        const distUrl = buildDistrictsFeatureInfoUrl(
          map,
          e.point,
          selectedProvinceCodeRef.current,
          mobilitySliceRef.current,
          resolveEffectiveMigrationParam(
            activeTabRef.current,
            mobilitySliceRef.current,
          ),
        );
        const res = await fetch(distUrl);
        if (!res.ok) return;
        const info = (await res.json()) as FeatureCollection<
          Geometry,
          GeoServerDistrictProps
        >;
        const feature = info.features?.[0];
        const tamCode = String(
          feature?.properties?.tam_code ?? feature?.id ?? '',
        );
        const props =
          districtsByCodeRef.current.get(tamCode) ?? feature?.properties;
        if (props?.tam_th) {
          setContextMenu((prev) =>
            prev &&
              prev.lng === baseMenu.lng &&
              prev.lat === baseMenu.lat
              ? { ...prev, district: props }
              : prev,
          );
        }
      } catch {
        // Ignore right-click feature lookup errors
      }
    });

    const handleResizePadding = () => {
      map.setPadding(getResponsiveMapPadding());
    };
    window.addEventListener('resize', handleResizePadding);

    mapRef.current = map;

    return () => {
      window.removeEventListener('resize', handleResizePadding);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const handleTabChange = useCallback((tab: MenuTab) => {
    setActiveTab(tab);
    setMobileFilterOpen(false);
    setSelectedHotspot(null);
    setComparePrimary(null);
    setCompareSecondary(null);
    popupRef.current?.remove();
    if (tab === 'travel') {
      setSelectedDistrict(null);
    } else {
      setSelectedRouteId(null);
      setSelectedRouteBase(null);
    }
  }, []);

  useEffect(() => {
    districtsByCodeRef.current = new Map(
      districts.map((d) => [d.tam_code, d]),
    );
  }, [districts]);

  useEffect(() => {
    selectedTamCodeRef.current = selectedDistrict?.tam_code ?? null;
    selectedRouteIdRef.current = selectedRouteId;
    selectedProvinceCodeRef.current = selectedProvinceCode;
    mobilitySliceRef.current = mobilitySlice;
    districtRatioMapRef.current = districtRatioMap;
    filterRef.current = filter;
    activeTabRef.current = activeTab;
    densityViewModeRef.current = densityViewMode;
    routeFilterMultiplierRef.current = routeFilterMultiplier;
    hotspotMinDensityRef.current = hotspotMinDensity;
    isHotspotZoomedOutRef.current = isHotspotZoomedOut;
    mergeHotspotsRef.current = mergeHotspots;
    comparePrimaryRef.current = comparePrimary;
  }, [
    selectedDistrict,
    selectedRouteId,
    selectedProvinceCode,
    mobilitySlice,
    districtRatioMap,
    filter,
    activeTab,
    densityViewMode,
    routeFilterMultiplier,
    hotspotMinDensity,
    isHotspotZoomedOut,
    mergeHotspots,
    comparePrimary,
  ]);

  // Keep primary/selected district highlight synced across province switches and compare mode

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
        map.setLayoutProperty(layerId, 'visibility', visible);
      }
    }

    if (activeTab !== 'travel') {
      hoveredRouteIdRef.current = null;
      (
        map.getSource('selected-route-highlight') as GeoJSONSource | undefined
      )?.setData({ type: 'FeatureCollection', features: [] });
      (
        map.getSource('hovered-route-highlight') as GeoJSONSource | undefined
      )?.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    let cancelled = false;
    const applyTravelHitGeoJson = (fc: FeatureCollection<Geometry>) => {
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
      travelRoutesByIdRef.current = byId;
      setTravelFeatures(enrichedFeatures);
      (
        map.getSource('travel-routes-hit-source') as GeoJSONSource | undefined
      )?.setData(enrichedFc);
    };

    const cacheKey = `mobility:${selectedProvinceCode}:${mobilitySlice.tripDate}:${mobilitySlice.hour}`;

    const cached = travelRoutesCacheRef.current.get(cacheKey);
    if (cached) {
      applyTravelHitGeoJson(cached);
      return;
    }

    (async () => {
      try {
        const wfsUrl = buildTravelCorridorsWfsUrl(
          selectedProvinceCode,
          mobilitySlice,
        );
        const res = await fetchWithRetry(wfsUrl);
        if (!res.ok) {
          if (!cancelled) {
            setGeoserverError(
              'ไม่สามารถโหลดข้อมูลเส้นทางจาก GeoServer ได้ — ระบบจะลองใหม่อัตโนมัติ',
            );
          }
          return;
        }
        if (cancelled) return;
        const fc = (await res.json()) as FeatureCollection<Geometry>;
        if (cancelled) return;
        travelRoutesCacheRef.current.set(cacheKey, fc);
        applyTravelHitGeoJson(fc);
        setGeoserverError(null);
      } catch (err) {
        console.error('Error loading travel corridors WFS:', err);
        if (!cancelled) {
          setGeoserverError(
            'ไม่สามารถเชื่อมต่อ GeoServer ได้ — ระบบจะลองเชื่อมต่อใหม่อัตโนมัติ',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    selectedProvinceCode,
    mobilitySlice,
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
    activeTab,
    travelFeatures,
    routeFilterMultiplier,
    routeMinCommuters,
    routeTopLimit,
    focusedTravelSubdistrict,
    focusedTravelDirection,
    selectedRouteId,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const marker of endpointMarkersRef.current) {
      marker.remove();
    }
    endpointMarkersRef.current = [];

    const endpointsSource = map.getSource('selected-route-endpoints') as
      | GeoJSONSource
      | undefined;

    if (activeTab !== 'travel') {
      endpointsSource?.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    let nextFc = extractFocusedSubdistrictPoint(
      travelFeatures,
      focusedTravelSubdistrict,
      (() => {
        const matched = focusedTravelSubdistrict
          ? districts.find(
              (d) =>
                d.tam_th === focusedTravelSubdistrict ||
                d.tam_en === focusedTravelSubdistrict,
            )
          : undefined;
        return matched && matched.center_lng && matched.center_lat
          ? ([Number(matched.center_lng), Number(matched.center_lat)] as [
              number,
              number,
            ])
          : null;
      })(),
    );

    if (selectedRouteId && selectedRoute) {
      const feature = travelRoutesByIdRef.current.get(selectedRouteId);
      if (feature) {
        nextFc = extractRouteEndpoints(
          feature,
          selectedRoute.fromName,
          selectedRoute.toName,
        );
      }
    } else {
      popupRef.current?.remove();
      (
        map.getSource('selected-route-highlight') as GeoJSONSource | undefined
      )?.setData({ type: 'FeatureCollection', features: [] });
    }

    endpointsSource?.setData(nextFc);

    for (const feat of nextFc.features) {
      const [lng, lat] = feat.geometry.coordinates;
      const el = document.createElement('div');
      el.className =
        'pointer-events-none select-none whitespace-nowrap rounded-md border border-white/25 bg-slate-900/90 px-2 py-0.5 font-sans text-[11.5px] font-semibold text-white shadow-sm';
      el.textContent = feat.properties.label;
      const marker = new Marker({
        element: el,
        anchor: 'bottom',
        offset: [0, -12],
      })
        .setLngLat([lng, lat])
        .addTo(map);
      endpointMarkersRef.current.push(marker);
    }
  }, [
    selectedRouteId,
    selectedRoute,
    activeTab,
    focusedTravelSubdistrict,
    travelFeatures,
    districts,
  ]);

  const loadDistrictsForSlice = useCallback(
    async (
      proCode: string,
      slice: MobilitySliceState,
      tab: MenuTab,
      fitToBounds: boolean,
    ) => {
      const map = mapRef.current;
      if (!map || !map.getSource('districts-wms')) return;

      const fitCollectionToViewport = (
        collection: FeatureCollection<Geometry, GeoServerDistrictProps>,
      ) => {
        const bbox = computeCollectionBbox(collection);
        if (!bbox) return;
        map.fitBounds(bbox, {
          padding: getResponsiveMapPadding(),
          maxZoom: 12.2,
          duration: 900,
          easing: easeOutCubic,
        });
      };

      const migrationParam = resolveEffectiveMigrationParam(tab, slice);
      const cacheKey = `${proCode}:${slice.migrationMonth}:${migrationParam}`;
      const cached = provinceCacheRef.current.get(cacheKey);
      if (cached) {
        setRawGeoJson(cached);
        if (fitToBounds) {
          fitCollectionToViewport(cached);
        }
        return;
      }

      const sessionCached = readSessionCache<
        FeatureCollection<Geometry, GeoServerDistrictProps>
      >(`districts:${cacheKey}`);
      if (sessionCached) {
        const normalized = normalizeDistrictsCollection(sessionCached);
        provinceCacheRef.current.set(cacheKey, normalized);
        setRawGeoJson(normalized);
        if (fitToBounds) {
          fitCollectionToViewport(normalized);
        }
      } else {
        setLoadingProvince(true);
      }

      try {
        const withCenters = await fetchDistrictsCollection(
          proCode,
          slice,
          migrationParam,
        );

        provinceCacheRef.current.set(cacheKey, withCenters);
        writeSessionCache(`districts:${cacheKey}`, withCenters);
        setRawGeoJson(withCenters);
        setGeoserverError(null);

        if (fitToBounds && !sessionCached) {
          fitCollectionToViewport(withCenters);
        }
      } catch (err) {
        if (!sessionCached) {
          console.error('Error loading province subdistricts:', err);
          setGeoserverError(
            'ไม่สามารถเชื่อมต่อ GeoServer ได้ — ระบบจะลองเชื่อมต่อใหม่อัตโนมัติ',
          );
        }
      } finally {
        setLoadingProvince(false);
      }
    },
    [],
  );

  const handleSelectProvince = useCallback(
    async (proCode: string) => {
      setSelectedProvinceCode(proCode);
      setSelectedDistrict(null);
      setSelectedHotspot(null);
      setSelectedRouteId(null);
      setComparePrimary(null);
      setCompareSecondary(null);
      setMobileFilterOpen(false);
      popupRef.current?.remove();
      await loadDistrictsForSlice(
        proCode,
        mobilitySliceRef.current,
        activeTabRef.current,
        true,
      );
    },
    [loadDistrictsForSlice],
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource('districts-wms')) return;
    if (activeTab === 'travel') return;
    void loadDistrictsForSlice(
      selectedProvinceCode,
      mobilitySlice,
      activeTab,
      false,
    );
  }, [
    selectedProvinceCode,
    activeTab,
    mobilitySlice,
    loadDistrictsForSlice,
  ]);

  useEffect(() => {
    handleSelectProvinceRef.current = handleSelectProvince;
  }, [handleSelectProvince]);

  const { retryGeoserverConnection } = useWmsLayerSync({
    mapRef,
    lastWmsUrlsRef,
    failedWmsSourcesRef,
    mobilitySliceRef,
    provinceCacheRef,
    selectedProvinceCode,
    activeTab,
    densityViewMode,
    filter,
    mobilitySlice,
    hotspotEnvScale,
    hotspotMinDensity,
    isHotspotZoomedOut,
    mergeHotspots,
    provinces,
    setProvinces,
    geoserverError,
    setGeoserverError,
    setRetryingGeoserver,
    handleSelectProvince,
  });

  const { highlightDistrictByCode } = useDistrictHighlight({
    mapRef,
    activeTabRef,
    mobilitySliceRef,
    highlightDistrictByCodeRef,
    selectedDistrict,
    comparePrimary,
    compareSecondary,
  });

  const handleSelectDistrict = useCallback(
    (district: GeoServerDistrictProps) => {
      if (activeTabRef.current === 'travel') return;
      if (comparePrimaryRef.current) {
        if (district.tam_code !== comparePrimaryRef.current.tam_code) {
          setCompareSecondary(district);
        }
        setMobileFilterOpen(false);
        if (district.center_lng && district.center_lat) {
          mapRef.current?.flyTo({
            center: [district.center_lng, district.center_lat],
            padding: { top: 0, bottom: 0, left: 0, right: 0 },
            zoom: 11.2,
            curve: 1.15,
            speed: 1.1,
            duration: 1000,
            easing: easeOutCubic,
          });
        }
        return;
      }
      setSelectedDistrict(district);
      setSelectedHotspot(null);
      setMobileFilterOpen(false);
      void highlightDistrictByCode(district.tam_code);
      if (district.center_lng && district.center_lat) {
        mapRef.current?.flyTo({
          center: [district.center_lng, district.center_lat],
          padding: { top: 0, bottom: 0, left: 0, right: 0 },
          zoom: Math.max(mapRef.current.getZoom(), 11.8),
          curve: 1.15,
          speed: 1.1,
          duration: 1000,
          easing: easeOutCubic,
        });
      }
    },
    [highlightDistrictByCode],
  );

  const handleCloseMobileFilter = useCallback(() => {
    setMobileFilterOpen(false);
  }, []);

  const handleDensityViewModeChange = useCallback(
    (mode: 'polygon' | 'circles') => {
      setDensityViewMode(mode);
      if (mode === 'polygon') {
        setSelectedHotspot(null);
      } else {
        setSelectedDistrict(null);
        setComparePrimary(null);
        setCompareSecondary(null);
      }
    },
    [],
  );

  const handleCloseDistrict = useCallback(() => setSelectedDistrict(null), []);
  const handleCloseRoute = useCallback(() => {
    setSelectedRouteId(null);
    setSelectedRouteBase(null);
    setOverlappingRouteIds([]);
  }, []);
  const handleCloseHotspot = useCallback(() => {
    setSelectedHotspot(null);
    setHotspotMissingInSlice(false);
    popupRef.current?.remove();
  }, []);
  const handleSelectDistrictFromHotspot = useCallback(
    (district: GeoServerDistrictProps) => {
      setSelectedHotspot(null);
      setHotspotMissingInSlice(false);
      setSelectedDistrict(district);
      void highlightDistrictByCode(district.tam_code);
    },
    [highlightDistrictByCode],
  );

  useEffect(() => {
    if (
      activeTab !== 'density' ||
      densityViewMode !== 'circles' ||
      !selectedHotspot
    ) {
      return;
    }
    const sliceKey = `${mobilitySlice.densityMonth}:${mobilitySlice.hour}:${mergeHotspots}`;
    if (hotspotLastSliceKeyRef.current === sliceKey) {
      return;
    }
    const map = mapRef.current;
    if (!map) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const pt = map.project([selectedHotspot.lng, selectedHotspot.lat]);
        const url = buildHotspotsFeatureInfoUrl(
          map,
          pt,
          selectedProvinceCode,
          hotspotEnvScale,
          0,
          mobilitySlice,
          false,
          mergeHotspots,
        );
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok || controller.signal.aborted) return;
        const info = (await res.json()) as FeatureCollection<
          Geometry,
          HotspotProps
        >;
        if (controller.signal.aborted) return;
        hotspotLastSliceKeyRef.current = sliceKey;
        const parsed = parseHotspotFeatureInfo(
          info,
          { lng: selectedHotspot.lng, lat: selectedHotspot.lat },
          filterRef.current,
        );
        if (parsed) {
          setHotspotMissingInSlice(false);
          setSelectedHotspot(parsed.hotspotData);
        } else {
          setHotspotMissingInSlice(true);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }, 120);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeTab,
    densityViewMode,
    selectedHotspot,
    selectedProvinceCode,
    hotspotEnvScale,
    mobilitySlice,
    mergeHotspots,
  ]);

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

  const selectedProvinceLabel = useMemo(() => {
    if (selectedProvinceCode === 'ALL') {
      return 'ทั้ง 3 จังหวัด (เชียงใหม่, ลำพูน, ร้อยเอ็ด)';
    }
    return (
      provinces.find((p) => p.pro_code === selectedProvinceCode)?.pro_th ??
      'เชียงใหม่'
    );
  }, [provinces, selectedProvinceCode]);

  const handleSelectRouteFromRanking = useCallback((route: TravelRouteStats) => {
    const feature = travelRoutesByIdRef.current.get(route.id);
    const map = mapRef.current;
    if (map && feature) {
      (
        map.getSource('selected-route-highlight') as GeoJSONSource | undefined
      )?.setData({ type: 'FeatureCollection', features: [feature] });
      if (route.coordinates.length >= 2) {
        let minLng = Infinity;
        let minLat = Infinity;
        let maxLng = -Infinity;
        let maxLat = -Infinity;
        for (const [lng, lat] of route.coordinates) {
          if (lng < minLng) minLng = lng;
          if (lat < minLat) minLat = lat;
          if (lng > maxLng) maxLng = lng;
          if (lat > maxLat) maxLat = lat;
        }
        map.fitBounds(
          [
            [minLng, minLat],
            [maxLng, maxLat],
          ],
          {
            padding: getResponsiveMapPadding(),
            maxZoom: 13.5,
            duration: 900,
            easing: easeOutCubic,
          },
        );
      }
    }
    setSelectedDistrict(null);
    setSelectedRouteId(route.id);
    setSelectedRouteBase(route);
    setOverlappingRouteIds([]);
    setShowRanking(false);
    setMobileFilterOpen(false);
  }, []);

  useEffect(() => {
    if (
      activeTab !== 'density' ||
      densityViewMode !== 'circles' ||
      selectedProvinceCode !== '51' ||
      !showRanking
    ) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingHotspotsRanking(true);
      try {
        const url = buildTopHotspotsWfsUrl(
          selectedProvinceCode,
          hotspotMinDensity,
          mobilitySlice,
          filter,
          mergeHotspots,
        );
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return;
        const fc = (await res.json()) as FeatureCollection<Geometry, HotspotProps>;
        if (controller.signal.aborted) return;
        const items = (fc.features ?? []).map((f) => {
          const p = f.properties;
          const coords =
            f.geometry?.type === 'Point'
              ? (f.geometry.coordinates as [number, number])
              : null;
          return {
            ...p,
            lng: Number(p.lng ?? coords?.[0] ?? 0),
            lat: Number(p.lat ?? coords?.[1] ?? 0),
            density: Number(p.density ?? 0),
            raw_density: Number(p.raw_density ?? p.density ?? 0),
          };
        });
        setTopHotspots(items);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setTopHotspots([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingHotspotsRanking(false);
        }
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeTab,
    densityViewMode,
    selectedProvinceCode,
    showRanking,
    hotspotMinDensity,
    mobilitySlice,
    filter,
    mergeHotspots,
  ]);

  const handleSelectHotspotFromRanking = useCallback((hotspot: HotspotProps) => {
    const map = mapRef.current;
    if (map && Number.isFinite(hotspot.lng) && Number.isFinite(hotspot.lat)) {
      map.flyTo({
        center: [hotspot.lng, hotspot.lat],
        padding: { top: 0, bottom: 0, left: 0, right: 0 },
        zoom: Math.max(map.getZoom(), 15.5),
        duration: 900,
        easing: easeOutCubic,
      });
      popupRef.current?.remove();
    }
    setSelectedDistrict(null);
    hotspotLastSliceKeyRef.current = `${mobilitySliceRef.current.densityMonth}:${mobilitySliceRef.current.hour}:${mergeHotspotsRef.current}`;
    setHotspotMissingInSlice(false);
    setSelectedHotspot(hotspot);
    setShowRanking(false);
    setMobileFilterOpen(false);
  }, []);

  const handleStartCompare = useCallback((district: GeoServerDistrictProps) => {
    setComparePrimary(district);
    setCompareSecondary(null);
    setShowRanking(false);
  }, []);

  const handleResetAll = useCallback(() => {
    setFilter(DEFAULT_DEMOGRAPHIC_FILTER);
    setHotspotMinDensity(0);
    setRouteMinCommuters(0);
    setMobilitySlice(DEFAULT_MOBILITY_SLICE);
    setComparePrimary(null);
    setCompareSecondary(null);
    setShowRanking(false);
    setSelectedDistrict(null);
    setSelectedHotspot(null);
    setSelectedRouteId(null);
    setSelectedRouteBase(null);
    setMobileFilterOpen(false);
    popupRef.current?.remove();
  }, []);

  const isDemographicFiltered = !isFullDemographicFilter(filter);

  const selectedFilteredPop = activeSelectedDistrict
    ? computeFilteredPopulation(activeSelectedDistrict, filter)
    : 0;
  const selectedEntryExit = activeSelectedDistrict
    ? computeEntryExitByGender(activeSelectedDistrict, filter)
    : null;

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <div
        ref={mapContainerRef}
        className="h-full w-full"
      />

      {/* Top / Left Stack: 3-Tab Menu + FilterPanel (+ SecondaryFilterPanel to the right on md+) */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-20 flex flex-col gap-2 md:top-3 md:right-auto md:left-3 md:gap-2.5">
        <div className="pointer-events-auto md:w-72">
          <SidebarPanel
            activeTab={activeTab}
            onTabChange={handleTabChange}
            mobileFilterOpen={mobileFilterOpen}
            onToggleMobileFilter={() => {
              setMobileFilterOpen((prev) => {
                const next = !prev;
                if (next) {
                  setSelectedDistrict(null);
                  setSelectedHotspot(null);
                  setSelectedRouteId(null);
                  setSelectedRouteBase(null);
                  popupRef.current?.remove();
                }
                return next;
              });
            }}
            hasActiveFilter={isDemographicFiltered}
            showRanking={showRanking}
            onToggleRanking={() => {
              setShowRanking((prev) => {
                const next = !prev;
                if (next) {
                  setComparePrimary(null);
                  setCompareSecondary(null);
                }
                return next;
              });
            }}
          />
        </div>

        <div
          className={`no-scrollbar pointer-events-none w-full max-w-sm max-h-[52dvh] flex-col gap-2 overflow-y-auto md:max-w-none md:max-h-none md:flex-row md:items-start md:gap-2 md:overflow-visible ${mobileFilterOpen ? 'flex' : 'hidden md:flex'
            }`}
        >
          <div className="pointer-events-auto w-full shrink-0 md:w-72">
            <FilterPanel
              filter={filter}
              onFilterChange={setFilter}
              provinces={provinces}
              selectedProvinceCode={selectedProvinceCode}
              onSelectProvince={handleSelectProvince}
              loadingProvince={loadingProvince}
              districts={districts}
              onSelectDistrict={handleSelectDistrict}
              onCloseMobile={handleCloseMobileFilter}
              activeTab={activeTab}
              densityViewMode={densityViewMode}
              hotspotMinDensity={hotspotMinDensity}
              onHotspotMinDensityChange={setHotspotMinDensity}
              routeMinCommuters={routeMinCommuters}
              onRouteMinCommutersChange={setRouteMinCommuters}
              routeTopLimit={routeTopLimit}
              onRouteTopLimitChange={setRouteTopLimit}
              focusedTravelSubdistrict={focusedTravelSubdistrict}
              focusedTravelDirection={focusedTravelDirection}
              onFocusedTravelDirectionChange={setFocusedTravelDirection}
              onClearFocusedTravelSubdistrict={() => {
                setFocusedTravelSubdistrict(null);
                setFocusedTravelDirection('all');
              }}
              onResetAll={handleResetAll}
              mobilitySlice={mobilitySlice}
              onMobilitySliceChange={setMobilitySlice}
              secondaryOpen={secondaryFilterOpen}
              onToggleSecondary={() => setSecondaryFilterOpen((prev) => !prev)}
              travelRouteCount={filteredTravelRoutes.length}
              travelTotalTrips={filteredTravelRoutes.reduce(
                (sum, r) => sum + r.filteredCommuters,
                0,
              )}
              onSwitchToCircles={() => {
                handleTabChange('density');
                handleDensityViewModeChange('circles');
              }}
              onSwitchToTravel={() => handleTabChange('travel')}
            />
          </div>
          {secondaryFilterOpen && (
            <div className="pointer-events-auto w-full shrink-0 md:w-48">
              <SecondaryFilterPanel
                filter={filter}
                onFilterChange={setFilter}
                onClose={() => setSecondaryFilterOpen(false)}
              />
            </div>
          )}
        </div>
      </div>

      <MapBanners
        geoserverError={geoserverError}
        retryingGeoserver={retryingGeoserver}
        onRetryGeoserver={() => void retryGeoserverConnection()}
        onDismissGeoserverError={() => setGeoserverError(null)}
        softwareRendererNotice={softwareRendererNotice}
        onDismissSoftwareNotice={() => setSoftwareRendererNotice(false)}
        loadingProvince={loadingProvince}
        loadingHotspots={loadingHotspots && activeTab === 'density' && densityViewMode === 'circles'}
        selectedProvinceCode={selectedProvinceCode}
      />

      <MapLegend
        activeTab={activeTab}
        densityViewMode={densityViewMode}
        mergeHotspots={mergeHotspots}
        entryExitMode={mobilitySlice.entryExitMode}
        legendStops={legendStops}
        onDensityViewModeChange={handleDensityViewModeChange}
        onMergeHotspotsChange={(merged) => {
          setMergeHotspots(merged);
          setSelectedHotspot(null);
          popupRef.current?.remove();
        }}
      />

      {showRanking ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-12 md:z-10 lg:right-14">
          <RankingPanel
            activeTab={activeTab}
            densityViewMode={densityViewMode}
            entryExitMode={mobilitySlice.entryExitMode}
            districts={districts}
            filter={filter}
            travelRoutes={filteredTravelRoutes}
            topHotspots={topHotspots}
            loadingHotspotsRanking={loadingHotspotsRanking}
            selectedProvinceLabel={selectedProvinceLabel}
            onSelectDistrict={(d) => {
              setShowRanking(false);
              handleSelectDistrict(d);
            }}
            onSelectRoute={handleSelectRouteFromRanking}
            onSelectHotspot={handleSelectHotspotFromRanking}
            onClose={() => setShowRanking(false)}
          />
        </div>
      ) : comparePrimary ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-12 md:z-10 lg:right-14">
          <CompareDistrictsCard
            primary={comparePrimary}
            secondary={compareSecondary}
            districts={districts}
            filter={filter}
            onSelectSecondary={setCompareSecondary}
            onClose={() => {
              setComparePrimary(null);
              setCompareSecondary(null);
            }}
          />
        </div>
      ) : (
        <DetailCards
          activeTab={activeTab}
          densityViewMode={densityViewMode}
          entryExitMode={mobilitySlice.entryExitMode}
          selectedDistrict={activeSelectedDistrict}
          selectedRoute={selectedRoute}
          overlappingRoutes={overlappingRoutes}
          routeMinCommuters={routeMinCommuters}
          hotspotMinDensity={hotspotMinDensity}
          hotspotMissingInSlice={hotspotMissingInSlice}
          onSelectOverlappingRoute={(route) => {
            const feature = travelRoutesByIdRef.current.get(route.id);
            const map = mapRef.current;
            if (map && feature) {
              (
                map.getSource('selected-route-highlight') as
                | GeoJSONSource
                | undefined
              )?.setData({ type: 'FeatureCollection', features: [feature] });
            }
            setSelectedRouteId(route.id);
            setSelectedRouteBase(route);
          }}
          activeSelectedHotspot={activeSelectedHotspot}
          districts={districts}
          isDemographicFiltered={isDemographicFiltered}
          filter={filter}
          selectedFilteredPop={selectedFilteredPop}
          selectedEntryExit={selectedEntryExit}
          onCloseDistrict={handleCloseDistrict}
          onCloseRoute={handleCloseRoute}
          onCloseHotspot={handleCloseHotspot}
          onSelectDistrictFromHotspot={handleSelectDistrictFromHotspot}
          onStartCompare={handleStartCompare}
          onFocusTravelSubdistrict={(name) => {
            setFocusedTravelSubdistrict(name);
            setFocusedTravelDirection('all');
            setSelectedRouteId(null);
            setSelectedRouteBase(null);
            setOverlappingRouteIds([]);
          }}
        />
      )}

      {contextMenu && (
        <MapContextMenu
          key={`${contextMenu.lng}-${contextMenu.lat}`}
          menu={contextMenu}
          activeCompareDistrict={comparePrimary ?? selectedDistrict}
          isComparing={Boolean(comparePrimary)}
          onClose={() => setContextMenu(null)}
          onCompareDistrict={(district) => {
            if (comparePrimary) {
              if (comparePrimary.tam_code !== district.tam_code) {
                setCompareSecondary(district);
              }
              return;
            }
            if (
              selectedDistrict &&
              selectedDistrict.tam_code !== district.tam_code
            ) {
              setComparePrimary(selectedDistrict);
              setCompareSecondary(district);
              setShowRanking(false);
              return;
            }
            setSelectedDistrict(district);
            setComparePrimary(district);
            setCompareSecondary(null);
            setShowRanking(false);
          }}
          onZoomHere={(lng, lat) => {
            mapRef.current?.flyTo({
              center: [lng, lat],
              padding: { top: 0, bottom: 0, left: 0, right: 0 },
              zoom: Math.max((mapRef.current?.getZoom() ?? 9) + 2, 13),
              duration: 750,
              easing: easeOutCubic,
            });
          }}
          onResetView={() => {
            setSelectedDistrict(null);
            setSelectedHotspot(null);
            setSelectedRouteId(null);
            setSelectedRouteBase(null);
            setComparePrimary(null);
            setCompareSecondary(null);
            popupRef.current?.remove();
            mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 500 });
          }}
        />
      )}
    </div>
  );
}