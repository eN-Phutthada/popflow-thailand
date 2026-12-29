'use client';

import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { Map as MapLibreMap, RasterTileSource } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  ProvinceOption,
} from '../types/geo';
import { DEFAULT_PROVINCE_CODE } from '../config/map.config';
import type { Locale } from '../i18n';
import type { MobilitySliceState } from '../utils/dataSources';
import {
  buildDistrictsWmsUrl,
  buildHotspotsWmsUrl,
  buildLabelsTileUrl,
  GEOSERVER_PROVINCES_WFS_URL,
  resolveEffectiveMigrationParam,
  SCOPED_PROVINCE_CODES,
  writeSessionCache,
} from '../utils/geoserver';
import {
  HOTSPOT_LOADING_WATCHDOG_MS,
  resolveTimelapseFrameWaitCapMs,
  resolveWmsSyncSchedule,
} from '../utils/sliderDebounce';

interface UseWmsLayerSyncParams {
  mapRef: RefObject<MapLibreMap | null>;
  lastWmsUrlsRef: RefObject<{
    districts: string;
    hotspots: string;
    labels: string;
  }>;
  failedWmsSourcesRef: RefObject<Set<string>>;
  mobilitySliceRef: RefObject<MobilitySliceState>;
  provinceCacheRef: RefObject<
    Map<string, FeatureCollection<Geometry, GeoServerDistrictProps>>
  >;
  selectedProvinceCode: string;
  locale: Locale;
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  filter: DemographicFilter;
  mobilitySlice: MobilitySliceState;
  hotspotEnvScale: number;
  hotspotMinDensity: number;
  isHotspotZoomedOut: boolean;
  isTimelapsePlaying: boolean;
  timelapseSpeed: 1 | 2;
  loadingHotspots: boolean;
  setLoadingHotspots: Dispatch<SetStateAction<boolean>>;
  waitingHotspotHourLoad: boolean;
  setWaitingHotspotHourLoad: Dispatch<SetStateAction<boolean>>;
  provinces: ProvinceOption[];
  setProvinces: Dispatch<SetStateAction<ProvinceOption[]>>;
  geoserverError: string | null;
  setGeoserverError: Dispatch<SetStateAction<string | null>>;
  setRetryingGeoserver: Dispatch<SetStateAction<boolean>>;
  handleSelectProvince: (proCode: string) => Promise<void> | void;
}

export function useWmsLayerSync({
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
}: UseWmsLayerSyncParams) {
  const prevWmsContextRef = useRef({
    districts: `${DEFAULT_PROVINCE_CODE}:density:polygon`,
    hotspots: `${DEFAULT_PROVINCE_CODE}:density:polygon`,
  });
  const prevHotspotInputsRef = useRef({
    hour: mobilitySlice.hour,
    densityMonth: mobilitySlice.densityMonth,
    minDensity: hotspotMinDensity,
    filter,
    isZoomedOut: isHotspotZoomedOut,
  });

  useEffect(() => {
    const map = mapRef.current;
    const labelSource = map?.getSource('satelliteLabels') as
      | RasterTileSource
      | undefined;
    if (labelSource) {
      const nextLabelUrl = buildLabelsTileUrl(selectedProvinceCode, locale);
      if (nextLabelUrl && nextLabelUrl !== lastWmsUrlsRef.current.labels) {
        lastWmsUrlsRef.current.labels = nextLabelUrl;
        labelSource.setTiles([nextLabelUrl]);
      }
    }
  }, [mapRef, lastWmsUrlsRef, selectedProvinceCode, locale]);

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
      filter,
      mobilitySlice,
    );
    if (nextUrl === lastWmsUrlsRef.current.districts) return;

    const contextKey = `${selectedProvinceCode}:${activeTab}:${densityViewMode}`;
    const isContextSwitch = prevWmsContextRef.current.districts !== contextKey;
    prevWmsContextRef.current.districts = contextKey;

    if (isContextSwitch) {
      const rafId = requestAnimationFrame(() => {
        if (lastWmsUrlsRef.current.districts === nextUrl) return;
        const liveSource = mapRef.current?.getSource('districts-wms') as
          | RasterTileSource
          | undefined;
        if (!liveSource) return;
        lastWmsUrlsRef.current.districts = nextUrl;
        liveSource.setTiles([nextUrl]);
      });
      return () => cancelAnimationFrame(rafId);
    }

    const timer = setTimeout(() => {
      if (lastWmsUrlsRef.current.districts === nextUrl) return;
      lastWmsUrlsRef.current.districts = nextUrl;
      source.setTiles([nextUrl]);
    }, 250);
    return () => clearTimeout(timer);
  }, [
    mapRef,
    lastWmsUrlsRef,
    selectedProvinceCode,
    activeTab,
    densityViewMode,
    mobilitySlice,
    filter,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('hotspots-wms-layer')) return;

    const showCircles =
      activeTab === 'density' && densityViewMode === 'circles';
    const nextVisibility = showCircles ? 'visible' : 'none';
    const currentVisibility =
      map.getLayoutProperty('hotspots-wms-layer', 'visibility') ?? 'visible';
    if (currentVisibility !== nextVisibility) {
      map.setLayoutProperty(
        'hotspots-wms-layer',
        'visibility',
        nextVisibility,
      );
    }

    if (!showCircles) return;

    const prevInputs = prevHotspotInputsRef.current;
    const isZoomThresholdChange = prevInputs.isZoomedOut !== isHotspotZoomedOut;
    const sliderOrHourCommitted =
      prevInputs.filter === filter &&
      !isZoomThresholdChange &&
      (prevInputs.hour !== mobilitySlice.hour ||
        prevInputs.densityMonth !== mobilitySlice.densityMonth ||
        prevInputs.minDensity !== hotspotMinDensity);
    const isHourTickWhilePlaying =
      isTimelapsePlaying && prevInputs.hour !== mobilitySlice.hour;
    prevHotspotInputsRef.current = {
      hour: mobilitySlice.hour,
      densityMonth: mobilitySlice.densityMonth,
      minDensity: hotspotMinDensity,
      filter,
      isZoomedOut: isHotspotZoomedOut,
    };

    const nextUrl = buildHotspotsWmsUrl(
      selectedProvinceCode,
      hotspotEnvScale,
      hotspotMinDensity,
      mobilitySlice,
      isHotspotZoomedOut,
      filter,
    );
    if (nextUrl === lastWmsUrlsRef.current.hotspots) return;

    const source = map.getSource('hotspots-wms') as
      | RasterTileSource
      | undefined;
    if (!source) return;

    const contextKey = `${selectedProvinceCode}:${activeTab}:${densityViewMode}`;
    const isContextSwitch = prevWmsContextRef.current.hotspots !== contextKey;
    prevWmsContextRef.current.hotspots = contextKey;

    const schedule = resolveWmsSyncSchedule({
      isContextSwitch,
      isTimelapsePlaying,
      isImmediateCommit: sliderOrHourCommitted || isHourTickWhilePlaying,
      isZoomThresholdChange,
      defaultDebounceMs: 250,
    });

    if (schedule === 'raf') {
      const rafId = requestAnimationFrame(() => {
        if (lastWmsUrlsRef.current.hotspots === nextUrl) return;
        const liveSource = mapRef.current?.getSource('hotspots-wms') as
          | RasterTileSource
          | undefined;
        if (!liveSource) return;
        lastWmsUrlsRef.current.hotspots = nextUrl;
        liveSource.setTiles([nextUrl]);
      });
      return () => cancelAnimationFrame(rafId);
    }

    if (schedule === 'immediate') {
      if (isHourTickWhilePlaying) {
        setWaitingHotspotHourLoad(true);
      }
      lastWmsUrlsRef.current.hotspots = nextUrl;
      source.setTiles([nextUrl]);
      return;
    }

    const timer = setTimeout(() => {
      if (lastWmsUrlsRef.current.hotspots === nextUrl) return;
      lastWmsUrlsRef.current.hotspots = nextUrl;
      source.setTiles([nextUrl]);
    }, schedule);
    return () => clearTimeout(timer);
  }, [
    mapRef,
    lastWmsUrlsRef,
    activeTab,
    densityViewMode,
    selectedProvinceCode,
    filter,
    hotspotEnvScale,
    hotspotMinDensity,
    mobilitySlice,
    isHotspotZoomedOut,
    isTimelapsePlaying,
    setWaitingHotspotHourLoad,
  ]);

  // Bounded safety watchdog: never allow `loadingHotspots` to stay stuck `true`
  // if MapLibre aborts tiles or misses an event during overlapping flyTo/fitBounds.
  useEffect(() => {
    if (!loadingHotspots) return;
    if (activeTab !== 'density' || densityViewMode !== 'circles') {
      const frame = requestAnimationFrame(() => setLoadingHotspots(false));
      return () => cancelAnimationFrame(frame);
    }
    const watchdog = setTimeout(() => {
      setLoadingHotspots(false);
    }, HOTSPOT_LOADING_WATCHDOG_MS);
    return () => clearTimeout(watchdog);
  }, [
    loadingHotspots,
    activeTab,
    densityViewMode,
    selectedProvinceCode,
    mobilitySlice.hour,
    mobilitySlice.densityMonth,
    hotspotMinDensity,
    isHotspotZoomedOut,
    setLoadingHotspots,
  ]);

  // Camera-aware per-frame wait cap for Time-Lapse hour ticks: short cap while
  // the camera is moving so pan/zoom never stalls playback, wider bounded cap
  // while stationary so cold GeoServer MISS frames settle before advancing.
  useEffect(() => {
    if (!waitingHotspotHourLoad) return;
    if (
      !isTimelapsePlaying ||
      activeTab !== 'density' ||
      densityViewMode !== 'circles'
    ) {
      const frame = requestAnimationFrame(() =>
        setWaitingHotspotHourLoad(false),
      );
      return () => cancelAnimationFrame(frame);
    }
    const isCameraMoving = mapRef.current?.isMoving() ?? false;
    const capTimer = setTimeout(() => {
      setWaitingHotspotHourLoad(false);
    }, resolveTimelapseFrameWaitCapMs(timelapseSpeed, isCameraMoving));
    return () => clearTimeout(capTimer);
  }, [
    mapRef,
    waitingHotspotHourLoad,
    isTimelapsePlaying,
    timelapseSpeed,
    activeTab,
    densityViewMode,
    mobilitySlice.hour,
    selectedProvinceCode,
    setWaitingHotspotHourLoad,
  ]);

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
          .filter((p) =>
            (SCOPED_PROVINCE_CODES as readonly string[]).includes(p.pro_code),
          )
          .sort((a, b) => a.pro_th.localeCompare(b.pro_th, 'th'));
        writeSessionCache('provinces', list);
        setProvinces(list);
      }

      const slice = mobilitySliceRef.current;
      const migrationParam = resolveEffectiveMigrationParam(activeTab, slice);
      const cacheKey = `${selectedProvinceCode}:${slice.migrationMonth}:${migrationParam}`;
      if (!provinceCacheRef.current.has(cacheKey)) {
        await handleSelectProvince(selectedProvinceCode);
      }

      const map = mapRef.current;
      if (map) {
        const stamp = Date.now();
        if (failedWmsSourcesRef.current.has('districts-wms')) {
          const distSrc = map.getSource('districts-wms') as
            | RasterTileSource
            | undefined;
          if (distSrc) {
            const distUrl = buildDistrictsWmsUrl(
              selectedProvinceCode,
              activeTab,
              densityViewMode,
              filter,
              slice,
            );
            distSrc.setTiles([`${distUrl}&_r=${stamp}`]);
          }
        }
        if (
          failedWmsSourcesRef.current.has('hotspots-wms') &&
          activeTab === 'density' &&
          densityViewMode === 'circles'
        ) {
          const hsSrc = map.getSource('hotspots-wms') as
            | RasterTileSource
            | undefined;
          if (hsSrc) {
            hsSrc.setTiles([
              `${buildHotspotsWmsUrl(
                selectedProvinceCode,
                hotspotEnvScale,
                hotspotMinDensity,
                slice,
                isHotspotZoomedOut,
                filter,
              )}&_r=${stamp}`,
            ]);
          }
        }
        if (failedWmsSourcesRef.current.has('satelliteLabels')) {
          const labelSrc = map.getSource('satelliteLabels') as
            | RasterTileSource
            | undefined;
          if (labelSrc) {
            const labelUrl = buildLabelsTileUrl(selectedProvinceCode, locale);
            if (labelUrl) {
              lastWmsUrlsRef.current.labels = labelUrl;
              labelSrc.setTiles([`${labelUrl}&_r=${stamp}`]);
            }
          }
        }
      }

      failedWmsSourcesRef.current.clear();
      setGeoserverError(null);
    } catch {
      // Keep error banner active until GeoServer recovers
    } finally {
      setRetryingGeoserver(false);
    }
  }, [
    mapRef,
    lastWmsUrlsRef,
    failedWmsSourcesRef,
    mobilitySliceRef,
    provinceCacheRef,
    provinces.length,
    setProvinces,
    selectedProvinceCode,
    locale,
    handleSelectProvince,
    activeTab,
    densityViewMode,
    filter,
    hotspotEnvScale,
    hotspotMinDensity,
    isHotspotZoomedOut,
    setGeoserverError,
    setRetryingGeoserver,
  ]);

  useEffect(() => {
    if (!geoserverError) return;
    const timer = setInterval(() => {
      void retryGeoserverConnection();
    }, 10000);
    return () => clearInterval(timer);
  }, [geoserverError, retryGeoserverConnection]);

  return { retryGeoserverConnection };
}
