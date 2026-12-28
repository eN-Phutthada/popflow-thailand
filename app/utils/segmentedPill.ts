export interface SegmentedThumbMetrics {
  hasSelection: boolean;
  isStatic: boolean;
  widthPercent: number;
  translatePercent: number;
}

/**
 * Pure geometry calculator for SegmentedPillSwitch sliding thumb.
 * - count <= 0: hidden & static
 * - count === 1: static full-width pill (no sliding track)
 * - activeIndex out of range (< 0 or >= count): hidden without snapping to index 0
 */
export function getSegmentedThumbMetrics(
  optionCount: number,
  activeIndex: number,
): SegmentedThumbMetrics {
  if (!Number.isInteger(optionCount) || optionCount <= 0) {
    return {
      hasSelection: false,
      isStatic: true,
      widthPercent: 0,
      translatePercent: 0,
    };
  }

  const hasSelection =
    Number.isInteger(activeIndex) &&
    activeIndex >= 0 &&
    activeIndex < optionCount;

  if (optionCount === 1) {
    return {
      hasSelection,
      isStatic: true,
      widthPercent: 100,
      translatePercent: 0,
    };
  }

  return {
    hasSelection,
    isStatic: false,
    widthPercent: 100 / optionCount,
    translatePercent: hasSelection ? activeIndex * 100 : 0,
  };
}
