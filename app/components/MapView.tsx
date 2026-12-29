'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import dynamic from 'next/dynamic';
import { Crosshair, X } from 'lucide-react';
import {
  type GeoJSONSource,
  type Map as MapLibreMap,
  Marker,
  type Popup,
} from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  TravelRouteStats,
} from '../types/geo';
import {
  computeEntryExitByGender,
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
  getFilterRatio,
  isFullDemographicFilter,
} from '../utils/population';
import {
  extractFocusedSubdistrictPoint,
  extractRouteEndpoints,
  type TravelFocusDirection,
} from '../utils/routeGeometry';
import {
  easeOutCubic,
  FIXED_ENTRY_EXIT_STOPS,
  FIXED_HOTSPOT_STOPS,
  FIXED_POPULATION_STOPS,
  FIXED_TRAVEL_STOPS,
  getResponsiveMapPadding,
  type HotspotProps,
  resolveEffectiveMigrationParam,
  SATELLITE_TILE_URL,
} from '../utils/geoserver';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useCoordinateSearch } from '../hooks/useCoordinateSearch';
import { useDistrictHighlight } from '../hooks/useDistrictHighlight';
import { useHotspotData } from '../hooks/useHotspotData';
import { useMapInstance } from '../hooks/useMapInstance';
import { useMapTargetFocus } from '../hooks/useMapTargetFocus';
import { useProvinceData } from '../hooks/useProvinceData';
import { useTimelapse } from '../hooks/useTimelapse';
import { useTravelRoutes } from '../hooks/useTravelRoutes';
import { useWmsLayerSync } from '../hooks/useWmsLayerSync';
import { DEFAULT_PROVINCE_CODE } from '../config/map.config';
import {
  formatHourLabel,
  formatMobilityMonth,
  formatTripDate,
  resolveSubdistrictNameByRaw,
  useLocale,
} from '../i18n';
import type { LngLatBoundsTuple } from '../utils/mapFocus';
import {
  buildHotspotHighlightRadiusExpr,
  getMotionDuration,
  moveCameraSmooth,
  setHoveredRouteFilter,
} from '../utils/mapLayers';
import {
  DEFAULT_MOBILITY_SLICE,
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

export default function MapView() {
  const { locale, localeRef, t } = useLocale();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const softwareWebGLRef = useRef(false);
  const popupRef = useRef<Popup | null>(null);
  const selectedTamCodeRef = useRef<string | null>(null);
  const selectedProvinceCodeRef = useRef<string>(DEFAULT_PROVINCE_CODE);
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
  const selectedRouteIdRef = useRef<string | null>(null);
  const hotspotMinDensityRef = useRef<number>(0);
  const isHotspotZoomedOutRef = useRef<boolean>(true);
  const comparePrimaryRef = useRef<GeoServerDistrictProps | null>(null);
  const hoveredRouteIdRef = useRef<string | null>(null);
  const handleSelectProvinceRef = useRef<(proCode: string) => void>(() => { });
  const clearExternalSelectionsRef = useRef<() => void>(() => { });
  const clearHoverPopupRef = useRef<() => void>(() => { });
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
  const [geoserverError, setGeoserverError] = useState<string | null>(null);
  const [retryingGeoserver, setRetryingGeoserver] = useState(false);
  const [hotspotMinDensity, setHotspotMinDensity] = useState<number>(0);
  const [loadingHotspots, setLoadingHotspots] = useState<boolean>(false);
  const [isHotspotZoomedOut, setIsHotspotZoomedOut] = useState<boolean>(true);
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
  const [compareMonthsDistrict, setCompareMonthsDistrict] =
    useState<GeoServerDistrictProps | null>(null);

  const [activeTab, setActiveTab] = useState<MenuTab>('density');
  const [pendingTab, setPendingTab] = useState<MenuTab | null>(null);
  const [isTabPending, startTabTransition] = useTransition();
  const displayTab = isTabPending && pendingTab ? pendingTab : activeTab;
  const [densityViewMode, setDensityViewMode] = useState<'polygon' | 'circles'>(
    'polygon',
  );
  const [filter, setFilter] = useState<DemographicFilter>(
    DEFAULT_DEMOGRAPHIC_FILTER,
  );
  const [selectedDistrict, setSelectedDistrict] =
    useState<GeoServerDistrictProps | null>(null);
  const endpointMarkersRef = useRef<Marker[]>([]);
  const districtBoundsRef = useRef<Map<string, LngLatBoundsTuple>>(new Map());
  const hotspotHighlightStateRef = useRef<{
    map: MapLibreMap | null;
    source: GeoJSONSource | null;
    hasData: boolean;
  }>({ map: null, source: null, hasData: false });
  const routeEndpointsStateRef = useRef<{
    map: MapLibreMap | null;
    source: GeoJSONSource | null;
    hasData: boolean;
  }>({ map: null, source: null, hasData: false });

  const handleClearExternalSelections = useCallback(() => {
    clearExternalSelectionsRef.current();
  }, []);

  const {
    provinces,
    setProvinces,
    selectedProvinceCode,
    setSelectedProvinceCode,
    loadingProvince,
    rawGeoJson,
    setRawGeoJson,
    districts,
    selectedProvinceLabel,
    provinceCacheRef,
    handleSelectProvince,
  } = useProvinceData({
    mapRef,
    softwareWebGLRef,
    popupRef,
    selectedProvinceCodeRef,
    mobilitySliceRef,
    activeTabRef,
    activeTab,
    mobilitySlice,
    setGeoserverError,
    setSelectedDistrict,
    setComparePrimary,
    setCompareSecondary,
    setMobileFilterOpen,
    onClearExternalSelections: handleClearExternalSelections,
  });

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

  const {
    isTimelapsePlaying,
    setIsTimelapsePlaying,
    timelapseSpeed,
    setTimelapseSpeed,
    handleToggleTimelapse,
    handleStopTimelapse,
  } = useTimelapse({
    activeTab,
    densityViewMode,
    loadingTravelRoutes,
    loadingHotspots,
    hour: mobilitySlice.hour,
    setMobilitySlice,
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

  const {
    basemapMode,
    setBasemapMode,
    softwareRendererNotice,
    setSoftwareRendererNotice,
  } = useMapInstance({
    mapContainerRef,
    mapRef,
    locale,
    localeRef,
    softwareWebGLRef,
    popupRef,
    rawGeoJsonRef,
    provinceCacheRef,
    lastWmsUrlsRef,
    failedWmsSourcesRef,
    activeTabRef,
    densityViewModeRef,
    selectedTamCodeRef,
    selectedProvinceCodeRef,
    mobilitySliceRef,
    filterRef,
    hotspotMinDensityRef,
    isHotspotZoomedOutRef,
    hoveredRouteIdRef,
    travelRoutesByIdRef,
    routeFilterMultiplierRef,
    districtsByCodeRef,
    comparePrimaryRef,
    handleSelectProvinceRef,
    highlightDistrictByCodeRef,
    clearHoverPopupRef,
    markHotspotSliceSynced,
    setProvinces,
    setRawGeoJson,
    setLoadingHotspots,
    setGeoserverError,
    setIsHotspotZoomedOut,
    setSelectedDistrict,
    setCompareSecondary,
    setSelectedRouteId,
    setSelectedRouteBase,
    setOverlappingRouteIds,
    setOverlappingHotspots,
    setSelectedHotspot,
    setMobileFilterOpen,
    setContextMenu,
  });

  const handleTabChange = useCallback(
    (tab: MenuTab) => {
      setPendingTab(tab);
      popupRef.current?.remove();
      startTabTransition(() => {
        setActiveTab(tab);
        setMobileFilterOpen(false);
        setSelectedHotspot(null);
        setComparePrimary(null);
        setCompareSecondary(null);
        setCompareMonthsDistrict(null);
        if (tab === 'travel') {
          setSelectedDistrict(null);
        } else {
          setIsTimelapsePlaying(false);
          setSelectedRouteId(null);
          setSelectedRouteBase(null);
        }
      });
    },
    [
      setIsTimelapsePlaying,
      setSelectedHotspot,
      setSelectedRouteBase,
      setSelectedRouteId,
    ],
  );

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
      const radiusExpr = buildHotspotHighlightRadiusExpr(
        Number(activeSelectedHotspot.density ?? 0),
        activeSelectedHotspot.lat,
      );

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
      hotspotHighlightStateRef.current = { map, source: src, hasData: true };
    } else {
      const prev = hotspotHighlightStateRef.current;
      const sameSource = prev.map === map && prev.source === src;
      if (!sameSource) {
        hotspotHighlightStateRef.current = { map, source: src, hasData: false };
      } else if (prev.hasData) {
        src.setData({ type: 'FeatureCollection', features: [] });
        hotspotHighlightStateRef.current = { map, source: src, hasData: false };
      }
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
      if (endpointsSource) {
        const prev = routeEndpointsStateRef.current;
        const sameSource =
          prev.map === map && prev.source === endpointsSource;
        if (!sameSource) {
          routeEndpointsStateRef.current = {
            map,
            source: endpointsSource,
            hasData: false,
          };
        } else if (prev.hasData) {
          endpointsSource.setData({ type: 'FeatureCollection', features: [] });
          routeEndpointsStateRef.current = {
            map,
            source: endpointsSource,
            hasData: false,
          };
        }
      }
      return;
    }

    const focusedDisplayName = focusedTravelSubdistrict
      ? resolveSubdistrictNameByRaw(focusedTravelSubdistrict, districts, locale)
      : undefined;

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
      focusedDisplayName,
      t.map.focusMarkerPrefix,
    );

    if (selectedRouteId && selectedRoute) {
      const feature = travelRoutesByIdRef.current.get(selectedRouteId);
      if (feature) {
        nextFc = extractRouteEndpoints(
          feature,
          resolveSubdistrictNameByRaw(selectedRoute.fromName, districts, locale),
          resolveSubdistrictNameByRaw(selectedRoute.toName, districts, locale),
          {
            originPrefix: t.map.originMarkerPrefix,
            destinationPrefix: t.map.destinationMarkerPrefix,
          },
        );
      }
    } else {
      popupRef.current?.remove();
      (
        map.getSource('selected-route-highlight') as GeoJSONSource | undefined
      )?.setData({ type: 'FeatureCollection', features: [] });
    }

    if (endpointsSource) {
      const nextHasData = nextFc.features.length > 0;
      const prev = routeEndpointsStateRef.current;
      const sameSource = prev.map === map && prev.source === endpointsSource;
      if (nextHasData || (sameSource && prev.hasData)) {
        endpointsSource.setData(nextFc);
      }
      routeEndpointsStateRef.current = {
        map,
        source: endpointsSource,
        hasData: nextHasData,
      };
    }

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

    return () => {
      for (const marker of endpointMarkersRef.current) {
        marker.remove();
      }
      endpointMarkersRef.current = [];
    };
  }, [
    selectedRouteId,
    selectedRoute,
    activeTab,
    focusedTravelSubdistrict,
    travelFeatures,
    districts,
    travelRoutesByIdRef,
    locale,
    t.map.focusMarkerPrefix,
    t.map.originMarkerPrefix,
    t.map.destinationMarkerPrefix,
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
    locale,
    activeTab,
    densityViewMode,
    filter,
    mobilitySlice,
    hotspotEnvScale,
    hotspotMinDensity,
    isHotspotZoomedOut,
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
    districtBoundsRef,
    highlightDistrictByCodeRef,
    selectedDistrict,
    comparePrimary,
    compareSecondary,
  });

  const {
    focusSelectedTarget,
    focusDistrict,
    activeTargetLabel,
    isTargetOffScreen,
  } = useMapTargetFocus({
    mapRef,
    softwareWebGLRef,
    rawGeoJsonRef,
    districtBoundsRef,
    activeTab,
    densityViewMode,
    showRanking,
    districts,
    selectedDistrict: activeSelectedDistrict,
    selectedRoute,
    activeSelectedHotspot,
    comparePrimary,
    compareSecondary,
    compareMonthsDistrict,
  });

  const handleFocusTravelSubdistrict = useCallback(
    (name: string) => {
      setFocusedTravelSubdistrict(name);
      setFocusedTravelDirection('all');
      clearRouteSelection();
      hoveredRouteIdRef.current = null;
      setHoveredRouteFilter(mapRef.current, null);
    },
    [clearRouteSelection],
  );

  const handleSelectDistrict = useCallback(
    (district: GeoServerDistrictProps) => {
      if (activeTabRef.current === 'travel') {
        const subdistrictName =
          district.tam_th?.trim() || district.tam_en?.trim();
        if (subdistrictName) {
          handleFocusTravelSubdistrict(subdistrictName);
        }
        setMobileFilterOpen(false);
        if (district.center_lng && district.center_lat && mapRef.current) {
          moveCameraSmooth(
            mapRef.current,
            {
              center: [district.center_lng, district.center_lat],
              padding: { top: 0, bottom: 0, left: 0, right: 0 },
              zoom: Math.max(mapRef.current.getZoom(), 11.8),
              duration: 1000,
              easing: easeOutCubic,
            },
            softwareWebGLRef.current,
          );
        }
        return;
      }
      if (
        activeTabRef.current === 'density' &&
        densityViewModeRef.current === 'circles'
      ) {
        setMobileFilterOpen(false);
        if (district.center_lng && district.center_lat && mapRef.current) {
          moveCameraSmooth(
            mapRef.current,
            {
              center: [district.center_lng, district.center_lat],
              padding: { top: 0, bottom: 0, left: 0, right: 0 },
              zoom: Math.max(mapRef.current.getZoom(), 12.8),
              duration: 1000,
              easing: easeOutCubic,
            },
            softwareWebGLRef.current,
          );
        }
        return;
      }
      if (comparePrimaryRef.current) {
        if (district.tam_code !== comparePrimaryRef.current.tam_code) {
          setCompareSecondary(district);
        }
        setMobileFilterOpen(false);
        if (district.center_lng && district.center_lat && mapRef.current) {
          moveCameraSmooth(
            mapRef.current,
            {
              center: [district.center_lng, district.center_lat],
              padding: { top: 0, bottom: 0, left: 0, right: 0 },
              zoom: 11.2,
              duration: 1000,
              easing: easeOutCubic,
            },
            softwareWebGLRef.current,
          );
        }
        return;
      }
      setSelectedDistrict(district);
      setSelectedHotspot(null);
      setMobileFilterOpen(false);
      void highlightDistrictByCode(district.tam_code);
      if (district.center_lng && district.center_lat && mapRef.current) {
        moveCameraSmooth(
          mapRef.current,
          {
            center: [district.center_lng, district.center_lat],
            padding: { top: 0, bottom: 0, left: 0, right: 0 },
            zoom: Math.max(mapRef.current.getZoom(), 11.8),
            duration: 1000,
            easing: easeOutCubic,
          },
          softwareWebGLRef.current,
        );
      }
    },
    [
      comparePrimaryRef,
      handleFocusTravelSubdistrict,
      highlightDistrictByCode,
      setSelectedHotspot,
    ],
  );

  const handleCloseMobileFilter = useCallback(() => {
    setMobileFilterOpen(false);
  }, []);

  const handleDensityViewModeChange = useCallback(
    (mode: 'polygon' | 'circles') => {
      setDensityViewMode(mode);
      clearHoverPopupRef.current();
      setContextMenu(null);
      popupRef.current?.remove();
      if (mode === 'polygon') {
        setIsTimelapsePlaying(false);
        clearHotspotSelection();
      } else {
        setSelectedDistrict(null);
        setComparePrimary(null);
        setCompareSecondary(null);
        setCompareMonthsDistrict(null);
      }
    },
    [clearHotspotSelection, setIsTimelapsePlaying],
  );

  const handleCloseDistrict = useCallback(() => setSelectedDistrict(null), []);
  const handleCloseRoute = useCallback(() => {
    clearRouteSelection();
    hoveredRouteIdRef.current = null;
    setHoveredRouteFilter(mapRef.current, null);
  }, [clearRouteSelection]);
  const handleCloseHotspot = useCallback(() => {
    clearHotspotSelection();
    popupRef.current?.remove();
  }, [clearHotspotSelection]);
  const handleSelectDistrictFromHotspot = useCallback(
    (district: GeoServerDistrictProps) => {
      setIsTimelapsePlaying(false);
      clearHotspotSelection();
      clearHoverPopupRef.current();
      popupRef.current?.remove();
      setDensityViewMode('polygon');
      setSelectedDistrict(district);
      void highlightDistrictByCode(district.tam_code);
    },
    [clearHotspotSelection, highlightDistrictByCode, setIsTimelapsePlaying],
  );

  const {
    searchingCoord,
    coordSearchError,
    handleSelectCoordinate,
    clearCoordinateSearch,
  } = useCoordinateSearch({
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
  });

  useEffect(() => {
    clearExternalSelectionsRef.current = () => {
      clearHotspotSelection();
      clearRouteSelection();
      clearCoordinateSearch();
      clearHoverPopupRef.current();
      setCompareMonthsDistrict(null);
      setFocusedTravelSubdistrict(null);
      setFocusedTravelDirection('all');
      setIsTimelapsePlaying(false);
      setContextMenu(null);
      setFilter((prev) => (prev.search ? { ...prev, search: '' } : prev));
      hoveredRouteIdRef.current = null;
      setHoveredRouteFilter(mapRef.current, null);
      (
        mapRef.current?.getSource('selected-route-highlight') as
          | GeoJSONSource
          | undefined
      )?.setData({ type: 'FeatureCollection', features: [] });
    };
  }, [
    clearCoordinateSearch,
    clearHotspotSelection,
    clearRouteSelection,
    setIsTimelapsePlaying,
  ]);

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
            duration: getMotionDuration(900, softwareWebGLRef.current),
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
      moveCameraSmooth(
        map,
        {
          center: [hotspot.lng, hotspot.lat],
          padding: { top: 0, bottom: 0, left: 0, right: 0 },
          zoom: Math.max(map.getZoom(), 15.5),
          duration: 900,
          easing: easeOutCubic,
        },
        softwareWebGLRef.current,
      );
      popupRef.current?.remove();
    }
    setSelectedDistrict(null);
    markHotspotSliceSynced(
      mobilitySliceRef.current.densityMonth,
      mobilitySliceRef.current.hour,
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
  }, [
    setIsTimelapsePlaying,
    setSelectedHotspot,
    setSelectedRouteBase,
    setSelectedRouteId,
  ]);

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
  }, [setSoftwareRendererNotice]);

  const handleHourChange = useCallback((hour: number) => {
    setMobilitySlice((prev) => ({ ...prev, hour }));
  }, []);

  const handleSelectMonth = useCallback((month: string) => {
    setMobilitySlice((prev) => ({ ...prev, migrationMonth: month }));
  }, []);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const blockingOverlay = document.querySelector(
        '[role="dialog"][data-state="open"], [data-slot="dialog-content"][data-state="open"], [data-slot="select-content"][data-state="open"], [role="listbox"]:not([aria-hidden="true"]), [role="menu"][data-state="open"]',
      );
      if (blockingOverlay && !blockingOverlay.closest('[inert]')) {
        return;
      }
      if (contextMenu) {
        setContextMenu(null);
        return;
      }
      if (secondaryFilterOpen) {
        handleCloseSecondary();
        return;
      }
      if (mobileFilterOpen) {
        handleCloseMobileFilter();
        return;
      }
      if (showRanking) {
        handleCloseRanking();
        return;
      }
      if (compareMonthsDistrict) {
        handleCloseCompareMonths();
        return;
      }
      if (comparePrimary) {
        handleCloseCompareDistricts();
        return;
      }
      if (activeSelectedDistrict) {
        handleCloseDistrict();
        return;
      }
      if (selectedRoute) {
        handleCloseRoute();
        return;
      }
      if (activeSelectedHotspot) {
        handleCloseHotspot();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    contextMenu,
    secondaryFilterOpen,
    mobileFilterOpen,
    showRanking,
    compareMonthsDistrict,
    comparePrimary,
    activeSelectedDistrict,
    selectedRoute,
    activeSelectedHotspot,
    handleCloseSecondary,
    handleCloseMobileFilter,
    handleCloseRanking,
    handleCloseCompareMonths,
    handleCloseCompareDistricts,
    handleCloseDistrict,
    handleCloseRoute,
    handleCloseHotspot,
  ]);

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
        hoveredRouteIdRef.current = null;
        setHoveredRouteFilter(map, null);
      }
      setSelectedRouteId(route.id);
      setSelectedRouteBase(route);
    },
    [setSelectedRouteBase, setSelectedRouteId, travelRoutesByIdRef],
  );

  const handleHoverOverlappingRoute = useCallback(
    (hovered: TravelRouteStats | null) => {
      const nextId = hovered?.id ?? null;
      hoveredRouteIdRef.current = nextId;
      setHoveredRouteFilter(mapRef.current, nextId);
    },
    [],
  );

  const isDemographicFiltered = !isFullDemographicFilter(filter);
  const hasAnyFilterActive =
    filter.search.trim() !== '' ||
    isDemographicFiltered ||
    hotspotMinDensity > 0 ||
    routeMinCommuters > 0 ||
    Boolean(focusedTravelSubdistrict);
  const isGridCirclesMode =
    activeTab === 'density' && densityViewMode === 'circles';

  const selectedFilteredPop = activeSelectedDistrict
    ? computeFilteredPopulation(activeSelectedDistrict, filter)
    : 0;
  const selectedEntryExit = useMemo(
    () =>
      activeSelectedDistrict
        ? computeEntryExitByGender(activeSelectedDistrict, filter)
        : null,
    [activeSelectedDistrict, filter],
  );

  const [hasOpenedContextMenu, setHasOpenedContextMenu] = useState(false);
  if (contextMenu && !hasOpenedContextMenu) {
    setHasOpenedContextMenu(true);
  }

  const secondaryPresence = useAnimatedPresence(secondaryFilterOpen, 150, {
    resetKey: selectedProvinceCode,
  });
  const mobileFilterPresence = useAnimatedPresence(mobileFilterOpen, 150);

  const pickSecondHintOpen =
    !isGridCirclesMode &&
    !showRanking &&
    !compareMonthsDistrict &&
    Boolean(comparePrimary) &&
    !compareSecondary;
  const pickSecondPresence = useAnimatedPresence(pickSecondHintOpen, 150, {
    resetKey: selectedProvinceCode,
  });

  const backToPillOpen = Boolean(
    isTargetOffScreen &&
      activeTargetLabel &&
      !showRanking &&
      !geoserverError &&
      !mobileFilterOpen &&
      !pickSecondHintOpen,
  );
  const backToPresence = useAnimatedPresence(backToPillOpen, 150, {
    resetKey: selectedProvinceCode,
    value: activeTargetLabel ?? undefined,
  });

  type RightPanelSnapshot =
    | { kind: 'ranking' }
    | { kind: 'compare-months'; district: GeoServerDistrictProps }
    | {
        kind: 'compare-districts';
        primary: GeoServerDistrictProps;
        secondary: GeoServerDistrictProps | null;
      }
    | {
        kind: 'district';
        district: GeoServerDistrictProps;
        filteredPop: number;
        entryExit: ReturnType<typeof computeEntryExitByGender>;
      }
    | {
        kind: 'route';
        route: TravelRouteStats & { filteredCommuters: number };
        overlappingRoutes: Array<TravelRouteStats & { filteredCommuters: number }>;
      }
    | {
        kind: 'hotspot';
        hotspot: HotspotProps;
        overlappingHotspots: HotspotProps[];
      };

  const activeRightPanel = useMemo<RightPanelSnapshot | null>(() => {
    if (showRanking) {
      return { kind: 'ranking' };
    }
    if (!isGridCirclesMode && compareMonthsDistrict) {
      return { kind: 'compare-months', district: compareMonthsDistrict };
    }
    if (!isGridCirclesMode && comparePrimary) {
      return {
        kind: 'compare-districts',
        primary: comparePrimary,
        secondary: compareSecondary,
      };
    }
    if (
      activeTab !== 'travel' &&
      !isGridCirclesMode &&
      activeSelectedDistrict &&
      selectedEntryExit
    ) {
      return {
        kind: 'district',
        district: activeSelectedDistrict,
        filteredPop: selectedFilteredPop,
        entryExit: selectedEntryExit,
      };
    }
    if (activeTab === 'travel' && selectedRoute) {
      return {
        kind: 'route',
        route: selectedRoute,
        overlappingRoutes,
      };
    }
    if (isGridCirclesMode && activeSelectedHotspot && !activeSelectedDistrict) {
      return {
        kind: 'hotspot',
        hotspot: activeSelectedHotspot,
        overlappingHotspots,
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
    activeSelectedDistrict,
    selectedEntryExit,
    selectedFilteredPop,
    selectedRoute,
    overlappingRoutes,
    activeSelectedHotspot,
    overlappingHotspots,
  ]);

  const rightPanelPresence = useAnimatedPresence(
    activeRightPanel !== null,
    160,
    {
      resetKey: selectedProvinceCode,
      value: activeRightPanel ?? undefined,
    },
  );
  const displayRightPanel = rightPanelPresence.displayValue;

  const currentRightKind = activeRightPanel?.kind ?? null;
  const [prevRightKind, setPrevRightKind] = useState<
    RightPanelSnapshot['kind'] | null
  >(currentRightKind);
  const [didSwapRightKind, setDidSwapRightKind] = useState(false);
  if (currentRightKind !== prevRightKind) {
    setDidSwapRightKind(prevRightKind !== null && currentRightKind !== null);
    setPrevRightKind(currentRightKind);
  }

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <div
        ref={mapContainerRef}
        className="h-full w-full"
      />

      {/* Top / Left Stack: 3-Tab Menu + FilterPanel (+ SecondaryFilterPanel to the right on md+) */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-20 flex flex-col gap-2 md:top-3 md:right-auto md:left-3 md:gap-2.5">
        <div className="pointer-events-auto md:w-72 short:w-auto">
          <SidebarPanel
            activeTab={displayTab}
            onTabChange={handleTabChange}
            loadingRoutes={loadingTravelRoutes}
            mobileFilterOpen={mobileFilterOpen}
            onToggleMobileFilter={handleToggleMobileFilter}
            hasActiveFilter={hasAnyFilterActive}
            showRanking={showRanking}
            onToggleRanking={handleToggleRanking}
          />
        </div>

        <div
          data-state={
            mobileFilterPresence.shouldRender
              ? mobileFilterPresence.dataState
              : undefined
          }
          aria-hidden={mobileFilterPresence.isExiting || undefined}
          inert={mobileFilterPresence.isExiting || undefined}
          className={`ui-presence-mobile-drawer pointer-events-none w-full max-w-sm flex-col gap-2 pr-12 md:max-w-none md:flex-row md:items-start md:pr-0 short:max-w-[calc(100vw-4rem)] short:flex-row short:items-start short:pr-0 ${
            mobileFilterPresence.shouldRender
              ? 'flex'
              : 'hidden md:flex short:hidden'
          } ${
            mobileFilterPresence.isExiting
              ? 'max-md:[&_*]:pointer-events-none short:[&_*]:pointer-events-none'
              : ''
          }`}
        >
          <div className="pointer-events-auto w-full shrink-0 md:w-72 short:w-64 md:short:w-72">
            <FilterPanel
              filter={filter}
              onFilterChange={setFilter}
              provinces={provinces}
              selectedProvinceCode={selectedProvinceCode}
              onSelectProvince={handleSelectProvince}
              loadingProvince={loadingProvince}
              districts={districts}
              onSelectDistrict={handleSelectDistrict}
              onSelectCoordinate={handleSelectCoordinate}
              searchingCoord={searchingCoord}
              coordError={coordSearchError}
              onCloseMobile={handleCloseMobileFilter}
              activeTab={activeTab}
              densityViewMode={densityViewMode}
              onDensityViewModeChange={handleDensityViewModeChange}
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
              loadingRoutes={loadingTravelRoutes}
              travelRouteCount={filteredTravelRoutes.length}
              travelTotalTrips={travelTotalTrips}
              onSwitchToCircles={handleSwitchToCircles}
              onSwitchToTravel={handleSwitchToTravel}
            />
          </div>
          {secondaryPresence.shouldRender && (
            <div
              data-state={secondaryPresence.dataState}
              aria-hidden={secondaryPresence.isExiting || undefined}
              inert={secondaryPresence.isExiting || undefined}
              className={`ui-presence-panel w-full shrink-0 md:w-64 short:w-52 md:short:w-64 ${
                secondaryPresence.isExiting
                  ? 'pointer-events-none [&_*]:pointer-events-none'
                  : 'pointer-events-auto'
              }`}
            >
              <SecondaryFilterPanel
                filter={filter}
                onFilterChange={setFilter}
                onClose={handleCloseSecondary}
                hasTimeControls={activeTab === 'travel' || isGridCirclesMode}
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

      {pickSecondPresence.shouldRender && (
        <div
          role="status"
          data-state={pickSecondPresence.dataState}
          aria-hidden={pickSecondPresence.isExiting || undefined}
          inert={pickSecondPresence.isExiting || undefined}
          className={`ui-presence-pill absolute top-[7.25rem] left-1/2 z-20 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-md md:top-3 short:top-auto short:bottom-2 short:left-2.5 short:max-w-[calc(100vw-23.5rem)] short:translate-x-0 ${
            pickSecondPresence.isExiting ? 'pointer-events-none' : ''
          }`}
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-cyan-500"
          />
          <span className="truncate">{t.compare.pickSecondMapHint}</span>
          <button
            type="button"
            onClick={handleCloseCompareDistricts}
            aria-label={t.compare.cancelCompareAriaLabel}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {backToPresence.shouldRender && backToPresence.displayValue && (
        <button
          type="button"
          data-state={backToPresence.dataState}
          aria-hidden={backToPresence.isExiting || undefined}
          inert={backToPresence.isExiting || undefined}
          onClick={focusSelectedTarget}
          className={`ui-presence-pill absolute top-[9.5rem] left-2.5 z-20 flex max-w-[calc(100vw-4.5rem)] cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-md transition-[background-color,border-color,color,transform] duration-150 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-900 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 md:top-3 md:left-1/2 md:max-w-[calc(100vw-44rem)] md:-translate-x-1/2 short:top-[7.75rem] short:left-2.5 short:max-w-[16rem] short:translate-x-0 ${
            backToPresence.isExiting ? 'pointer-events-none' : ''
          }`}
        >
          <Crosshair
            className="h-3.5 w-3.5 shrink-0 text-violet-700"
            aria-hidden="true"
          />
          <span className="truncate">
            {t.map.backToTarget(backToPresence.displayValue)}
          </span>
        </button>
      )}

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

      {rightPanelPresence.shouldRender && displayRightPanel && (
        <div
          data-state={rightPanelPresence.dataState}
          aria-hidden={rightPanelPresence.isExiting || undefined}
          inert={rightPanelPresence.isExiting || undefined}
          className={`ui-presence-sheet pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-12 md:z-10 lg:right-14 short:absolute short:inset-auto short:top-2.5 short:right-12 short:bottom-auto short:z-30 ${
            rightPanelPresence.isExiting ? '[&_*]:pointer-events-none' : ''
          }`}
        >
          <div
            key={displayRightPanel.kind}
            className={`flex w-full flex-col items-end ${
              didSwapRightKind && !rightPanelPresence.isExiting
                ? 'animate-swap-in'
                : ''
            }`}
          >
          {displayRightPanel.kind === 'ranking' ? (
            <RankingPanel
              activeTab={activeTab}
              densityViewMode={densityViewMode}
              entryExitMode={mobilitySlice.entryExitMode}
              districts={districts}
              filter={filter}
              travelRoutes={filteredTravelRoutes}
              topHotspots={topHotspots}
              loadingHotspotsRanking={loadingHotspotsRanking}
              selectedProvinceCode={selectedProvinceCode}
              selectedProvinceLabel={selectedProvinceLabel}
              selectedDistrictCode={activeSelectedDistrict?.tam_code ?? null}
              activeSliceLabel={
                activeTab === 'travel'
                  ? `${formatTripDate(mobilitySlice.tripDate, locale)} · ${formatHourLabel(mobilitySlice.hour, locale)}`
                  : isGridCirclesMode
                    ? `${formatMobilityMonth(mobilitySlice.densityMonth, locale)} · ${formatHourLabel(mobilitySlice.hour, locale)}`
                    : formatMobilityMonth(mobilitySlice.migrationMonth, locale)
              }
              onSelectDistrict={handleSelectDistrictFromRanking}
              onSelectRoute={handleSelectRouteFromRanking}
              onSelectHotspot={handleSelectHotspotFromRanking}
              onClose={handleCloseRanking}
            />
          ) : displayRightPanel.kind === 'compare-months' ? (
            <CompareMonthsCard
              district={displayRightPanel.district}
              initialMonthA={mobilitySlice.migrationMonth}
              activeMapMonth={mobilitySlice.migrationMonth}
              migrationParam={resolveEffectiveMigrationParam(
                activeTab,
                mobilitySlice,
              )}
              filter={filter}
              onSelectMapMonth={handleSelectMonth}
              onFocusOnMap={focusSelectedTarget}
              onClose={handleCloseCompareMonths}
            />
          ) : displayRightPanel.kind === 'compare-districts' ? (
            <CompareDistrictsCard
              primary={displayRightPanel.primary}
              secondary={displayRightPanel.secondary}
              districts={districts}
              filter={filter}
              onSelectSecondary={setCompareSecondary}
              onFocusOnMap={focusSelectedTarget}
              onFocusDistrict={focusDistrict}
              onClose={handleCloseCompareDistricts}
            />
          ) : (
            <DetailCards
              activeTab={
                displayRightPanel.kind === 'route'
                  ? 'travel'
                  : displayRightPanel.kind === 'hotspot'
                    ? 'density'
                    : activeTab === 'travel'
                      ? 'density'
                      : activeTab
              }
              densityViewMode={
                displayRightPanel.kind === 'hotspot'
                  ? 'circles'
                  : displayRightPanel.kind === 'district'
                    ? 'polygon'
                    : densityViewMode
              }
              entryExitMode={mobilitySlice.entryExitMode}
              selectedDistrict={
                displayRightPanel.kind === 'district'
                  ? displayRightPanel.district
                  : null
              }
              selectedRoute={
                displayRightPanel.kind === 'route'
                  ? displayRightPanel.route
                  : null
              }
              overlappingRoutes={
                displayRightPanel.kind === 'route'
                  ? displayRightPanel.overlappingRoutes
                  : []
              }
              routeMinCommuters={routeMinCommuters}
              hotspotMinDensity={hotspotMinDensity}
              hotspotMissingInSlice={hotspotMissingInSlice}
              currentHour={mobilitySlice.hour}
              tripDate={mobilitySlice.tripDate}
              onSelectHour={handleHourChange}
              onSelectOverlappingRoute={handleSelectOverlappingRoute}
              onHoverOverlappingRoute={handleHoverOverlappingRoute}
              activeSelectedHotspot={
                displayRightPanel.kind === 'hotspot'
                  ? displayRightPanel.hotspot
                  : null
              }
              overlappingHotspots={
                displayRightPanel.kind === 'hotspot'
                  ? displayRightPanel.overlappingHotspots
                  : []
              }
              onSelectOverlappingHotspot={setSelectedHotspot}
              districts={districts}
              isDemographicFiltered={isDemographicFiltered}
              filter={filter}
              selectedFilteredPop={
                displayRightPanel.kind === 'district'
                  ? displayRightPanel.filteredPop
                  : 0
              }
              selectedEntryExit={
                displayRightPanel.kind === 'district'
                  ? displayRightPanel.entryExit
                  : null
              }
              onCloseDistrict={handleCloseDistrict}
              onCloseRoute={handleCloseRoute}
              onCloseHotspot={handleCloseHotspot}
              onSelectDistrictFromHotspot={handleSelectDistrictFromHotspot}
              onSelectMonth={handleSelectMonth}
              onStartCompare={handleStartCompare}
              onStartCompareMonths={handleStartCompareMonths}
              onFocusTravelSubdistrict={handleFocusTravelSubdistrict}
              onFocusOnMap={focusSelectedTarget}
            />
          )}
          </div>
        </div>
      )}

      {hasOpenedContextMenu && (
        <MapContextMenu
          menu={contextMenu}
          resetKey={selectedProvinceCode}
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
            if (!mapRef.current) return;
            moveCameraSmooth(
              mapRef.current,
              {
                center: [lng, lat],
                padding: { top: 0, bottom: 0, left: 0, right: 0 },
                zoom: Math.max(mapRef.current.getZoom() + 2, 13),
                duration: 750,
                easing: easeOutCubic,
              },
              softwareWebGLRef.current,
            );
          }}
          onResetView={() => {
            setSelectedDistrict(null);
            setSelectedHotspot(null);
            setSelectedRouteId(null);
            setSelectedRouteBase(null);
            setComparePrimary(null);
            setCompareSecondary(null);
            popupRef.current?.remove();
            mapRef.current?.easeTo({
              bearing: 0,
              pitch: 0,
              duration: getMotionDuration(500, softwareWebGLRef.current),
            });
          }}
        />
      )}
    </div>
  );
}