'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ExpressionSpecification,
  type GeoJSONSource,
  Map as MapLibreMap,
  NavigationControl,
  Popup,
  type RasterTileSource,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  PeakHourBucket,
  ProvinceOption,
  TravelRouteStats,
} from '../types/geo';
import {
  computeEntryExitByGender,
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
  getFilterRatio,
} from '../utils/population';
import {
  buildDistrictsFeatureInfoUrl,
  buildDistrictsWfsUrl,
  buildDistrictsWmsUrl,
  buildHotspotPopupHtml,
  buildHotspotsFeatureInfoUrl,
  buildHotspotsWmsUrl,
  buildProvinceFeatureInfoUrl,
  buildTravelCorridorsFeatureInfoUrl,
  buildTravelCorridorsWfsUrl,
  classifyPeakHour,
  computeCollectionBbox,
  easeOutCubic,
  fetchWithRetry,
  FIXED_ENTRY_EXIT_STOPS,
  FIXED_HOTSPOT_STOPS,
  FIXED_POPULATION_STOPS,
  FIXED_TRAVEL_STOPS,
  GEOSERVER_BASE_URL,
  GEOSERVER_BASEMAP_WMS_URL,
  GEOSERVER_PROVINCES_WFS_URL,
  getResponsiveMapPadding,
  type HotspotProps,
  LABELS_TILE_URL,
  normalizeDistrictsCollection,
  parseHotspotFeatureInfo,
  readSessionCache,
  SATELLITE_TILE_URL,
  writeSessionCache,
} from '../utils/geoserver';
import {
  buildDistrictsCsv,
  buildRoutesCsv,
  captureMapPng,
  downloadTextFile,
} from '../utils/exportData';
import {
  buildTravelLineColorExpr,
  buildTravelLineWidthExpr,
  isSoftwareWebGL,
} from '../utils/mapLayers';
import { useMapKeyboard } from '../hooks/useMapKeyboard';
import CompareDistrictsCard from './CompareDistrictsCard';
import DetailCards from './DetailCards';
import ExportConfirmModal from './ExportConfirmModal';
import FilterPanel from './FilterPanel';
import MapLegend from './MapLegend';
import MapBanners from './MapBanners';
import RankingPanel from './RankingPanel';
import SidebarPanel from './SidebarPanel';

export default function MapView() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const selectedAmpCodeRef = useRef<string | null>(null);
  const selectedProvinceCodeRef = useRef<string>('10');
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
  const comparePrimaryRef = useRef<GeoServerDistrictProps | null>(null);
  const hoveredRouteIdRef = useRef<string | null>(null);
  const travelRoutesCacheRef = useRef<Map<string, FeatureCollection<Geometry>>>(
    new Map(),
  );
  const travelRoutesByIdRef = useRef<
    Map<string, FeatureCollection<Geometry>['features'][number]>
  >(new Map());
  const handleSelectProvinceRef = useRef<(proCode: string) => void>(() => { });
  const lastWmsUrlsRef = useRef({
    districts: '',
    hotspots: '',
  });

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [softwareRendererNotice, setSoftwareRendererNotice] = useState(false);
  const [geoserverError, setGeoserverError] = useState<string | null>(null);
  const [retryingGeoserver, setRetryingGeoserver] = useState(false);
  const [hotspotMinDensity, setHotspotMinDensity] = useState<number>(0);
  const [routeMinCommuters, setRouteMinCommuters] = useState<number>(0);
  const [routePeakFilter, setRoutePeakFilter] = useState<PeakHourBucket>('all');
  const [showRanking, setShowRanking] = useState<boolean>(false);
  const [pendingExport, setPendingExport] = useState<{
    format: 'csv' | 'png';
    filename: string;
    scopeLabel: string;
    detailLabel: string;
  } | null>(null);
  const [comparePrimary, setComparePrimary] =
    useState<GeoServerDistrictProps | null>(null);
  const [compareSecondary, setCompareSecondary] =
    useState<GeoServerDistrictProps | null>(null);
  const [travelFeatures, setTravelFeatures] = useState<
    FeatureCollection<Geometry>['features']
  >([]);

  const [activeTab, setActiveTab] = useState<MenuTab>('density');
  const [densityViewMode, setDensityViewMode] = useState<'polygon' | 'circles'>(
    'polygon',
  );
  const [provinces, setProvinces] = useState<ProvinceOption[]>([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<string>('10');
  const [loadingProvince, setLoadingProvince] = useState<boolean>(false);
  const [basemapMode, setBasemapMode] = useState<'satellite' | 'flat'>(
    'satellite',
  );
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
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedRouteBase, setSelectedRouteBase] =
    useState<TravelRouteStats | null>(null);
  const routeFilterMultiplierRef = useRef<number>(1);

  const districts = useMemo(
    () => rawGeoJson?.features.map((f) => f.properties) ?? [],
    [rawGeoJson],
  );

  const districtRatioMap = useMemo(() => {
    const mapByCode = new Map<string, number>();
    const mapByName = new Map<string, number>();

    const allGenders = filter.male && filter.female;
    const allAges =
      filter.age0To14 &&
      filter.age15To24 &&
      filter.age25To59 &&
      filter.age60Plus;

    const metricFilter: DemographicFilter = {
      search: '',
      male: filter.male,
      female: filter.female,
      age0To14: filter.age0To14,
      age15To24: filter.age15To24,
      age25To59: filter.age25To59,
      age60Plus: filter.age60Plus,
    };

    for (const d of districts) {
      const multiplier =
        allGenders && allAges
          ? 1
          : (() => {
            const { genderRatio, ageRatio } = getFilterRatio(d, metricFilter);
            return genderRatio * ageRatio;
          })();

      if (d.amp_code) mapByCode.set(d.amp_code, multiplier);
      mapByName.set(`${d.pro_th}:${d.amp_th}`, multiplier);
      mapByName.set(d.amp_th, multiplier);
    }

    return { mapByCode, mapByName };
  }, [
    districts,
    filter.male,
    filter.female,
    filter.age0To14,
    filter.age15To24,
    filter.age25To59,
    filter.age60Plus,
  ]);

  const hotspotEnvScale = useMemo(() => {
    const ratios = Array.from(districtRatioMap.mapByCode.values());
    if (ratios.length === 0) return 1;
    const sum = ratios.reduce((acc, val) => acc + val, 0);
    return sum / ratios.length;
  }, [districtRatioMap]);

  const activeSelectedHotspot = useMemo(() => {
    if (!selectedHotspot) return null;
    const rawDensity = Number(
      selectedHotspot.raw_density ?? selectedHotspot.density ?? 0,
    );
    const multiplier =
      (selectedHotspot.amp_code
        ? districtRatioMap.mapByCode.get(selectedHotspot.amp_code)
        : undefined) ??
      districtRatioMap.mapByName.get(
        `${selectedHotspot.pro_th}:${selectedHotspot.amp_th}`,
      ) ??
      districtRatioMap.mapByName.get(selectedHotspot.amp_th) ??
      1;

    return {
      ...selectedHotspot,
      raw_density: rawDensity,
      density: Math.round(rawDensity * multiplier),
    };
  }, [selectedHotspot, districtRatioMap]);

  const routeFilterMultiplier = useMemo(() => {
    if (districts.length === 0) return 1;
    const totalAll = districts.reduce((s, d) => s + Number(d.population), 0);
    if (totalAll <= 0) return 1;
    const totalFiltered = districts.reduce(
      (s, d) => s + computeFilteredPopulation(d, filter),
      0,
    );
    return totalFiltered / totalAll;
  }, [districts, filter]);

  const selectedRoute = useMemo(() => {
    if (!selectedRouteBase) return null;
    const bucket = classifyPeakHour(
      selectedRouteBase.peakHour,
      selectedRouteBase.id,
    );
    if (routePeakFilter !== 'all' && bucket !== routePeakFilter) return null;
    if (
      routeMinCommuters > 0 &&
      selectedRouteBase.commuters * routeFilterMultiplier < routeMinCommuters
    ) {
      return null;
    }
    return {
      ...selectedRouteBase,
      filteredCommuters: Math.round(
        selectedRouteBase.commuters * routeFilterMultiplier,
      ),
    };
  }, [
    selectedRouteBase,
    routePeakFilter,
    routeMinCommuters,
    routeFilterMultiplier,
  ]);

  const legendStops = useMemo(() => {
    if (activeTab === 'travel') return FIXED_TRAVEL_STOPS;
    if (activeTab === 'entry-exit') return FIXED_ENTRY_EXIT_STOPS;
    if (densityViewMode === 'circles') return FIXED_HOTSPOT_STOPS;
    return FIXED_POPULATION_STOPS;
  }, [activeTab, densityViewMode]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    setWorkerUrl('/maplibre-gl-worker.mjs');

    const softwareWebGL = isSoftwareWebGL();

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      attributionControl: false,
      dragPan: {
        linearity: 0.25,
        deceleration: 2200,
        maxSpeed: 1600,
      },
      scrollZoom: {
        around: 'center',
      },
      fadeDuration: softwareWebGL ? 0 : 150,
      maxTileCacheSize: softwareWebGL ? 150 : 300,
      pixelRatio: softwareWebGL
        ? 1
        : typeof window !== 'undefined'
          ? Math.min(window.devicePixelRatio, 1.5)
          : 1,
      style: {
        version: 8,
        sources: {
          geoserverBasemap: {
            type: 'raster',
            tiles: [GEOSERVER_BASEMAP_WMS_URL],
            tileSize: 256,
          },
          satellite: {
            type: 'raster',
            tiles: [SATELLITE_TILE_URL],
            tileSize: 256,
            maxzoom: 19,
          },
          openfreemap: {
            type: 'vector',
            url: 'https://tiles.openfreemap.org/planet',
          },
          ...(LABELS_TILE_URL
            ? {
              satelliteLabels: {
                type: 'raster' as const,
                tiles: [LABELS_TILE_URL],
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
            id: 'geoserver-basemap-layer',
            type: 'raster',
            source: 'geoserverBasemap',
            layout: {
              visibility: 'none',
            },
          },
          {
            id: 'flat-park',
            type: 'fill',
            source: 'openfreemap',
            'source-layer': 'park',
            layout: {
              visibility: 'none',
            },
            paint: {
              'fill-color': '#dcfce7',
              'fill-opacity': 0.75,
            },
          },
          {
            id: 'flat-water',
            type: 'fill',
            source: 'openfreemap',
            'source-layer': 'water',
            layout: {
              visibility: 'none',
            },
            paint: {
              'fill-color': '#bae6fd',
            },
          },
          {
            id: 'flat-waterway',
            type: 'line',
            source: 'openfreemap',
            'source-layer': 'waterway',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility: 'none',
            },
            paint: {
              'line-color': '#7dd3fc',
              'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 14, 2.5],
            },
          },
          {
            id: 'flat-buildings',
            type: 'fill',
            source: 'openfreemap',
            'source-layer': 'building',
            minzoom: 13,
            layout: {
              visibility: 'none',
            },
            paint: {
              'fill-color': '#e2e8f0',
              'fill-outline-color': '#cbd5e1',
              'fill-opacity': 0.85,
            },
          },
          {
            id: 'flat-roads-casing',
            type: 'line',
            source: 'openfreemap',
            'source-layer': 'transportation',
            filter: [
              'in',
              ['get', 'class'],
              ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']],
            ],
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility: 'none',
            },
            paint: {
              'line-color': '#cbd5e1',
              'line-width': [
                'interpolate',
                ['linear'],
                ['zoom'],
                6,
                ['match', ['get', 'class'], ['motorway', 'trunk'], 1.8, 0.8],
                12,
                ['match', ['get', 'class'], ['motorway', 'trunk'], 5, 'primary', 4, 2.8],
                16,
                ['match', ['get', 'class'], ['motorway', 'trunk'], 10, 'primary', 8, 5.5],
              ],
            },
          },
          {
            id: 'flat-roads',
            type: 'line',
            source: 'openfreemap',
            'source-layer': 'transportation',
            filter: [
              'in',
              ['get', 'class'],
              ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'rail']],
            ],
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility: 'none',
            },
            paint: {
              'line-color': [
                'match',
                ['get', 'class'],
                ['motorway', 'trunk'],
                '#fde68a',
                'rail',
                '#94a3b8',
                '#ffffff',
              ],
              'line-width': [
                'interpolate',
                ['linear'],
                ['zoom'],
                6,
                ['match', ['get', 'class'], ['motorway', 'trunk'], 1, 0.4],
                12,
                ['match', ['get', 'class'], ['motorway', 'trunk'], 3.2, 'primary', 2.4, ['secondary', 'tertiary'], 1.5, 0.7],
                16,
                ['match', ['get', 'class'], ['motorway', 'trunk'], 7.5, 'primary', 5.5, ['secondary', 'tertiary'], 3.6, 1.8],
              ],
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
      center: [100.65, 13.70],
      zoom: 9.8,
      minZoom: 4,
      maxZoom: 16,
      maxBounds: [
        [95.0, 4.0],
        [106.5, 23.0],

      ],
    });

    map.scrollZoom.setWheelZoomRate(1 / 600);
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    // map.addControl(new AttributionControl(), 'bottom-left');
    map.addControl(new ScaleControl(), 'bottom-left');

    const popup = new Popup({ closeButton: false, closeOnClick: true });
    popupRef.current = popup;

    map.on('error', (ev) => {
      const srcId = (ev as { sourceId?: string }).sourceId;
      if (
        srcId === 'districts-wms' ||
        srcId === 'hotspots-wms' ||
        srcId === 'satelliteLabels' ||
        srcId === 'geoserverBasemap'
      ) {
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

        const cachedBangkok = readSessionCache<
          FeatureCollection<Geometry, GeoServerDistrictProps>
        >('districts:10');

        const initialDistricts: FeatureCollection<
          Geometry,
          GeoServerDistrictProps
        > = cachedBangkok
            ? normalizeDistrictsCollection(cachedBangkok)
            : { type: 'FeatureCollection', features: [] };

        if (cachedBangkok) {
          provinceCacheRef.current.set('10', initialDistricts);
        }

        const initialDistrictsWmsUrl = buildDistrictsWmsUrl(
          '10',
          'density',
          'polygon',
          DEFAULT_DEMOGRAPHIC_FILTER,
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
            'raster-fade-duration': 0,
          },
        });

        map.addSource('selected-district-highlight', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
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

        const initialHotspotsWmsUrl = buildHotspotsWmsUrl('10');
        lastWmsUrlsRef.current.hotspots = initialHotspotsWmsUrl;

        map.addSource('hotspots-wms', {
          type: 'raster',
          tiles: [initialHotspotsWmsUrl],
          tileSize: 512,
          maxzoom: 14,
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
            'raster-fade-duration': 0,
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

        map.addLayer({
          id: 'travel-routes-casing',
          type: 'line',
          source: 'travel-routes-hit-source',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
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

        if (map.getLayer('satellite-labels-layer')) {
          map.moveLayer('satellite-labels-layer');
        }
        for (const hlLayer of [
          'districts-selected-outline',
          'districts-compare-outline',
          'travel-routes-hover',
          'travel-routes-selected',
        ]) {
          if (map.getLayer(hlLayer)) {
            map.moveLayer(hlLayer);
          }
        }

        const syncSelectedRouteOffset = (m: MapLibreMap) => {
          const z = m.getZoom();
          const zTile = Math.floor(z);
          const baseOffset = zTile >= 13 ? 6 : zTile >= 12 ? 3 : 0;
          const stretch = Math.pow(2, z - zTile);
          const offsetExpr = [
            '*',
            ['coalesce', ['get', 'lane_index'], 0],
            baseOffset * stretch,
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
        let latestHoverLngLat: { lng: number; lat: number } | null = null;
        const clearHoverPopup = () => {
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
            const hits = map.queryRenderedFeatures(e.point, {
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
                .setLngLat(e.lngLat)
                .setHTML(
                  `<div style="color:#111827;font-size:12px;">
                    <strong>${p.from_name ?? ''} → ${p.to_name ?? ''}</strong><br/>
                    ความหนาแน่น: <strong>${filteredCommuters.toLocaleString()}</strong> คน/วัน
                    ${uniqueHitCount > 1 ? `<div style="color:#2563eb;font-size:11px;margin-top:2px;">พบ ${uniqueHitCount} เส้นทางซ้อนกัน • คลิกเพื่อเลือก</div>` : ''}
                  </div>`,
                )
                .addTo(map);
            } else {
              hoverPopup.remove();
            }
            lastHoverCursor = hitId ? 'pointer' : 'grab';
            setMapCursor(lastHoverCursor);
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
                    districtRatioMapRef.current,
                  );
                  if (parsed) {
                    const { hotspotData } = parsed;
                    hoverPopup
                      .setLngLat(latestHoverLngLat ?? e.lngLat)
                      .setHTML(
                        `<div style="color:#111827;font-size:12px;">
                          <strong>${hotspotData.amp_th}</strong> <span style="color:#6b7280;">${hotspotData.pro_th}</span><br/>
                          ความหนาแน่นจุด: <strong>${hotspotData.density.toLocaleString()}</strong> คน/จุด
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
              const ampCode = String(f?.properties?.amp_code ?? f?.id ?? '');
              const props =
                districtsByCodeRef.current.get(ampCode) ?? f?.properties;
              if (!props?.amp_th) {
                hoverPopup.remove();
                return;
              }

              let metricLine = '';
              if (currentTab === 'entry-exit') {
                const ee = computeEntryExitByGender(props, filterRef.current);
                const sign = ee.netFlow >= 0 ? '+' : '';
                metricLine = `เข้า–ออกสุทธิ: <strong>${sign}${ee.netFlow.toLocaleString()}</strong> คน/วัน`;
              } else {
                const pop = computeFilteredPopulation(props, filterRef.current);
                metricLine = `ประชากร: <strong>${pop.toLocaleString()}</strong> คน`;
              }

              hoverPopup
                .setLngLat(latestHoverLngLat ?? e.lngLat)
                .setHTML(
                  `<div style="color:#111827;font-size:12px;">
                    <strong>${props.amp_th}</strong> <span style="color:#6b7280;">${props.pro_th}</span><br/>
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
              if (clickedProCode && clickedProCode !== proCode) {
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
                pro_code?: string;
                city?: string;
                from_name?: string;
                to_name?: string;
                commuters?: number;
                distance_km?: number;
                duration_min?: number;
                peak_hour?: string;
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
                const selectRouteAt = (idx: number) => {
                  const item = uniqueFeatures[idx];
                  if (!item) return;
                  const { feature, props: p, routeId } = item;
                  const commuters = Number(p.commuters ?? 0);
                  const filteredCommuters = Math.round(
                    commuters * routeFilterMultiplierRef.current,
                  );
                  const distKm = Number(p.distance_km ?? 0);
                  const durMin = Number(p.duration_min ?? 0);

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
                  setSelectedRouteId(routeId);
                  setSelectedRouteBase({
                    id: routeId,
                    proCode: String(p.pro_code ?? ''),
                    city: String(p.city ?? ''),
                    fromName: String(p.from_name ?? ''),
                    toName: String(p.to_name ?? ''),
                    commuters,
                    filteredCommuters,
                    peakHour: String(p.peak_hour ?? '-'),
                    distanceKm: distKm,
                    durationMin: durMin,
                    coordinates: [],
                  });
                  setMobileFilterOpen(false);

                  const switcherHtml =
                    uniqueFeatures.length > 1
                      ? `<div style="margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid #e5e7eb;">
                            <div style="font-size:11px;color:#6b7280;margin-bottom:4px;">พบ ${uniqueFeatures.length} เส้นทางซ้อนกัน (เลือกดูข้อมูล):</div>
                            <div style="display:flex;flex-direction:column;gap:3px;max-height:110px;overflow-y:auto;">
                              ${uniqueFeatures
                        .map((u, i) => {
                          const active = i === idx;
                          const uCount = Math.round(
                            Number(u.props.commuters ?? 0) *
                            routeFilterMultiplierRef.current,
                          );
                          return `<button type="button" data-route-idx="${i}" style="text-align:left;padding:3px 6px;border-radius:4px;font-size:11px;cursor:pointer;border:1px solid ${active ? '#2563eb' : '#d1d5db'};background:${active ? '#eff6ff' : '#ffffff'};color:${active ? '#1d4ed8' : '#374151'};font-weight:${active ? '600' : '400'};">
                                    ${i + 1}. ${u.props.from_name ?? ''} → ${u.props.to_name ?? ''} (${uCount.toLocaleString()})
                                  </button>`;
                        })
                        .join('')}
                            </div>
                          </div>`
                      : '';

                  popup
                    .setLngLat(e.lngLat)
                    .setHTML(
                      `<div style="color:#111827;font-size:12px;min-width:210px;">
                          ${switcherHtml}
                          <strong>${p.from_name ?? ''} → ${p.to_name ?? ''}</strong><br/>
                          ความหนาแน่น: <strong>${filteredCommuters.toLocaleString()}</strong> คน/วัน<br/>
                          ${distKm > 0 ? `ระยะทาง: ${distKm} กม. (${durMin} นาที)<br/>` : ''}
                          ช่วงเร่งด่วน: ${p.peak_hour ?? '-'}
                        </div>`,
                    )
                    .addTo(map);

                  const popupEl = popup.getElement();
                  if (popupEl && uniqueFeatures.length > 1) {
                    popupEl
                      .querySelectorAll<HTMLButtonElement>('button[data-route-idx]')
                      .forEach((btn) => {
                        btn.onclick = (ev) => {
                          ev.stopPropagation();
                          const nextIdx = Number(btn.dataset.routeIdx ?? 0);
                          selectRouteAt(nextIdx);
                        };
                      });
                  }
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
                districtRatioMapRef.current.mapByCode.get(proCode) ?? 1,
                hotspotMinDensityRef.current,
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
                  districtRatioMapRef.current,
                );
                if (parsed) {
                  const { hotspotData } = parsed;
                  (
                    map.getSource('selected-district-highlight') as
                    | GeoJSONSource
                    | undefined
                  )?.setData({ type: 'FeatureCollection', features: [] });
                  setSelectedDistrict(null);
                  setSelectedHotspot(hotspotData);
                  setMobileFilterOpen(false);

                  popup
                    .setLngLat([hotspotData.lng, hotspotData.lat])
                    .setHTML(buildHotspotPopupHtml(hotspotData))
                    .addTo(map);
                  return;
                }
              }
            } catch (err) {
              if ((err as { name?: string })?.name === 'AbortError') return;
              console.error('Hotspot WMS GetFeatureInfo error:', err);
            }
          }

          try {
            const distUrl = buildDistrictsFeatureInfoUrl(map, e.point, proCode);
            const res = await fetch(distUrl, { signal: controller.signal });
            if (res.ok) {
              const info = (await res.json()) as FeatureCollection<
                Geometry,
                GeoServerDistrictProps
              >;
              if (controller.signal.aborted) return;

              const feature = info.features?.[0];
              const ampCode = String(
                feature?.properties?.amp_code ?? feature?.id ?? '',
              );
              const props =
                districtsByCodeRef.current.get(ampCode) ?? feature?.properties;
              if (feature && props?.amp_th) {
                if (comparePrimaryRef.current) {
                  if (props.amp_code !== comparePrimaryRef.current.amp_code) {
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

        if (cachedBangkok) {
          setRawGeoJson(initialDistricts);
        }
        map.setPadding(getResponsiveMapPadding());

        const [provRes, distRes] = await Promise.all([
          fetchWithRetry(GEOSERVER_PROVINCES_WFS_URL),
          fetchWithRetry(buildDistrictsWfsUrl('10')),
        ]);

        if (provRes.ok) {
          const provJson = (await provRes.json()) as FeatureCollection<
            Geometry,
            ProvinceOption
          >;
          const list = provJson.features
            .map((f) => f.properties)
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
          provinceCacheRef.current.set('10', withCenters);
          writeSessionCache('districts:10', withCenters);
          setRawGeoJson(withCenters);
          setGeoserverError(null);
        } else if (!cachedBangkok) {
          throw new Error(`GeoServer WFS error (${distRes.status})`);
        }
      } catch (err) {
        console.error('Error loading GeoServer WFS data:', err);
        setGeoserverError(
          'ไม่สามารถเชื่อมต่อ GeoServer ได้ — ระบบจะลองเชื่อมต่อใหม่อัตโนมัติ',
        );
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

  useMapKeyboard({
    mobileFilterOpen,
    showRanking,
    hasCompare: Boolean(comparePrimary),
    hasSelection: Boolean(selectedDistrict || selectedHotspot || selectedRouteId),
    onCloseMobileFilter: () => setMobileFilterOpen(false),
    onCloseRanking: () => setShowRanking(false),
    onClearCompare: () => {
      setComparePrimary(null);
      setCompareSecondary(null);
    },
    onClearSelection: () => {
      setSelectedDistrict(null);
      setSelectedHotspot(null);
      setSelectedRouteId(null);
      setSelectedRouteBase(null);
      popupRef.current?.remove();
    },
    onTabChange: handleTabChange,
  });

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource('districts-wms') as
      | RasterTileSource
      | undefined;
    if (!source) return;

    const nextUrl = buildDistrictsWmsUrl(
      selectedProvinceCode,
      activeTab,
      densityViewMode,
      {
        search: '',
        male: filter.male,
        female: filter.female,
        age0To14: filter.age0To14,
        age15To24: filter.age15To24,
        age25To59: filter.age25To59,
        age60Plus: filter.age60Plus,
      },
    );
    if (nextUrl === lastWmsUrlsRef.current.districts) return;
    lastWmsUrlsRef.current.districts = nextUrl;
    source.setTiles([nextUrl]);
  }, [
    selectedProvinceCode,
    activeTab,
    densityViewMode,
    filter.male,
    filter.female,
    filter.age0To14,
    filter.age15To24,
    filter.age25To59,
    filter.age60Plus,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('hotspots-wms-layer')) return;

    const showCircles =
      activeTab === 'density' && densityViewMode === 'circles';
    map.setLayoutProperty(
      'hotspots-wms-layer',
      'visibility',
      showCircles ? 'visible' : 'none',
    );

    if (showCircles) {
      const nextUrl = buildHotspotsWmsUrl(
        selectedProvinceCode,
        hotspotEnvScale,
        hotspotMinDensity,
      );
      if (nextUrl === lastWmsUrlsRef.current.hotspots) return;
      lastWmsUrlsRef.current.hotspots = nextUrl;
      const source = map.getSource('hotspots-wms') as
        | RasterTileSource
        | undefined;
      source?.setTiles([nextUrl]);
    }
  }, [
    activeTab,
    densityViewMode,
    selectedProvinceCode,
    hotspotEnvScale,
    hotspotMinDensity,
  ]);

  useEffect(() => {
    districtsByCodeRef.current = new Map(
      districts.map((d) => [d.amp_code, d]),
    );
  }, [districts]);

  useEffect(() => {
    selectedAmpCodeRef.current = selectedDistrict?.amp_code ?? null;
    selectedRouteIdRef.current = selectedRouteId;
    selectedProvinceCodeRef.current = selectedProvinceCode;
    districtRatioMapRef.current = districtRatioMap;
    filterRef.current = filter;
    activeTabRef.current = activeTab;
    densityViewModeRef.current = densityViewMode;
    routeFilterMultiplierRef.current = routeFilterMultiplier;
    hotspotMinDensityRef.current = hotspotMinDensity;
    comparePrimaryRef.current = comparePrimary;
  }, [
    selectedDistrict,
    selectedRouteId,
    selectedProvinceCode,
    districtRatioMap,
    filter,
    activeTab,
    densityViewMode,
    routeFilterMultiplier,
    hotspotMinDensity,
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
      'travel-routes-selected',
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
        const rid = String(p.id ?? f.id ?? '');
        const peakHour = String(p.peak_hour ?? '');
        return {
          ...f,
          properties: {
            ...p,
            peak_bucket: classifyPeakHour(peakHour, rid),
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

    const cached = travelRoutesCacheRef.current.get(selectedProvinceCode);
    if (cached) {
      applyTravelHitGeoJson(cached);
      return;
    }

    (async () => {
      try {
        const res = await fetchWithRetry(
          buildTravelCorridorsWfsUrl(selectedProvinceCode),
        );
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
        travelRoutesCacheRef.current.set(selectedProvinceCode, fc);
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
  }, [activeTab, selectedProvinceCode]);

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

    const conditions: ExpressionSpecification[] = [];
    if (routePeakFilter !== 'all') {
      conditions.push([
        '==',
        ['get', 'peak_bucket'],
        routePeakFilter,
      ] as unknown as ExpressionSpecification);
    }
    if (routeMinCommuters > 0) {
      conditions.push([
        '>=',
        ['*', ['coalesce', ['get', 'commuters'], 0], routeFilterMultiplier],
        routeMinCommuters,
      ] as unknown as ExpressionSpecification);
    }
    const filterExpr =
      conditions.length > 0
        ? (['all', ...conditions] as unknown as ExpressionSpecification)
        : null;
    for (const layerId of [
      'travel-routes-casing',
      'travel-routes-line',
      'travel-routes-hit',
    ]) {
      if (map.getLayer(layerId)) {
        map.setFilter(layerId, filterExpr);
      }
    }
  }, [activeTab, routeFilterMultiplier, routePeakFilter, routeMinCommuters]);

  useEffect(() => {
    if (selectedRouteId && selectedRoute) return;
    popupRef.current?.remove();
    const source = mapRef.current?.getSource('selected-route-highlight') as
      | GeoJSONSource
      | undefined;
    source?.setData({ type: 'FeatureCollection', features: [] });
  }, [selectedRouteId, selectedRoute]);

  const handleSelectProvince = useCallback(async (proCode: string) => {
    setSelectedProvinceCode(proCode);
    setSelectedDistrict(null);
    setSelectedHotspot(null);
    setSelectedRouteId(null);
    setComparePrimary(null);
    setCompareSecondary(null);
    setMobileFilterOpen(false);
    popupRef.current?.remove();

    const map = mapRef.current;
    if (!map || !map.getSource('districts-wms')) return;

    const cached = provinceCacheRef.current.get(proCode);
    if (cached) {
      setRawGeoJson(cached);
      const bbox = computeCollectionBbox(cached);
      if (bbox) {
        map.fitBounds(bbox, {
          padding: getResponsiveMapPadding(),
          maxZoom: 10.5,
          duration: 900,
          easing: easeOutCubic,
        });
      }
      return;
    }

    const sessionCached = readSessionCache<
      FeatureCollection<Geometry, GeoServerDistrictProps>
    >(`districts:${proCode}`);
    if (sessionCached) {
      const normalized = normalizeDistrictsCollection(sessionCached);
      provinceCacheRef.current.set(proCode, normalized);
      setRawGeoJson(normalized);
      const bbox = computeCollectionBbox(normalized);
      if (bbox) {
        map.fitBounds(bbox, {
          padding: getResponsiveMapPadding(),
          maxZoom: 10.5,
          duration: 900,
          easing: easeOutCubic,
        });
      }
    } else {
      setLoadingProvince(true);
    }

    try {
      const res = await fetchWithRetry(buildDistrictsWfsUrl(proCode));
      if (!res.ok) throw new Error(`GeoServer WFS error (${res.status})`);
      const data = (await res.json()) as FeatureCollection<
        Geometry,
        GeoServerDistrictProps
      >;
      const withCenters = normalizeDistrictsCollection(data);

      provinceCacheRef.current.set(proCode, withCenters);
      writeSessionCache(`districts:${proCode}`, withCenters);
      setRawGeoJson(withCenters);
      setGeoserverError(null);

      if (!sessionCached) {
        const bbox = computeCollectionBbox(withCenters);
        if (bbox) {
          map.fitBounds(bbox, {
            padding: getResponsiveMapPadding(),
            maxZoom: 10.5,
            duration: 900,
            easing: easeOutCubic,
          });
        }
      }
    } catch (err) {
      if (!sessionCached) {
        console.error('Error loading province districts:', err);
        setGeoserverError(
          'ไม่สามารถเชื่อมต่อ GeoServer ได้ — ระบบจะลองเชื่อมต่อใหม่อัตโนมัติ',
        );
      }
    } finally {
      setLoadingProvince(false);
    }
  }, []);

  useEffect(() => {
    handleSelectProvinceRef.current = handleSelectProvince;
  }, [handleSelectProvince]);

  const setFlatDetailVisibility = (map: MapLibreMap, visible: boolean) => {
    const v = visible ? 'visible' : 'none';
    for (const id of [
      'flat-park',
      'flat-water',
      'flat-waterway',
      'flat-buildings',
      'flat-roads-casing',
      'flat-roads',
    ]) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', v);
      }
    }
  };

  const retryGeoserverConnection = useCallback(async () => {
    setRetryingGeoserver(true);
    try {
      const provRes = await fetch(GEOSERVER_PROVINCES_WFS_URL);
      if (!provRes.ok) throw new Error(`HTTP ${provRes.status}`);

      if (provinces.length === 0) {
        const provJson = (await provRes.json()) as FeatureCollection<
          Geometry,
          ProvinceOption
        >;
        const list = provJson.features
          .map((f) => f.properties)
          .sort((a, b) => a.pro_th.localeCompare(b.pro_th, 'th'));
        writeSessionCache('provinces', list);
        setProvinces(list);
      }

      if (!provinceCacheRef.current.has(selectedProvinceCode)) {
        await handleSelectProvince(selectedProvinceCode);
      }

      const map = mapRef.current;
      if (map) {
        const stamp = Date.now();
        const distSrc = map.getSource('districts-wms') as
          | RasterTileSource
          | undefined;
        if (distSrc) {
          const distUrl = buildDistrictsWmsUrl(
            selectedProvinceCode,
            activeTab,
            densityViewMode,
            {
              search: '',
              male: filter.male,
              female: filter.female,
              age0To14: filter.age0To14,
              age15To24: filter.age15To24,
              age25To59: filter.age25To59,
              age60Plus: filter.age60Plus,
            },
          );
          distSrc.setTiles([`${distUrl}&_r=${stamp}`]);
        }
        if (activeTab === 'density' && densityViewMode === 'circles') {
          const hsSrc = map.getSource('hotspots-wms') as
            | RasterTileSource
            | undefined;
          if (hsSrc) {
            hsSrc.setTiles([
              `${buildHotspotsWmsUrl(selectedProvinceCode, hotspotEnvScale)}&_r=${stamp}`,
            ]);
          }
        }
      }

      setGeoserverError(null);
    } catch {
      // Keep error banner active until GeoServer recovers
    } finally {
      setRetryingGeoserver(false);
    }
  }, [
    provinces.length,
    selectedProvinceCode,
    handleSelectProvince,
    activeTab,
    densityViewMode,
    filter.male,
    filter.female,
    filter.age0To14,
    filter.age15To24,
    filter.age25To59,
    filter.age60Plus,
    hotspotEnvScale,
  ]);

  useEffect(() => {
    if (!geoserverError) return;
    const timer = setInterval(() => {
      void retryGeoserverConnection();
    }, 10000);
    return () => clearInterval(timer);
  }, [geoserverError, retryGeoserverConnection]);

  const toggleBasemap = (mode: 'satellite' | 'flat') => {
    setBasemapMode(mode);
    const map = mapRef.current;
    if (!map) return;

    map.setLayoutProperty(
      'satellite-layer',
      'visibility',
      mode === 'satellite' ? 'visible' : 'none',
    );
    if (map.getLayer('satellite-labels-layer')) {
      map.setLayoutProperty('satellite-labels-layer', 'visibility', 'visible');
    }
    map.setPaintProperty(
      'background-layer',
      'background-color',
      mode === 'flat' ? '#f1f5f9' : '#1e293b',
    );
    map.setLayoutProperty(
      'geoserver-basemap-layer',
      'visibility',
      mode === 'flat' ? 'visible' : 'none',
    );
    setFlatDetailVisibility(map, mode === 'flat');
  };

  const highlightDistrictByCode = useCallback(
    async (ampCode: string, sourceId = 'selected-district-highlight') => {
      try {
        const filter = encodeURIComponent(`amp_code='${ampCode}'`);
        const res = await fetch(
          `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:districts_population_web&outputFormat=application/json&propertyName=amp_code,geom&cql_filter=${filter}`,
        );
        if (!res.ok) return;
        const fc = (await res.json()) as FeatureCollection<Geometry>;
        const source = mapRef.current?.getSource(sourceId) as
          | GeoJSONSource
          | undefined;
        source?.setData(fc);
      } catch {
        // Ignore single-district highlight fetch errors
      }
    },
    [],
  );

  useEffect(() => {
    if (comparePrimary) {
      void highlightDistrictByCode(
        comparePrimary.amp_code,
        'selected-district-highlight',
      );
      return;
    }
    if (selectedDistrict) return;
    const source = mapRef.current?.getSource('selected-district-highlight') as
      | GeoJSONSource
      | undefined;
    source?.setData({ type: 'FeatureCollection', features: [] });
  }, [selectedDistrict, comparePrimary, highlightDistrictByCode]);

  useEffect(() => {
    if (!comparePrimary || !compareSecondary) {
      const source = mapRef.current?.getSource('compare-district-highlight') as
        | GeoJSONSource
        | undefined;
      source?.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    void highlightDistrictByCode(
      compareSecondary.amp_code,
      'compare-district-highlight',
    );
  }, [comparePrimary, compareSecondary, highlightDistrictByCode]);

  const handleSelectDistrict = useCallback(
    (district: GeoServerDistrictProps) => {
      if (activeTabRef.current === 'travel') return;
      if (comparePrimaryRef.current) {
        if (district.amp_code !== comparePrimaryRef.current.amp_code) {
          setCompareSecondary(district);
        }
        setMobileFilterOpen(false);
        if (district.center_lng && district.center_lat) {
          mapRef.current?.flyTo({
            center: [district.center_lng, district.center_lat],
            padding: getResponsiveMapPadding(),
            zoom: 9.8,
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
      void highlightDistrictByCode(district.amp_code);
      if (district.center_lng && district.center_lat) {
        mapRef.current?.flyTo({
          center: [district.center_lng, district.center_lat],
          padding: getResponsiveMapPadding(),
          zoom: 9.8,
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
      }
    },
    [],
  );

  const handleCloseDistrict = useCallback(() => setSelectedDistrict(null), []);
  const handleCloseRoute = useCallback(() => {
    setSelectedRouteId(null);
    setSelectedRouteBase(null);
  }, []);
  const handleCloseHotspot = useCallback(() => {
    setSelectedHotspot(null);
    popupRef.current?.remove();
  }, []);
  const handleSelectDistrictFromHotspot = useCallback(
    (district: GeoServerDistrictProps) => {
      setSelectedHotspot(null);
      setSelectedDistrict(district);
      void highlightDistrictByCode(district.amp_code);
    },
    [highlightDistrictByCode],
  );

  const filteredTravelRoutes = useMemo<TravelRouteStats[]>(() => {
    const out: TravelRouteStats[] = [];
    for (const f of travelFeatures) {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const id = String(p.id ?? f.id ?? '');
      if (!id) continue;
      const peakHour = String(p.peak_hour ?? '-');
      const bucket = classifyPeakHour(peakHour, id);
      if (routePeakFilter !== 'all' && bucket !== routePeakFilter) continue;
      const commuters = Number(p.commuters ?? 0);
      const filteredCommuters = Math.round(commuters * routeFilterMultiplier);
      if (routeMinCommuters > 0 && filteredCommuters < routeMinCommuters) {
        continue;
      }
      let coordinates: [number, number][] = [];
      if (f.geometry?.type === 'LineString') {
        coordinates = f.geometry.coordinates as [number, number][];
      } else if (f.geometry?.type === 'MultiLineString') {
        coordinates = (f.geometry.coordinates[0] ?? []) as [number, number][];
      }
      out.push({
        id,
        proCode: String(p.pro_code ?? ''),
        city: String(p.city ?? ''),
        fromName: String(p.from_name ?? ''),
        toName: String(p.to_name ?? ''),
        commuters,
        filteredCommuters,
        peakHour,
        distanceKm: Number(p.distance_km ?? 0),
        durationMin: Number(p.duration_min ?? 0),
        coordinates,
      });
    }
    return out;
  }, [
    travelFeatures,
    routePeakFilter,
    routeFilterMultiplier,
    routeMinCommuters,
  ]);

  const selectedProvinceLabel = useMemo(() => {
    if (selectedProvinceCode === 'ALL') return 'ทุกจังหวัดทั่วประเทศ';
    return (
      provinces.find((p) => p.pro_code === selectedProvinceCode)?.pro_th ??
      'กรุงเทพมหานคร'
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
    setRoutePeakFilter('all');
    setComparePrimary(null);
    setCompareSecondary(null);
    setShowRanking(false);
    setSelectedDistrict(null);
    setSelectedHotspot(null);
    setSelectedRouteId(null);
    setSelectedRouteBase(null);
    setMobileFilterOpen(false);
    popupRef.current?.remove();
    if (selectedProvinceCodeRef.current !== '10') {
      void handleSelectProvince('10');
    }
  }, [handleSelectProvince]);

  const handleExportCsv = useCallback(() => {
    const scope =
      selectedProvinceCode === 'ALL' ? 'thailand' : `pro-${selectedProvinceCode}`;
    const filename =
      activeTab === 'travel'
        ? `popflow-routes-${scope}.csv`
        : `popflow-${activeTab}-${scope}.csv`;
    const detailLabel =
      activeTab === 'travel'
        ? `${filteredTravelRoutes.length.toLocaleString()} เส้นทาง (ตามตัวกรอง)`
        : `${districts.length.toLocaleString()} เขต/อำเภอ (ตามตัวกรอง)`;
    setPendingExport({
      format: 'csv',
      filename,
      scopeLabel: selectedProvinceLabel,
      detailLabel,
    });
  }, [
    activeTab,
    districts.length,
    filteredTravelRoutes.length,
    selectedProvinceCode,
    selectedProvinceLabel,
  ]);

  const handleExportPng = useCallback(() => {
    if (!mapRef.current) return;
    const scope =
      selectedProvinceCode === 'ALL' ? 'thailand' : `pro-${selectedProvinceCode}`;
    setPendingExport({
      format: 'png',
      filename: `popflow-${activeTab}-${scope}.png`,
      scopeLabel: selectedProvinceLabel,
      detailLabel: 'ภาพแผนที่มุมมองปัจจุบัน',
    });
  }, [activeTab, selectedProvinceCode, selectedProvinceLabel]);

  const handleConfirmExport = useCallback(() => {
    if (!pendingExport) return;
    if (pendingExport.format === 'csv') {
      const content =
        activeTab === 'travel'
          ? buildRoutesCsv(filteredTravelRoutes)
          : buildDistrictsCsv(districts, filter);
      downloadTextFile(pendingExport.filename, content);
    } else if (mapRef.current) {
      void captureMapPng(mapRef.current, pendingExport.filename);
    }
    setPendingExport(null);
  }, [pendingExport, activeTab, filteredTravelRoutes, districts, filter]);

  const isDemographicFiltered =
    !filter.male ||
    !filter.female ||
    !filter.age0To14 ||
    !filter.age15To24 ||
    !filter.age25To59 ||
    !filter.age60Plus;

  const selectedFilteredPop = selectedDistrict
    ? computeFilteredPopulation(selectedDistrict, filter)
    : 0;
  const selectedEntryExit = selectedDistrict
    ? computeEntryExitByGender(selectedDistrict, filter)
    : null;

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <div
        ref={mapContainerRef}
        className="h-full w-full"
      />

      {/* Top / Left Stack: 3-Tab Menu + FilterPanel */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-20 flex flex-col gap-2 md:top-3 md:right-auto md:left-3 md:w-72 md:gap-2.5">
        <div className="pointer-events-auto">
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
            onExportCsv={handleExportCsv}
            onExportPng={handleExportPng}
          />
        </div>

        <div
          className={`no-scrollbar pointer-events-auto w-full max-w-sm max-h-[52dvh] overflow-y-auto rounded-2xl shadow-lg md:max-w-none md:max-h-[calc(100dvh-19.25rem)] md:overflow-y-auto md:shadow-none ${mobileFilterOpen ? 'block' : 'hidden md:block'
            }`}
        >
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
            hotspotMinDensity={hotspotMinDensity}
            routeMinCommuters={routeMinCommuters}
            onRouteMinCommutersChange={setRouteMinCommuters}
            routePeakFilter={routePeakFilter}
            onRoutePeakFilterChange={setRoutePeakFilter}
            onResetAll={handleResetAll}
          />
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
        selectedProvinceCode={selectedProvinceCode}
      />

      <MapLegend
        activeTab={activeTab}
        densityViewMode={densityViewMode}
        basemapMode={basemapMode}
        legendStops={legendStops}
        onDensityViewModeChange={handleDensityViewModeChange}
        onBasemapModeChange={toggleBasemap}
      />

      {showRanking ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-12 md:z-10 lg:right-14">
          <RankingPanel
            activeTab={activeTab}
            districts={districts}
            filter={filter}
            travelRoutes={filteredTravelRoutes}
            selectedProvinceLabel={selectedProvinceLabel}
            onSelectDistrict={(d) => {
              setShowRanking(false);
              handleSelectDistrict(d);
            }}
            onSelectRoute={handleSelectRouteFromRanking}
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
          selectedDistrict={selectedDistrict}
          selectedRoute={selectedRoute}
          activeSelectedHotspot={activeSelectedHotspot}
          districts={districts}
          isDemographicFiltered={isDemographicFiltered}
          selectedFilteredPop={selectedFilteredPop}
          selectedEntryExit={selectedEntryExit}
          onCloseDistrict={handleCloseDistrict}
          onCloseRoute={handleCloseRoute}
          onCloseHotspot={handleCloseHotspot}
          onSelectDistrictFromHotspot={handleSelectDistrictFromHotspot}
          onStartCompare={handleStartCompare}
        />
      )}

      {pendingExport && (
        <ExportConfirmModal
          format={pendingExport.format}
          filename={pendingExport.filename}
          scopeLabel={pendingExport.scopeLabel}
          detailLabel={pendingExport.detailLabel}
          onConfirm={handleConfirmExport}
          onCancel={() => setPendingExport(null)}
        />
      )}
    </div>
  );
}