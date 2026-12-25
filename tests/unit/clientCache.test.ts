import { describe, expect, it } from 'vitest';
import {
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
});
