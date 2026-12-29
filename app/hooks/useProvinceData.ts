'use client';

import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Map as MapLibreMap, Popup } from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import {
  CACHE_LIMITS,
  DEFAULT_PROVINCE_CODE,
  MAP_DEFAULTS,
} from '../config/map.config';
import {
  formatProvinceByCode,
  formatProvinceName,
  useLocale,
} from '../i18n';
import type {
  GeoServerDistrictProps,
  MenuTab,
  MobilitySliceState,
  ProvinceOption,
} from '../types/geo';
import {
  computeCollectionBbox,
  easeOutCubic,
  fetchDistrictsCollection,
  getResponsiveMapPadding,
  normalizeDistrictsCollection,
  readSessionCache,
  resolveEffectiveMigrationParam,
  setBoundedCache,
  writeSessionCache,
} from '../utils/geoserver';
import { getMotionDuration } from '../utils/mapLayers';
import { DATA_PROVINCE_BOUNDS } from '../utils/searchParser';

const THAILAND_MAX_BOUNDS = MAP_DEFAULTS.thailandMaxBounds;
const PROVINCE_PAN_MARGIN_DEG = MAP_DEFAULTS.provincePanMarginDeg;

export function buildSoftProvinceBounds(
  bbox: [[number, number], [number, number]],
): [[number, number], [number, number]] {
  return [
    [
      Math.max(THAILAND_MAX_BOUNDS[0][0], bbox[0][0] - PROVINCE_PAN_MARGIN_DEG),
      Math.max(THAILAND_MAX_BOUNDS[0][1], bbox[0][1] - PROVINCE_PAN_MARGIN_DEG),
    ],
    [
      Math.min(THAILAND_MAX_BOUNDS[1][0], bbox[1][0] + PROVINCE_PAN_MARGIN_DEG),
      Math.min(THAILAND_MAX_BOUNDS[1][1], bbox[1][1] + PROVINCE_PAN_MARGIN_DEG),
    ],
  ];
}

export function getSoftBoundsForProCode(
  proCode: string,
): [[number, number], [number, number]] {
  const b = DATA_PROVINCE_BOUNDS.find((item) => item.proCode === proCode);
  if (!b) return THAILAND_MAX_BOUNDS;
  return buildSoftProvinceBounds([
    [b.minLng, b.minLat],
    [b.maxLng, b.maxLat],
  ]);
}

interface UseProvinceDataParams {
  mapRef: MutableRefObject<MapLibreMap | null>;
  softwareWebGLRef: MutableRefObject<boolean>;
  popupRef: MutableRefObject<Popup | null>;
  selectedProvinceCodeRef: MutableRefObject<string>;
  mobilitySliceRef: MutableRefObject<MobilitySliceState>;
  activeTabRef: MutableRefObject<MenuTab>;
  activeTab: MenuTab;
  mobilitySlice: MobilitySliceState;
  setGeoserverError: Dispatch<SetStateAction<string | null>>;
  setSelectedDistrict: Dispatch<SetStateAction<GeoServerDistrictProps | null>>;
  setComparePrimary: Dispatch<SetStateAction<GeoServerDistrictProps | null>>;
  setCompareSecondary: Dispatch<SetStateAction<GeoServerDistrictProps | null>>;
  setMobileFilterOpen: Dispatch<SetStateAction<boolean>>;
  onClearExternalSelections: () => void;
}

export function useProvinceData({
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
  onClearExternalSelections,
}: UseProvinceDataParams) {
  const { locale } = useLocale();
  const [provinces, setProvinces] = useState<ProvinceOption[]>([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<string>(
    DEFAULT_PROVINCE_CODE,
  );
  const [loadingProvince, setLoadingProvince] = useState<boolean>(false);
  const [rawGeoJson, setRawGeoJson] = useState<FeatureCollection<
    Geometry,
    GeoServerDistrictProps
  > | null>(null);

  const provinceCacheRef = useRef<
    Map<string, FeatureCollection<Geometry, GeoServerDistrictProps>>
  >(new Map());
  const currentRawGeoJsonRef = useRef<FeatureCollection<
    Geometry,
    GeoServerDistrictProps
  > | null>(null);
  const districtsAbortRef = useRef<AbortController | null>(null);
  const pendingFitProvinceRef = useRef<string | null>(null);

  useEffect(() => {
    currentRawGeoJsonRef.current = rawGeoJson;
  }, [rawGeoJson]);

  const districts = useMemo(
    () => rawGeoJson?.features.map((f) => f.properties) ?? [],
    [rawGeoJson],
  );

  const selectedProvinceLabel = useMemo(() => {
    if (selectedProvinceCode === 'ALL') {
      return locale === 'en'
        ? 'All 3 Provinces (Chiang Mai, Lamphun, Roi Et)'
        : 'ทั้ง 3 จังหวัด (เชียงใหม่, ลำพูน, ร้อยเอ็ด)';
    }
    const found = provinces.find((p) => p.pro_code === selectedProvinceCode);
    if (found) return formatProvinceName(found, locale);
    return formatProvinceByCode(selectedProvinceCode || DEFAULT_PROVINCE_CODE, locale);
  }, [provinces, selectedProvinceCode, locale]);

  const loadDistrictsForSlice = useCallback(
    async (
      proCode: string,
      slice: MobilitySliceState,
      tab: MenuTab,
      fitToBounds: boolean,
    ) => {
      const map = mapRef.current;
      if (!map || !map.getSource('districts-wms')) return;

      const fitCollectionToViewport = (
        collection: FeatureCollection<Geometry, GeoServerDistrictProps>,
      ) => {
        const bbox = computeCollectionBbox(collection);
        if (!bbox) return;
        const targetBounds =
          proCode === 'ALL'
            ? THAILAND_MAX_BOUNDS
            : buildSoftProvinceBounds(bbox);
        map.setMaxBounds(THAILAND_MAX_BOUNDS);
        map.once('moveend', () => {
          if (selectedProvinceCodeRef.current === proCode) {
            map.setMaxBounds(targetBounds);
          }
        });
        map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
        map.fitBounds(bbox, {
          padding: getResponsiveMapPadding(),
          maxZoom: 12.2,
          duration: getMotionDuration(900, softwareWebGLRef.current),
          easing: easeOutCubic,
        });
      };

      const migrationParam = resolveEffectiveMigrationParam(tab, slice);
      const cacheKey = `${proCode}:${slice.migrationMonth}:${migrationParam}`;
      const cached = provinceCacheRef.current.get(cacheKey);
      if (cached) {
        districtsAbortRef.current?.abort();
        districtsAbortRef.current = null;
        setLoadingProvince(false);
        if (currentRawGeoJsonRef.current !== cached) {
          currentRawGeoJsonRef.current = cached;
          setRawGeoJson(cached);
        }
        if (fitToBounds) {
          fitCollectionToViewport(cached);
        }
        return;
      }

      districtsAbortRef.current?.abort();
      const controller = new AbortController();
      districtsAbortRef.current = controller;

      const sessionCached = readSessionCache<
        FeatureCollection<Geometry, GeoServerDistrictProps>
      >(`districts:${cacheKey}`);
      if (sessionCached) {
        const normalized = normalizeDistrictsCollection(sessionCached);
        setBoundedCache(
          provinceCacheRef.current,
          cacheKey,
          normalized,
          CACHE_LIMITS.provinces,
        );
        setRawGeoJson(normalized);
        if (fitToBounds) {
          fitCollectionToViewport(normalized);
        }
      } else {
        setLoadingProvince(true);
      }

      try {
        const withCenters = await fetchDistrictsCollection(
          proCode,
          slice,
          migrationParam,
          controller.signal,
        );
        if (controller.signal.aborted) return;

        setBoundedCache(
          provinceCacheRef.current,
          cacheKey,
          withCenters,
          CACHE_LIMITS.provinces,
        );
        writeSessionCache(`districts:${cacheKey}`, withCenters);
        setRawGeoJson(withCenters);
        setGeoserverError(null);

        if (fitToBounds && !sessionCached) {
          fitCollectionToViewport(withCenters);
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err as { name?: string })?.name === 'AbortError'
        ) {
          return;
        }
        if (!sessionCached) {
          if (process.env.NODE_ENV !== 'production') {
            console.error('Error loading province subdistricts:', err);
          }
          setGeoserverError('geoserver_unreachable');
        }
      } finally {
        if (districtsAbortRef.current === controller) {
          districtsAbortRef.current = null;
          setLoadingProvince(false);
        }
      }
    },
    [mapRef, selectedProvinceCodeRef, softwareWebGLRef, setGeoserverError],
  );

  const handleSelectProvince = useCallback(
    async (proCode: string) => {
      const isSameProvince = proCode === selectedProvinceCodeRef.current;
      setSelectedProvinceCode(proCode);
      setSelectedDistrict(null);
      onClearExternalSelections();
      setComparePrimary(null);
      setCompareSecondary(null);
      setMobileFilterOpen(false);
      popupRef.current?.remove();

      if (isSameProvince || activeTabRef.current === 'travel') {
        await loadDistrictsForSlice(
          proCode,
          mobilitySliceRef.current,
          activeTabRef.current,
          true,
        );
        return;
      }

      pendingFitProvinceRef.current = proCode;
    },
    [
      activeTabRef,
      loadDistrictsForSlice,
      mobilitySliceRef,
      onClearExternalSelections,
      popupRef,
      selectedProvinceCodeRef,
      setComparePrimary,
      setCompareSecondary,
      setMobileFilterOpen,
      setSelectedDistrict,
    ],
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource('districts-wms')) return;
    if (activeTab === 'travel') return;
    const shouldFit = pendingFitProvinceRef.current === selectedProvinceCode;
    if (shouldFit) {
      pendingFitProvinceRef.current = null;
    }
    void loadDistrictsForSlice(
      selectedProvinceCode,
      mobilitySlice,
      activeTab,
      shouldFit,
    );
  }, [
    mapRef,
    selectedProvinceCode,
    activeTab,
    mobilitySlice,
    loadDistrictsForSlice,
  ]);

  useEffect(() => {
    return () => {
      districtsAbortRef.current?.abort();
      districtsAbortRef.current = null;
    };
  }, []);

  return {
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
    loadDistrictsForSlice,
    handleSelectProvince,
  };
}
