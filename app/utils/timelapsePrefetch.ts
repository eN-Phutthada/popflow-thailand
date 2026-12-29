import type { MenuTab } from '../types/geo';

/**
 * Returns the next 24-hour clock hour `(h + 1) % 24`, safely normalizing
 * out-of-range or non-finite inputs.
 */
export function getNextTimelapseHour(hour: number): number {
  const normalized = Number.isFinite(hour) ? Math.trunc(hour) : 0;
  return (((normalized % 24) + 24) % 24 + 1) % 24;
}

/**
 * Builds the canonical bounded-cache key for a province/date/hour OD travel slice.
 */
export function buildTravelRouteCacheKey(
  provinceCode: string,
  tripDate: string,
  hour: number,
): string {
  return `mobility:${provinceCode}:${tripDate}:${hour}`;
}

export interface TravelPrefetchPlanInput {
  activeTab: MenuTab;
  isTimelapsePlaying: boolean;
  isCurrentHourLoading: boolean;
  provinceCode: string;
  tripDate: string;
  currentHour: number;
  hasCachedKey: (key: string) => boolean;
  isInFlightKey: (key: string) => boolean;
}

export interface TravelPrefetchPlan {
  shouldPrefetch: boolean;
  nextHour: number;
  nextCacheKey: string;
}

/**
 * Determines whether Tab 2 Time-Lapse should speculatively prefetch hour `(h + 1) % 24`
 * into the bounded route cache without duplicating cached or in-flight work.
 */
export function resolveTravelPrefetchPlan({
  activeTab,
  isTimelapsePlaying,
  isCurrentHourLoading,
  provinceCode,
  tripDate,
  currentHour,
  hasCachedKey,
  isInFlightKey,
}: TravelPrefetchPlanInput): TravelPrefetchPlan {
  const nextHour = getNextTimelapseHour(currentHour);
  const nextCacheKey = buildTravelRouteCacheKey(
    provinceCode,
    tripDate,
    nextHour,
  );
  const shouldPrefetch =
    activeTab === 'travel' &&
    isTimelapsePlaying &&
    !isCurrentHourLoading &&
    !hasCachedKey(nextCacheKey) &&
    !isInFlightKey(nextCacheKey);

  return { shouldPrefetch, nextHour, nextCacheKey };
}
