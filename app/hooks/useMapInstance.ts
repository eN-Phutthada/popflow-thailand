'use client';

import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  addProtocol,
  type ExpressionSpecification,
  type IControl,
  Map as MapLibreMap,
  NavigationControl,
  Popup,
  type RasterTileSource,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import type { FeatureCollection, Geometry } from 'geojson';
import type { MapContextMenuState } from '../components/MapContextMenu';
import {
  CACHE_LIMITS,
  DEFAULT_PROVINCE_CODE,
  MAP_DEFAULTS,
} from '../config/map.config';
import { DICTIONARIES, type Locale, LOCALE_STORAGE_KEY } from '../i18n';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  ProvinceOption,
  TravelRouteStats,
} from '../types/geo';
import {
  BASEMAP_PMTILES_URL,
  BASEMAP_VECTOR_SOURCE_ID,
  buildBasemapVectorLayers,
  DARK_VECTOR_LAYER_IDS,
} from '../utils/basemapStyles';
import {
  DEFAULT_MOBILITY_SLICE,
  type MobilitySliceState,
} from '../utils/dataSources';
import {
  type BasemapMode,
  buildDistrictsWfsUrl,
  buildDistrictsWmsUrl,
  buildHotspotsWmsUrl,
  buildLabelsTileUrl,
  computeCollectionBbox,
  easeOutCubic,
  fetchWithRetry,
  GEOSERVER_PROVINCES_WFS_URL,
  getResponsiveMapPadding,
  type HotspotProps,
  LABELS_TILE_URL,
  normalizeDistrictsCollection,
  readSessionCache,
  SATELLITE_ATTRIBUTION,
  SATELLITE_TILE_URL,
  SCOPED_PROVINCE_CODES,
  setBoundedCache,
  writeSessionCache,
} from '../utils/geoserver';
import {
  getMotionDuration,
  isSoftwareWebGL,
  prefersReducedMotion,
} from '../utils/mapLayers';
import { registerMapLayers } from '../utils/mapSetup';
import { DEFAULT_DEMOGRAPHIC_FILTER } from '../utils/population';
import { registerMapInteractions } from './useMapInteractions';
import { buildSoftProvinceBounds } from './useProvinceData';

const THAILAND_MAX_BOUNDS = MAP_DEFAULTS.thailandMaxBounds;

function resolveInitialClientLocale(fallback: Locale): Locale {
  if (typeof window === 'undefined') return fallback;
  try {
    const urlParam = new URLSearchParams(window.location.search).get('lang');
    if (urlParam === 'th' || urlParam === 'en') return urlParam;
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === 'th' || stored === 'en') return stored;
  } catch {
    // Ignore storage or URL access issues in restricted contexts
  }
  return fallback;
}

interface UseMapInstanceParams {
  mapContainerRef: MutableRefObject<HTMLDivElement | null>;
  mapRef: MutableRefObject<MapLibreMap | null>;
  locale: Locale;
  localeRef: MutableRefObject<Locale>;
  softwareWebGLRef: MutableRefObject<boolean>;
  popupRef: MutableRefObject<Popup | null>;
  rawGeoJsonRef: MutableRefObject<FeatureCollection<
    Geometry,
    GeoServerDistrictProps
  > | null>;
  provinceCacheRef: MutableRefObject<
    Map<string, FeatureCollection<Geometry, GeoServerDistrictProps>>
  >;
  lastWmsUrlsRef: MutableRefObject<{
    districts: string;
    hotspots: string;
    labels: string;
  }>;
  failedWmsSourcesRef: MutableRefObject<Set<string>>;
  activeTabRef: MutableRefObject<MenuTab>;
  densityViewModeRef: MutableRefObject<'polygon' | 'circles'>;
  selectedTamCodeRef: MutableRefObject<string | null>;
  selectedProvinceCodeRef: MutableRefObject<string>;
  mobilitySliceRef: MutableRefObject<MobilitySliceState>;
  filterRef: MutableRefObject<DemographicFilter>;
  hotspotMinDensityRef: MutableRefObject<number>;
  isHotspotZoomedOutRef: MutableRefObject<boolean>;
  hoveredRouteIdRef: MutableRefObject<string | null>;
  travelRoutesByIdRef: MutableRefObject<
    Map<string, FeatureCollection<Geometry>['features'][number]>
  >;
  routeFilterMultiplierRef: MutableRefObject<number>;
  districtsByCodeRef: MutableRefObject<Map<string, GeoServerDistrictProps>>;
  comparePrimaryRef: MutableRefObject<GeoServerDistrictProps | null>;
  handleSelectProvinceRef: MutableRefObject<(proCode: string) => void>;
  highlightDistrictByCodeRef: MutableRefObject<
    (tamCode: string, sourceId?: string) => Promise<void>
  >;
  clearHoverPopupRef: MutableRefObject<() => void>;
  markHotspotSliceSynced: (month: string, hour: number) => void;
  setProvinces: Dispatch<SetStateAction<ProvinceOption[]>>;
  setRawGeoJson: Dispatch<
    SetStateAction<FeatureCollection<Geometry, GeoServerDistrictProps> | null>
  >;
  setLoadingHotspots: Dispatch<SetStateAction<boolean>>;
  setWaitingHotspotHourLoad: Dispatch<SetStateAction<boolean>>;
  setGeoserverError: Dispatch<SetStateAction<string | null>>;
  setIsHotspotZoomedOut: Dispatch<SetStateAction<boolean>>;
  setSelectedDistrict: Dispatch<SetStateAction<GeoServerDistrictProps | null>>;
  setCompareSecondary: Dispatch<SetStateAction<GeoServerDistrictProps | null>>;
  setSelectedRouteId: (id: string | null) => void;
  setSelectedRouteBase: (route: TravelRouteStats | null) => void;
  setOverlappingRouteIds: (ids: string[]) => void;
  setOverlappingHotspots: (hits: HotspotProps[]) => void;
  setSelectedHotspot: (hotspot: HotspotProps | null) => void;
  setMobileFilterOpen: Dispatch<SetStateAction<boolean>>;
  setContextMenu: Dispatch<SetStateAction<MapContextMenuState | null>>;
}

export function useMapInstance({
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
  setSelectedDistrict,
  setCompareSecondary,
  setSelectedRouteId,
  setSelectedRouteBase,
  setOverlappingRouteIds,
  setOverlappingHotspots,
  setSelectedHotspot,
  setMobileFilterOpen,
  setContextMenu,
}: UseMapInstanceParams) {
  const [basemapMode, setBasemapMode] = useState<BasemapMode>(
    SATELLITE_TILE_URL ? 'satellite' : 'dark',
  );
  const basemapModeRef = useRef<BasemapMode>(basemapMode);
  useEffect(() => {
    basemapModeRef.current = basemapMode;
  }, [basemapMode]);
  const [softwareRendererNotice, setSoftwareRendererNotice] = useState(false);
  const fitProvinceBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const btn = fitProvinceBtnRef.current;
    if (!btn) return;
    const label = DICTIONARIES[locale].map.fitProvinceControlLabel;
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }, [locale]);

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
    softwareWebGLRef.current = softwareWebGL;
    const vectorTransitionMs = getMotionDuration(
      MAP_DEFAULTS.vectorTransitionMs,
      softwareWebGL,
    );
    const initialLocale = resolveInitialClientLocale(localeRef.current);
    const initialLabelsTileUrl = LABELS_TILE_URL
      ? buildLabelsTileUrl(DEFAULT_PROVINCE_CODE, initialLocale)
      : '';
    if (initialLabelsTileUrl) {
      lastWmsUrlsRef.current.labels = initialLabelsTileUrl;
    }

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
      fadeDuration: softwareWebGL || prefersReducedMotion() ? 0 : 150,
      cancelPendingTileRequestsWhileZooming: true,
      maxTileCacheSize: softwareWebGL ? 100 : 250,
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
                  bounds: [97.0, 5.2, 106.0, 20.8] as [
                    number,
                    number,
                    number,
                    number,
                  ],
                  attribution: '© OpenStreetMap contributors',
                },
              }
            : {}),
          ...(SATELLITE_TILE_URL
            ? {
                satellite: {
                  type: 'raster' as const,
                  tiles: [SATELLITE_TILE_URL],
                  bounds: [97.0, 5.2, 106.0, 20.8] as [
                    number,
                    number,
                    number,
                    number,
                  ],
                  tileSize: 256,
                  maxzoom: SATELLITE_TILE_URL.includes('eox.at') ? 14 : 18,
                  ...(SATELLITE_ATTRIBUTION
                    ? { attribution: SATELLITE_ATTRIBUTION }
                    : {}),
                },
              }
            : {}),
          ...(initialLabelsTileUrl
            ? {
                satelliteLabels: {
                  type: 'raster' as const,
                  tiles: [initialLabelsTileUrl],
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
      center: MAP_DEFAULTS.center,
      zoom: MAP_DEFAULTS.zoom,
      minZoom: MAP_DEFAULTS.minZoom,
      maxZoom: MAP_DEFAULTS.maxZoom,
      maxBounds: THAILAND_MAX_BOUNDS,
    });

    map.scrollZoom.setWheelZoomRate(1 / 600);
    map.addControl(new NavigationControl({ showCompass: true }), 'top-right');
    const fitProvinceControl: IControl = {
      onAdd(m) {
        const container = document.createElement('div');
        container.className = 'maplibregl-ctrl maplibregl-ctrl-group';
        const btn = document.createElement('button');
        btn.type = 'button';
        const initialFitLabel =
          DICTIONARIES[initialLocale].map.fitProvinceControlLabel;
        btn.title = initialFitLabel;
        btn.setAttribute('aria-label', initialFitLabel);
        fitProvinceBtnRef.current = btn;
        btn.style.display = 'flex';
        btn.style.alignItems = 'center';
        btn.style.justifyContent = 'center';
        btn.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/></svg>';
        btn.onclick = () => {
          const fc = rawGeoJsonRef.current;
          const bbox = fc ? computeCollectionBbox(fc) : null;
          if (bbox) {
            // Clear any lingering transform padding left by prior easeTo/jumpTo
            // calls (e.g. 100m Grid Detail Card focus) so fitBounds never double-pads.
            m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
            m.fitBounds(bbox, {
              padding: getResponsiveMapPadding(),
              maxZoom: 12.2,
              duration: getMotionDuration(750, softwareWebGL),
              bearing: 0,
              pitch: 0,
              easing: easeOutCubic,
            });
          } else {
            m.easeTo({
              bearing: 0,
              pitch: 0,
              duration: getMotionDuration(500, softwareWebGL),
            });
          }
        };
        container.appendChild(btn);
        return container;
      },
      onRemove() {},
    };
    map.addControl(fitProvinceControl, 'top-right');
    map.addControl(new ScaleControl(), 'bottom-left');

    const popup = new Popup({
      closeButton: false,
      closeOnClick: true,
      offset: 18,
    });
    popupRef.current = popup;

    let satelliteRetryCount = 0;
    let satelliteRetryTimer: ReturnType<typeof setTimeout> | null = null;
    const clearSatelliteRetryTimer = () => {
      if (satelliteRetryTimer !== null) {
        clearTimeout(satelliteRetryTimer);
        satelliteRetryTimer = null;
      }
    };

    const scheduleSatelliteRetry = () => {
      if (!SATELLITE_TILE_URL) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (basemapModeRef.current !== 'satellite') return;
      if (satelliteRetryCount >= 2 || satelliteRetryTimer !== null) return;

      const delayMs = satelliteRetryCount === 0 ? 1200 : 3000;
      satelliteRetryTimer = setTimeout(() => {
        satelliteRetryTimer = null;
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        if (basemapModeRef.current !== 'satellite') return;
        satelliteRetryCount += 1;
        const satSource = map.getSource('satellite') as
          | RasterTileSource
          | undefined;
        satSource?.setTiles([SATELLITE_TILE_URL]);
      }, delayMs);
    };

    map.on('sourcedata', (e) => {
      if (e.sourceId === 'satellite' && e.isSourceLoaded) {
        satelliteRetryCount = 0;
        clearSatelliteRetryTimer();
      }
    });

    map.on('idle', () => {
      if (basemapModeRef.current === 'satellite') {
        satelliteRetryCount = 0;
      }
    });

    const clearHotspotsLoading = () => {
      setLoadingHotspots(false);
      setWaitingHotspotHourLoad(false);
    };

    const syncHotspotsLoadedState = () => {
      if (
        !map.getSource('hotspots-wms') ||
        map.isSourceLoaded('hotspots-wms')
      ) {
        clearHotspotsLoading();
      }
    };

    map.on('sourcedataloading', (ev) => {
      const srcId = (ev as { sourceId?: string }).sourceId;
      if (
        srcId === 'hotspots-wms' &&
        activeTabRef.current === 'density' &&
        densityViewModeRef.current === 'circles' &&
        !map.isSourceLoaded('hotspots-wms')
      ) {
        setLoadingHotspots(true);
      }
    });

    map.on('sourcedata', (ev) => {
      const srcId = (ev as { sourceId?: string; isSourceLoaded?: boolean })
        .sourceId;
      if (
        srcId === 'hotspots-wms' &&
        ((ev as { isSourceLoaded?: boolean }).isSourceLoaded ||
          map.isSourceLoaded('hotspots-wms'))
      ) {
        clearHotspotsLoading();
      }
    });

    map.on('moveend', syncHotspotsLoadedState);

    map.on('idle', () => {
      clearHotspotsLoading();
    });

    map.on('error', (ev) => {
      const srcId = (ev as { sourceId?: string }).sourceId;
      if (srcId === 'hotspots-wms') {
        clearHotspotsLoading();
      }
      if (
        srcId === 'districts-wms' ||
        srcId === 'hotspots-wms' ||
        srcId === 'satelliteLabels'
      ) {
        failedWmsSourcesRef.current.add(srcId);
        setGeoserverError('geoserver_unreachable');
      } else if (srcId === 'satellite') {
        scheduleSatelliteRetry();
      }
    });

    let cleanupInteractions: (() => void) | null = null;
    const initAbort = new AbortController();

    map.on('load', async () => {
      if (softwareWebGL) {
        setSoftwareRendererNotice(true);
      }
      try {
        const cachedProvinces = readSessionCache<ProvinceOption[]>('provinces');
        if (cachedProvinces && cachedProvinces.length > 0) {
          setProvinces(cachedProvinces);
        }

        const initialCacheKey = `${DEFAULT_PROVINCE_CODE}:${DEFAULT_MOBILITY_SLICE.migrationMonth}:present`;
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
          setBoundedCache(
            provinceCacheRef.current,
            initialCacheKey,
            initialDistricts,
            CACHE_LIMITS.provinces,
          );
        }

        const initialDistrictsWmsUrl = buildDistrictsWmsUrl(
          DEFAULT_PROVINCE_CODE,
          'density',
          'polygon',
          DEFAULT_DEMOGRAPHIC_FILTER,
          DEFAULT_MOBILITY_SLICE,
        );
        lastWmsUrlsRef.current.districts = initialDistrictsWmsUrl;

        const initialHotspotsWmsUrl = buildHotspotsWmsUrl(
          DEFAULT_PROVINCE_CODE,
          1,
          0,
          DEFAULT_MOBILITY_SLICE,
          true,
          DEFAULT_DEMOGRAPHIC_FILTER,
        );
        lastWmsUrlsRef.current.hotspots = initialHotspotsWmsUrl;

        registerMapLayers({
          map,
          initialDistrictsWmsUrl,
          initialHotspotsWmsUrl,
          vectorTransitionMs,
        });
        const labelSource = map.getSource('satelliteLabels') as
          | RasterTileSource
          | undefined;
        if (labelSource) {
          const syncedLabelUrl = buildLabelsTileUrl(
            selectedProvinceCodeRef.current,
            localeRef.current,
          );
          if (
            syncedLabelUrl &&
            syncedLabelUrl !== lastWmsUrlsRef.current.labels
          ) {
            lastWmsUrlsRef.current.labels = syncedLabelUrl;
            labelSource.setTiles([syncedLabelUrl]);
          }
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

        cleanupInteractions = registerMapInteractions({
          map,
          popup,
          localeRef,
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
          syncSelectedRouteOffset,
          markHotspotSliceSynced,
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

        let didInitialFit = false;
        map.setPadding(getResponsiveMapPadding());

        if (cachedInitial) {
          setRawGeoJson(initialDistricts);
          const initBbox = computeCollectionBbox(initialDistricts);
          if (
            initBbox &&
            selectedProvinceCodeRef.current === DEFAULT_PROVINCE_CODE
          ) {
            map.setMaxBounds(buildSoftProvinceBounds(initBbox));
            map.fitBounds(initBbox, {
              padding: getResponsiveMapPadding(),
              maxZoom: 12.2,
              duration: 0,
            });
            didInitialFit = true;
          }
        }

        const [provRes, distRes] = await Promise.all([
          fetchWithRetry(GEOSERVER_PROVINCES_WFS_URL, {
            signal: initAbort.signal,
          }),
          fetchWithRetry(
            buildDistrictsWfsUrl(DEFAULT_PROVINCE_CODE, DEFAULT_MOBILITY_SLICE),
            { signal: initAbort.signal },
          ),
        ]);
        if (initAbort.signal.aborted) return;

        if (provRes.ok) {
          const provJson = (await provRes.json()) as FeatureCollection<
            Geometry,
            ProvinceOption
          >;
          if (initAbort.signal.aborted) return;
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
          if (initAbort.signal.aborted) return;
          const withCenters = normalizeDistrictsCollection(data);
          setBoundedCache(
            provinceCacheRef.current,
            initialCacheKey,
            withCenters,
            CACHE_LIMITS.provinces,
          );
          writeSessionCache(`districts:${initialCacheKey}`, withCenters);
          setRawGeoJson(withCenters);
          const initBbox = computeCollectionBbox(withCenters);
          if (
            initBbox &&
            selectedProvinceCodeRef.current === DEFAULT_PROVINCE_CODE
          ) {
            map.setMaxBounds(buildSoftProvinceBounds(initBbox));
            if (!didInitialFit) {
              map.fitBounds(initBbox, {
                padding: getResponsiveMapPadding(),
                maxZoom: 12.2,
                duration: getMotionDuration(900, softwareWebGL),
                easing: easeOutCubic,
              });
              didInitialFit = true;
            }
          }
          setGeoserverError(null);
        } else if (!cachedInitial) {
          throw new Error(`GeoServer WFS error (${distRes.status})`);
        }
      } catch (err) {
        if (
          initAbort.signal.aborted ||
          (err as { name?: string })?.name === 'AbortError'
        ) {
          return;
        }
        if (process.env.NODE_ENV !== 'production') {
          console.error('Error loading GeoServer WFS data:', err);
        }
        setGeoserverError('geoserver_unreachable');
      }
    });

    const handleResizePadding = () => {
      map.setPadding(getResponsiveMapPadding());
    };
    window.addEventListener('resize', handleResizePadding);

    mapRef.current = map;

    return () => {
      clearSatelliteRetryTimer();
      initAbort.abort();
      cleanupInteractions?.();
      window.removeEventListener('resize', handleResizePadding);
      map.remove();
      mapRef.current = null;
      fitProvinceBtnRef.current = null;
    };
  }, [
    activeTabRef,
    clearHoverPopupRef,
    comparePrimaryRef,
    densityViewModeRef,
    districtsByCodeRef,
    failedWmsSourcesRef,
    filterRef,
    handleSelectProvinceRef,
    highlightDistrictByCodeRef,
    hotspotMinDensityRef,
    hoveredRouteIdRef,
    isHotspotZoomedOutRef,
    lastWmsUrlsRef,
    localeRef,
    mapContainerRef,
    mapRef,
    markHotspotSliceSynced,
    mobilitySliceRef,
    popupRef,
    provinceCacheRef,
    rawGeoJsonRef,
    routeFilterMultiplierRef,
    selectedProvinceCodeRef,
    selectedTamCodeRef,
    setCompareSecondary,
    setContextMenu,
    setGeoserverError,
    setIsHotspotZoomedOut,
    setLoadingHotspots,
    setWaitingHotspotHourLoad,
    setMobileFilterOpen,
    setOverlappingHotspots,
    setOverlappingRouteIds,
    setProvinces,
    setRawGeoJson,
    setSelectedDistrict,
    setSelectedHotspot,
    setSelectedRouteBase,
    setSelectedRouteId,
    softwareWebGLRef,
    travelRoutesByIdRef,
  ]);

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
      setLayerVisibility('satellite-layer', basemapMode === 'satellite');
      setLayerVisibility('satellite-scrim-layer', basemapMode === 'satellite');
      if (map.getLayer('districts-wms-layer')) {
        map.setPaintProperty(
          'districts-wms-layer',
          'raster-opacity',
          basemapMode === 'satellite' ? 0.7 : 1,
        );
      }
    };

    if (map.isStyleLoaded()) {
      applyBasemap();
      return;
    }

    map.once('styledata', applyBasemap);
    return () => {
      map.off('styledata', applyBasemap);
    };
  }, [basemapMode, mapRef]);

  return {
    basemapMode,
    setBasemapMode,
    softwareRendererNotice,
    setSoftwareRendererNotice,
  };
}
