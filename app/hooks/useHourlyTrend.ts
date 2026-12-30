'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { FeatureCollection, Geometry } from 'geojson';
import type { DemographicFilter } from '../types/geo';
import { CACHE_LIMITS } from '../config/map.config';
import {
  buildHotspotHourlyWfsUrl,
  buildRouteHourlyWfsUrl,
  type HourlyTrendRawPoint,
  setBoundedCache,
} from '../utils/geoserver';
import { computeFilteredCountFromBreakdown } from '../utils/population';
import { isPrivacySuppressed } from '../utils/privacy';

export interface HourlyTrendBar {
  hour: number;
  count: number;
  suppressed?: boolean;
}

export function normalizeHourlyTrendSeries(
  rawPoints: HourlyTrendRawPoint[],
  filter?: DemographicFilter,
): {
  bars: HourlyTrendBar[];
  peakHour: number;
  peakValue: number;
  maxValue: number;
} {
  const byHour = new Map<number, HourlyTrendRawPoint>();
  for (const pt of rawPoints) {
    const h = Math.round(Number(pt.hour));
    if (h >= 0 && h <= 23) {
      byHour.set(h, pt);
    }
  }

  const bars: HourlyTrendBar[] = [];
  let peakHour = 0;
  let peakValue = 0;

  for (let h = 0; h < 24; h++) {
    const pt = byHour.get(h);
    const suppressed = Boolean(pt && isPrivacySuppressed(pt.rawCount));
    const count = pt
      ? filter
        ? computeFilteredCountFromBreakdown(pt.rawCount, pt, filter)
        : Math.round(pt.rawCount)
      : 0;
    bars.push({ hour: h, count, suppressed });
    if (count > peakValue) {
      peakValue = count;
      peakHour = h;
    }
  }

  return {
    bars,
    peakHour,
    peakValue,
    maxValue: Math.max(peakValue, 1),
  };
}

interface UseHourlyTrendParams {
  kind: 'hotspot' | 'route';
  proCode: string;
  targetId: string | null | undefined;
  sliceKey: string;
  filter?: DemographicFilter;
}

export function useHourlyTrend({
  kind,
  proCode,
  targetId,
  sliceKey,
  filter,
}: UseHourlyTrendParams) {
  const cacheRef = useRef<Map<string, HourlyTrendRawPoint[]>>(new Map());
  const [resolved, setResolved] = useState<{
    key: string;
    points: HourlyTrendRawPoint[];
  } | null>(null);

  const cacheKey = targetId
    ? `${kind}:${proCode}:${sliceKey}:${targetId}`
    : '';

  useEffect(() => {
    if (!targetId || !cacheKey) return;

    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      const frame = requestAnimationFrame(() => {
        setResolved({ key: cacheKey, points: cached });
      });
      return () => cancelAnimationFrame(frame);
    }

    const controller = new AbortController();
    const url =
      kind === 'hotspot'
        ? buildHotspotHourlyWfsUrl(proCode, targetId, sliceKey)
        : buildRouteHourlyWfsUrl(proCode, targetId, sliceKey);

    (async () => {
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok || controller.signal.aborted) {
          if (!controller.signal.aborted) {
            setResolved({ key: cacheKey, points: [] });
          }
          return;
        }
        const fc = (await res.json()) as FeatureCollection<
          Geometry,
          Record<string, unknown>
        >;
        if (controller.signal.aborted) return;
        const parsed: HourlyTrendRawPoint[] = (fc.features ?? []).map((f) => {
          const p = f.properties ?? {};
          return {
            hour: Number(p.hour ?? 0),
            rawCount: Number(p.density ?? p.commuters ?? 0),
            gender_male: Number(p.gender_male ?? 0),
            gender_female: Number(p.gender_female ?? 0),
            age_lessthan_18: Number(p.age_lessthan_18 ?? 0),
            age_18to25: Number(p.age_18to25 ?? 0),
            age_26to35: Number(p.age_26to35 ?? 0),
            age_36to45: Number(p.age_36to45 ?? 0),
            age_46to60: Number(p.age_46to60 ?? 0),
            age_morethan_60: Number(p.age_morethan_60 ?? 0),
            affordability_veryhigh: Number(p.affordability_veryhigh ?? 0),
            affordability_high: Number(p.affordability_high ?? 0),
            affordability_medium: Number(p.affordability_medium ?? 0),
            affordability_low: Number(p.affordability_low ?? 0),
          };
        });
        setBoundedCache(
          cacheRef.current,
          cacheKey,
          parsed,
          CACHE_LIMITS.hourlyTrend,
        );
        setResolved({ key: cacheKey, points: parsed });
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setResolved({ key: cacheKey, points: [] });
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [kind, proCode, targetId, sliceKey, cacheKey]);

  const loading = Boolean(cacheKey) && resolved?.key !== cacheKey;
  const rawPoints = useMemo(
    () => (cacheKey && resolved?.key === cacheKey ? resolved.points : []),
    [cacheKey, resolved],
  );

  const series = useMemo(
    () => normalizeHourlyTrendSeries(rawPoints, filter),
    [rawPoints, filter],
  );

  return {
    ...series,
    loading,
  };
}
