'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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


const GEOSERVER_BASE_URL =
  process.env.NEXT_PUBLIC_GEOSERVER_URL ?? 'http://localhost:8080/geoserver';

const GEOSERVER_PROVINCES_WFS_URL = `${GEOSERVER_BASE_URL}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:thailand_provinces&outputFormat=application/json&propertyName=pro_code,pro_th,pro_en`;

const GEOSERVER_BASEMAP_WMS_URL = `${GEOSERVER_BASE_URL}/geonext/wms?service=WMS&version=1.1.1&request=GetMap&layers=geonext:basemap&bbox={bbox-epsg-3857}&width=256&height=256&srs=EPSG:3857&format=image/png&transparent=true`;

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
const FIXED_ENTRY_EXIT_STOPS = [0, 50000, 100000, 150000, 200000, 250000, 300000];
const FIXED_TRAVEL_STOPS = [0, 40000, 80000, 120000];

export default function MapView() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const selectedAmpCodeRef = useRef<string | null>(null);
  const filterRef = useRef<DemographicFilter>(DEFAULT_DEMOGRAPHIC_FILTER);
  const activeTabRef = useRef<MenuTab>('density');
  const provinceCacheRef = useRef<
    Map<string, FeatureCollection<Geometry, GeoServerDistrictProps>>
  >(new Map());

  const [activeTab, setActiveTab] = useState<MenuTab>('density');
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
    return FIXED_POPULATION_STOPS;
  }, [activeTab]);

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
            tiles: [
              'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg',
            ],
            tileSize: 256,
            attribution: 'Tiles &copy; EOX',
          },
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

        map.on('mousemove', 'districts-fill', (e) => {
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

    if (activeTab === 'travel') {
      map.setPaintProperty('districts-fill', 'fill-opacity', 0.16);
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
          0.22,
          t2,
          0.34,
          t3,
          0.46,
          t4,
          0.56,
          t5,
          0.66,
          t6,
          0.74,
          t7,
          0.84,
        ],
      ]);
    }
  }, [districtMetrics, activeTab, legendStops]);

  // Sync refs for MapLibre event handlers & highlight selected district
  useEffect(() => {
    selectedAmpCodeRef.current = selectedDistrict?.amp_code ?? null;
    filterRef.current = filter;
    activeTabRef.current = activeTab;
  }, [selectedDistrict, filter, activeTab]);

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
              <span key={`${activeTab}-${idx}`}>
                {stop.toLocaleString()}
                {idx === legendStops.length - 1 ? '+' : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Basemap Switcher */}
      <div className="absolute right-3 bottom-3 z-10 flex gap-1 rounded-lg bg-white/95 p-1 text-xs shadow-lg backdrop-blur">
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
                className="flex h-7 w-7 items-center justify-center rounded-md text-sm font-semibold text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
              >
                ✕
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
                              style={{ width: `${Math.min(100, Math.max(0, age.pct))}%` }}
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
                className="flex h-7 w-7 items-center justify-center rounded-md text-sm font-semibold text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
              >
                ✕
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
