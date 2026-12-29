'use client';

import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type MapLayerMouseEvent,
  Popup,
} from 'maplibre-gl';
import type { FeatureCollection, Geometry } from 'geojson';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MenuTab,
  TravelRouteStats,
} from '../types/geo';
import type { MapContextMenuState } from '../components/MapContextMenu';
import { MAP_DEFAULTS } from '../config/map.config';
import {
  DICTIONARIES,
  formatAmphoeName,
  formatProvinceFromRaw,
  formatSubdistrictName,
  type Locale,
  toTitleCase,
} from '../i18n';
import {
  formatMobilityProvinceTh,
  MOBILITY_PROVINCE_CODE_BY_EN,
  type MobilitySliceState,
} from '../utils/dataSources';
import {
  buildDistrictsFeatureInfoUrl,
  buildHotspotsFeatureInfoUrl,
  buildProvinceFeatureInfoUrl,
  buildTravelCorridorsFeatureInfoUrl,
  escapeHtml,
  formatHourRange,
  type HotspotProps,
  parseHotspotFeatureInfo,
  resolveEffectiveMigrationParam,
  SCOPED_PROVINCE_CODES,
} from '../utils/geoserver';
import {
  computeEntryExitByGender,
  computeFilteredCountFromBreakdown,
  computeFilteredPopulation,
} from '../utils/population';
import { setHoveredRouteFilter } from '../utils/mapLayers';

interface TravelFeatureProps {
  id?: string;
  province?: string;
  pro_code?: string;
  pro_th?: string;
  trip_date?: string;
  hour?: number;
  from_name?: string;
  to_name?: string;
  from_th?: string;
  to_th?: string;
  commuters?: number;
  distance_km?: number;
  duration_min?: number;
  gender_male?: number;
  gender_female?: number;
  age_lessthan_18?: number;
  age_18to25?: number;
  age_26to35?: number;
  age_36to45?: number;
  age_46to60?: number;
  age_morethan_60?: number;
  affordability_veryhigh?: number;
  affordability_high?: number;
  affordability_medium?: number;
  affordability_low?: number;
}

export interface RegisterMapInteractionsParams {
  map: MapLibreMap;
  popup: Popup;
  localeRef: MutableRefObject<Locale>;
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
  highlightDistrictByCodeRef: MutableRefObject<(tamCode: string) => Promise<void>>;
  clearHoverPopupRef?: MutableRefObject<() => void>;
  syncSelectedRouteOffset: (m: MapLibreMap) => void;
  markHotspotSliceSynced: (month: string, hour: number) => void;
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

function clearSource(map: MapLibreMap, sourceId: string): void {
  (map.getSource(sourceId) as GeoJSONSource | undefined)?.setData({
    type: 'FeatureCollection',
    features: [],
  });
}

function buildTravelRouteStats(
  routeId: string,
  props: TravelFeatureProps,
  filter: DemographicFilter,
  defaultHour: number,
  geometry?: Geometry | null,
): TravelRouteStats & { filteredCommuters: number } {
  const commuters = Number(props.commuters ?? 0);
  const filteredCommuters = computeFilteredCountFromBreakdown(
    commuters,
    props,
    filter,
  );
  const hourNum = Number(props.hour ?? defaultHour);
  const provEn = String(props.province ?? '');
  let coordinates: [number, number][] = [];
  if (geometry?.type === 'LineString') {
    coordinates = geometry.coordinates as [number, number][];
  } else if (geometry?.type === 'MultiLineString') {
    coordinates = (geometry.coordinates[0] ?? []) as [number, number][];
  }
  return {
    id: routeId,
    proCode:
      String(props.pro_code ?? '') ||
      MOBILITY_PROVINCE_CODE_BY_EN[provEn] ||
      '',
    city: String(props.pro_th ?? '') || formatMobilityProvinceTh(provEn),
    fromName: String(props.from_th || props.from_name || ''),
    toName: String(props.to_th || props.to_name || ''),
    commuters,
    filteredCommuters,
    peakHour: formatHourRange(hourNum),
    hour: hourNum,
    distanceKm: Number(props.distance_km ?? 0),
    durationMin: Number(props.duration_min ?? 0),
    coordinates,
  };
}

/**
 * Binds hover, zoom, click, and contextmenu handlers to a loaded MapLibre instance
 * and returns a cleanup callback that cancels pending RAF/timers/fetches on unmount.
 */
export function registerMapInteractions({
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
}: RegisterMapInteractionsParams): () => void {
  const hoverPopup = new Popup({
    closeButton: false,
    closeOnClick: false,
    offset: 14,
    maxWidth: '280px',
    className: 'pointer-events-none',
  });
  let hoverTimer: ReturnType<typeof setTimeout> | null = null;
  let hoverAbort: AbortController | null = null;
  let hoverRafId: number | null = null;
  let moveEndRafId: number | null = null;
  let wmsClickAbort: AbortController | null = null;
  let contextMenuAbort: AbortController | null = null;
  let latestHoverLngLat: { lng: number; lat: number } | null = null;
  let isDraggingMap = false;
  let lastHoverCursor = '';

  const setMapCursor = (next: string) => {
    const canvas = map.getCanvas();
    if (canvas.style.cursor !== next) {
      canvas.style.cursor = next;
    }
  };

  const clearHoverPopup = () => {
    if (hoverRafId !== null) {
      cancelAnimationFrame(hoverRafId);
      hoverRafId = null;
    }
    if (hoverTimer) {
      clearTimeout(hoverTimer);
      hoverTimer = null;
    }
    if (hoverAbort) {
      hoverAbort.abort();
      hoverAbort = null;
    }
    hoverPopup.remove();
  };

  if (clearHoverPopupRef) {
    clearHoverPopupRef.current = () => {
      clearHoverPopup();
      if (wmsClickAbort) {
        wmsClickAbort.abort();
        wmsClickAbort = null;
      }
      if (contextMenuAbort) {
        contextMenuAbort.abort();
        contextMenuAbort = null;
      }
    };
  }

  const trySwitchClickedProvince = async (
    point: { x: number; y: number },
    proCode: string,
    signal: AbortSignal,
  ): Promise<boolean> => {
    if (proCode === 'ALL') return false;
    try {
      const provUrl = buildProvinceFeatureInfoUrl(map, point);
      const provRes = await fetch(provUrl, { signal });
      if (!provRes.ok) return false;
      const provInfo = (await provRes.json()) as FeatureCollection<
        Geometry,
        { pro_code?: string }
      >;
      if (signal.aborted) return true;
      const clickedProCode = String(
        provInfo.features?.[0]?.properties?.pro_code ?? '',
      );
      if (
        clickedProCode &&
        clickedProCode !== proCode &&
        (SCOPED_PROVINCE_CODES as readonly string[]).includes(clickedProCode)
      ) {
        handleSelectProvinceRef.current(clickedProCode);
        return true;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return true;
      }
    }
    return false;
  };

  const handleTravelClick = async (
    e: MapLayerMouseEvent,
    proCode: string,
    signal: AbortSignal,
  ) => {
    try {
      const localHits = map.getLayer('travel-routes-hit')
        ? map.queryRenderedFeatures(e.point, {
            layers: ['travel-routes-hit'],
          })
        : [];

      let candidateFeatures: FeatureCollection<Geometry>['features'] =
        localHits;

      if (
        candidateFeatures.length === 0 &&
        travelRoutesByIdRef.current.size === 0
      ) {
        const url = buildTravelCorridorsFeatureInfoUrl(
          map,
          e.point,
          proCode,
          mobilitySliceRef.current,
        );
        const res = await fetch(url, { signal });
        if (res.ok) {
          const info = (await res.json()) as FeatureCollection<Geometry>;
          if (signal.aborted) return;
          candidateFeatures = info.features ?? [];
        }
      }

      const uniqueFeatures: Array<{
        feature: FeatureCollection<Geometry>['features'][number];
        props: TravelFeatureProps;
        routeId: string;
      }> = [];
      const seenIds = new Set<string>();
      for (const f of candidateFeatures) {
        const props = f.properties as TravelFeatureProps | undefined;
        if (!props) continue;
        const routeId = String(props.id ?? f.id ?? '');
        if (!routeId || seenIds.has(routeId)) continue;
        seenIds.add(routeId);
        uniqueFeatures.push({
          feature: travelRoutesByIdRef.current.get(routeId) ?? f,
          props,
          routeId,
        });
      }

      if (uniqueFeatures.length > 0) {
        const allRouteStats = uniqueFeatures
          .map((u) =>
            buildTravelRouteStats(
              u.routeId,
              u.props,
              filterRef.current,
              mobilitySliceRef.current.hour,
              u.feature.geometry,
            ),
          )
          .sort((a, b) => b.filteredCommuters - a.filteredCommuters);
        const featureById = new Map(
          uniqueFeatures.map((u) => [u.routeId, u.feature]),
        );

        const routeStats = allRouteStats[0];
        const feature = routeStats
          ? featureById.get(routeStats.id)
          : undefined;
        if (routeStats && feature) {
          (
            map.getSource('selected-route-highlight') as
              | GeoJSONSource
              | undefined
          )?.setData({
            type: 'FeatureCollection',
            features: [feature],
          });
          syncSelectedRouteOffset(map);

          setSelectedDistrict(null);
          setSelectedRouteId(routeStats.id);
          setSelectedRouteBase(routeStats);
          setOverlappingRouteIds(
            allRouteStats.length > 1 ? allRouteStats.map((r) => r.id) : [],
          );
          setMobileFilterOpen(false);
          popup.remove();
          return;
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      if (process.env.NODE_ENV !== 'production') {
        console.error('Travel WMS GetFeatureInfo error:', err);
      }
    }

    if (await trySwitchClickedProvince(e.point, proCode, signal)) return;

    clearSource(map, 'selected-route-highlight');
    setSelectedRouteId(null);
    setSelectedRouteBase(null);
    popup.remove();
  };

  const handleHotspotClick = async (
    e: MapLayerMouseEvent,
    proCode: string,
    signal: AbortSignal,
  ): Promise<boolean> => {
    try {
      const url = buildHotspotsFeatureInfoUrl(
        map,
        e.point,
        proCode,
        1,
        hotspotMinDensityRef.current,
        mobilitySliceRef.current,
        isHotspotZoomedOutRef.current,
      );
      const res = await fetch(url, { signal });
      if (!res.ok) return false;
      const info = (await res.json()) as FeatureCollection<
        Geometry,
        HotspotProps
      >;
      if (signal.aborted) return true;

      const parsed = parseHotspotFeatureInfo(
        info,
        e.lngLat,
        filterRef.current,
      );
      if (!parsed) return false;

      clearSource(map, 'selected-district-highlight');
      setSelectedDistrict(null);
      markHotspotSliceSynced(
        mobilitySliceRef.current.densityMonth,
        mobilitySliceRef.current.hour,
      );
      setOverlappingHotspots(parsed.overlappingHotspots);
      setSelectedHotspot(parsed.hotspotData);
      setMobileFilterOpen(false);
      popup.remove();
      return true;
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return true;
      if (process.env.NODE_ENV !== 'production') {
        console.error('Hotspot WMS GetFeatureInfo error:', err);
      }
      return false;
    }
  };

  const handleDistrictClick = async (
    e: MapLayerMouseEvent,
    currentTab: MenuTab,
    proCode: string,
    signal: AbortSignal,
  ) => {
    try {
      const distUrl = buildDistrictsFeatureInfoUrl(
        map,
        e.point,
        proCode,
        mobilitySliceRef.current,
        resolveEffectiveMigrationParam(currentTab, mobilitySliceRef.current),
      );
      const res = await fetch(distUrl, { signal });
      if (res.ok) {
        const info = (await res.json()) as FeatureCollection<
          Geometry,
          GeoServerDistrictProps
        >;
        if (signal.aborted) return;

        const feature = info.features?.[0];
        const tamCode = String(
          feature?.properties?.tam_code ?? feature?.id ?? '',
        );
        const props =
          districtsByCodeRef.current.get(tamCode) ?? feature?.properties;
        if (feature && props?.tam_th) {
          if (comparePrimaryRef.current) {
            if (props.tam_code !== comparePrimaryRef.current.tam_code) {
              setCompareSecondary(props);
            }
            popup.remove();
            return;
          }
          (
            map.getSource('selected-district-highlight') as
              | GeoJSONSource
              | undefined
          )?.setData({
            type: 'FeatureCollection',
            features: [feature],
          });
          void highlightDistrictByCodeRef.current(props.tam_code || tamCode);
          popup.remove();
          setSelectedHotspot(null);
          setSelectedDistrict(props);
          return;
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      if (process.env.NODE_ENV !== 'production') {
        console.error('District WMS GetFeatureInfo error:', err);
      }
    }

    if (await trySwitchClickedProvince(e.point, proCode, signal)) return;

    clearSource(map, 'selected-district-highlight');
    setSelectedDistrict(null);
    popup.remove();
  };

  const onDragStart = () => {
    isDraggingMap = true;
    clearHoverPopup();
    setMapCursor('grabbing');
  };

  const onDragEnd = () => {
    isDraggingMap = false;
    setMapCursor(lastHoverCursor || 'grab');
  };

  const onMouseMove = (e: MapLayerMouseEvent) => {
    if (isDraggingMap) return;

    if (activeTabRef.current === 'travel' && map.getLayer('travel-routes-hit')) {
      if (hoverRafId !== null) return;
      const hoverPoint = e.point;
      const hoverLngLat = e.lngLat;
      hoverRafId = requestAnimationFrame(() => {
        hoverRafId = null;
        if (isDraggingMap || activeTabRef.current !== 'travel') return;
        const hits = map.queryRenderedFeatures(hoverPoint, {
          layers: ['travel-routes-hit'],
        });
        const top = hits[0];
        const hitId = top
          ? String((top.properties as { id?: string })?.id ?? top.id ?? '')
          : null;
        if (hitId !== hoveredRouteIdRef.current) {
          hoveredRouteIdRef.current = hitId;
          setHoveredRouteFilter(map, hitId);
        }
        if (top && !popup.isOpen()) {
          const p = top.properties as TravelFeatureProps;
          const loc = localeRef.current;
          const dict = DICTIONARIES[loc];
          const fromLabel =
            loc === 'en'
              ? toTitleCase(p.from_name || '') || p.from_th || ''
              : p.from_th || p.from_name || '';
          const toLabel =
            loc === 'en'
              ? toTitleCase(p.to_name || '') || p.to_th || ''
              : p.to_th || p.to_name || '';
          const filteredCommuters = Math.round(
            Number(p.commuters ?? 0) * routeFilterMultiplierRef.current,
          );
          const uniqueHitCount = new Set(
            hits
              .map((h) =>
                String((h.properties as { id?: string })?.id ?? h.id ?? ''),
              )
              .filter(Boolean),
          ).size;
          hoverPopup
            .setLngLat(hoverLngLat)
            .setHTML(
              `<div style="color:#111827;font-size:12px;">
              <strong>${escapeHtml(fromLabel)} → ${escapeHtml(toLabel)}</strong><br/>
              ${escapeHtml(dict.map.routeVolumeLabel)} <strong>${filteredCommuters.toLocaleString()}</strong> ${escapeHtml(dict.common.tripsPerHourUnit)}
              ${uniqueHitCount > 1 ? `<div style="color:#2563eb;font-size:11px;margin-top:2px;">${escapeHtml(dict.map.overlappingRoutesHint(uniqueHitCount))}</div>` : ''}
            </div>`,
            )
            .addTo(map);
        } else {
          hoverPopup.remove();
        }
        lastHoverCursor = hitId ? 'pointer' : 'grab';
        setMapCursor(lastHoverCursor);
      });
      return;
    }

    const inThailand =
      e.lngLat.lng >= 97.34 &&
      e.lngLat.lng <= 105.64 &&
      e.lngLat.lat >= 5.61 &&
      e.lngLat.lat <= 20.47;
    lastHoverCursor = inThailand ? 'pointer' : 'grab';
    setMapCursor(lastHoverCursor);

    if (!inThailand || popup.isOpen()) {
      clearHoverPopup();
      return;
    }

    latestHoverLngLat = e.lngLat;
    if (hoverPopup.isOpen()) {
      hoverPopup.setLngLat(e.lngLat);
    }

    if (hoverTimer) clearTimeout(hoverTimer);
    const hoverPoint = e.point;
    hoverTimer = setTimeout(async () => {
      if (isDraggingMap || popup.isOpen()) return;
      if (hoverAbort) hoverAbort.abort();
      const abort = new AbortController();
      hoverAbort = abort;
      const proCode = selectedProvinceCodeRef.current;
      const currentTab = activeTabRef.current;

      try {
        if (
          currentTab === 'density' &&
          densityViewModeRef.current === 'circles'
        ) {
          const hUrl = buildHotspotsFeatureInfoUrl(
            map,
            hoverPoint,
            proCode,
            1,
            hotspotMinDensityRef.current,
            mobilitySliceRef.current,
            isHotspotZoomedOutRef.current,
          );
          const hRes = await fetch(hUrl, { signal: abort.signal });
          if (hRes.ok) {
            const hInfo = (await hRes.json()) as FeatureCollection<
              Geometry,
              HotspotProps
            >;
            if (abort.signal.aborted) return;
            const parsed = parseHotspotFeatureInfo(
              hInfo,
              latestHoverLngLat ?? e.lngLat,
              filterRef.current,
            );
            if (parsed) {
              const { hotspotData } = parsed;
              const loc = localeRef.current;
              const dict = DICTIONARIES[loc];
              const matchedDist = hotspotData.tam_code
                ? districtsByCodeRef.current.get(hotspotData.tam_code)
                : undefined;
              const hotspotArea =
                (loc === 'en' && matchedDist?.amp_en
                  ? toTitleCase(matchedDist.amp_en)
                  : hotspotData.amp_th) ??
                hotspotData.amp_th ??
                dict.map.hotspotFallbackName(
                  hotspotData.lat.toFixed(4),
                  hotspotData.lng.toFixed(4),
                );
              const hotspotProv =
                loc === 'en'
                  ? (matchedDist?.pro_en
                      ? toTitleCase(matchedDist.pro_en)
                      : '') ||
                    formatProvinceFromRaw(
                      hotspotData.province ?? hotspotData.pro_th,
                      'en',
                    )
                  : formatProvinceFromRaw(
                      hotspotData.pro_th ?? hotspotData.province ?? '',
                      'th',
                    );
              hoverPopup
                .setLngLat(latestHoverLngLat ?? e.lngLat)
                .setHTML(
                  `<div style="color:#111827;font-size:12px;line-height:1.4;">
                    <div><strong>${escapeHtml(hotspotArea)}</strong> <span style="color:#52525b;">· ${escapeHtml(hotspotProv)}</span></div>
                    <div>${escapeHtml(dict.map.hotspotDensityLabel)} <strong>${Number(hotspotData.raw_density ?? hotspotData.density) === 0
                    ? '&lt; 30'
                    : hotspotData.density.toLocaleString()
                  }</strong> ${escapeHtml(dict.common.peoplePerHourUnit)}</div>
                  </div>`,
                )
                .addTo(map);
              return;
            }
          }
          hoverPopup.remove();
          return;
        }

        const dUrl = buildDistrictsFeatureInfoUrl(
          map,
          hoverPoint,
          proCode,
          mobilitySliceRef.current,
          resolveEffectiveMigrationParam(currentTab, mobilitySliceRef.current),
        );
        const dRes = await fetch(dUrl, { signal: abort.signal });
        if (!dRes.ok || abort.signal.aborted) {
          hoverPopup.remove();
          return;
        }
        const dInfo = (await dRes.json()) as FeatureCollection<
          Geometry,
          GeoServerDistrictProps
        >;
        if (abort.signal.aborted) return;
        const f = dInfo.features?.[0];
        const tamCode = String(f?.properties?.tam_code ?? f?.id ?? '');
        const props = districtsByCodeRef.current.get(tamCode) ?? f?.properties;
        const resolvedTamCode = props?.tam_code || tamCode;
        if (
          !props?.tam_th ||
          (selectedTamCodeRef.current &&
            resolvedTamCode === selectedTamCodeRef.current)
        ) {
          hoverPopup.remove();
          return;
        }

        const loc = localeRef.current;
        const dict = DICTIONARIES[loc];
        let metricLine = '';
        if (!props.has_data) {
          metricLine = `<span style="color:#b45309;">${escapeHtml(dict.map.districtNoDataInMonth)}</span>`;
        } else if (currentTab === 'entry-exit') {
          const ee = computeEntryExitByGender(props, filterRef.current);
          const sign = ee.netFlow >= 0 ? '+' : '';
          metricLine = `${escapeHtml(dict.map.districtNetFlowLabel)} <strong>${sign}${ee.netFlow.toLocaleString()}</strong> ${escapeHtml(dict.common.peopleUnit)}`;
        } else {
          const pop = computeFilteredPopulation(props, filterRef.current);
          metricLine = `${escapeHtml(dict.map.districtCountLabel)} <strong>${pop.toLocaleString()}</strong> ${escapeHtml(dict.common.peopleUnit)}`;
        }

        hoverPopup
          .setLngLat(latestHoverLngLat ?? e.lngLat)
          .setHTML(
            `<div style="color:#111827;font-size:12px;line-height:1.4;">
              <div><strong>${escapeHtml(formatSubdistrictName(props, loc))}</strong> <span style="color:#52525b;">· ${escapeHtml(formatAmphoeName(props, loc))}</span></div>
              <div>${metricLine}</div>
            </div>`,
          )
          .addTo(map);
      } catch {
        // Ignore hover abort/network errors
      }
    }, MAP_DEFAULTS.hoverDebounceMs);
  };

  const onMouseOut = () => {
    isDraggingMap = false;
    lastHoverCursor = '';
    setMapCursor('');
    clearHoverPopup();
    if (hoveredRouteIdRef.current) {
      hoveredRouteIdRef.current = null;
      setHoveredRouteFilter(map, null);
    }
  };

  const onZoom = () => {
    if (activeTabRef.current === 'travel') {
      syncSelectedRouteOffset(map);
    }
  };

  const onMoveEnd = () => {
    if (moveEndRafId !== null) {
      cancelAnimationFrame(moveEndRafId);
    }
    moveEndRafId = requestAnimationFrame(() => {
      moveEndRafId = null;
      // Ignore `moveend` emitted synchronously when an in-flight flyTo/fitBounds
      // is interrupted by another camera command (map.isMoving() is immediately true).
      if (map.isMoving()) return;
      if (
        activeTabRef.current === 'density' &&
        densityViewModeRef.current === 'circles'
      ) {
        const nextZoomedOut =
          map.getZoom() < MAP_DEFAULTS.hotspotZoomOutThreshold;
        setIsHotspotZoomedOut((prev) =>
          prev === nextZoomedOut ? prev : nextZoomedOut,
        );
      }
    });
  };

  const onClick = async (e: MapLayerMouseEvent) => {
    clearHoverPopup();
    if (wmsClickAbort) wmsClickAbort.abort();
    const controller = new AbortController();
    wmsClickAbort = controller;

    const currentTab = activeTabRef.current;
    const proCode = selectedProvinceCodeRef.current;

    if (currentTab === 'travel') {
      await handleTravelClick(e, proCode, controller.signal);
      return;
    }

    if (
      currentTab === 'density' &&
      densityViewModeRef.current === 'circles'
    ) {
      const hitHotspot = await handleHotspotClick(
        e,
        proCode,
        controller.signal,
      );
      if (hitHotspot || controller.signal.aborted) return;
      if (await trySwitchClickedProvince(e.point, proCode, controller.signal)) {
        return;
      }
      setSelectedHotspot(null);
      setOverlappingHotspots([]);
      popup.remove();
      return;
    }

    await handleDistrictClick(e, currentTab, proCode, controller.signal);
  };

  const onMoveStart = () => {
    if (contextMenuAbort) {
      contextMenuAbort.abort();
      contextMenuAbort = null;
    }
    setContextMenu(null);
  };

  const onContextMenu = async (e: MapLayerMouseEvent) => {
    e.preventDefault();
    clearHoverPopup();
    if (contextMenuAbort) {
      contextMenuAbort.abort();
    }
    const controller = new AbortController();
    contextMenuAbort = controller;

    const baseMenu: MapContextMenuState = {
      x: e.originalEvent.clientX,
      y: e.originalEvent.clientY,
      lng: e.lngLat.lng,
      lat: e.lngLat.lat,
      district: null,
    };
    setContextMenu(baseMenu);

    if (
      activeTabRef.current === 'travel' ||
      (activeTabRef.current === 'density' &&
        densityViewModeRef.current === 'circles')
    ) {
      return;
    }
    try {
      const distUrl = buildDistrictsFeatureInfoUrl(
        map,
        e.point,
        selectedProvinceCodeRef.current,
        mobilitySliceRef.current,
        resolveEffectiveMigrationParam(
          activeTabRef.current,
          mobilitySliceRef.current,
        ),
      );
      const res = await fetch(distUrl, { signal: controller.signal });
      if (!res.ok || controller.signal.aborted) return;
      const info = (await res.json()) as FeatureCollection<
        Geometry,
        GeoServerDistrictProps
      >;
      if (controller.signal.aborted) return;
      const feature = info.features?.[0];
      const tamCode = String(
        feature?.properties?.tam_code ?? feature?.id ?? '',
      );
      const props = districtsByCodeRef.current.get(tamCode) ?? feature?.properties;
      if (props?.tam_th) {
        setContextMenu((prev) =>
          prev && prev.lng === baseMenu.lng && prev.lat === baseMenu.lat
            ? { ...prev, district: props }
            : prev,
        );
      }
    } catch {
      // Ignore right-click feature lookup errors (including AbortError)
    }
  };

  map.on('dragstart', onDragStart);
  map.on('dragend', onDragEnd);
  map.on('mousemove', onMouseMove);
  map.on('mouseout', onMouseOut);
  map.on('zoom', onZoom);
  map.on('click', onClick);
  map.on('movestart', onMoveStart);
  map.on('moveend', onMoveEnd);
  map.on('contextmenu', onContextMenu);

  return () => {
    map.off('dragstart', onDragStart);
    map.off('dragend', onDragEnd);
    map.off('mousemove', onMouseMove);
    map.off('mouseout', onMouseOut);
    map.off('zoom', onZoom);
    map.off('click', onClick);
    map.off('movestart', onMoveStart);
    map.off('moveend', onMoveEnd);
    map.off('contextmenu', onContextMenu);
    if (clearHoverPopupRef) {
      clearHoverPopupRef.current = () => {};
    }
    clearHoverPopup();
    if (moveEndRafId !== null) {
      cancelAnimationFrame(moveEndRafId);
      moveEndRafId = null;
    }
    if (wmsClickAbort) {
      wmsClickAbort.abort();
      wmsClickAbort = null;
    }
    if (contextMenuAbort) {
      contextMenuAbort.abort();
      contextMenuAbort = null;
    }
  };
}
