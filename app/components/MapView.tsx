'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  addProtocol,
  type ExpressionSpecification,
  type GeoJSONSource,
  type IControl,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import type { FeatureCollection, Geometry } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  BASEMAP_PMTILES_URL,
  BASEMAP_VECTOR_SOURCE_ID,
  buildBasemapVectorLayers,
  DARK_VECTOR_LAYER_IDS,
} from '../utils/basemapStyles';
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
  type TravelFocusDirection,
} from '../utils/routeGeometry';
import {
  type BasemapMode,
  buildDistrictsFeatureInfoUrl,
  buildDistrictsWfsUrl,
  buildDistrictsWmsUrl,
  buildHotspotsFeatureInfoUrl,
  buildHotspotsWmsUrl,
  buildLabelsTileUrl,
  buildProvinceFeatureInfoUrl,
  buildTravelCorridorsFeatureInfoUrl,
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
  SATELLITE_ATTRIBUTION,
  SATELLITE_TILE_URL,
  SCOPED_PROVINCE_CODES,
  writeSessionCache,
} from '../utils/geoserver';
import { useDistrictHighlight } from '../hooks/useDistrictHighlight';
import { useHotspotData } from '../hooks/useHotspotData';
import { useTravelRoutes } from '../hooks/useTravelRoutes';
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
import DetailCards from './DetailCards';
import FilterPanel from './FilterPanel';
import MapLegend from './MapLegend';
import MapBanners from './MapBanners';
import type { MapContextMenuState } from './MapContextMenu';
import SidebarPanel from './SidebarPanel';

const CompareDistrictsCard = dynamic(() => import('./CompareDistrictsCard'), {
  ssr: false,
});
const CompareMonthsCard = dynamic(() => import('./CompareMonthsCard'), {
  ssr: false,
});
const RankingPanel = dynamic(() => import('./RankingPanel'), {
  ssr: false,
});
const SecondaryFilterPanel = dynamic(() => import('./SecondaryFilterPanel'), {
  ssr: false,
});
const MapContextMenu = dynamic(() => import('./MapContextMenu'), {
  ssr: false,
});

const THAILAND_MAX_BOUNDS: [[number, number], [number, number]] = [
  [97.0, 5.5],
  [106.0, 21.0],
];
const PROVINCE_PAN_MARGIN_DEG = 0.45;

function buildSoftProvinceBounds(
  bbox: [[number, number], [number, number]],
): [[number, number], [number, number]] {
  return [
    [
      Math.max(THAILAND_MAX_BOUNDS[0][0], bbox[0][0] - PROVINCE_PAN_MARGIN_DEG),
      Math.max(THAILAND_MAX_BOUNDS[0][1], bbox[0][1] - PROVINCE_PAN_MARGIN_DEG),
    ],
    [
      Math.min(THAILAND_MAX_BOUNDS[1][0], bbox[1][0] + PROVINCE_PAN_MARGIN_DEG),
      Math.min(THAILAND_MAX_BOUNDS[1][1], bbox[1][1] + PROVINCE_PAN_MARGIN_DEG),
    ],
  ];
}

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
  const rawGeoJsonRef = useRef<FeatureCollection<
    Geometry,
    GeoServerDistrictProps
  > | null>(null);
  const filterRef = useRef<DemographicFilter>(DEFAULT_DEMOGRAPHIC_FILTER);
  const activeTabRef = useRef<MenuTab>('density');
  const densityViewModeRef = useRef<'polygon' | 'circles'>('polygon');
  const provinceCacheRef = useRef<
    Map<string, FeatureCollection<Geometry, GeoServerDistrictProps>>
  >(new Map());
  const selectedRouteIdRef = useRef<string | null>(null);
  const hotspotMinDensityRef = useRef<number>(0);
  const isHotspotZoomedOutRef = useRef<boolean>(true);
  const mergeHotspotsRef = useRef<boolean>(false);
  const comparePrimaryRef = useRef<GeoServerDistrictProps | null>(null);
  const hoveredRouteIdRef = useRef<string | null>(null);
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

  const [basemapMode, setBasemapMode] = useState<BasemapMode>(
    SATELLITE_TILE_URL ? 'satellite' : 'dark',
  );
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
  const [mergeHotspots, setMergeHotspots] = useState<boolean>(false);
  const [mobilitySlice, setMobilitySlice] = useState<MobilitySliceState>(
    DEFAULT_MOBILITY_SLICE,
  );
  const [isTimelapsePlaying, setIsTimelapsePlaying] = useState<boolean>(false);
  const [timelapseSpeed, setTimelapseSpeed] = useState<1 | 2>(1);
  const [routeMinCommuters, setRouteMinCommuters] = useState<number>(0);
  const [routeTopLimit, setRouteTopLimit] = useState<number>(30);
  const [focusedTravelSubdistrict, setFocusedTravelSubdistrict] = useState<string | null>(null);
  const [focusedTravelDirection, setFocusedTravelDirection] = useState<TravelFocusDirection>('all');
  const [showRanking, setShowRanking] = useState<boolean>(false);
  const [comparePrimary, setComparePrimary] =
    useState<GeoServerDistrictProps | null>(null);
  const [compareSecondary, setCompareSecondary] =
    useState<GeoServerDistrictProps | null>(null);
  const [compareMonthsDistrict, setCompareMonthsDistrict] =
    useState<GeoServerDistrictProps | null>(null);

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

  const {
    setSelectedHotspot,
    activeSelectedHotspot,
    overlappingHotspots,
    setOverlappingHotspots,
    hotspotMissingInSlice,
    topHotspots,
    loadingHotspotsRanking,
    markHotspotSliceSynced,
    clearHotspotSelection,
  } = useHotspotData({
    mapRef,
    filterRef,
    activeTab,
    densityViewMode,
    selectedProvinceCode,
    showRanking,
    hotspotMinDensity,
    hotspotEnvScale,
    mobilitySlice,
    filter,
    mergeHotspots,
  });

  const {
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
  } = useTravelRoutes({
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
    onGeoserverError: setGeoserverError,
  });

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

    if (
      BASEMAP_PMTILES_URL &&
      !(globalThis as { __pmtilesReady?: boolean }).__pmtilesReady
    ) {
      const protocol = new Protocol();
      addProtocol('pmtiles', protocol.tile);
      (globalThis as { __pmtilesReady?: boolean }).__pmtilesReady = true;
    }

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
          ...(BASEMAP_PMTILES_URL
            ? {
              [BASEMAP_VECTOR_SOURCE_ID]: {
                type: 'vector' as const,
                url: `pmtiles://${BASEMAP_PMTILES_URL}`,
                attribution: '© OpenStreetMap contributors',
              },
            }
            : {}),
          ...(SATELLITE_TILE_URL
            ? {
              satellite: {
                type: 'raster' as const,
                tiles: [SATELLITE_TILE_URL],
                tileSize: 256,
                maxzoom: SATELLITE_TILE_URL.includes('eox.at') ? 14 : 18,
                ...(SATELLITE_ATTRIBUTION
                  ? { attribution: SATELLITE_ATTRIBUTION }
                  : {}),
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
              'background-color': SATELLITE_TILE_URL ? '#1e293b' : '#0f172a',
            },
            layout: {
              visibility: 'visible',
            },
          },
          ...(BASEMAP_PMTILES_URL
            ? buildBasemapVectorLayers(
              SATELLITE_TILE_URL ? 'satellite' : 'dark',
            )
            : []),
          ...(SATELLITE_TILE_URL
            ? [
              {
                id: 'satellite-layer',
                type: 'raster' as const,
                source: 'satellite',
                paint: {
                  'raster-opacity': 1,
                  'raster-fade-duration': 0,
                },
                layout: {
                  visibility: 'visible' as const,
                },
              },
              {
                id: 'satellite-scrim-layer',
                type: 'background' as const,
                paint: {
                  'background-color': '#09090b',
                  'background-opacity': 0.36,
                },
                layout: {
                  visibility: 'visible' as const,
                },
              },
            ]
            : []),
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
      maxBounds: THAILAND_MAX_BOUNDS,
    });

    map.scrollZoom.setWheelZoomRate(1 / 600);
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    const fitProvinceControl: IControl = {
      onAdd(m) {
        const container = document.createElement('div');
        container.className = 'maplibregl-ctrl maplibregl-ctrl-group';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.title = 'ซูมกลับพอดีจังหวัด';
        btn.setAttribute('aria-label', 'ซูมกลับพอดีจังหวัด');
        btn.style.display = 'flex';
        btn.style.alignItems = 'center';
        btn.style.justifyContent = 'center';
        btn.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>';
        btn.onclick = () => {
          const fc = rawGeoJsonRef.current;
          const bbox = fc ? computeCollectionBbox(fc) : null;
          if (bbox) {
            m.fitBounds(bbox, {
              padding: getResponsiveMapPadding(),
              maxZoom: 12.2,
              duration: 750,
              bearing: 0,
              pitch: 0,
              easing: easeOutCubic,
            });
          } else {
            m.easeTo({ bearing: 0, pitch: 0, duration: 500 });
          }
        };
        container.appendChild(btn);
        return container;
      },
      onRemove() { },
    };
    map.addControl(fitProvinceControl, 'top-right');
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

        map.addSource('selected-hotspot-highlight', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });

        map.addLayer({
          id: 'hotspots-selected-halo',
          type: 'circle',
          source: 'selected-hotspot-highlight',
          paint: {
            'circle-radius': 15,
            'circle-color': 'transparent',
            'circle-stroke-color': '#0f172a',
            'circle-stroke-width': 5,
            'circle-stroke-opacity': 0.75,
          },
        });

        map.addLayer({
          id: 'hotspots-selected-ring',
          type: 'circle',
          source: 'selected-hotspot-highlight',
          paint: {
            'circle-radius': 15,
            'circle-color': 'transparent',
            'circle-stroke-color': '#facc15',
            'circle-stroke-width': 2.5,
            'circle-stroke-opacity': 1,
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
                  const { hotspotData, overlappingHotspots: hits } = parsed;
                  (
                    map.getSource('selected-district-highlight') as
                    | GeoJSONSource
                    | undefined
                  )?.setData({ type: 'FeatureCollection', features: [] });
                  setSelectedDistrict(null);
                  markHotspotSliceSynced(
                    mobilitySliceRef.current.densityMonth,
                    mobilitySliceRef.current.hour,
                    mergeHotspotsRef.current,
                  );
                  setOverlappingHotspots(hits);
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
  }, [
    markHotspotSliceSynced,
    routeFilterMultiplierRef,
    setOverlappingHotspots,
    setOverlappingRouteIds,
    setSelectedHotspot,
    setSelectedRouteBase,
    setSelectedRouteId,
    travelRoutesByIdRef,
  ]);

  const handleTabChange = useCallback((tab: MenuTab) => {
    setActiveTab(tab);
    setMobileFilterOpen(false);
    setSelectedHotspot(null);
    setComparePrimary(null);
    setCompareSecondary(null);
    setCompareMonthsDistrict(null);
    popupRef.current?.remove();
    if (tab === 'travel') {
      setSelectedDistrict(null);
    } else {
      setIsTimelapsePlaying(false);
      setSelectedRouteId(null);
      setSelectedRouteBase(null);
    }
  }, [setSelectedHotspot, setSelectedRouteBase, setSelectedRouteId]);

  useEffect(() => {
    rawGeoJsonRef.current = rawGeoJson;
    districtsByCodeRef.current = new Map(
      districts.map((d) => [d.tam_code, d]),
    );
  }, [rawGeoJson, districts]);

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
    routeFilterMultiplierRef,
    hotspotMinDensity,
    isHotspotZoomedOut,
    mergeHotspots,
    comparePrimary,
  ]);

  // Keep primary/selected district highlight synced across province switches and compare mode

  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource('selected-hotspot-highlight') as
      | GeoJSONSource
      | undefined;
    if (!map || !src) return;
    if (
      activeTab === 'density' &&
      densityViewMode === 'circles' &&
      activeSelectedHotspot &&
      Number.isFinite(activeSelectedHotspot.lng) &&
      Number.isFinite(activeSelectedHotspot.lat)
    ) {
      const d = Math.max(0, Number(activeSelectedHotspot.density ?? 0));
      const stops = [50, 150, 400, 1200, 4000, 15000, 50000];
      const interpPx = (sizes: number[]) => {
        if (d >= stops[stops.length - 1]) return sizes[sizes.length - 1];
        if (d <= stops[0]) return sizes[0];
        for (let i = 0; i < stops.length - 1; i++) {
          if (d >= stops[i] && d <= stops[i + 1]) {
            const t = (d - stops[i]) / (stops[i + 1] - stops[i]);
            return sizes[i] + t * (sizes[i + 1] - sizes[i]);
          }
        }
        return sizes[0];
      };
      const rFar = interpPx([1.5, 2.0, 2.8, 4.2, 6.5, 10.0, 15.0]) / 2 + 2;
      const rMid = interpPx([1.5, 1.8, 2.2, 3.0, 5.5, 10.6, 19.4]) / 2 + 2;

      const radiusMeters = Math.max(6, 3 * Math.sqrt(d / 50));
      const cosLat = Math.cos((activeSelectedHotspot.lat * Math.PI) / 180);
      // Match GeoServer SLD ScaleDenominator breakpoints (0.00028 m/px, 512px MapLibre tiles)
      const mPerPxZoom0 = 78271.51696 * cosLat;
      const zMid = Math.log2(mPerPxZoom0 / (60000 * 0.00028));
      const zMeter = Math.log2(mPerPxZoom0 / (35000 * 0.00028));
      const rAtMeter = radiusMeters / (mPerPxZoom0 / Math.pow(2, zMeter));
      const rAt18 = radiusMeters / (mPerPxZoom0 / Math.pow(2, 18));

      const radiusExpr = [
        'interpolate',
        ['exponential', 2],
        ['zoom'],
        10,
        rFar,
        zMid - 0.01,
        rFar,
        zMid,
        rMid,
        zMeter - 0.01,
        rMid,
        zMeter,
        rAtMeter + 1.5,
        18,
        rAt18 + 1.5,
      ] as unknown as ExpressionSpecification;

      for (const layerId of ['hotspots-selected-halo', 'hotspots-selected-ring']) {
        if (map.getLayer(layerId)) {
          map.setPaintProperty(layerId, 'circle-radius', radiusExpr);
        }
      }

      src.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [
                activeSelectedHotspot.lng,
                activeSelectedHotspot.lat,
              ],
            },
            properties: {},
          },
        ],
      });
    } else {
      src.setData({ type: 'FeatureCollection', features: [] });
    }
  }, [activeTab, densityViewMode, activeSelectedHotspot]);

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
    travelRoutesByIdRef,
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
        const targetBounds =
          proCode === 'ALL' ? THAILAND_MAX_BOUNDS : buildSoftProvinceBounds(bbox);
        map.setMaxBounds(THAILAND_MAX_BOUNDS);
        map.once('moveend', () => {
          if (selectedProvinceCodeRef.current === proCode) {
            map.setMaxBounds(targetBounds);
          }
        });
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
    [loadDistrictsForSlice, setSelectedHotspot, setSelectedRouteId],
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
    [highlightDistrictByCode, setSelectedHotspot],
  );

  const handleCloseMobileFilter = useCallback(() => {
    setMobileFilterOpen(false);
  }, []);

  const handleDensityViewModeChange = useCallback(
    (mode: 'polygon' | 'circles') => {
      setDensityViewMode(mode);
      if (mode === 'polygon') {
        setIsTimelapsePlaying(false);
        setSelectedHotspot(null);
      } else {
        setSelectedDistrict(null);
        setComparePrimary(null);
        setCompareSecondary(null);
      }
    },
    [setSelectedHotspot],
  );

  const handleCloseDistrict = useCallback(() => setSelectedDistrict(null), []);
  const handleCloseRoute = useCallback(() => {
    clearRouteSelection();
    (
      mapRef.current?.getSource('hovered-route-highlight') as
      | GeoJSONSource
      | undefined
    )?.setData({ type: 'FeatureCollection', features: [] });
  }, [clearRouteSelection]);
  const handleCloseHotspot = useCallback(() => {
    clearHotspotSelection();
    popupRef.current?.remove();
  }, [clearHotspotSelection]);
  const handleSelectDistrictFromHotspot = useCallback(
    (district: GeoServerDistrictProps) => {
      clearHotspotSelection();
      setSelectedDistrict(district);
      void highlightDistrictByCode(district.tam_code);
    },
    [clearHotspotSelection, highlightDistrictByCode],
  );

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
  }, [
    setOverlappingRouteIds,
    setSelectedRouteBase,
    setSelectedRouteId,
    travelRoutesByIdRef,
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
    markHotspotSliceSynced(
      mobilitySliceRef.current.densityMonth,
      mobilitySliceRef.current.hour,
      mergeHotspotsRef.current,
    );
    setOverlappingHotspots([]);
    setSelectedHotspot(hotspot);
    setShowRanking(false);
    setMobileFilterOpen(false);
  }, [markHotspotSliceSynced, setOverlappingHotspots, setSelectedHotspot]);

  const handleStartCompare = useCallback((district: GeoServerDistrictProps) => {
    setComparePrimary(district);
    setCompareSecondary(null);
    setCompareMonthsDistrict(null);
    setShowRanking(false);
  }, []);

  const handleStartCompareMonths = useCallback(
    (district: GeoServerDistrictProps) => {
      setCompareMonthsDistrict(district);
      setComparePrimary(null);
      setCompareSecondary(null);
      setShowRanking(false);
    },
    [],
  );

  useEffect(() => {
    const usesHour =
      activeTab === 'travel' ||
      (activeTab === 'density' && densityViewMode === 'circles');
    if (!isTimelapsePlaying || !usesHour) return;

    const isWaitingForData =
      (activeTab === 'travel' && loadingTravelRoutes) ||
      (activeTab === 'density' &&
        densityViewMode === 'circles' &&
        loadingHotspots);
    if (isWaitingForData) return;

    const delayMs = timelapseSpeed === 2 ? 750 : 1400;
    const timer = setTimeout(() => {
      setMobilitySlice((prev) => ({
        ...prev,
        hour: (prev.hour + 1) % 24,
      }));
    }, delayMs);

    return () => clearTimeout(timer);
  }, [
    isTimelapsePlaying,
    timelapseSpeed,
    activeTab,
    densityViewMode,
    loadingTravelRoutes,
    loadingHotspots,
    mobilitySlice.hour,
  ]);

  const handleResetAll = useCallback(() => {
    setFilter(DEFAULT_DEMOGRAPHIC_FILTER);
    setHotspotMinDensity(0);
    setRouteMinCommuters(0);
    setIsTimelapsePlaying(false);
    setMobilitySlice(DEFAULT_MOBILITY_SLICE);
    setComparePrimary(null);
    setCompareSecondary(null);
    setCompareMonthsDistrict(null);
    setShowRanking(false);
    setSelectedDistrict(null);
    setSelectedHotspot(null);
    setSelectedRouteId(null);
    setSelectedRouteBase(null);
    setMobileFilterOpen(false);
    popupRef.current?.remove();
  }, [setSelectedHotspot, setSelectedRouteBase, setSelectedRouteId]);

  const travelTotalTrips = useMemo(
    () => filteredTravelRoutes.reduce((sum, r) => sum + r.filteredCommuters, 0),
    [filteredTravelRoutes],
  );

  const handleToggleMobileFilter = useCallback(() => {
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
  }, [setSelectedHotspot, setSelectedRouteBase, setSelectedRouteId]);

  const handleToggleRanking = useCallback(() => {
    setShowRanking((prev) => {
      const next = !prev;
      if (next) {
        setComparePrimary(null);
        setCompareSecondary(null);
      }
      return next;
    });
  }, []);

  const handleClearFocusedTravelSubdistrict = useCallback(() => {
    setFocusedTravelSubdistrict(null);
    setFocusedTravelDirection('all');
  }, []);

  const handleToggleSecondary = useCallback(() => {
    setSecondaryFilterOpen((prev) => !prev);
  }, []);

  const handleCloseSecondary = useCallback(() => {
    setSecondaryFilterOpen(false);
  }, []);

  const handleSwitchToCircles = useCallback(() => {
    handleTabChange('density');
    handleDensityViewModeChange('circles');
  }, [handleDensityViewModeChange, handleTabChange]);

  const handleSwitchToTravel = useCallback(() => {
    handleTabChange('travel');
  }, [handleTabChange]);

  const handleRetryGeoserver = useCallback(() => {
    void retryGeoserverConnection();
  }, [retryGeoserverConnection]);

  const handleDismissGeoserverError = useCallback(() => {
    setGeoserverError(null);
  }, [setGeoserverError]);

  const handleDismissSoftwareNotice = useCallback(() => {
    setSoftwareRendererNotice(false);
  }, []);

  const handleHourChange = useCallback((hour: number) => {
    setMobilitySlice((prev) => ({ ...prev, hour }));
  }, []);

  const handleSelectMonth = useCallback((month: string) => {
    setMobilitySlice((prev) => ({ ...prev, migrationMonth: month }));
  }, []);

  const handleToggleTimelapse = useCallback(() => {
    setIsTimelapsePlaying((prev) => !prev);
  }, []);

  const handleStopTimelapse = useCallback(() => {
    setIsTimelapsePlaying(false);
  }, []);

  const handleMergeHotspotsChange = useCallback(
    (merged: boolean) => {
      setMergeHotspots(merged);
      setSelectedHotspot(null);
      popupRef.current?.remove();
    },
    [setSelectedHotspot],
  );

  const handleSelectDistrictFromRanking = useCallback(
    (d: GeoServerDistrictProps) => {
      setShowRanking(false);
      handleSelectDistrict(d);
    },
    [handleSelectDistrict],
  );

  const handleCloseRanking = useCallback(() => {
    setShowRanking(false);
  }, []);

  const handleCloseCompareMonths = useCallback(() => {
    setCompareMonthsDistrict(null);
  }, []);

  const handleCloseCompareDistricts = useCallback(() => {
    setComparePrimary(null);
    setCompareSecondary(null);
  }, []);

  const handleSelectOverlappingRoute = useCallback(
    (route: TravelRouteStats) => {
      const feature = travelRoutesByIdRef.current.get(route.id);
      const map = mapRef.current;
      if (map && feature) {
        (
          map.getSource('selected-route-highlight') as
          | GeoJSONSource
          | undefined
        )?.setData({ type: 'FeatureCollection', features: [feature] });
        (
          map.getSource('hovered-route-highlight') as
          | GeoJSONSource
          | undefined
        )?.setData({ type: 'FeatureCollection', features: [] });
      }
      setSelectedRouteId(route.id);
      setSelectedRouteBase(route);
    },
    [setSelectedRouteBase, setSelectedRouteId, travelRoutesByIdRef],
  );

  const handleHoverOverlappingRoute = useCallback(
    (hovered: TravelRouteStats | null) => {
      const hoverSource = mapRef.current?.getSource(
        'hovered-route-highlight',
      ) as GeoJSONSource | undefined;
      if (!hoverSource) return;
      const feature = hovered
        ? travelRoutesByIdRef.current.get(hovered.id)
        : undefined;
      hoverSource.setData({
        type: 'FeatureCollection',
        features: feature ? [feature] : [],
      });
    },
    [travelRoutesByIdRef],
  );

  const handleFocusTravelSubdistrict = useCallback(
    (name: string) => {
      setFocusedTravelSubdistrict(name);
      setFocusedTravelDirection('all');
      setSelectedRouteId(null);
      setSelectedRouteBase(null);
      setOverlappingRouteIds([]);
    },
    [setOverlappingRouteIds, setSelectedRouteBase, setSelectedRouteId],
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyBasemap = () => {
      if (map.getLayer('background-layer')) {
        map.setPaintProperty(
          'background-layer',
          'background-color',
          basemapMode === 'dark' ? '#0f172a' : '#1e293b',
        );
      }
      const setLayerVisibility = (layerId: string, visible: boolean) => {
        if (map.getLayer(layerId)) {
          map.setLayoutProperty(
            layerId,
            'visibility',
            visible ? 'visible' : 'none',
          );
        }
      };

      for (const layerId of DARK_VECTOR_LAYER_IDS) {
        setLayerVisibility(layerId, basemapMode === 'dark');
      }
      setLayerVisibility('basemap-dark-layer', basemapMode === 'dark');
      setLayerVisibility('satellite-layer', basemapMode === 'satellite');
      setLayerVisibility('satellite-scrim-layer', basemapMode === 'satellite');
    };

    if (map.isStyleLoaded()) {
      applyBasemap();
    } else {
      map.once('styledata', applyBasemap);
    }
  }, [basemapMode]);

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
            onToggleMobileFilter={handleToggleMobileFilter}
            hasActiveFilter={isDemographicFiltered}
            showRanking={showRanking}
            onToggleRanking={handleToggleRanking}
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
              onDensityViewModeChange={handleDensityViewModeChange}
              mergeHotspots={mergeHotspots}
              onMergeHotspotsChange={handleMergeHotspotsChange}
              hotspotMinDensity={hotspotMinDensity}
              onHotspotMinDensityChange={setHotspotMinDensity}
              routeMinCommuters={routeMinCommuters}
              onRouteMinCommutersChange={setRouteMinCommuters}
              routeTopLimit={routeTopLimit}
              onRouteTopLimitChange={setRouteTopLimit}
              focusedTravelSubdistrict={focusedTravelSubdistrict}
              focusedTravelDirection={focusedTravelDirection}
              onFocusedTravelDirectionChange={setFocusedTravelDirection}
              onClearFocusedTravelSubdistrict={
                handleClearFocusedTravelSubdistrict
              }
              onResetAll={handleResetAll}
              mobilitySlice={mobilitySlice}
              onMobilitySliceChange={setMobilitySlice}
              secondaryOpen={secondaryFilterOpen}
              onToggleSecondary={handleToggleSecondary}
              travelRouteCount={filteredTravelRoutes.length}
              travelTotalTrips={travelTotalTrips}
              onSwitchToCircles={handleSwitchToCircles}
              onSwitchToTravel={handleSwitchToTravel}
            />
          </div>
          {secondaryFilterOpen && (
            <div className="pointer-events-auto w-full shrink-0 md:w-48">
              <SecondaryFilterPanel
                filter={filter}
                onFilterChange={setFilter}
                onClose={handleCloseSecondary}
              />
            </div>
          )}
        </div>
      </div>

      <MapBanners
        geoserverError={geoserverError}
        retryingGeoserver={retryingGeoserver}
        onRetryGeoserver={handleRetryGeoserver}
        onDismissGeoserverError={handleDismissGeoserverError}
        softwareRendererNotice={softwareRendererNotice}
        onDismissSoftwareNotice={handleDismissSoftwareNotice}
        loadingProvince={loadingProvince}
        loadingHotspots={loadingHotspots && activeTab === 'density' && densityViewMode === 'circles'}
        selectedProvinceCode={selectedProvinceCode}
      />

      <MapLegend
        activeTab={activeTab}
        densityViewMode={densityViewMode}
        basemapMode={basemapMode}
        hasSatelliteBasemap={Boolean(SATELLITE_TILE_URL)}
        entryExitMode={mobilitySlice.entryExitMode}
        legendStops={legendStops}
        hour={mobilitySlice.hour}
        isTimelapsePlaying={isTimelapsePlaying}
        timelapseSpeed={timelapseSpeed}
        onHourChange={handleHourChange}
        onToggleTimelapse={handleToggleTimelapse}
        onTimelapseSpeedChange={setTimelapseSpeed}
        onStopTimelapse={handleStopTimelapse}
        onBasemapModeChange={setBasemapMode}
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
            onSelectDistrict={handleSelectDistrictFromRanking}
            onSelectRoute={handleSelectRouteFromRanking}
            onSelectHotspot={handleSelectHotspotFromRanking}
            onClose={handleCloseRanking}
          />
        </div>
      ) : compareMonthsDistrict ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-12 md:z-10 lg:right-14">
          <CompareMonthsCard
            district={compareMonthsDistrict}
            initialMonthA={mobilitySlice.migrationMonth}
            activeMapMonth={mobilitySlice.migrationMonth}
            migrationParam={resolveEffectiveMigrationParam(
              activeTab,
              mobilitySlice,
            )}
            filter={filter}
            onSelectMapMonth={handleSelectMonth}
            onClose={handleCloseCompareMonths}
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
            onClose={handleCloseCompareDistricts}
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
          currentHour={mobilitySlice.hour}
          tripDate={mobilitySlice.tripDate}
          mergeHotspots={mergeHotspots}
          onSelectHour={handleHourChange}
          onSelectOverlappingRoute={handleSelectOverlappingRoute}
          onHoverOverlappingRoute={handleHoverOverlappingRoute}
          activeSelectedHotspot={activeSelectedHotspot}
          overlappingHotspots={overlappingHotspots}
          onSelectOverlappingHotspot={setSelectedHotspot}
          districts={districts}
          isDemographicFiltered={isDemographicFiltered}
          filter={filter}
          selectedFilteredPop={selectedFilteredPop}
          selectedEntryExit={selectedEntryExit}
          onCloseDistrict={handleCloseDistrict}
          onCloseRoute={handleCloseRoute}
          onCloseHotspot={handleCloseHotspot}
          onSelectDistrictFromHotspot={handleSelectDistrictFromHotspot}
          onSelectMonth={handleSelectMonth}
          onStartCompare={handleStartCompare}
          onStartCompareMonths={handleStartCompareMonths}
          onFocusTravelSubdistrict={handleFocusTravelSubdistrict}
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