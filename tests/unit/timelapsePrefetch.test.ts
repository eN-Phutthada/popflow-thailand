import { describe, expect, it } from 'vitest';
import {
  buildTravelRouteCacheKey,
  getNextTimelapseHour,
  resolveTravelPrefetchPlan,
} from '../../app/utils/timelapsePrefetch';

describe('getNextTimelapseHour', () => {
  it('advances hours 0..22 sequentially and wraps 23 -> 0', () => {
    expect(getNextTimelapseHour(0)).toBe(1);
    expect(getNextTimelapseHour(8)).toBe(9);
    expect(getNextTimelapseHour(22)).toBe(23);
    expect(getNextTimelapseHour(23)).toBe(0);
  });

  it('normalizes out-of-range and non-finite inputs safely', () => {
    expect(getNextTimelapseHour(24)).toBe(1);
    expect(getNextTimelapseHour(-1)).toBe(0);
    expect(getNextTimelapseHour(Number.NaN)).toBe(1);
  });
});

describe('buildTravelRouteCacheKey', () => {
  it('produces the canonical province/date/hour key format', () => {
    expect(buildTravelRouteCacheKey('50', '2025-09-01', 8)).toBe(
      'mobility:50:2025-09-01:8',
    );
  });
});

describe('resolveTravelPrefetchPlan', () => {
  const base = {
    activeTab: 'travel' as const,
    isTimelapsePlaying: true,
    isCurrentHourLoading: false,
    provinceCode: '50',
    tripDate: '2025-09-01',
    currentHour: 23,
    hasCachedKey: () => false,
    isInFlightKey: () => false,
  };

  it('enables lookahead prefetch for (h + 1) % 24 when playing on Tab 2 and uncached', () => {
    expect(resolveTravelPrefetchPlan(base)).toEqual({
      shouldPrefetch: true,
      nextHour: 0,
      nextCacheKey: 'mobility:50:2025-09-01:0',
    });
  });

  it('skips prefetch when paused, on another tab, or while current hour is still loading', () => {
    expect(
      resolveTravelPrefetchPlan({ ...base, isTimelapsePlaying: false })
        .shouldPrefetch,
    ).toBe(false);
    expect(
      resolveTravelPrefetchPlan({ ...base, activeTab: 'density' })
        .shouldPrefetch,
    ).toBe(false);
    expect(
      resolveTravelPrefetchPlan({ ...base, isCurrentHourLoading: true })
        .shouldPrefetch,
    ).toBe(false);
  });

  it('skips prefetch when the next hour is already cached or currently in flight', () => {
    const cached = new Set(['mobility:50:2025-09-01:0']);
    expect(
      resolveTravelPrefetchPlan({
        ...base,
        hasCachedKey: (k) => cached.has(k),
      }).shouldPrefetch,
    ).toBe(false);

    const inFlight = new Set(['mobility:50:2025-09-01:0']);
    expect(
      resolveTravelPrefetchPlan({
        ...base,
        isInFlightKey: (k) => inFlight.has(k),
      }).shouldPrefetch,
    ).toBe(false);
  });
});
