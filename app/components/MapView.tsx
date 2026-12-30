'use client';

import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import dynamic from 'next/dynamic';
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
import {
  isMobileHudMode,
  useViewportHudMode,
} from '../hooks/useViewportHudMode';
import { useWmsLayerSync } from '../hooks/useWmsLayerSync';
import { DEFAULT_PROVINCE_CODE, MAP_DEFAULTS } from '../config/map.config';
import { MOBILITY_LAYER_AVAILABILITY } from '../utils/dataSources';
import { resolveSubdistrictNameByRaw, useLocale } from '../i18n';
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
import DesktopHud, { type RightPanelSnapshot } from './DesktopHud';
import MapBanners from './MapBanners';
import type { MapContextMenuState } from './MapContextMenu';

const DataDictionaryModal = dynamic(() => import('./DataDictionaryModal'), {
  ssr: false,
});
const MapContextMenu = dynamic(() => import('./MapContextMenu'), {
  ssr: false,
});
const MobileHud = dynamic(() => import('./mobile/MobileHud'), {
  ssr: false,
});

const WATERMARK_TEXT = (process.env.NEXT_PUBLIC_WATERMARK_TEXT ?? '').trim();

export default function MapView() {
  const { locale, localeRef, t } = useLocale();
  const hudMode = useViewportHudMode();
  const isMobileHud = isMobileHudMode(hudMode);
  const isMobileHudRef = useRef(isMobileHud);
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
  const [mobileCollapseToPeekToken, setMobileCollapseToPeekToken] = useState(0);
  const [secondaryFilterOpen, setSecondaryFilterOpen] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [contextMenu, setContextMenu] = useState<MapContextMenuState | null>(
    null,
  );
  const [geoserverError, setGeoserverError] = useState<string | null>(null);
  const [retryingGeoserver, setRetryingGeoserver] = useState(false);
  const [hotspotMinDensity, setHotspotMinDensity] = useState<number>(0);
  const [loadingHotspots, setLoadingHotspots] = useState<boolean>(false);
  const [waitingHotspotHourLoad, setWaitingHotspotHourLoad] =
    useState<boolean>(false);
  const [isHotspotZoomedOut, setIsHotspotZoomedOut] = useState<boolean>(true);
  const [mobilitySlice, setMobilitySlice] = useState<MobilitySliceState>(
    DEFAULT_MOBILITY_SLICE,
  );
  const [routeMinCommuters, setRouteMinCommuters] = useState<number>(0);
  const [routeTopLimit, setRouteTopLimit] = useState<number>(30);
  const [focusedTravelSubdistrict, setFocusedTravelSubdistrict] = useState<string | null>(null);
  const [focusedTravelDirection, setFocusedTravelDirection] = useState<TravelFocusDirection>('all');
  const [showRanking, setShowRanking] = useState<boolean>(false);
  const [isTimelapsePlaying, setIsTimelapsePlaying] = useState<boolean>(false);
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
    isTimelapsePlaying,
    onGeoserverError: setGeoserverError,
  });

  const {
    timelapseSpeed,
    setTimelapseSpeed,
    handleToggleTimelapse,
    handleStopTimelapse,
  } = useTimelapse({
    activeTab,
    densityViewMode,
    loadingTravelRoutes,
    waitingHotspotHourLoad,
    hour: mobilitySlice.hour,
    isTimelapsePlaying,
    setIsTimelapsePlaying,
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

  const dismissMobileChromeOnSelection = useCallback(() => {
    if (!isMobileHudRef.current) return;
    setShowRanking(false);
    setMobileFilterOpen(false);
    setSecondaryFilterOpen(false);
  }, []);

  const handleSetSelectedDistrictFromMap: Dispatch<
    SetStateAction<GeoServerDistrictProps | null>
  > = useCallback(
    (next) => {
      setSelectedDistrict(next);
      if (typeof next !== 'function' && next !== null) {
        dismissMobileChromeOnSelection();
      }
    },
    [dismissMobileChromeOnSelection],
  );

  const handleSetCompareSecondaryFromMap: Dispatch<
    SetStateAction<GeoServerDistrictProps | null>
  > = useCallback(
    (next) => {
      setCompareSecondary(next);
      if (typeof next !== 'function' && next !== null) {
        dismissMobileChromeOnSelection();
      }
    },
    [dismissMobileChromeOnSelection],
  );

  const handleSetSelectedRouteIdFromMap = useCallback(
    (id: string | null) => {
      setSelectedRouteId(id);
      if (id !== null) {
        dismissMobileChromeOnSelection();
      }
    },
    [dismissMobileChromeOnSelection, setSelectedRouteId],
  );

  const handleSetSelectedHotspotFromMap = useCallback(
    (hotspot: HotspotProps | null) => {
      setSelectedHotspot(hotspot);
      if (hotspot !== null) {
        dismissMobileChromeOnSelection();
      }
    },
    [dismissMobileChromeOnSelection, setSelectedHotspot],
  );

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
    setWaitingHotspotHourLoad,
    setGeoserverError,
    setIsHotspotZoomedOut,
    setSelectedDistrict: handleSetSelectedDistrictFromMap,
    setCompareSecondary: handleSetCompareSecondaryFromMap,
    setSelectedRouteId: handleSetSelectedRouteIdFromMap,
    setSelectedRouteBase,
    setOverlappingRouteIds,
    setOverlappingHotspots,
    setSelectedHotspot: handleSetSelectedHotspotFromMap,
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
    isMobileHudRef.current = isMobileHud;
  }, [isMobileHud]);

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
    isTimelapsePlaying,
    timelapseSpeed,
    loadingHotspots,
    setLoadingHotspots,
    waitingHotspotHourLoad,
    setWaitingHotspotHourLoad,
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
    activeTargetKind,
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
        dismissMobileChromeOnSelection();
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
      dismissMobileChromeOnSelection();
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
      dismissMobileChromeOnSelection,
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
        const map = mapRef.current;
        if (map) {
          setIsHotspotZoomedOut(
            map.getZoom() < MAP_DEFAULTS.hotspotZoomOutThreshold,
          );
        }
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
      dismissMobileChromeOnSelection();
      void highlightDistrictByCode(district.tam_code);
    },
    [
      clearHotspotSelection,
      dismissMobileChromeOnSelection,
      highlightDistrictByCode,
      setIsTimelapsePlaying,
    ],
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
    setSelectedDistrict: handleSetSelectedDistrictFromMap,
    setShowRanking,
    markHotspotSliceSynced,
    setOverlappingHotspots,
    setSelectedHotspot: handleSetSelectedHotspotFromMap,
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
        map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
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

  const handleStartCompare = useCallback(
    (district: GeoServerDistrictProps) => {
      setComparePrimary(district);
      setCompareSecondary(null);
      setCompareMonthsDistrict(null);
      setShowRanking(false);
      if (isMobileHudRef.current) {
        setSelectedDistrict(null);
      }
      dismissMobileChromeOnSelection();
    },
    [dismissMobileChromeOnSelection],
  );

  const handleStartCompareMonths = useCallback(
    (district: GeoServerDistrictProps) => {
      setCompareMonthsDistrict(district);
      setComparePrimary(null);
      setCompareSecondary(null);
      setShowRanking(false);
      dismissMobileChromeOnSelection();
    },
    [dismissMobileChromeOnSelection],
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

  const isGridCirclesMode =
    activeTab === 'density' && densityViewMode === 'circles';

  const hasBlockingMobileSelection = Boolean(
    (!isGridCirclesMode &&
      (compareMonthsDistrict || (comparePrimary && compareSecondary))) ||
      (activeTab !== 'travel' && !isGridCirclesMode && activeSelectedDistrict) ||
      (activeTab === 'travel' && selectedRoute) ||
      (isGridCirclesMode && activeSelectedHotspot && !activeSelectedDistrict),
  );

  const clearMobileDetailAndCompareSelections = useCallback(() => {
    setSelectedDistrict(null);
    clearHotspotSelection();
    clearRouteSelection();
    hoveredRouteIdRef.current = null;
    setHoveredRouteFilter(mapRef.current, null);
    setComparePrimary(null);
    setCompareSecondary(null);
    setCompareMonthsDistrict(null);
    popupRef.current?.remove();
  }, [clearHotspotSelection, clearRouteSelection]);

  const handleOpenMobileFilter = useCallback(() => {
    setMobileFilterOpen(true);
    setShowRanking(false);
    clearMobileDetailAndCompareSelections();
  }, [clearMobileDetailAndCompareSelections]);

  const handleToggleMobileFilter = useCallback(() => {
    const isFiltersCurrentlyShown = isMobileHud
      ? mobileFilterOpen && !showRanking && !hasBlockingMobileSelection
      : mobileFilterOpen;
    if (isFiltersCurrentlyShown) {
      setMobileFilterOpen(false);
      return;
    }
    setMobileFilterOpen(true);
    setShowRanking(false);
    clearMobileDetailAndCompareSelections();
  }, [
    clearMobileDetailAndCompareSelections,
    hasBlockingMobileSelection,
    isMobileHud,
    mobileFilterOpen,
    showRanking,
  ]);

  const handleToggleRanking = useCallback(() => {
    if (!isMobileHud) {
      const next = !showRanking;
      setShowRanking(next);
      if (next) {
        setMobileFilterOpen(false);
        setSecondaryFilterOpen(false);
        setComparePrimary(null);
        setCompareSecondary(null);
        setCompareMonthsDistrict(null);
      }
      return;
    }
    const isRankingCurrentlyShown =
      showRanking && !hasBlockingMobileSelection;
    if (isRankingCurrentlyShown) {
      setShowRanking(false);
      return;
    }
    setShowRanking(true);
    setMobileFilterOpen(false);
    setSecondaryFilterOpen(false);
    clearMobileDetailAndCompareSelections();
  }, [
    clearMobileDetailAndCompareSelections,
    hasBlockingMobileSelection,
    isMobileHud,
    showRanking,
  ]);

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

  const handleOpenAbout = useCallback(() => {
    setShowAbout(true);
  }, []);

  const handleCloseAbout = useCallback(() => {
    setShowAbout(false);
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

  const pickSecondHintOpen =
    !isGridCirclesMode &&
    !showRanking &&
    !compareMonthsDistrict &&
    Boolean(comparePrimary) &&
    !compareSecondary;
  const pickSecondPresence = useAnimatedPresence(pickSecondHintOpen, 200, {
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
  const backToPresence = useAnimatedPresence(backToPillOpen, 200, {
    resetKey: selectedProvinceCode,
    value: activeTargetLabel ?? undefined,
  });

  const handleFocusFromBannerPill = useCallback(() => {
    if (hudMode === 'mobile-portrait') {
      setMobileCollapseToPeekToken((n) => n + 1);
    }
    focusSelectedTarget();
  }, [hudMode, focusSelectedTarget]);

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

  const currentRightKind = activeRightPanel?.kind ?? null;
  const [prevRightKind, setPrevRightKind] = useState<
    RightPanelSnapshot['kind'] | null
  >(currentRightKind);
  const [didSwapRightKind, setDidSwapRightKind] = useState(false);
  if (currentRightKind !== prevRightKind) {
    setDidSwapRightKind(prevRightKind !== null && currentRightKind !== null);
    setPrevRightKind(currentRightKind);
  }

  const hasMobileTimeControls = activeTab === 'travel' || isGridCirclesMode;
  const isTimelapseSyncingFrame =
    isTimelapsePlaying &&
    ((isGridCirclesMode && waitingHotspotHourLoad) ||
      (activeTab === 'travel' && loadingTravelRoutes));

  return (
    <div
      data-hud-mode={hudMode}
      data-has-time-controls={hasMobileTimeControls ? 'true' : 'false'}
      className="relative h-dvh w-full overflow-hidden"
    >
      <div
        ref={mapContainerRef}
        className="h-full w-full"
      />

      {WATERMARK_TEXT && (
        <div
          aria-hidden="true"
          data-slot="map-internal-watermark"
          className="pointer-events-none fixed inset-0 z-[5] flex select-none items-center justify-center overflow-hidden"
        >
          <span className="-rotate-24 text-center text-2xl font-bold tracking-[0.22em] text-white/15 uppercase md:text-4xl">
            {WATERMARK_TEXT}
          </span>
        </div>
      )}

      {isMobileHud && hudMode !== 'desktop' ? (
        <MobileHud
          hudMode={hudMode}
          activeTab={activeTab}
          displayTab={displayTab}
          densityViewMode={densityViewMode}
          isGridCirclesMode={isGridCirclesMode}
          filter={filter}
          isDemographicFiltered={isDemographicFiltered}
          hasAnyFilterActive={hasAnyFilterActive}
          provinces={provinces}
          selectedProvinceCode={selectedProvinceCode}
          selectedProvinceLabel={selectedProvinceLabel}
          loadingProvince={loadingProvince}
          districts={districts}
          activeSelectedDistrict={activeSelectedDistrict}
          selectedRoute={selectedRoute}
          overlappingRoutes={overlappingRoutes}
          activeSelectedHotspot={activeSelectedHotspot}
          overlappingHotspots={overlappingHotspots}
          selectedFilteredPop={selectedFilteredPop}
          selectedEntryExit={selectedEntryExit}
          comparePrimary={comparePrimary}
          compareSecondary={compareSecondary}
          compareMonthsDistrict={compareMonthsDistrict}
          searchingCoord={searchingCoord}
          coordSearchError={coordSearchError}
          mobilitySlice={mobilitySlice}
          hotspotMinDensity={hotspotMinDensity}
          hotspotMissingInSlice={hotspotMissingInSlice}
          routeMinCommuters={routeMinCommuters}
          routeTopLimit={routeTopLimit}
          focusedTravelSubdistrict={focusedTravelSubdistrict}
          focusedTravelDirection={focusedTravelDirection}
          loadingTravelRoutes={loadingTravelRoutes}
          filteredTravelRoutes={filteredTravelRoutes}
          travelTotalTrips={travelTotalTrips}
          topHotspots={topHotspots}
          loadingHotspotsRanking={loadingHotspotsRanking}
          mobileFilterOpen={mobileFilterOpen}
          secondaryFilterOpen={secondaryFilterOpen}
          showRanking={showRanking}
          basemapMode={basemapMode}
          legendStops={legendStops}
          isTimelapsePlaying={isTimelapsePlaying}
          timelapseSpeed={timelapseSpeed}
          isTimelapseSyncingFrame={isTimelapseSyncingFrame}
          externalCollapseToPeekToken={mobileCollapseToPeekToken}
          onTabChange={handleTabChange}
          onOpenMobileFilter={handleOpenMobileFilter}
          onToggleMobileFilter={handleToggleMobileFilter}
          onCloseMobileFilter={handleCloseMobileFilter}
          onToggleRanking={handleToggleRanking}
          onCloseRanking={handleCloseRanking}
          onOpenAbout={handleOpenAbout}
          onFilterChange={setFilter}
          onSelectProvince={handleSelectProvince}
          onSelectDistrict={handleSelectDistrict}
          onSelectCoordinate={handleSelectCoordinate}
          onDensityViewModeChange={handleDensityViewModeChange}
          onHotspotMinDensityChange={setHotspotMinDensity}
          onRouteMinCommutersChange={setRouteMinCommuters}
          onRouteTopLimitChange={setRouteTopLimit}
          onFocusedTravelDirectionChange={setFocusedTravelDirection}
          onClearFocusedTravelSubdistrict={handleClearFocusedTravelSubdistrict}
          onResetAll={handleResetAll}
          onMobilitySliceChange={setMobilitySlice}
          onToggleSecondary={handleToggleSecondary}
          onCloseSecondary={handleCloseSecondary}
          onSwitchToCircles={handleSwitchToCircles}
          onSwitchToTravel={handleSwitchToTravel}
          onHourChange={handleHourChange}
          onToggleTimelapse={handleToggleTimelapse}
          onTimelapseSpeedChange={setTimelapseSpeed}
          onStopTimelapse={handleStopTimelapse}
          onBasemapModeChange={setBasemapMode}
          onSelectDistrictFromRanking={handleSelectDistrictFromRanking}
          onSelectRouteFromRanking={handleSelectRouteFromRanking}
          onSelectHotspotFromRanking={handleSelectHotspotFromRanking}
          onSelectMonth={handleSelectMonth}
          onSelectSecondaryCompare={setCompareSecondary}
          onCloseCompareMonths={handleCloseCompareMonths}
          onCloseCompareDistricts={handleCloseCompareDistricts}
          onCloseDistrict={handleCloseDistrict}
          onCloseRoute={handleCloseRoute}
          onCloseHotspot={handleCloseHotspot}
          onSelectDistrictFromHotspot={handleSelectDistrictFromHotspot}
          onStartCompare={handleStartCompare}
          onStartCompareMonths={handleStartCompareMonths}
          onFocusTravelSubdistrict={handleFocusTravelSubdistrict}
          onSelectOverlappingRoute={handleSelectOverlappingRoute}
          onHoverOverlappingRoute={handleHoverOverlappingRoute}
          onSelectOverlappingHotspot={setSelectedHotspot}
          onFocusSelectedTarget={focusSelectedTarget}
          onFocusDistrict={focusDistrict}
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 hidden md:block short:hidden">
          <DesktopHud
            activeTab={activeTab}
            displayTab={displayTab}
            densityViewMode={densityViewMode}
            isGridCirclesMode={isGridCirclesMode}
            filter={filter}
            isDemographicFiltered={isDemographicFiltered}
            provinces={provinces}
            selectedProvinceCode={selectedProvinceCode}
            selectedProvinceLabel={selectedProvinceLabel}
            loadingProvince={loadingProvince}
            districts={districts}
            activeSelectedDistrict={activeSelectedDistrict}
            searchingCoord={searchingCoord}
            coordSearchError={coordSearchError}
            mobilitySlice={mobilitySlice}
            hotspotMinDensity={hotspotMinDensity}
            hotspotMissingInSlice={hotspotMissingInSlice}
            routeMinCommuters={routeMinCommuters}
            routeTopLimit={routeTopLimit}
            focusedTravelSubdistrict={focusedTravelSubdistrict}
            focusedTravelDirection={focusedTravelDirection}
            loadingTravelRoutes={loadingTravelRoutes}
            filteredTravelRoutes={filteredTravelRoutes}
            travelTotalTrips={travelTotalTrips}
            topHotspots={topHotspots}
            loadingHotspotsRanking={loadingHotspotsRanking}
            secondaryFilterOpen={secondaryFilterOpen}
            showRanking={showRanking}
            basemapMode={basemapMode}
            legendStops={legendStops}
            isTimelapsePlaying={isTimelapsePlaying}
            timelapseSpeed={timelapseSpeed}
            isTimelapseSyncingFrame={isTimelapseSyncingFrame}
            secondaryPresence={secondaryPresence}
            rightPanelPresence={rightPanelPresence}
            didSwapRightKind={didSwapRightKind}
            onTabChange={handleTabChange}
            onToggleRanking={handleToggleRanking}
            onCloseRanking={handleCloseRanking}
            onOpenAbout={handleOpenAbout}
            onFilterChange={setFilter}
            onSelectProvince={handleSelectProvince}
            onSelectDistrict={handleSelectDistrict}
            onSelectCoordinate={handleSelectCoordinate}
            onDensityViewModeChange={handleDensityViewModeChange}
            onHotspotMinDensityChange={setHotspotMinDensity}
            onRouteMinCommutersChange={setRouteMinCommuters}
            onRouteTopLimitChange={setRouteTopLimit}
            onFocusedTravelDirectionChange={setFocusedTravelDirection}
            onClearFocusedTravelSubdistrict={
              handleClearFocusedTravelSubdistrict
            }
            onResetAll={handleResetAll}
            onMobilitySliceChange={setMobilitySlice}
            onToggleSecondary={handleToggleSecondary}
            onCloseSecondary={handleCloseSecondary}
            onSwitchToCircles={handleSwitchToCircles}
            onSwitchToTravel={handleSwitchToTravel}
            onHourChange={handleHourChange}
            onToggleTimelapse={handleToggleTimelapse}
            onTimelapseSpeedChange={setTimelapseSpeed}
            onStopTimelapse={handleStopTimelapse}
            onBasemapModeChange={setBasemapMode}
            onSelectDistrictFromRanking={handleSelectDistrictFromRanking}
            onSelectRouteFromRanking={handleSelectRouteFromRanking}
            onSelectHotspotFromRanking={handleSelectHotspotFromRanking}
            onSelectMonth={handleSelectMonth}
            onSelectSecondaryCompare={setCompareSecondary}
            onCloseCompareMonths={handleCloseCompareMonths}
            onCloseCompareDistricts={handleCloseCompareDistricts}
            onCloseDistrict={handleCloseDistrict}
            onCloseRoute={handleCloseRoute}
            onCloseHotspot={handleCloseHotspot}
            onSelectDistrictFromHotspot={handleSelectDistrictFromHotspot}
            onStartCompare={handleStartCompare}
            onStartCompareMonths={handleStartCompareMonths}
            onFocusTravelSubdistrict={handleFocusTravelSubdistrict}
            onSelectOverlappingRoute={handleSelectOverlappingRoute}
            onHoverOverlappingRoute={handleHoverOverlappingRoute}
            onSelectOverlappingHotspot={setSelectedHotspot}
            onFocusSelectedTarget={focusSelectedTarget}
            onFocusDistrict={focusDistrict}
          />
        </div>
      )}

      <MapBanners
        hudMode={hudMode}
        geoserverError={geoserverError}
        retryingGeoserver={retryingGeoserver}
        onRetryGeoserver={handleRetryGeoserver}
        onDismissGeoserverError={handleDismissGeoserverError}
        softwareRendererNotice={softwareRendererNotice}
        onDismissSoftwareNotice={handleDismissSoftwareNotice}
        loadingProvince={loadingProvince}
        loadingHotspots={
          loadingHotspots &&
          activeTab === 'density' &&
          densityViewMode === 'circles'
        }
        noSubdistrictData={
          !isGridCirclesMode &&
          activeTab !== 'travel' &&
          !loadingProvince &&
          !districts.some((d) => d.has_data)
        }
        noGridData={
          isGridCirclesMode &&
          !MOBILITY_LAYER_AVAILABILITY[selectedProvinceCode]?.densityGrid
        }
        selectedProvinceCode={selectedProvinceCode}
        pickSecondPresence={pickSecondPresence}
        backToPresence={backToPresence}
        backToTargetKind={activeTargetKind}
        onCloseCompareDistricts={handleCloseCompareDistricts}
        onFocusSelectedTarget={handleFocusFromBannerPill}
      />

      {showAbout && <DataDictionaryModal onClose={handleCloseAbout} />}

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
                dismissMobileChromeOnSelection();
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
              dismissMobileChromeOnSelection();
              return;
            }
            setSelectedDistrict(district);
            setComparePrimary(district);
            setCompareSecondary(null);
            setShowRanking(false);
            dismissMobileChromeOnSelection();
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