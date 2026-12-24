'use client';

import {
  type MutableRefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import type { DemographicFilter, MenuTab } from '../types/geo';
import {
  MOBILITY_LAYER_AVAILABILITY,
  type MobilitySliceState,
} from '../utils/dataSources';
import { CACHE_LIMITS } from '../config/map.config';
import {
  buildHotspotByIdWfsUrl,
  buildHotspotsFeatureInfoUrl,
  buildTopHotspotsWfsUrl,
  type HotspotProps,
  parseHotspotFeatureInfo,
  setBoundedCache,
} from '../utils/geoserver';
import { computeFilteredCountFromBreakdown } from '../utils/population';

interface UseHotspotDataParams {
  mapRef: MutableRefObject<MapLibreMap | null>;
  filterRef: MutableRefObject<DemographicFilter>;
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  selectedProvinceCode: string;
  showRanking: boolean;
  hotspotMinDensity: number;
  hotspotEnvScale: number;
  mobilitySlice: MobilitySliceState;
  filter: DemographicFilter;
}

export function useHotspotData({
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
}: UseHotspotDataParams) {
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotProps | null>(
    null,
  );
  const [overlappingHotspots, setOverlappingHotspots] = useState<
    HotspotProps[]
  >([]);
  const [hotspotMissingInSlice, setHotspotMissingInSlice] =
    useState<boolean>(false);
  const [topHotspots, setTopHotspots] = useState<HotspotProps[]>([]);
  const [loadingHotspotsRanking, setLoadingHotspotsRanking] = useState(false);

  const hotspotLastSliceKeyRef = useRef<string>('');
  const topHotspotsCacheRef = useRef<Map<string, HotspotProps[]>>(new Map());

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

  const activeOverlappingHotspots = useMemo(
    () =>
      overlappingHotspots.map((item) => {
        const rawDensity = Number(item.raw_density ?? item.density ?? 0);
        return {
          ...item,
          raw_density: rawDensity,
          density: computeFilteredCountFromBreakdown(rawDensity, item, filter),
        };
      }),
    [overlappingHotspots, filter],
  );

  const markHotspotSliceSynced = useCallback(
    (month: string, hour: number) => {
      hotspotLastSliceKeyRef.current = `${month}:${hour}`;
      setHotspotMissingInSlice(false);
    },
    [],
  );

  const clearHotspotSelection = useCallback(() => {
    setSelectedHotspot(null);
    setOverlappingHotspots([]);
    setHotspotMissingInSlice(false);
  }, []);

  useEffect(() => {
    if (
      activeTab !== 'density' ||
      densityViewMode !== 'circles' ||
      !selectedHotspot
    ) {
      return;
    }
    const sliceKey = `${mobilitySlice.densityMonth}:${mobilitySlice.hour}`;
    if (hotspotLastSliceKeyRef.current === sliceKey) {
      return;
    }
    const map = mapRef.current;
    if (!map) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const url = selectedHotspot.hotspot_id
          ? buildHotspotByIdWfsUrl(
              selectedProvinceCode,
              selectedHotspot.hotspot_id,
              mobilitySlice,
            )
          : buildHotspotsFeatureInfoUrl(
              map,
              map.project([selectedHotspot.lng, selectedHotspot.lat]),
              selectedProvinceCode,
              hotspotEnvScale,
              0,
              mobilitySlice,
              false,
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
          selectedHotspot.hotspot_id,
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
    mapRef,
    filterRef,
    activeTab,
    densityViewMode,
    selectedHotspot,
    selectedProvinceCode,
    hotspotEnvScale,
    mobilitySlice,
  ]);

  useEffect(() => {
    const hasGridLayer = Boolean(
      MOBILITY_LAYER_AVAILABILITY[selectedProvinceCode]?.densityGrid,
    );
    if (
      activeTab !== 'density' ||
      densityViewMode !== 'circles' ||
      !hasGridLayer ||
      !showRanking
    ) {
      return;
    }
    const url = buildTopHotspotsWfsUrl(
      selectedProvinceCode,
      hotspotMinDensity,
      mobilitySlice,
      filter,
    );
    const cached = topHotspotsCacheRef.current.get(url);
    if (cached) {
      const frame = requestAnimationFrame(() => {
        setTopHotspots(cached);
        setLoadingHotspotsRanking(false);
      });
      return () => cancelAnimationFrame(frame);
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingHotspotsRanking(true);
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return;
        const fc = (await res.json()) as FeatureCollection<
          Geometry,
          HotspotProps
        >;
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
        setBoundedCache(
          topHotspotsCacheRef.current,
          url,
          items,
          CACHE_LIMITS.hotspots,
        );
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
  ]);

  return {
    selectedHotspot,
    setSelectedHotspot,
    activeSelectedHotspot,
    overlappingHotspots: activeOverlappingHotspots,
    setOverlappingHotspots,
    hotspotMissingInSlice,
    topHotspots,
    loadingHotspotsRanking,
    markHotspotSliceSynced,
    clearHotspotSelection,
  };
}
