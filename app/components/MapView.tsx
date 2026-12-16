'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  Popup,
  type RasterTileSource,
  ScaleControl,
  setWorkerUrl,
  type VectorTileSource,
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
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
  getFilterRatio,
} from '../utils/population';
import {
  buildDistrictsMvtUrl,
  buildDistrictsWfsUrl,
  buildHotspotPopupHtml,
  buildHotspotsFeatureInfoUrl,
  buildHotspotsWmsUrl,
  buildTravelCorridorsMvtUrl,
  computeCollectionBbox,
  easeOutCubic,
  FIXED_ENTRY_EXIT_STOPS,
  FIXED_HOTSPOT_STOPS,
  FIXED_POPULATION_STOPS,
  FIXED_TRAVEL_STOPS,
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
import DetailCards from './DetailCards';
import FilterPanel from './FilterPanel';
import MapLegend from './MapLegend';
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
  const prevDistrictMetricsRef = useRef<Map<string, number>>(new Map());

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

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

  const selectedRoute = useMemo(
    () =>
      selectedRouteBase
        ? {
            ...selectedRouteBase,
            filteredCommuters: Math.round(
              selectedRouteBase.commuters * routeFilterMultiplier,
            ),
          }
        : null,
    [selectedRouteBase, routeFilterMultiplier],
  );

  const legendStops = useMemo(() => {
    if (activeTab === 'travel') return FIXED_TRAVEL_STOPS;
    if (activeTab === 'entry-exit') return FIXED_ENTRY_EXIT_STOPS;
    if (densityViewMode === 'circles') return FIXED_HOTSPOT_STOPS;
    return FIXED_POPULATION_STOPS;
  }, [activeTab, densityViewMode]);

  const districtMetrics = useMemo(() => {
    if (districts.length === 0 || activeTab === 'travel') {
      return null;
    }

    const metricFilter: DemographicFilter = {
      search: '',
      male: filter.male,
      female: filter.female,
      age0To14: filter.age0To14,
      age15To24: filter.age15To24,
      age25To59: filter.age25To59,
      age60Plus: filter.age60Plus,
    };

    const metrics = new Map<string, number>();

    for (const p of districts) {
      const metricValue =
        activeTab === 'entry-exit'
          ? computeEntryExitByGender(p, metricFilter).netFlow
          : computeFilteredPopulation(p, metricFilter);

      metrics.set(p.amp_code, metricValue);
    }

    return metrics;
  }, [
    districts,
    activeTab,
    filter.male,
    filter.female,
    filter.age0To14,
    filter.age15To24,
    filter.age25To59,
    filter.age60Plus,
  ]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    setWorkerUrl('/maplibre-gl-worker.mjs');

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
      fadeDuration: 0,
      maxTileCacheSize: 150,
      canvasContextAttributes: {
        preserveDrawingBuffer: true,
      },
      pixelRatio:
        typeof window !== 'undefined'
          ? Math.min(window.devicePixelRatio, 2)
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
          ...(LABELS_TILE_URL
            ? {
              satelliteLabels: {
                type: 'raster' as const,
                tiles: [LABELS_TILE_URL],
                tileSize: 256,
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

    map.addControl(new NavigationControl(), 'top-right');
    map.addControl(new ScaleControl(), 'bottom-left');
    map.addControl(new AttributionControl({ compact: true }), 'bottom-left');

    const popup = new Popup({ closeButton: false, closeOnClick: true });
    popupRef.current = popup;

    map.on('load', async () => {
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

        map.addSource('districts-data', {
          type: 'vector',
          tiles: [buildDistrictsMvtUrl('10')],
          bounds: [97.34, 5.61, 105.64, 20.47],
          minzoom: 4,
          maxzoom: 14,
          promoteId: 'amp_code',
        });

        map.addLayer({
          id: 'districts-fill',
          type: 'fill',
          source: 'districts-data',
          'source-layer': 'districts_mvt',
          paint: {
            'fill-color': '#93c5fd',
            'fill-opacity': 0.5,
            'fill-color-transition': { duration: 280, delay: 0 },
            'fill-opacity-transition': { duration: 280, delay: 0 },
          },
        });

        map.addLayer({
          id: 'districts-outline',
          type: 'line',
          source: 'districts-data',
          'source-layer': 'districts_mvt',
          paint: {
            'line-color': '#ffffff',
            'line-opacity': 0.85,
            'line-width': 1.3,
          },
        });

        map.addLayer({
          id: 'districts-selected-outline',
          type: 'line',
          source: 'districts-data',
          'source-layer': 'districts_mvt',
          filter: ['==', ['get', 'amp_code'], ''],
          paint: {
            'line-color': '#facc15',
            'line-opacity': 1,
            'line-width': 3.5,
          },
        });

        map.addSource('hotspots-wms', {
          type: 'raster',
          tiles: [buildHotspotsWmsUrl('10')],
          tileSize: 256,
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
            'raster-opacity': 0.9,
            'raster-fade-duration': 0,
          },
        });

        map.addSource('travel-routes', {
          type: 'vector',
          tiles: [buildTravelCorridorsMvtUrl('10')],
          bounds: [97.34, 5.61, 105.64, 20.47],
          minzoom: 4,
          maxzoom: 14,
          promoteId: 'id',
        });

        map.addLayer({
          id: 'travel-routes-casing',
          type: 'line',
          source: 'travel-routes',
          'source-layer': 'travel_corridors',
          layout: {
            'line-cap': 'round',
            'line-join': 'bevel',
            visibility: 'none',
          },
          paint: {
            'line-color': '#0f172a',
            'line-opacity': 0.85,
            'line-width': 9,
          },
        });


        map.addLayer({
          id: 'travel-routes-selected',
          type: 'line',
          source: 'travel-routes',
          'source-layer': 'travel_corridors',
          filter: ['==', ['get', 'id'], ''],
          layout: {
            'line-cap': 'round',
            'line-join': 'bevel',
            visibility: 'none',
          },
          paint: {
            'line-color': '#facc15',
            'line-opacity': 0.95,
            'line-width': 13,
          },
        });

        map.addLayer({
          id: 'travel-routes-layer',
          type: 'line',
          source: 'travel-routes',
          'source-layer': 'travel_corridors',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
            visibility: 'none',
          },
          paint: {
            'line-color': '#38bdf8',
            'line-opacity': 0.98,
            'line-width': 5,
          },
        });

        if (map.getLayer('satellite-labels-layer')) {
          map.moveLayer('satellite-labels-layer');
        }

        let lastHoveredAmpCode: string | null = null;
        let lastHoveredRouteId: string | null = null;
        let hotspotClickAbort: AbortController | null = null;

        map.on('click', async (e) => {
          if (
            activeTabRef.current !== 'density' ||
            densityViewModeRef.current !== 'circles'
          ) {
            return;
          }

          if (hotspotClickAbort) hotspotClickAbort.abort();
          const controller = new AbortController();
          hotspotClickAbort = controller;

          try {
            const url = buildHotspotsFeatureInfoUrl(
              map,
              e.point,
              selectedProvinceCodeRef.current,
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
                lastHoveredAmpCode = null;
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
            console.error('WMS GetFeatureInfo error:', err);
          }

          const hitDistricts = map.queryRenderedFeatures(e.point, {
            layers: ['districts-fill'],
          });
          const hitFeat = hitDistricts[0];
          const hitAmpCode = String(
            (hitFeat?.properties as { amp_code?: string } | undefined)
              ?.amp_code ??
              hitFeat?.id ??
              '',
          );
          const props =
            districtsByCodeRef.current.get(hitAmpCode) ??
            (hitFeat?.properties as GeoServerDistrictProps | undefined);
          if (!props?.amp_th) return;
          lastHoveredAmpCode = null;
          popup.remove();
          setSelectedHotspot(null);
          setSelectedDistrict(props);
        });

        map.on('mousemove', 'districts-fill', (e) => {
          if (activeTabRef.current === 'travel') return;

          map.getCanvas().style.cursor = 'pointer';
          const feat = e.features?.[0];
          const ampCode = String(
            (feat?.properties as { amp_code?: string } | undefined)
              ?.amp_code ??
              feat?.id ??
              '',
          );
          const props =
            districtsByCodeRef.current.get(ampCode) ??
            (feat?.properties as GeoServerDistrictProps | undefined);
          if (!props?.amp_th) return;

          if (props.amp_code === selectedAmpCodeRef.current) {
            if (lastHoveredAmpCode !== null) {
              lastHoveredAmpCode = null;
              popup.remove();
            }
            return;
          }

          if (props.amp_code === lastHoveredAmpCode) {
            popup.setLngLat(e.lngLat);
            return;
          }

          lastHoveredAmpCode = props.amp_code;
          const currentFilter = filterRef.current;
          const currentTab = activeTabRef.current;
          const entryExitStats =
            currentTab === 'entry-exit'
              ? computeEntryExitByGender(props, currentFilter)
              : null;
          const metricLine = entryExitStats
            ? `สุทธิ: <strong style="color:${entryExitStats.netFlow >= 0 ? '#047857' : '#c2410c'}">${entryExitStats.netFlow >= 0 ? '+' : ''}${entryExitStats.netFlow.toLocaleString()}</strong> คน/วัน`
            : `ประชากร: <strong>${computeFilteredPopulation(props, currentFilter).toLocaleString()}</strong> คน`;

          popup
            .setLngLat(e.lngLat)
            .setHTML(
              `<div style="color:#111827;font-size:12px;">
                <strong>${props.amp_th}</strong> <span style="color:#6b7280;">${props.pro_th}</span><br/>
                ${metricLine}
              </div>`,
            )
            .addTo(map);
        });

        map.on('mouseleave', 'districts-fill', () => {
          if (activeTabRef.current === 'travel') return;
          map.getCanvas().style.cursor = '';
          lastHoveredAmpCode = null;
          popup.remove();
        });

        const travelRouteLayers = [
          'travel-routes-layer',
          'travel-routes-casing',
        ];

        map.on('mousemove', travelRouteLayers, (e) => {
          map.getCanvas().style.cursor = 'pointer';
          const feature = e.features?.[0];
          const p = feature?.properties as
            | {
              id?: string;
              from_name?: string;
              to_name?: string;
              commuters?: number;
              distance_km?: number;
              duration_min?: number;
              peak_hour?: string;
            }
            | undefined;
          if (!p) return;

          const routeId = String(p.id ?? feature?.id ?? '');
          if (routeId === lastHoveredRouteId) {
            popup.setLngLat(e.lngLat);
            return;
          }

          lastHoveredRouteId = routeId;
          const filteredCommuters = Math.round(
            Number(p.commuters ?? 0) * routeFilterMultiplierRef.current,
          );
          const distKm = Number(p.distance_km ?? 0);
          const durMin = Number(p.duration_min ?? 0);
          popup
            .setLngLat(e.lngLat)
            .setHTML(
              `<div style="color:#111827;font-size:12px;">
                <strong>${p.from_name ?? ''} → ${p.to_name ?? ''}</strong><br/>
                ความหนาแน่น: <strong>${filteredCommuters.toLocaleString()}</strong> คน/วัน<br/>
                ${distKm > 0 ? `ระยะทาง: ${distKm} กม. (${durMin} นาที)<br/>` : ''}
                ช่วงเร่งด่วน: ${p.peak_hour ?? '-'}
              </div>`,
            )
            .addTo(map);
        });

        map.on('mouseleave', travelRouteLayers, () => {
          map.getCanvas().style.cursor = '';
          lastHoveredRouteId = null;
          popup.remove();
        });

        map.on('click', 'districts-fill', (e) => {
          if (activeTabRef.current === 'travel') return;
          if (
            activeTabRef.current === 'density' &&
            densityViewModeRef.current === 'circles'
          ) {
            return;
          }

          const feat = e.features?.[0];
          const ampCode = String(
            (feat?.properties as { amp_code?: string } | undefined)
              ?.amp_code ??
              feat?.id ??
              '',
          );
          const props =
            districtsByCodeRef.current.get(ampCode) ??
            (feat?.properties as GeoServerDistrictProps | undefined);
          if (!props?.amp_th) return;
          lastHoveredAmpCode = null;
          popup.remove();
          setSelectedHotspot(null);
          setSelectedDistrict(props);
        });

        map.on('click', travelRouteLayers, (e) => {
          const feature = e.features?.[0];
          const p = feature?.properties as
            | {
              id?: string;
              pro_code?: string;
              city?: string;
              from_name?: string;
              to_name?: string;
              commuters?: number;
              distance_km?: number;
              duration_min?: number;
              peak_hour?: string;
            }
            | undefined;
          if (!p) return;

          const routeId = String(p.id ?? feature?.id ?? '');
          const commuters = Number(p.commuters ?? 0);
          const filteredCommuters = Math.round(
            commuters * routeFilterMultiplierRef.current,
          );
          const distKm = Number(p.distance_km ?? 0);
          const durMin = Number(p.duration_min ?? 0);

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

          popup
            .setLngLat(e.lngLat)
            .setHTML(
              `<div style="color:#111827;font-size:12px;">
                <strong>${p.from_name ?? ''} → ${p.to_name ?? ''}</strong><br/>
                ความหนาแน่น: <strong>${filteredCommuters.toLocaleString()}</strong> คน/วัน<br/>
                ${distKm > 0 ? `ระยะทาง: ${distKm} กม. (${durMin} นาที)<br/>` : ''}
                ช่วงเร่งด่วน: ${p.peak_hour ?? '-'}
              </div>`,
            )
            .addTo(map);
        });

        if (cachedBangkok) {
          setRawGeoJson(initialDistricts);
        }
        map.setPadding(getResponsiveMapPadding());

        const [provRes, distRes] = await Promise.all([
          fetch(GEOSERVER_PROVINCES_WFS_URL),
          fetch(buildDistrictsWfsUrl('10')),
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
          prevDistrictMetricsRef.current.clear();
          setRawGeoJson(withCenters);
        } else if (!cachedBangkok) {
          throw new Error(`GeoServer WFS error (${distRes.status})`);
        }
      } catch (err) {
        console.error('Error loading GeoServer WFS data:', err);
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

  const handleTabChange = (tab: MenuTab) => {
    setActiveTab(tab);
    setMobileFilterOpen(false);
    setSelectedHotspot(null);
    popupRef.current?.remove();
    if (tab === 'travel') {
      setSelectedDistrict(null);
    } else {
      setSelectedRouteId(null);
      setSelectedRouteBase(null);
    }
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource('districts-data')) return;

    if (
      activeTab === 'travel' ||
      (activeTab === 'density' && densityViewMode === 'circles')
    ) {
      map.setPaintProperty('districts-fill', 'fill-opacity', 0.12);
      map.setPaintProperty('districts-fill', 'fill-color', '#94a3b8');
      if (map.getLayer('districts-outline')) {
        map.setPaintProperty(
          'districts-outline',
          'line-opacity',
          activeTab === 'travel' ? 0.25 : 0.85,
        );
        map.setPaintProperty(
          'districts-outline',
          'line-width',
          activeTab === 'travel' ? 0.9 : 1.3,
        );
      }
      return;
    }

    if (map.getLayer('districts-outline')) {
      map.setPaintProperty('districts-outline', 'line-opacity', 0.85);
      map.setPaintProperty('districts-outline', 'line-width', 1.3);
    }

    if (districtMetrics) {
      const prevMap = prevDistrictMetricsRef.current;
      for (const [ampCode, metric] of districtMetrics) {
        if (prevMap.get(ampCode) !== metric) {
          map.setFeatureState(
            {
              source: 'districts-data',
              sourceLayer: 'districts_mvt',
              id: ampCode,
            },
            { metric },
          );
          prevMap.set(ampCode, metric);
        }
      }
    }

    if (legendStops && legendStops.length === 7) {
      const [t1, t2, t3, t4, t5, t6, t7] = legendStops;
      const metricExpr: ['coalesce', ['feature-state', 'metric'], number] = [
        'coalesce',
        ['feature-state', 'metric'],
        0,
      ];

      if (activeTab === 'entry-exit') {
        map.setPaintProperty('districts-fill', 'fill-color', [
          'interpolate',
          ['linear'],
          metricExpr,
          t1,
          '#c2410c',
          t2,
          '#f97316',
          t3,
          '#fbbf24',
          t4,
          '#f8fafc',
          t5,
          '#6ee7b7',
          t6,
          '#10b981',
          t7,
          '#047857',
        ]);

        map.setPaintProperty('districts-fill', 'fill-opacity', [
          'interpolate',
          ['linear'],
          ['abs', metricExpr],
          0,
          0.22,
          3000,
          0.36,
          8000,
          0.48,
          15000,
          0.62,
        ]);
      } else {
        map.setPaintProperty('districts-fill', 'fill-color', [
          'case',
          ['==', metricExpr, 0],
          'rgba(148, 163, 184, 0.10)',
          [
            'step',
            metricExpr,
            '#f8fafc',
            t2,
            '#e0f2fe',
            t3,
            '#93c5fd',
            t4,
            '#60a5fa',
            t5,
            '#3b82f6',
            t6,
            '#6366f1',
            t7,
            '#6d28d9',
          ],
        ]);

        map.setPaintProperty('districts-fill', 'fill-opacity', [
          'case',
          ['==', metricExpr, 0],
          0.1,
          [
            'step',
            metricExpr,
            0.18,
            t2,
            0.26,
            t3,
            0.34,
            t4,
            0.42,
            t5,
            0.48,
            t6,
            0.54,
            t7,
            0.6,
          ],
        ]);
      }
    }
  }, [districtMetrics, activeTab, densityViewMode, legendStops]);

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
      const source = map.getSource('hotspots-wms') as
        | RasterTileSource
        | undefined;
      source?.setTiles([
        buildHotspotsWmsUrl(selectedProvinceCode, hotspotEnvScale),
      ]);
    }
  }, [activeTab, densityViewMode, selectedProvinceCode, hotspotEnvScale]);

  useEffect(() => {
    selectedAmpCodeRef.current = selectedDistrict?.amp_code ?? null;
    selectedProvinceCodeRef.current = selectedProvinceCode;
    districtRatioMapRef.current = districtRatioMap;
    filterRef.current = filter;
    activeTabRef.current = activeTab;
    densityViewModeRef.current = densityViewMode;
    routeFilterMultiplierRef.current = routeFilterMultiplier;
    districtsByCodeRef.current = new Map(
      districts.map((d) => [d.amp_code, d]),
    );
  }, [
    selectedDistrict,
    selectedProvinceCode,
    districtRatioMap,
    districts,
    filter,
    activeTab,
    densityViewMode,
    routeFilterMultiplier,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('districts-selected-outline')) return;

    map.setFilter('districts-selected-outline', [
      '==',
      ['get', 'amp_code'],
      selectedDistrict?.amp_code ?? '',
    ]);
  }, [selectedDistrict]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource('travel-routes')) return;

    const visible = activeTab === 'travel' ? 'visible' : 'none';
    map.setLayoutProperty('travel-routes-layer', 'visibility', visible);
    map.setLayoutProperty('travel-routes-casing', 'visibility', visible);
    if (map.getLayer('travel-routes-selected')) {
      map.setLayoutProperty('travel-routes-selected', 'visibility', visible);
    }

    if (activeTab !== 'travel') {
      return;
    }

    const source = map.getSource('travel-routes') as
      | VectorTileSource
      | undefined;
    source?.setTiles([buildTravelCorridorsMvtUrl(selectedProvinceCode)]);

    if (legendStops && legendStops.length === 5) {
      const [r1, r2, r3, r4, r5] = legendStops;
      const scaledCommutersExpr: [
        '*',
        ['to-number', ['get', 'commuters'], number],
        number,
      ] = ['*', ['to-number', ['get', 'commuters'], 0], routeFilterMultiplier];

      map.setPaintProperty('travel-routes-layer', 'line-color', [
        'interpolate',
        ['linear'],
        scaledCommutersExpr,
        r1,
        '#38bdf8',
        r2,
        '#3b82f6',
        r3,
        '#a855f7',
        r4,
        '#f43f5e',
        r5,
        '#e11d48',
      ]);
      map.setPaintProperty('travel-routes-layer', 'line-width', [
        'interpolate',
        ['linear'],
        ['zoom'],
        10,
        ['interpolate', ['linear'], scaledCommutersExpr, r1, 1.5, r2, 2.2, r3, 3.0, r4, 3.8, r5, 4.6],
        16,
        ['interpolate', ['linear'], scaledCommutersExpr, r1, 4, r2, 5.5, r3, 7, r4, 8.5, r5, 10],
      ]);
      map.setPaintProperty('travel-routes-casing', 'line-width', [
        'interpolate',
        ['linear'],
        ['zoom'],
        10,
        ['interpolate', ['linear'], scaledCommutersExpr, r1, 2.5, r2, 3.2, r3, 4.2, r4, 5.2, r5, 6.2],
        16,
        ['interpolate', ['linear'], scaledCommutersExpr, r1, 6.5, r2, 8.5, r3, 10.5, r4, 12.5, r5, 14.5],
      ]);
      if (map.getLayer('travel-routes-selected')) {
        map.setPaintProperty('travel-routes-selected', 'line-width', [
          'interpolate',
          ['linear'],
          ['zoom'],
          10,
          ['interpolate', ['linear'], scaledCommutersExpr, r1, 3.8, r2, 4.8, r3, 6.0, r4, 7.2, r5, 8.4],
          16,
          ['interpolate', ['linear'], scaledCommutersExpr, r1, 9.5, r2, 12, r3, 14.5, r4, 17, r5, 19.5],
        ]);
      }
    }
  }, [activeTab, selectedProvinceCode, routeFilterMultiplier, legendStops]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('travel-routes-selected')) return;

    map.setFilter('travel-routes-selected', [
      '==',
      ['get', 'id'],
      selectedRouteId ?? '',
    ]);

    map.setPaintProperty(
      'travel-routes-layer',
      'line-opacity',
      selectedRouteId
        ? ['case', ['==', ['get', 'id'], selectedRouteId], 1, 0.35]
        : 0.92,
    );
    map.setPaintProperty(
      'travel-routes-casing',
      'line-opacity',
      selectedRouteId
        ? ['case', ['==', ['get', 'id'], selectedRouteId], 0.85, 0.25]
        : 0.65,
    );
  }, [selectedRouteId, activeTab]);

  const handleSelectProvince = useCallback(async (proCode: string) => {
    setSelectedProvinceCode(proCode);
    setSelectedDistrict(null);
    setSelectedHotspot(null);
    setSelectedRouteId(null);
    setMobileFilterOpen(false);
    popupRef.current?.remove();

    const map = mapRef.current;
    if (!map || !map.getSource('districts-data')) return;

    (
      map.getSource('districts-data') as VectorTileSource | undefined
    )?.setTiles([buildDistrictsMvtUrl(proCode)]);

    const cached = provinceCacheRef.current.get(proCode);
    if (cached) {
      prevDistrictMetricsRef.current.clear();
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
      prevDistrictMetricsRef.current.clear();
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
      const res = await fetch(buildDistrictsWfsUrl(proCode));
      if (!res.ok) throw new Error(`GeoServer WFS error (${res.status})`);
      const data = (await res.json()) as FeatureCollection<
        Geometry,
        GeoServerDistrictProps
      >;
      const withCenters = normalizeDistrictsCollection(data);

      provinceCacheRef.current.set(proCode, withCenters);
      writeSessionCache(`districts:${proCode}`, withCenters);
      prevDistrictMetricsRef.current.clear();
      setRawGeoJson(withCenters);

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
      }
    } finally {
      setLoadingProvince(false);
    }
  }, []);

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
      map.setLayoutProperty(
        'satellite-labels-layer',
        'visibility',
        mode === 'satellite' ? 'visible' : 'none',
      );
    }
    map.setPaintProperty(
      'background-layer',
      'background-color',
      mode === 'flat' ? '#dbeafe' : '#1e293b',
    );
    map.setLayoutProperty(
      'geoserver-basemap-layer',
      'visibility',
      mode === 'flat' ? 'visible' : 'none',
    );
  };

  const handleSelectDistrict = useCallback(
    (district: GeoServerDistrictProps) => {
      if (activeTabRef.current === 'travel') return;
      setSelectedDistrict(district);
      setSelectedHotspot(null);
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
    },
    [],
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
    },
    [],
  );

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
          />
        </div>

        <div
          className={`pointer-events-auto max-h-[calc(100dvh-9.5rem)] overflow-y-auto rounded-xl shadow-lg md:max-h-none md:overflow-visible md:shadow-none ${mobileFilterOpen ? 'block' : 'hidden md:block'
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
          />
        </div>
      </div>

      {/* Floating Map Loading Pill */}
      {loadingProvince && (
        <div className="pointer-events-none absolute top-[6.75rem] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200/80 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-md md:top-3">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-blue-600" />
          <span>
            {selectedProvinceCode === 'ALL'
              ? 'กำลังโหลดข้อมูลทั่วประเทศ...'
              : 'กำลังโหลดข้อมูลจังหวัด...'}
          </span>
        </div>
      )}

      <MapLegend
        activeTab={activeTab}
        densityViewMode={densityViewMode}
        basemapMode={basemapMode}
        legendStops={legendStops}
        onDensityViewModeChange={handleDensityViewModeChange}
        onBasemapModeChange={toggleBasemap}
      />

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
      />
    </div>
  );
}