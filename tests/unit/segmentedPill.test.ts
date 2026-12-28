import { describe, expect, it } from 'vitest';
import { getSegmentedThumbMetrics } from '../../app/utils/segmentedPill';

describe('getSegmentedThumbMetrics', () => {
  it('returns hidden static metrics for empty or invalid counts', () => {
    expect(getSegmentedThumbMetrics(0, 0)).toEqual({
      hasSelection: false,
      isStatic: true,
      widthPercent: 0,
      translatePercent: 0,
    });
    expect(getSegmentedThumbMetrics(-2, 0)).toEqual({
      hasSelection: false,
      isStatic: true,
      widthPercent: 0,
      translatePercent: 0,
    });
  });

  it('returns static full-width metrics for a single option', () => {
    expect(getSegmentedThumbMetrics(1, 0)).toEqual({
      hasSelection: true,
      isStatic: true,
      widthPercent: 100,
      translatePercent: 0,
    });
    expect(getSegmentedThumbMetrics(1, -1)).toEqual({
      hasSelection: false,
      isStatic: true,
      widthPercent: 100,
      translatePercent: 0,
    });
  });

  it('computes exact width and translation percentages for multi-option switches', () => {
    expect(getSegmentedThumbMetrics(2, 0)).toEqual({
      hasSelection: true,
      isStatic: false,
      widthPercent: 50,
      translatePercent: 0,
    });
    expect(getSegmentedThumbMetrics(2, 1)).toEqual({
      hasSelection: true,
      isStatic: false,
      widthPercent: 50,
      translatePercent: 100,
    });
    const threeMid = getSegmentedThumbMetrics(3, 1);
    expect(threeMid.hasSelection).toBe(true);
    expect(threeMid.isStatic).toBe(false);
    expect(threeMid.widthPercent).toBeCloseTo(33.3333, 3);
    expect(threeMid.translatePercent).toBe(100);

    const threeLast = getSegmentedThumbMetrics(3, 2);
    expect(threeLast.translatePercent).toBe(200);
  });

  it('hides thumb without snapping when activeIndex is out of range', () => {
    expect(getSegmentedThumbMetrics(3, -1)).toEqual({
      hasSelection: false,
      isStatic: false,
      widthPercent: 100 / 3,
      translatePercent: 0,
    });
    expect(getSegmentedThumbMetrics(3, 4)).toEqual({
      hasSelection: false,
      isStatic: false,
      widthPercent: 100 / 3,
      translatePercent: 0,
    });
  });
});
