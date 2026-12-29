import { describe, expect, it } from 'vitest';
import {
  computeResponsiveMapPadding,
  easeOutCubic,
  escapeHtml,
  getResponsiveMapPadding,
  setBoundedCache,
} from '../../app/utils/clientCache';

describe('clientCache utilities', () => {
  it('escapes HTML special characters safely', () => {
    expect(escapeHtml(`<script>alert("x'&")</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&#39;&amp;&quot;)&lt;/script&gt;',
    );
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });

  it('computes easeOutCubic endpoints accurately', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875, 5);
  });

  it('enforces LRU eviction in setBoundedCache', () => {
    const cache = new Map<string, string>();
    setBoundedCache(cache, 'a', '1', 2);
    setBoundedCache(cache, 'b', '2', 2);
    setBoundedCache(cache, 'a', '1-updated', 2);
    setBoundedCache(cache, 'c', '3', 2);

    expect(Array.from(cache.entries())).toEqual([
      ['a', '1-updated'],
      ['c', '3'],
    ]);
  });

  it('returns fallback compact padding in non-browser environments', () => {
    const padding = getResponsiveMapPadding();
    expect(padding).toEqual({ top: 28, bottom: 76, left: 28, right: 28 });
  });

  it('computes symmetric Mobile Portrait and Landscape padding with sheet and Time-Lapse awareness', () => {
    const portraitClosed = computeResponsiveMapPadding({
      width: 390,
      height: 844,
    });
    expect(portraitClosed.left).toBe(portraitClosed.right);
    expect(portraitClosed.left).toBe(20);
    expect(portraitClosed.top).toBe(68);
    expect(portraitClosed.bottom).toBe(140);

    const portraitTimeLapse = computeResponsiveMapPadding({
      width: 390,
      height: 844,
      hasMobileTimeControls: true,
    });
    expect(portraitTimeLapse.bottom).toBeGreaterThan(portraitClosed.bottom);

    const portraitSheetOpen = computeResponsiveMapPadding({
      width: 390,
      height: 844,
      isMobileSheetOpen: true,
      mobileSheetInsetPx: 436,
    });
    expect(portraitSheetOpen.left).toBe(portraitSheetOpen.right);
    expect(portraitSheetOpen.bottom).toBeGreaterThanOrEqual(436);

    const landscapeClosed = computeResponsiveMapPadding({
      width: 667,
      height: 375,
    });
    expect(landscapeClosed.left).toBe(landscapeClosed.right);
    expect(landscapeClosed.top).toBe(56);
    expect(landscapeClosed.bottom).toBe(68);

    const landscapeSheetOpen = computeResponsiveMapPadding({
      width: 667,
      height: 375,
      isMobileSheetOpen: true,
      mobileSheetInsetPx: 296,
    });
    expect(landscapeSheetOpen.left).toBeGreaterThanOrEqual(296);
    expect(landscapeSheetOpen.right).toBe(24);

    const desktopWide = computeResponsiveMapPadding({
      width: 1440,
      height: 900,
    });
    expect(desktopWide).toEqual({ top: 16, bottom: 48, left: 80, right: 24 });
  });
});
