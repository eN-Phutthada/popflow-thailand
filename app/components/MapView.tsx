'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type GeoJSONSource,
  Map as MapLibreMap,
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
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
} from '../utils/population';
import { fetchOsrmRoutes } from '../utils/osrm';
import FilterPanel from './FilterPanel';
import SidebarPanel from './SidebarPanel';

interface HotspotProps {
  amp_code?: string;
  amp_th: string;
  pro_code?: string;
  pro_th: string;
  lat: number;
  lng: number;
  density: number;
}

const GEOSERVER_BASE_URL =
  process.env.NEXT_PUBLIC_GEOSERVER_URL ?? 'http://localhost:8080/geoserver';
const SATELLITE_TILE_URL =
  process.env.NEXT_PUBLIC_SATELLITE_TILE_URL ??
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const LABELS_TILE_URL = process.env.NEXT_PUBLIC_LABELS_TILE_URL ?? '';

const GEOSERVER_PROVINCES_WFS_URL = `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:thailand_provinces&outputFormat=application/json&propertyName=pro_code,pro_th,pro_en`;

const GEOSERVER_BASEMAP_WMS_URL = `${GEOSERVER_BASE_URL}/geonext/wms?service=WMS&version=1.1.1&request=GetMap&layers=geonext:basemap&bbox={bbox-epsg-3857}&width=256&height=256&srs=EPSG:3857&format=image/png&transparent=true`;

function buildHotspotsWfsUrl(proCode: string): string {
  const base = `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:population_hotspots&outputFormat=application/json`;
  if (proCode === 'ALL') return base;
  return `${base}&cql_filter=${encodeURIComponent(`pro_code='${proCode}'`)}`;
}

function buildDistrictsWfsUrl(proCode: string): string {
  const typeName =
    proCode === 'ALL'
      ? 'geonext:districts_population_lite'
      : 'geonext:districts_population_web';
  const filter =
    proCode === 'ALL'
      ? 'has_data%3Dtrue'
      : encodeURIComponent(`pro_code='${proCode}'`);
  return `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=${typeName}&outputFormat=application/json&cql_filter=${filter}`;
}

function computeCollectionBbox(
  fc: FeatureCollection<Geometry, GeoServerDistrictProps>,
): [[number, number], [number, number]] | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visitRing = (ring: number[][]) => {
    for (const pt of ring) {
      if (pt[0] < minLng) minLng = pt[0];
      if (pt[1] < minLat) minLat = pt[1];
      if (pt[0] > maxLng) maxLng = pt[0];
      if (pt[1] > maxLat) maxLat = pt[1];
    }
  };

  for (const f of fc.features) {
    if (f.geometry.type === 'Polygon') {
      visitRing(f.geometry.coordinates[0] ?? []);
    } else if (f.geometry.type === 'MultiPolygon') {
      for (const poly of f.geometry.coordinates) {
        visitRing(poly[0] ?? []);
      }
    }
  }

  if (!Number.isFinite(minLng)) return null;
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

function computePolygonCenter(geometry: Geometry): [number, number] | null {
  const ring =
    geometry.type === 'Polygon'
      ? geometry.coordinates[0]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates[0]?.[0]
        : null;
  if (!ring || ring.length === 0) return null;

  let sumLng = 0;
  let sumLat = 0;
  for (const pt of ring) {
    sumLng += pt[0];
    sumLat += pt[1];
  }
  return [sumLng / ring.length, sumLat / ring.length];
}

const FIXED_POPULATION_STOPS = [0, 30000, 60000, 90000, 120000, 150000, 180000];
const FIXED_HOTSPOT_STOPS = [1000, 5000, 12000, 22000, 35000];
const FIXED_ENTRY_EXIT_STOPS = [0, 50000, 100000, 150000, 200000, 250000, 300000];
const FIXED_TRAVEL_STOPS = [0, 40000, 80000, 120000];

export default function MapView() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const selectedAmpCodeRef = useRef<string | null>(null);
  const filterRef = useRef<DemographicFilter>(DEFAULT_DEMOGRAPHIC_FILTER);
  const activeTabRef = useRef<MenuTab>('density');
  const densityViewModeRef = useRef<'polygon' | 'circles'>('polygon');
  const provinceCacheRef = useRef<
    Map<string, FeatureCollection<Geometry, GeoServerDistrictProps>>
  >(new Map());
  const hotspotCacheRef = useRef<
    Map<string, FeatureCollection<Geometry, HotspotProps>>
  >(new Map());

  const [activeTab, setActiveTab] = useState<MenuTab>('density');
  const [densityViewMode, setDensityViewMode] = useState<'polygon' | 'circles'>(
    'polygon',
  );
  const [provinces, setProvinces] = useState<ProvinceOption[]>([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<string>('10');
  const [loadingProvince, setLoadingProvince] = useState<boolean>(false);
  const [basemapMode, setBasemapMode] = useState<'satellite' | 'flat'>('satellite');
  const [filter, setFilter] = useState<DemographicFilter>(
    DEFAULT_DEMOGRAPHIC_FILTER,
  );
  const [rawGeoJson, setRawGeoJson] = useState<FeatureCollection<
    Geometry,
    GeoServerDistrictProps
  > | null>(null);
  const [selectedDistrict, setSelectedDistrict] =
    useState<GeoServerDistrictProps | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<{
    fromName: string;
    toName: string;
    filteredCommuters: number;
    distanceKm: number;
    durationMin: number;
    peakHour: string;
  } | null>(null);
  const [routes, setRoutes] = useState<TravelRouteStats[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(false);

  const districts = useMemo(
    () => rawGeoJson?.features.map((f) => f.properties) ?? [],
    [rawGeoJson],
  );

  // Average filter multiplier for OSRM commuter routes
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

  const filteredRoutes = useMemo(
    () =>
      routes.map((r) => ({
        ...r,
        filteredCommuters: Math.round(r.commuters * routeFilterMultiplier),
      })),
    [routes, routeFilterMultiplier],
  );

  // Fixed national scale stops + per-district metrics (independent of search text)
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
          ? computeEntryExitByGender(p, metricFilter).trafficVolume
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

  const loadHotspotsForProvince = useCallback(async (proCode: string) => {
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource('hotspots-data') as GeoJSONSource | undefined;
    if (!source) return;

    const cached = hotspotCacheRef.current.get(proCode);
    if (cached) {
      source.setData(cached);
      return;
    }

    try {
      const res = await fetch(buildHotspotsWfsUrl(proCode));
      if (!res.ok) {
        throw new Error(`GeoServer Hotspots WFS error (${res.status})`);
      }
      const data = (await res.json()) as FeatureCollection<
        Geometry,
        HotspotProps
      >;
      hotspotCacheRef.current.set(proCode, data);
      source.setData(data);
    } catch (err) {
      console.error('Error loading GeoServer population_hotspots:', err);
    }
  }, []);

  // Initialize MapLibre
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    setWorkerUrl('/maplibre-gl-worker.mjs');

    const map = new MapLibreMap({
      container: mapContainerRef.current,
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
              'background-color': '#dbeafe',
            },
            layout: {
              visibility: 'none',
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
      center: [100.54, 13.76],
      zoom: 11,
      minZoom: 5,
      maxBounds: [
        [96.5, 5.0],
        [106.5, 21.0],
      ],
    });

    map.addControl(new NavigationControl(), 'top-right');
    map.addControl(new ScaleControl(), 'bottom-left');

    const popup = new Popup({ closeButton: false, closeOnClick: true });
    popupRef.current = popup;

    map.on('load', async () => {
      try {
        const [provRes, distRes] = await Promise.all([
          fetch(GEOSERVER_PROVINCES_WFS_URL),
          fetch(buildDistrictsWfsUrl('10')),
        ]);
        if (!distRes.ok) throw new Error(`GeoServer WFS error (${distRes.status})`);

        if (provRes.ok) {
          const provJson = (await provRes.json()) as FeatureCollection<
            Geometry,
            ProvinceOption
          >;
          const list = provJson.features
            .map((f) => f.properties)
            .sort((a, b) => a.pro_th.localeCompare(b.pro_th, 'th'));
          setProvinces(list);
        }

        const data = (await distRes.json()) as FeatureCollection<
          Geometry,
          GeoServerDistrictProps
        >;

        const withCenters: FeatureCollection<Geometry, GeoServerDistrictProps> = {
          ...data,
          features: data.features.map((f) => {
            const center = computePolygonCenter(f.geometry);
            return {
              ...f,
              properties: {
                ...f.properties,
                center_lng: center?.[0],
                center_lat: center?.[1],
              },
            };
          }),
        };

        provinceCacheRef.current.set('10', withCenters);

        map.addSource('districts-data', {
          type: 'geojson',
          data: withCenters,
          promoteId: 'amp_code',
        });

        map.addLayer({
          id: 'districts-fill',
          type: 'fill',
          source: 'districts-data',
          paint: {
            'fill-color': '#93c5fd',
            'fill-opacity': 0.5,
          },
        });

        map.addLayer({
          id: 'districts-outline',
          type: 'line',
          source: 'districts-data',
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
          filter: ['==', ['get', 'amp_code'], ''],
          paint: {
            'line-color': '#facc15',
            'line-opacity': 1,
            'line-width': 3.5,
          },
        });

        if (map.getLayer('satellite-labels-layer')) {
          map.moveLayer('satellite-labels-layer');
        }

        // GeoServer WFS Lat/Lng Hotspot Circles
        map.addSource('hotspots-data', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });

        const [, h2, h3, h4, h5] = FIXED_HOTSPOT_STOPS;
        const densityExpr: ['to-number', ['get', 'density'], number] = [
          'to-number',
          ['get', 'density'],
          0,
        ];

        map.addLayer({
          id: 'hotspots-circles',
          type: 'circle',
          source: 'hotspots-data',
          layout: {
            visibility: 'none',
          },
          paint: {
            'circle-radius': [
              'interpolate',
              ['exponential', 1.85],
              ['zoom'],
              9,
              ['step', densityExpr, 1.5, h2, 2.2, h3, 3.0, h4, 3.8, h5, 4.5],
              11,
              ['step', densityExpr, 4.5, h2, 6.5, h3, 8.5, h4, 10.5, h5, 13],
              13,
              ['step', densityExpr, 13, h2, 19, h3, 25, h4, 30, h5, 36],
              15,
              ['step', densityExpr, 36, h2, 52, h3, 68, h4, 82, h5, 96],
            ],
            'circle-color': [
              'step',
              densityExpr,
              '#e0f2fe', // 1,000+
              h2,
              '#60a5fa', // 10,000+
              h3,
              '#3b82f6', // 25,000+
              h4,
              '#6366f1', // 45,000+
              h5,
              '#6d28d9', // 65,000+
            ],
            'circle-opacity': 0.85,
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': [
              'interpolate',
              ['linear'],
              ['zoom'],
              9,
              0.5,
              11,
              1,
              14,
              1.75,
            ],
          },
        });

        // OSRM Travel Routes Source & Layers
        map.addSource('travel-routes', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });

        map.addLayer({
          id: 'travel-routes-casing',
          type: 'line',
          source: 'travel-routes',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
            visibility: 'none',
          },
          paint: {
            'line-color': '#0f172a',
            'line-opacity': 0.65,
            'line-width': 9,
          },
        });

        map.addLayer({
          id: 'travel-routes-layer',
          type: 'line',
          source: 'travel-routes',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
            visibility: 'none',
          },
          paint: {
            'line-color': '#f59e0b',
            'line-opacity': 0.92,
            'line-width': 5,
          },
        });

        let lastHoveredAmpCode: string | null = null;

        // Instant hover tooltip for Hotspot circles
        map.on('mousemove', 'hotspots-circles', (e) => {
          map.getCanvas().style.cursor = 'pointer';
          lastHoveredAmpCode = null;
          const feature = e.features?.[0];
          const pt = feature?.properties as HotspotProps | undefined;
          if (!pt) return;

          const geomCoords =
            feature?.geometry?.type === 'Point'
              ? (feature.geometry.coordinates as [number, number])
              : null;
          const lng = Number(pt.lng ?? geomCoords?.[0] ?? e.lngLat.lng);
          const lat = Number(pt.lat ?? geomCoords?.[1] ?? e.lngLat.lat);

          popup
            .setLngLat([lng, lat])
            .setHTML(
              `<div style="color:#111827;font-size:12px;">
                <strong>${pt.amp_th}</strong> <span style="color:#6b7280;">${pt.pro_th}</span><br/>
                ความหนาแน่น: <strong>${Number(pt.density).toLocaleString()}</strong> คน/จุด<br/>
                <span style="color:#6b7280;">พิกัด: ${lat.toFixed(5)}, ${lng.toFixed(5)}</span>
              </div>`,
            )
            .addTo(map);
        });

        map.on('mouseleave', 'hotspots-circles', () => {
          map.getCanvas().style.cursor = '';
          popup.remove();
        });

        map.on('mousemove', 'districts-fill', (e) => {
          // Do not overwrite hotspot tooltip when hovering over a hotspot circle
          if (
            activeTabRef.current === 'density' &&
            densityViewModeRef.current === 'circles'
          ) {
            const hitHotspots = map.queryRenderedFeatures(e.point, {
              layers: ['hotspots-circles'],
            });
            if (hitHotspots.length > 0) return;
          }

          map.getCanvas().style.cursor = 'pointer';
          const props = e.features?.[0]?.properties as
            | GeoServerDistrictProps
            | undefined;
          if (!props) return;

          if (props.amp_code === selectedAmpCodeRef.current) {
            lastHoveredAmpCode = null;
            popup.remove();
            return;
          }

          if (props.amp_code === lastHoveredAmpCode) {
            popup.setLngLat(e.lngLat);
            return;
          }

          lastHoveredAmpCode = props.amp_code;
          const currentFilter = filterRef.current;
          const currentTab = activeTabRef.current;
          const metricLine =
            currentTab === 'entry-exit'
              ? `เข้า-ออก: <strong>${computeEntryExitByGender(props, currentFilter).trafficVolume.toLocaleString()}</strong> คน/วัน`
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
          map.getCanvas().style.cursor = '';
          lastHoveredAmpCode = null;
          popup.remove();
        });

        map.on('mouseenter', 'travel-routes-layer', () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', 'travel-routes-layer', () => {
          map.getCanvas().style.cursor = '';
        });

        map.on('click', 'districts-fill', (e) => {
          const props = e.features?.[0]?.properties as
            | GeoServerDistrictProps
            | undefined;
          if (!props) return;
          lastHoveredAmpCode = null;
          popup.remove();
          setSelectedDistrict(props);
        });

        map.on('click', 'travel-routes-layer', (e) => {
          const p = e.features?.[0]?.properties as
            | {
              fromName: string;
              toName: string;
              filteredCommuters: number;
              distanceKm: number;
              durationMin: number;
              peakHour: string;
            }
            | undefined;
          if (!p) return;

          setSelectedRoute(p);

          popup
            .setLngLat(e.lngLat)
            .setHTML(
              `<div style="color:#111827;font-size:12px;">
                <strong>${p.fromName} → ${p.toName}</strong><br/>
                ความหนาแน่น: <strong>${Number(p.filteredCommuters).toLocaleString()}</strong> คน/วัน<br/>
                ${p.distanceKm > 0 ? `ระยะทาง: ${p.distanceKm} กม. (${p.durationMin} นาที)<br/>` : ''}
                ช่วงเร่งด่วน: ${p.peakHour}
              </div>`,
            )
            .addTo(map);
        });

        setRawGeoJson(withCenters);
      } catch (err) {
        console.error('Error loading GeoServer WFS data:', err);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const handleTabChange = (tab: MenuTab) => {
    setActiveTab(tab);
    if (tab === 'travel' && routes.length === 0 && !loadingRoutes) {
      setLoadingRoutes(true);
      fetchOsrmRoutes()
        .then((data) => setRoutes(data))
        .finally(() => setLoadingRoutes(false));
    }
  };

  // Sync districts choropleth layer via feature-state (zero geometry re-triangulation)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource('districts-data')) return;

    if (
      activeTab === 'travel' ||
      (activeTab === 'density' && densityViewMode === 'circles')
    ) {
      map.setPaintProperty('districts-fill', 'fill-opacity', 0.12);
      map.setPaintProperty('districts-fill', 'fill-color', '#94a3b8');
      return;
    }

    if (districtMetrics) {
      for (const [ampCode, metric] of districtMetrics) {
        map.setFeatureState(
          { source: 'districts-data', id: ampCode },
          { metric },
        );
      }
    }

    if (legendStops && legendStops.length === 7) {
      const [, t2, t3, t4, t5, t6, t7] = legendStops;
      const metricExpr: ['coalesce', ['feature-state', 'metric'], number] = [
        'coalesce',
        ['feature-state', 'metric'],
        0,
      ];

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
          0.18, // 0+
          t2,
          0.26, // 30,000+
          t3,
          0.34, // 60,000+
          t4,
          0.42, // 90,000+
          t5,
          0.48, // 120,000+
          t6,
          0.54, // 150,000+
          t7,
          0.6,  // 180,000+ 
        ],
      ]);
    }
  }, [districtMetrics, activeTab, densityViewMode, legendStops]);

  // Sync GeoServer WFS Lat/Lng Hotspot Circles layer & proportional sizing
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('hotspots-circles')) return;

    const showCircles =
      activeTab === 'density' && densityViewMode === 'circles';
    map.setLayoutProperty(
      'hotspots-circles',
      'visibility',
      showCircles ? 'visible' : 'none',
    );

    if (!showCircles) return;

    const [, h2, h3, h4, h5] = FIXED_HOTSPOT_STOPS;
    const densityExpr: ['to-number', ['get', 'density'], number] = [
      'to-number',
      ['get', 'density'],
      0,
    ];
    const sqrtDensityExpr: ['sqrt', ['max', ['to-number', ['get', 'density'], number], number]] = [
      'sqrt',
      ['max', densityExpr, 0],
    ];

    // เรียงวงกลมใหญ่ไว้ด้านล่าง วงกลมเล็กไว้ด้านบน เพื่อให้ชี้ดูข้อมูลได้ทุกจุด
    map.setLayoutProperty('hotspots-circles', 'circle-sort-key', [
      '*',
      -1,
      densityExpr,
    ]);

    map.setPaintProperty('hotspots-circles', 'circle-radius', [
      'interpolate',
      ['exponential', 2],
      ['zoom'],
      9,
      ['*', sqrtDensityExpr, 0.045],
      11,
      ['*', sqrtDensityExpr, 0.18],
      13,
      ['*', sqrtDensityExpr, 0.72],
      15,
      ['*', sqrtDensityExpr, 2.88],
    ]);

    map.setPaintProperty('hotspots-circles', 'circle-color', [
      'step',
      densityExpr,
      '#e0f2fe', // 1,000+
      h2,
      '#60a5fa', // 10,000+
      h3,
      '#3b82f6', // 25,000+
      h4,
      '#6366f1', // 45,000+
      h5,
      '#6d28d9', // 65,000+
    ]);

    map.setPaintProperty('hotspots-circles', 'circle-opacity', 0.68);
    map.setPaintProperty('hotspots-circles', 'circle-stroke-color', '#ffffff');
    map.setPaintProperty('hotspots-circles', 'circle-stroke-width', [
      'interpolate',
      ['linear'],
      ['zoom'],
      9,
      0.6,
      11,
      1.2,
      14,
      2,
    ]);

    void loadHotspotsForProvince(selectedProvinceCode);
  }, [
    activeTab,
    densityViewMode,
    selectedProvinceCode,
    loadHotspotsForProvince,
  ]);

  // Sync refs for MapLibre event handlers & highlight selected district
  useEffect(() => {
    selectedAmpCodeRef.current = selectedDistrict?.amp_code ?? null;
    filterRef.current = filter;
    activeTabRef.current = activeTab;
    densityViewModeRef.current = densityViewMode;
  }, [selectedDistrict, filter, activeTab, densityViewMode]);

  // Highlight selected district boundary on map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('districts-selected-outline')) return;

    map.setFilter('districts-selected-outline', [
      '==',
      ['get', 'amp_code'],
      selectedDistrict?.amp_code ?? '',
    ]);
  }, [selectedDistrict]);

  // Sync OSRM travel routes layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource('travel-routes')) return;

    const visible = activeTab === 'travel' ? 'visible' : 'none';
    map.setLayoutProperty('travel-routes-layer', 'visibility', visible);
    map.setLayoutProperty('travel-routes-casing', 'visibility', visible);

    if (activeTab !== 'travel') return;

    const routeGeoJson: FeatureCollection = {
      type: 'FeatureCollection',
      features: filteredRoutes.map((r) => ({
        type: 'Feature',
        properties: {
          id: r.id,
          fromName: r.fromName,
          toName: r.toName,
          filteredCommuters: r.filteredCommuters,
          distanceKm: r.distanceKm,
          durationMin: r.durationMin,
          peakHour: r.peakHour,
        },
        geometry: {
          type: 'LineString',
          coordinates: r.coordinates,
        },
      })),
    };

    const source = map.getSource('travel-routes') as GeoJSONSource;
    source.setData(routeGeoJson);

    if (legendStops && legendStops.length === 4) {
      const [, r2, r3, r4] = legendStops;
      map.setPaintProperty('travel-routes-layer', 'line-color', [
        'step',
        ['get', 'filteredCommuters'],
        '#38bdf8',
        r2,
        '#f59e0b',
        r3,
        '#ef4444',
        r4,
        '#a855f7',
      ]);
      map.setPaintProperty('travel-routes-layer', 'line-width', [
        'step',
        ['get', 'filteredCommuters'],
        3,
        r2,
        5,
        r3,
        7,
        r4,
        9,
      ]);
      map.setPaintProperty('travel-routes-casing', 'line-width', [
        'step',
        ['get', 'filteredCommuters'],
        5,
        r2,
        8,
        r3,
        10,
        r4,
        12,
      ]);
    }
  }, [activeTab, filteredRoutes, legendStops]);

  const handleSelectProvince = async (proCode: string) => {
    setSelectedProvinceCode(proCode);
    setSelectedDistrict(null);
    popupRef.current?.remove();

    const map = mapRef.current;
    if (!map || !map.getSource('districts-data')) return;

    const cached = provinceCacheRef.current.get(proCode);
    if (cached) {
      (map.getSource('districts-data') as GeoJSONSource).setData(cached);
      setRawGeoJson(cached);
      const bbox = computeCollectionBbox(cached);
      if (bbox) map.fitBounds(bbox, { padding: 48, duration: 900 });
      return;
    }

    setLoadingProvince(true);
    try {
      const res = await fetch(buildDistrictsWfsUrl(proCode));
      if (!res.ok) throw new Error(`GeoServer WFS error (${res.status})`);
      const data = (await res.json()) as FeatureCollection<
        Geometry,
        GeoServerDistrictProps
      >;
      const withCenters: FeatureCollection<Geometry, GeoServerDistrictProps> = {
        ...data,
        features: data.features.map((f) => {
          const center = computePolygonCenter(f.geometry);
          return {
            ...f,
            properties: {
              ...f.properties,
              center_lng: center?.[0],
              center_lat: center?.[1],
            },
          };
        }),
      };

      provinceCacheRef.current.set(proCode, withCenters);
      (map.getSource('districts-data') as GeoJSONSource).setData(withCenters);
      setRawGeoJson(withCenters);

      const bbox = computeCollectionBbox(withCenters);
      if (bbox) map.fitBounds(bbox, { padding: 48, duration: 900 });
    } catch (err) {
      console.error('Error loading province districts:', err);
    } finally {
      setLoadingProvince(false);
    }
  };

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
    map.setLayoutProperty(
      'background-layer',
      'visibility',
      mode === 'flat' ? 'visible' : 'none',
    );
    map.setLayoutProperty(
      'geoserver-basemap-layer',
      'visibility',
      mode === 'flat' ? 'visible' : 'none',
    );
  };

  const handleSelectDistrict = (district: GeoServerDistrictProps) => {
    setSelectedDistrict(district);
    if (district.center_lng && district.center_lat) {
      mapRef.current?.flyTo({
        center: [district.center_lng, district.center_lat],
        zoom: 12,
        duration: 900,
      });
    }
  };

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
  const subDistrictList = selectedDistrict?.sub_districts
    ? selectedDistrict.sub_districts
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
    : [];

  return (
    <div className="relative h-screen w-full">
      <div ref={mapContainerRef} className="h-full w-full" />

      {/* Left Vertical Stack: 3-Tab Menu + FilterPanel */}
      <div className="absolute top-3 left-3 z-20 flex w-72 max-w-[calc(100vw-4.5rem)] flex-col gap-2.5">
        <SidebarPanel
          activeTab={activeTab}
          onTabChange={handleTabChange}
          loadingRoutes={loadingRoutes}
        />

        <FilterPanel
          filter={filter}
          onFilterChange={setFilter}
          provinces={provinces}
          selectedProvinceCode={selectedProvinceCode}
          onSelectProvince={handleSelectProvince}
          loadingProvince={loadingProvince}
          districts={districts}
          onSelectDistrict={handleSelectDistrict}
        />
      </div>

      {/* Legend */}
      {legendStops && legendStops.length > 0 && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 w-[90vw] max-w-md -translate-x-1/2 rounded-xl bg-white/95 px-3.5 py-2.5 text-zinc-800 shadow-lg backdrop-blur">
          <div className="mb-1.5 text-[11px] font-semibold text-zinc-700">
            {activeTab === 'travel'
              ? 'ความหนาแน่นการเดินทาง (คน/วัน)'
              : activeTab === 'entry-exit'
                ? 'ปริมาณเข้า–ออกเขต (คน/วัน)'
                : densityViewMode === 'circles'
                  ? 'ความหนาแน่นระดับพิกัด (คน/จุด)'
                  : 'จำนวนประชากร (คน)'}
          </div>
          <div
            className="h-2.5 w-full rounded-full border border-zinc-200/80"
            style={{
              backgroundImage:
                activeTab === 'travel'
                  ? 'linear-gradient(90deg, rgba(56,189,248,0.85) 0%, rgba(245,158,11,0.9) 33%, rgba(239,68,68,0.92) 66%, rgba(168,85,247,0.95) 100%)'
                  : 'linear-gradient(90deg, rgba(248,250,252,0.9) 0%, rgba(224,242,254,0.95) 17%, rgba(147,197,253,0.95) 34%, rgba(96,165,250,0.95) 50%, rgba(59,130,246,0.95) 67%, rgba(99,102,241,0.95) 84%, rgba(109,40,217,0.95) 100%)',
            }}
          />
          <div className="mt-1 flex items-center justify-between text-[11px] font-medium text-zinc-700 tabular-nums">
            {legendStops.map((stop, idx) => (
              <span key={`${activeTab}-${densityViewMode}-${idx}`}>
                {stop.toLocaleString()}
                {idx === legendStops.length - 1 ? '+' : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Bottom-Right Controls: Density View Mode + Basemap Switcher */}
      <div className="absolute right-3 bottom-3 z-10 flex flex-col items-end gap-1.5">
        {activeTab === 'density' && (
          <div className="flex gap-1 rounded-lg bg-white/95 p-1 text-xs shadow-lg backdrop-blur">
            <button
              type="button"
              onClick={() => setDensityViewMode('polygon')}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${densityViewMode === 'polygon'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
            >
              รายเขต
            </button>
            <button
              type="button"
              onClick={() => setDensityViewMode('circles')}
              className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${densityViewMode === 'circles'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
            >
              วงกลม Lat/Lng
            </button>
          </div>
        )}

        <div className="flex gap-1 rounded-lg bg-white/95 p-1 text-xs shadow-lg backdrop-blur">
          <button
            type="button"
            onClick={() => toggleBasemap('flat')}
            className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${basemapMode === 'flat'
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
          >
            แผนที่เรียบ
          </button>
          <button
            type="button"
            onClick={() => toggleBasemap('satellite')}
            className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${basemapMode === 'satellite'
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
          >
            ดาวเทียม
          </button>
        </div>
      </div>

      {/* Right Area: Selected District or Route Detail */}
      <div className="absolute top-3 right-14 z-10 flex max-w-[calc(100vw-4rem)] flex-col items-end gap-3">
        {selectedDistrict && selectedEntryExit && (
          <div className="thin-scrollbar max-h-[calc(100vh-3.5rem)] w-96 max-w-full shrink-0 overflow-y-auto rounded-xl bg-white/95 p-5 text-sm text-zinc-800 shadow-lg backdrop-blur">
            <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">
                  {selectedDistrict.amp_th} ({selectedDistrict.amp_en})
                </h2>
                <p className="text-xs text-zinc-500">
                  รหัส {selectedDistrict.csv_id || selectedDistrict.amp_code} •{' '}
                  {selectedDistrict.pro_th}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDistrict(null)}
                aria-label="ปิดรายละเอียดเขต"
                className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="h-4 w-4"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18 6 6 18M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <div className="mt-3.5 space-y-3.5 text-sm">
              {activeTab === 'density' && (
                <>
                  <div className="rounded-lg bg-zinc-50 p-3">
                    <div className="text-xs text-zinc-500">
                      {isDemographicFiltered
                        ? 'จำนวนประชากรตามตัวกรอง'
                        : 'จำนวนประชากรทั้งหมด'}
                    </div>
                    <div className="text-xl font-bold text-zinc-900">
                      {selectedFilteredPop.toLocaleString()} คน
                      {isDemographicFiltered && (
                        <span className="ml-1.5 text-xs font-normal text-zinc-500">
                          (ยอดเต็ม{' '}
                          {Number(selectedDistrict.population).toLocaleString()})
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-semibold text-zinc-700">
                      สัดส่วนเพศ
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-lg bg-blue-50 p-2.5 text-blue-900">
                        <div className="text-xs text-blue-600">
                          ชาย ({selectedDistrict.male_percent}%)
                        </div>
                        <div className="font-semibold">
                          {Number(selectedDistrict.male_count).toLocaleString()} คน
                        </div>
                      </div>
                      <div className="rounded-lg bg-pink-50 p-2.5 text-pink-900">
                        <div className="text-xs text-pink-600">
                          หญิง ({selectedDistrict.female_percent}%)
                        </div>
                        <div className="font-semibold">
                          {Number(selectedDistrict.female_count).toLocaleString()}{' '}
                          คน
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-semibold text-zinc-700">
                      ช่วงอายุ
                    </div>
                    <div className="space-y-2.5 rounded-lg border border-zinc-200 p-3">
                      {[
                        {
                          label: '0–14 ปี',
                          pct: Number(selectedDistrict.age_0_14_percent),
                          count: Number(selectedDistrict.age_0_14_count),
                        },
                        {
                          label: '15–24 ปี',
                          pct: Number(selectedDistrict.age_15_24_percent),
                          count: Number(selectedDistrict.age_15_24_count),
                        },
                        {
                          label: '25–59 ปี',
                          pct: Number(selectedDistrict.age_25_59_percent),
                          count: Number(selectedDistrict.age_25_59_count),
                        },
                        {
                          label: '60+ ปี',
                          pct: Number(selectedDistrict.age_60_plus_percent),
                          count: Number(selectedDistrict.age_60_plus_count),
                        },
                      ].map((age) => (
                        <div key={age.label} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-zinc-700">
                              {age.label} ({age.pct}%)
                            </span>
                            <span className="font-semibold text-zinc-900 tabular-nums">
                              {age.count.toLocaleString()} คน
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                              style={{
                                width: `${Math.min(100, Math.max(0, age.pct))}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'travel' && (
                <div className="space-y-2.5">
                  <div className="font-semibold text-zinc-700">
                    เส้นทางที่เชื่อมกับ {selectedDistrict.amp_th}
                  </div>
                  {filteredRoutes.filter(
                    (r) =>
                      r.fromName === selectedDistrict.amp_th ||
                      r.toName === selectedDistrict.amp_th,
                  ).length > 0 ? (
                    filteredRoutes
                      .filter(
                        (r) =>
                          r.fromName === selectedDistrict.amp_th ||
                          r.toName === selectedDistrict.amp_th,
                      )
                      .map((r) => (
                        <div
                          key={r.id}
                          className="rounded-lg border border-zinc-200 bg-zinc-50 p-3"
                        >
                          <div className="font-semibold text-zinc-900">
                            {r.fromName} → {r.toName}
                          </div>
                          <div className="mt-1 text-xs text-zinc-600">
                            ความหนาแน่น:{' '}
                            <span className="font-semibold text-rose-600">
                              {r.filteredCommuters.toLocaleString()} คน/วัน
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-zinc-500">
                            {r.distanceKm > 0
                              ? `${r.distanceKm} กม. • ${r.durationMin} นาที • `
                              : ''}
                            เร่งด่วน {r.peakHour}
                          </div>
                        </div>
                      ))
                  ) : (
                    <div className="rounded-lg border border-zinc-200 p-3 text-xs text-zinc-500">
                      ไม่มีเส้นทางหลักที่เชื่อมกับเขตนี้ (คลิกที่เส้นทางบนแผนที่เพื่อดูรายละเอียด)
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'entry-exit' && (
                <div className="space-y-3">
                  <div className="rounded-lg bg-zinc-50 p-3">
                    <div className="text-xs text-zinc-500">
                      ปริมาณเข้า–ออกรวม (ตามตัวกรอง)
                    </div>
                    <div className="text-xl font-bold text-zinc-900">
                      {selectedEntryExit.trafficVolume.toLocaleString()} คน/วัน
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-600">
                      สุทธิ:{' '}
                      <span
                        className={
                          selectedEntryExit.netFlow >= 0
                            ? 'font-semibold text-emerald-700'
                            : 'font-semibold text-amber-700'
                        }
                      >
                        {selectedEntryExit.netFlow >= 0 ? '+' : ''}
                        {selectedEntryExit.netFlow.toLocaleString()} คน/วัน
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg bg-emerald-50 p-3 text-emerald-950">
                      <div className="text-xs font-medium text-emerald-700">
                        เข้าเขต/วัน
                      </div>
                      <div className="text-base font-bold">
                        +{selectedEntryExit.entryTotal.toLocaleString()}
                      </div>
                      <div className="mt-1 space-y-0.5 text-xs text-emerald-800">
                        <div>
                          ชาย: {selectedEntryExit.entryMale.toLocaleString()}
                        </div>
                        <div>
                          หญิง: {selectedEntryExit.entryFemale.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg bg-amber-50 p-3 text-amber-950">
                      <div className="text-xs font-medium text-amber-700">
                        ออกเขต/วัน
                      </div>
                      <div className="text-base font-bold">
                        -{selectedEntryExit.exitTotal.toLocaleString()}
                      </div>
                      <div className="mt-1 space-y-0.5 text-xs text-amber-800">
                        <div>
                          ชาย: {selectedEntryExit.exitMale.toLocaleString()}
                        </div>
                        <div>
                          หญิง: {selectedEntryExit.exitFemale.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {subDistrictList.length > 0 && (
                <div className="border-t border-zinc-200 pt-2 text-[11px] text-zinc-500">
                  <span className="font-medium text-zinc-700">แขวง/ตำบล: </span>
                  {subDistrictList.join(', ')}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'travel' && selectedRoute && !selectedDistrict && (
          <div className="w-96 max-w-full shrink-0 rounded-xl bg-white/95 p-5 text-sm text-zinc-800 shadow-lg backdrop-blur">
            <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
              <div>
                <h2 className="text-base font-bold text-zinc-900">
                  {selectedRoute.fromName} → {selectedRoute.toName}
                </h2>
                <p className="text-xs text-zinc-500">
                  เส้นทางการเดินทาง (OSRM)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRoute(null)}
                aria-label="ปิดรายละเอียดเส้นทาง"
                className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="h-4 w-4"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18 6 6 18M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="rounded-lg bg-zinc-50 p-3">
                <div className="text-xs text-zinc-500">ความหนาแน่นผู้เดินทาง</div>
                <div className="text-xl font-bold text-rose-600">
                  {Number(selectedRoute.filteredCommuters).toLocaleString()} คน/วัน
                </div>
              </div>
              <div className="flex justify-between text-xs text-zinc-600">
                <span>ระยะทาง / เวลา</span>
                <span className="font-semibold text-zinc-900">
                  {selectedRoute.distanceKm > 0
                    ? `${selectedRoute.distanceKm} กม. (${selectedRoute.durationMin} นาที)`
                    : '-'}
                </span>
              </div>
              <div className="flex justify-between text-xs text-zinc-600">
                <span>ช่วงเวลาเร่งด่วน</span>
                <span className="font-semibold text-zinc-900">
                  {selectedRoute.peakHour}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}