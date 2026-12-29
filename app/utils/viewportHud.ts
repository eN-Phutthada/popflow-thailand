export type ViewportHudMode =
  | 'desktop'
  | 'mobile-portrait'
  | 'mobile-landscape';

export const MOBILE_HUD_BREAKPOINT_PX = 768;
export const MOBILE_LANDSCAPE_MAX_HEIGHT_PX = 520;

export const MOBILE_PORTRAIT_MEDIA_QUERY = '(max-width: 767.98px)';
export const MOBILE_LANDSCAPE_MEDIA_QUERY = '(max-height: 520px)';

export function resolveViewportHudMode(
  width: number,
  height: number,
): ViewportHudMode {
  if (height <= MOBILE_LANDSCAPE_MAX_HEIGHT_PX) {
    return 'mobile-landscape';
  }
  if (width < MOBILE_HUD_BREAKPOINT_PX) {
    return 'mobile-portrait';
  }
  return 'desktop';
}

export function resolveViewportHudModeFromMatches(
  isNarrowWidth: boolean,
  isShortHeight: boolean,
): ViewportHudMode {
  if (isShortHeight) {
    return 'mobile-landscape';
  }
  if (isNarrowWidth) {
    return 'mobile-portrait';
  }
  return 'desktop';
}

export function isMobileHudMode(mode: ViewportHudMode): boolean {
  return mode !== 'desktop';
}

export type MobileSheetKind =
  | 'compare-months'
  | 'compare-districts'
  | 'detail'
  | 'ranking'
  | 'filters'
  | null;

export interface MobileSheetPriorityInput {
  isGridCirclesMode: boolean;
  hasCompareMonths: boolean;
  hasComparePrimary: boolean;
  hasCompareSecondary: boolean;
  hasActiveDetail: boolean;
  showRanking: boolean;
  mobileFilterOpen: boolean;
}

/**
 * Resolves the single active surface in the unified Mobile Bottom Sheet.
 * Priority: compare-months > compare-districts (pair ready) > detail > ranking > filters > null.
 */
export function resolveMobileSheetKind({
  isGridCirclesMode,
  hasCompareMonths,
  hasComparePrimary,
  hasCompareSecondary,
  hasActiveDetail,
  showRanking,
  mobileFilterOpen,
}: MobileSheetPriorityInput): MobileSheetKind {
  if (!isGridCirclesMode && hasCompareMonths) {
    return 'compare-months';
  }
  if (!isGridCirclesMode && hasComparePrimary && hasCompareSecondary) {
    return 'compare-districts';
  }
  if (hasActiveDetail) {
    return 'detail';
  }
  if (showRanking) {
    return 'ranking';
  }
  if (mobileFilterOpen) {
    return 'filters';
  }
  return null;
}
