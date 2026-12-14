'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AttributionControl,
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
  getFilterRatio,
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
  raw_density?: number;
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

function densityToRadiusMeters(density: number): number {
  const stops: [number, number][] = [
    [1000, 120],
    [5000, 300],
    [12000, 800],
    [22000, 1800],
    [35000, 3200],
    [65000, 5200],
  ];

  if (density <= stops[0][0]) return stops[0][1];
  const last = stops[stops.length - 1];
  if (density >= last[0]) return last[1];

  for (let i = 0; i < stops.length - 1; i++) {
    const [d1, r1] = stops[i];
    const [d2, r2] = stops[i + 1];
    if (density >= d1 && density <= d2) {
      const t = (density - d1) / (d2 - d1);
      return r1 + t * (r2 - r1);
    }
  }
  return stops[0][1];
}

function createGeoCirclePolygon(
  lng: number,
  lat: number,
  radiusMeters: number,
  steps = radiusMeters < 500 ? 18 : 24,
): number[][][] {
  const coords: number[][] = [];
  const earthRadius = 6378137;
  const latRad = (lat * Math.PI) / 180;

  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    const dx = radiusMeters * Math.cos(angle);
    const dy = radiusMeters * Math.sin(angle);

    const dLng = (dx / (earthRadius * Math.cos(latRad))) * (180 / Math.PI);
    const dLat = (dy / earthRadius) * (180 / Math.PI);
    coords.push([lng + dLng, lat + dLat]);
  }

  return [coords];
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

function getResponsiveMapPadding(
  vertical = 72,
  horizontal = 48,
): { top: number; bottom: number; left: number; right: number } {
  const isDesktop =
    typeof window !== 'undefined' && window.innerWidth > 767;

  return {
    top: vertical,
    bottom: isDesktop ? 84 : 110,
    left: isDesktop ? 330 : horizontal,
    right: horizontal,
  };
}

const FIXED_POPULATION_STOPS = [0, 30000, 60000, 90000, 120000, 150000, 180000];
const FIXED_HOTSPOT_STOPS = [1000, 5000, 12000, 22000, 35000, 65000];
const FIXED_ENTRY_EXIT_STOPS = [0, 50000, 100000, 150000, 200000, 250000, 300000];
const FIXED_TRAVEL_STOPS = [0, 40000, 80000, 120000];

export default function MapView() {
  const [rawHotspots, setRawHotspots] = useState<FeatureCollection<
    Geometry,
    HotspotProps
  > | null>(null);
  const hotspotRequestIdRef = useRef<number>(0);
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
  const [routes, setRoutes] = useState<TravelRouteStats[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(false);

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

  const filteredHotspotGeoJson = useMemo<
    FeatureCollection<Geometry, HotspotProps>
  >(() => {
    if (
      activeTab !== 'density' ||
      densityViewMode !== 'circles' ||
      !rawHotspots
    ) {
      return { type: 'FeatureCollection', features: [] };
    }

    const features = rawHotspots.features
      .map((f) => {
        const geomCoords =
          f.geometry?.type === 'Point'
            ? (f.geometry.coordinates as [number, number])
            : null;
        const lng = Number(f.properties.lng ?? geomCoords?.[0] ?? 0);
        const lat = Number(f.properties.lat ?? geomCoords?.[1] ?? 0);
        const rawDensity = Number(f.properties.density ?? 0);

        const multiplier =
          (f.properties.amp_code
            ? districtRatioMap.mapByCode.get(f.properties.amp_code)
            : undefined) ??
          districtRatioMap.mapByName.get(
            `${f.properties.pro_th}:${f.properties.amp_th}`,
          ) ??
          districtRatioMap.mapByName.get(f.properties.amp_th) ??
          1;

        const filteredDensity = Math.round(rawDensity * multiplier);
        return { f, lng, lat, rawDensity, filteredDensity };
      })
      .filter((item) => item.filteredDensity > 0)
      .sort((a, b) => b.filteredDensity - a.filteredDensity)
      .map(({ f, lng, lat, rawDensity, filteredDensity }) => ({
        type: 'Feature' as const,
        properties: {
          ...f.properties,
          lng,
          lat,
          density: filteredDensity,
          raw_density: rawDensity,
        },
        geometry: {
          type: 'Polygon' as const,
          coordinates: createGeoCirclePolygon(
            lng,
            lat,
            densityToRadiusMeters(filteredDensity),
          ),
        },
      }));

    return {
      type: 'FeatureCollection',
      features,
    };
  }, [activeTab, densityViewMode, rawHotspots, districtRatioMap]);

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

  const filteredRoutes = useMemo(() => {
    const visibleRoutes =
      selectedProvinceCode === 'ALL'
        ? routes
        : routes.filter((r) => r.proCode === selectedProvinceCode);

    return visibleRoutes.map((r) => ({
      ...r,
      filteredCommuters: Math.round(r.commuters * routeFilterMultiplier),
    }));
  }, [routes, selectedProvinceCode, routeFilterMultiplier]);

  const selectedRoute = useMemo(
    () =>
      selectedRouteId
        ? (filteredRoutes.find((r) => r.id === selectedRouteId) ?? null)
        : null,
    [filteredRoutes, selectedRouteId],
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
    const requestId = ++hotspotRequestIdRef.current;

    const cached = hotspotCacheRef.current.get(proCode);
    if (cached) {
      setRawHotspots(cached);
      setLoadingProvince(false);
      return;
    }

    setRawHotspots(null);
    setLoadingProvince(true);

    try {
      const res = await fetch(buildHotspotsWfsUrl(proCode));
      if (!res.ok) {
        throw new Error(`GeoServer Hotspots WFS error (${res.status})`);
      }
      const raw = (await res.json()) as FeatureCollection<
        Geometry,
        HotspotProps
      >;

      if (requestId !== hotspotRequestIdRef.current) return;

      hotspotCacheRef.current.set(proCode, raw);
      setRawHotspots(raw);
    } catch (err) {
      if (requestId === hotspotRequestIdRef.current) {
        console.error('Error loading GeoServer population_hotspots:', err);
      }
    } finally {
      if (requestId === hotspotRequestIdRef.current) {
        setLoadingProvince(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    setWorkerUrl('/maplibre-gl-worker.mjs');

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      attributionControl: false,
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
      zoom: 10,
      minZoom: 4,
      maxZoom: 16.5,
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
        const [provRes, distRes] = await Promise.all([
          fetch(GEOSERVER_PROVINCES_WFS_URL),
          fetch(buildDistrictsWfsUrl('10')),
        ]);
        if (!distRes.ok)
          throw new Error(`GeoServer WFS error (${distRes.status})`);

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

        const withCenters: FeatureCollection<Geometry, GeoServerDistrictProps> =
        {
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

        // GeoServer WFS Lat/Lng Hotspot Circles (geographic Polygons attached to map)
        map.addSource('hotspots-data', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });

        const [, h2, h3, h4, h5, h6] = FIXED_HOTSPOT_STOPS;
        const densityExpr: ['to-number', ['get', 'density'], number] = [
          'to-number',
          ['get', 'density'],
          0,
        ];

        map.addLayer({
          id: 'hotspots-circles',
          type: 'fill',
          source: 'hotspots-data',
          layout: {
            visibility: 'none',
          },
          paint: {
            'fill-color': [
              'step',
              densityExpr,
              '#e0f2fe', // 1,000+
              h2,
              '#93c5fd', // 5,000+
              h3,
              '#60a5fa', // 12,000+
              h4,
              '#3b82f6', // 22,000+
              h5,
              '#6366f1', // 35,000+
              h6,
              '#6d28d9', // 65,000+
            ],
            'fill-opacity': 0.65,
          },
        });

        map.addLayer({
          id: 'hotspots-circles-outline',
          type: 'line',
          source: 'hotspots-data',
          layout: {
            visibility: 'none',
          },
          paint: {
            'line-color': '#ffffff',
            'line-opacity': 0.85,
            'line-width': 1.2,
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
        let lastHoveredHotspotKey: string | null = null;
        let lastHoveredRouteId: string | null = null;

        // Instant hover tooltip for Hotspot circles (updates HTML only when switching points)
        map.on('mousemove', 'hotspots-circles', (e) => {
          map.getCanvas().style.cursor = 'pointer';
          lastHoveredAmpCode = null;
          const feature = e.features?.[0];
          const pt = feature?.properties as HotspotProps | undefined;
          if (!pt) return;

          const lng = Number(pt.lng ?? e.lngLat.lng);
          const lat = Number(pt.lat ?? e.lngLat.lat);
          const key = `${pt.amp_code ?? pt.amp_th}-${lat}-${lng}`;

          if (key === lastHoveredHotspotKey) {
            popup.setLngLat([lng, lat]);
            return;
          }

          lastHoveredHotspotKey = key;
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
          lastHoveredHotspotKey = null;
          popup.remove();
        });

        map.on('click', 'hotspots-circles', (e) => {
          const feature = e.features?.[0];
          const pt = feature?.properties as HotspotProps | undefined;
          if (!pt) return;

          const lng = Number(pt.lng ?? e.lngLat.lng);
          const lat = Number(pt.lat ?? e.lngLat.lat);
          const hotspotData: HotspotProps = {
            ...pt,
            lng,
            lat,
            density: Number(pt.density ?? 0),
          };

          setSelectedDistrict(null);
          setSelectedHotspot(hotspotData);
          setMobileFilterOpen(false);
          setSelectedDistrict(null);
          setSelectedHotspot(hotspotData);

          popup
            .setLngLat([lng, lat])
            .setHTML(
              `<div style="color:#111827;font-size:12px;">
                <strong>${hotspotData.amp_th}</strong> <span style="color:#6b7280;">${hotspotData.pro_th}</span><br/>
                ความหนาแน่น: <strong>${hotspotData.density.toLocaleString()}</strong> คน/จุด<br/>
                <span style="color:#6b7280;">พิกัด: ${lat.toFixed(5)}, ${lng.toFixed(5)}</span>
              </div>`,
            )
            .addTo(map);
        });

        map.on('mousemove', 'districts-fill', (e) => {
          if (activeTabRef.current === 'travel') return;
          if (lastHoveredHotspotKey) return;

          map.getCanvas().style.cursor = 'pointer';
          const props = e.features?.[0]?.properties as
            | GeoServerDistrictProps
            | undefined;
          if (!props) return;

          if (props.amp_code === selectedAmpCodeRef.current) {
            lastHoveredAmpCode = null;
            popup.remove();
            setMobileFilterOpen(false);
            setSelectedHotspot(null);
            setSelectedDistrict(props);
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
          const p = e.features?.[0]?.properties as
            | {
              id: string;
              fromName: string;
              toName: string;
              filteredCommuters: number;
              distanceKm: number;
              durationMin: number;
              peakHour: string;
            }
            | undefined;
          if (!p) return;

          if (p.id === lastHoveredRouteId) {
            popup.setLngLat(e.lngLat);
            return;
          }

          lastHoveredRouteId = p.id;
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
            const hitHotspots = map.queryRenderedFeatures(e.point, {
              layers: ['hotspots-circles'],
            });
            if (hitHotspots.length > 0) return;
          }

          const props = e.features?.[0]?.properties as
            | GeoServerDistrictProps
            | undefined;
          if (!props) return;
          lastHoveredAmpCode = null;
          popup.remove();
          setSelectedHotspot(null);
          setSelectedDistrict(props);
        });

        map.on('click', travelRouteLayers, (e) => {
          const p = e.features?.[0]?.properties as
            | {
              id: string;
              fromName: string;
              toName: string;
              filteredCommuters: number;
              distanceKm: number;
              durationMin: number;
              peakHour: string;
            }
            | undefined;
          if (!p) return;

          setSelectedDistrict(null);
          setSelectedRouteId(p.id);
          setMobileFilterOpen(false);
          setSelectedDistrict(null);
          setSelectedRouteId(p.id);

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
        if (typeof window !== 'undefined' && window.innerWidth > 767) {
          map.setPadding(getResponsiveMapPadding(72, 48));
        }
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
    setMobileFilterOpen(false);
    setSelectedHotspot(null);
    popupRef.current?.remove();
    if (tab === 'travel') {
      setSelectedDistrict(null);
      setLoadingRoutes(true);
      fetchOsrmRoutes(selectedProvinceCode)
        .then((data) => setRoutes(data))
        .finally(() => setLoadingRoutes(false));
    } else {
      setSelectedRouteId(null);
    }
  };

  useEffect(() => {
    if (activeTab !== 'travel') return;

    let cancelled = false;
    setLoadingRoutes(true);
    fetchOsrmRoutes(selectedProvinceCode)
      .then((data) => {
        if (!cancelled) setRoutes(data);
      })
      .finally(() => {
        if (!cancelled) setLoadingRoutes(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, selectedProvinceCode]);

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
  }, [districtMetrics, activeTab, densityViewMode, legendStops]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('hotspots-circles')) return;

    const showCircles =
      activeTab === 'density' && densityViewMode === 'circles';
    const visibility = showCircles ? 'visible' : 'none';

    map.setLayoutProperty('hotspots-circles', 'visibility', visibility);
    if (map.getLayer('hotspots-circles-outline')) {
      map.setLayoutProperty(
        'hotspots-circles-outline',
        'visibility',
        visibility,
      );
    }

    if (showCircles) {
      void loadHotspotsForProvince(selectedProvinceCode);
    }
  }, [
    activeTab,
    densityViewMode,
    selectedProvinceCode,
    loadHotspotsForProvince,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource('hotspots-data') as GeoJSONSource | undefined;
    if (!source) return;
    source.setData(filteredHotspotGeoJson);
  }, [filteredHotspotGeoJson]);

  useEffect(() => {
    selectedAmpCodeRef.current = selectedDistrict?.amp_code ?? null;
    filterRef.current = filter;
    activeTabRef.current = activeTab;
    densityViewModeRef.current = densityViewMode;
  }, [selectedDistrict, filter, activeTab, densityViewMode]);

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
        '#10b981',
        r2,
        '#f59e0b',
        r3,
        '#f97316',
        r4,
        '#e11d48',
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
    setSelectedHotspot(null);
    setSelectedRouteId(null);
    setMobileFilterOpen(false);
    popupRef.current?.remove();

    const map = mapRef.current;
    if (!map || !map.getSource('districts-data')) return;

    const cached = provinceCacheRef.current.get(proCode);
    if (cached) {
      (map.getSource('districts-data') as GeoJSONSource).setData(cached);
      setRawGeoJson(cached);
      const bbox = computeCollectionBbox(cached);
      if (bbox) {
        map.fitBounds(bbox, {
          padding: getResponsiveMapPadding(72, 48),
          maxZoom: 10.5,
          duration: 900,
        });
      }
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
      if (bbox) {
        map.fitBounds(bbox, {
          padding: getResponsiveMapPadding(72, 48),
          maxZoom: 10.5,
          duration: 900,
        });
      }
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
    if (activeTab === 'travel') return;
    setSelectedDistrict(district);
    setSelectedHotspot(null);
    setMobileFilterOpen(false);
    if (district.center_lng && district.center_lat) {
      mapRef.current?.flyTo({
        center: [district.center_lng, district.center_lat],
        padding: getResponsiveMapPadding(72, 48),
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
    <div className="relative h-dvh w-full overflow-hidden">
      <div ref={mapContainerRef} className="h-full w-full" />

      {/* Top / Left Stack: 3-Tab Menu + FilterPanel */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-20 flex flex-col gap-2 md:top-3 md:right-auto md:left-3 md:w-72 md:gap-2.5">
        <div className="pointer-events-auto">
          <SidebarPanel
            activeTab={activeTab}
            onTabChange={handleTabChange}
            loadingRoutes={loadingRoutes}
            mobileFilterOpen={mobileFilterOpen}
            onToggleMobileFilter={() => {
              setMobileFilterOpen((prev) => {
                const next = !prev;
                if (next) {
                  setSelectedDistrict(null);
                  setSelectedHotspot(null);
                  setSelectedRouteId(null);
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
            onCloseMobile={() => setMobileFilterOpen(false)}
          />
        </div>
      </div>

      {/* Floating Map Loading Pill */}
      {(loadingProvince || loadingRoutes) && (
        <div className="pointer-events-none absolute top-[6.75rem] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200/80 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-md md:top-3">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-blue-600" />
          <span>
            {loadingProvince
              ? selectedProvinceCode === 'ALL'
                ? 'กำลังโหลดข้อมูลทั่วประเทศ...'
                : 'กำลังโหลดข้อมูลจังหวัด...'
              : 'กำลังโหลดเส้นทาง OSRM...'}
          </span>
        </div>
      )}

      {/* Legend */}
      {legendStops && legendStops.length > 0 && (
        <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 z-10 rounded-xl bg-white/95 px-3 py-2 text-zinc-800 shadow-lg md:right-auto md:bottom-3 md:left-1/2 md:w-[90vw] md:max-w-md md:-translate-x-1/2 md:px-3.5 md:py-2.5">
          <div className="mb-1 text-[10px] font-semibold text-zinc-700 md:mb-1.5 md:text-[11px]">
            {activeTab === 'travel'
              ? 'ความหนาแน่นการเดินทาง (คน/วัน)'
              : activeTab === 'entry-exit'
                ? 'ปริมาณเข้า–ออกเขต (คน/วัน)'
                : densityViewMode === 'circles'
                  ? 'ความหนาแน่นระดับพิกัด (คน/จุด)'
                  : 'จำนวนประชากร (คน)'}
          </div>
          <div
            className="h-2 w-full rounded-full border border-zinc-200/80 md:h-2.5"
            style={{
              backgroundImage:
                activeTab === 'travel'
                  ? 'linear-gradient(90deg, rgba(16,185,129,0.9) 0%, rgba(245,158,11,0.92) 33%, rgba(249,115,22,0.94) 66%, rgba(225,29,72,0.95) 100%)'
                  : 'linear-gradient(90deg, rgba(248,250,252,0.9) 0%, rgba(224,242,254,0.95) 17%, rgba(147,197,253,0.95) 34%, rgba(96,165,250,0.95) 50%, rgba(59,130,246,0.95) 67%, rgba(99,102,241,0.95) 84%, rgba(109,40,217,0.95) 100%)',
            }}
          />
          <div className="mt-1 flex items-center justify-between text-[10px] font-medium text-zinc-700 tabular-nums md:text-[11px]">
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
      <div className="absolute right-2.5 bottom-24 z-10 flex flex-col items-end gap-1.5 md:right-3 md:bottom-20 lg:bottom-3">
        {activeTab === 'density' && (
          <div className="flex gap-1 rounded-lg bg-white/95 p-1 text-[11px] shadow-lg md:text-xs">
            <button
              type="button"
              onClick={() => {
                setDensityViewMode('polygon');
                setSelectedHotspot(null);
              }}
              className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1.5 ${densityViewMode === 'polygon'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
            >
              รายเขต
            </button>
            <button
              type="button"
              onClick={() => {
                setDensityViewMode('circles');
                setSelectedDistrict(null);
              }}
              className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1.5 ${densityViewMode === 'circles'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
            >
              วงกลม Lat/Lng
            </button>
          </div>
        )}

        <div className="flex gap-1 rounded-lg bg-white/95 p-1 text-[11px] shadow-lg md:text-xs">
          <button
            type="button"
            onClick={() => toggleBasemap('flat')}
            className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1.5 ${basemapMode === 'flat'
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
          >
            แผนที่เรียบ
          </button>
          <button
            type="button"
            onClick={() => toggleBasemap('satellite')}
            className={`rounded-md px-2 py-1 font-medium transition-colors md:px-2.5 md:py-1.5 ${basemapMode === 'satellite'
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
          >
            ดาวเทียม
          </button>
        </div>
      </div>

      {/* Selected District or Route Detail (Bottom Sheet on Mobile, Right Card on Desktop) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end md:absolute md:inset-auto md:top-3 md:right-14 md:z-10">
        {activeTab !== 'travel' && selectedDistrict && selectedEntryExit && (
          <div className="pointer-events-auto thin-scrollbar max-h-[62dvh] w-full shrink-0 overflow-y-auto rounded-t-2xl bg-white p-4 text-sm text-zinc-800 shadow-2xl md:max-h-[calc(100vh-3.5rem)] md:w-96 md:rounded-xl md:bg-white/95 md:p-5 md:shadow-lg">
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-zinc-300 md:hidden" />
            <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
              <div>
                <h2 className="text-base font-bold text-zinc-900 md:text-lg">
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

        {activeTab === 'travel' && selectedRoute && (
          <div className="pointer-events-auto w-full shrink-0 rounded-t-2xl bg-white/95 p-4 text-sm text-zinc-800 shadow-2xl md:w-96 md:rounded-xl md:p-5 md:shadow-lg">
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-zinc-300 md:hidden" />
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
                onClick={() => setSelectedRouteId(null)}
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

        {activeTab === 'density' &&
          densityViewMode === 'circles' &&
          activeSelectedHotspot &&
          !selectedDistrict && (
            <div className="pointer-events-auto w-full shrink-0 rounded-t-2xl bg-white/95 p-4 text-sm text-zinc-800 shadow-2xl md:w-96 md:rounded-xl md:p-5 md:shadow-lg">
              <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-zinc-300 md:hidden" />
              <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 md:text-lg">
                    {activeSelectedHotspot.amp_th}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {activeSelectedHotspot.pro_th} • จุดความหนาแน่นประชากร
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedHotspot(null);
                    popupRef.current?.remove();
                  }}
                  aria-label="ปิดรายละเอียดจุดพิกัด"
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

              <div className="mt-3 space-y-2.5 text-sm">
                <div className="rounded-lg bg-zinc-50 p-3">
                  <div className="text-xs text-zinc-500">
                    {isDemographicFiltered
                      ? 'ความหนาแน่นระดับพิกัด (ตามตัวกรอง)'
                      : 'ความหนาแน่นระดับพิกัด'}
                  </div>
                  <div className="text-xl font-bold text-indigo-600 tabular-nums">
                    {Number(activeSelectedHotspot.density).toLocaleString()} คน/จุด
                    {isDemographicFiltered &&
                      activeSelectedHotspot.raw_density !== undefined && (
                        <span className="ml-1.5 text-xs font-normal text-zinc-500">
                          (ยอดเต็ม{' '}
                          {Number(
                            activeSelectedHotspot.raw_density,
                          ).toLocaleString()}
                          )
                        </span>
                      )}
                  </div>
                </div>

                <div className="flex justify-between text-xs text-zinc-600">
                  <span>พิกัด (Lat, Lng)</span>
                  <span className="font-mono font-semibold text-zinc-900">
                    {Number(activeSelectedHotspot.lat).toFixed(5)},{' '}
                    {Number(activeSelectedHotspot.lng).toFixed(5)}
                  </span>
                </div>

                {districts.find(
                  (d) =>
                    d.amp_code === activeSelectedHotspot.amp_code ||
                    d.amp_th === activeSelectedHotspot.amp_th,
                ) && (
                    <button
                      type="button"
                      onClick={() => {
                        const matched = districts.find(
                          (d) =>
                            d.amp_code === activeSelectedHotspot.amp_code ||
                            d.amp_th === activeSelectedHotspot.amp_th,
                        );
                        if (matched) {
                          setSelectedHotspot(null);
                          setSelectedDistrict(matched);
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-100"
                    >
                      ดูข้อมูลประชากรทั้งเขต {activeSelectedHotspot.amp_th} →
                    </button>
                  )}
              </div>
            </div>
          )}
      </div>
    </div>
  );
}