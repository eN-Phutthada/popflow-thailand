'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { FeatureCollection, Geometry } from 'geojson';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MigrationType,
} from '../types/geo';
import { CACHE_LIMITS } from '../config/map.config';
import {
  formatMobilityMonthTh,
  MOBILITY_MONTHS,
} from '../utils/dataSources';
import {
  buildDistrictMonthlyWfsUrl,
  setBoundedCache,
} from '../utils/geoserver';
import {
  computeEntryExitByGender,
  computeFilteredPopulation,
} from '../utils/population';

export interface MonthlyTrendBar {
  month: string;
  labelTh: string;
  count: number;
}

export function normalizeMonthlyTrendSeries(
  rowsByMonth: Map<string, GeoServerDistrictProps>,
  filter: DemographicFilter,
  useTrafficVolume = false,
): {
  bars: MonthlyTrendBar[];
  peakMonth: string;
  peakValue: number;
  maxValue: number;
} {
  const bars: MonthlyTrendBar[] = [];
  let peakMonth = MOBILITY_MONTHS[0] as string;
  let peakValue = 0;

  for (const month of MOBILITY_MONTHS) {
    const row = rowsByMonth.get(month);
    const count = row
      ? useTrafficVolume
        ? computeEntryExitByGender(row, filter).trafficVolume
        : computeFilteredPopulation(row, filter)
      : 0;
    bars.push({
      month,
      labelTh: formatMobilityMonthTh(month),
      count,
    });
    if (count > peakValue) {
      peakValue = count;
      peakMonth = month;
    }
  }

  return {
    bars,
    peakMonth,
    peakValue,
    maxValue: Math.max(peakValue, 1),
  };
}

interface UseMonthlyTrendParams {
  tamCode: string | null | undefined;
  migrationParam: MigrationType;
  filter: DemographicFilter;
  useTrafficVolume?: boolean;
}

export function useMonthlyTrend({
  tamCode,
  migrationParam,
  filter,
  useTrafficVolume = false,
}: UseMonthlyTrendParams) {
  const cacheRef = useRef<Map<string, GeoServerDistrictProps[]>>(new Map());
  const [resolved, setResolved] = useState<{
    key: string;
    rows: GeoServerDistrictProps[];
  } | null>(null);

  const cacheKey = tamCode ? `${tamCode}:${migrationParam}` : '';

  useEffect(() => {
    if (!tamCode || !cacheKey) return;

    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      const frame = requestAnimationFrame(() => {
        setResolved({ key: cacheKey, rows: cached });
      });
      return () => cancelAnimationFrame(frame);
    }

    const controller = new AbortController();
    const url = buildDistrictMonthlyWfsUrl(tamCode, migrationParam);

    (async () => {
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok || controller.signal.aborted) {
          if (!controller.signal.aborted) {
            setResolved({ key: cacheKey, rows: [] });
          }
          return;
        }
        const fc = (await res.json()) as FeatureCollection<
          Geometry,
          GeoServerDistrictProps
        >;
        if (controller.signal.aborted) return;
        const rows = (fc.features ?? []).map((f) => f.properties);
        setBoundedCache(
          cacheRef.current,
          cacheKey,
          rows,
          CACHE_LIMITS.monthlyTrend,
        );
        setResolved({ key: cacheKey, rows });
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setResolved({ key: cacheKey, rows: [] });
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [tamCode, migrationParam, cacheKey]);

  const loading = Boolean(cacheKey) && resolved?.key !== cacheKey;

  const rowsByMonth = useMemo(() => {
    const map = new Map<string, GeoServerDistrictProps>();
    if (cacheKey && resolved?.key === cacheKey) {
      for (const r of resolved.rows) {
        if (r.month) map.set(r.month, r);
      }
    }
    return map;
  }, [cacheKey, resolved]);

  const series = useMemo(
    () => normalizeMonthlyTrendSeries(rowsByMonth, filter, useTrafficVolume),
    [rowsByMonth, filter, useTrafficVolume],
  );

  return {
    ...series,
    rowsByMonth,
    loading,
  };
}
