import { describe, expect, it } from 'vitest';
import {
  isMobileHudMode,
  resolveMobileSheetKind,
  resolveViewportHudMode,
  resolveViewportHudModeFromMatches,
} from '../../app/utils/viewportHud';

describe('viewportHud helpers', () => {
  it('resolves desktop, mobile-portrait, and mobile-landscape modes across breakpoints', () => {
    expect(resolveViewportHudMode(1440, 900)).toBe('desktop');
    expect(resolveViewportHudMode(1280, 720)).toBe('desktop');
    expect(resolveViewportHudMode(1024, 768)).toBe('desktop');
    expect(resolveViewportHudMode(860, 744)).toBe('desktop');
    expect(resolveViewportHudMode(768, 521)).toBe('desktop');

    expect(resolveViewportHudMode(767, 844)).toBe('mobile-portrait');
    expect(resolveViewportHudMode(744, 860)).toBe('mobile-portrait');
    expect(resolveViewportHudMode(390, 844)).toBe('mobile-portrait');

    expect(resolveViewportHudMode(667, 375)).toBe('mobile-landscape');
    expect(resolveViewportHudMode(844, 390)).toBe('mobile-landscape');
    expect(resolveViewportHudMode(1024, 520)).toBe('mobile-landscape');
  });

  it('resolves mode from matchMedia flags with short height taking precedence', () => {
    expect(resolveViewportHudModeFromMatches(false, false)).toBe('desktop');
    expect(resolveViewportHudModeFromMatches(true, false)).toBe(
      'mobile-portrait',
    );
    expect(resolveViewportHudModeFromMatches(false, true)).toBe(
      'mobile-landscape',
    );
    expect(resolveViewportHudModeFromMatches(true, true)).toBe(
      'mobile-landscape',
    );

    expect(isMobileHudMode('desktop')).toBe(false);
    expect(isMobileHudMode('mobile-portrait')).toBe(true);
    expect(isMobileHudMode('mobile-landscape')).toBe(true);
  });

  it('enforces unified Mobile Bottom Sheet priority order', () => {
    const base = {
      isGridCirclesMode: false,
      hasCompareMonths: false,
      hasComparePrimary: false,
      hasCompareSecondary: false,
      hasActiveDetail: false,
      showRanking: false,
      mobileFilterOpen: false,
    };

    expect(resolveMobileSheetKind(base)).toBeNull();
    expect(resolveMobileSheetKind({ ...base, mobileFilterOpen: true })).toBe(
      'filters',
    );
    expect(
      resolveMobileSheetKind({
        ...base,
        mobileFilterOpen: true,
        showRanking: true,
      }),
    ).toBe('ranking');
    expect(
      resolveMobileSheetKind({
        ...base,
        mobileFilterOpen: true,
        showRanking: true,
        hasActiveDetail: true,
      }),
    ).toBe('detail');

    // Picking 2nd subdistrict (primary only, no secondary yet) should not block the map
    expect(
      resolveMobileSheetKind({
        ...base,
        hasComparePrimary: true,
        hasCompareSecondary: false,
      }),
    ).toBeNull();

    // Once pair is complete, compare-districts overrides detail/ranking/filters
    expect(
      resolveMobileSheetKind({
        ...base,
        hasComparePrimary: true,
        hasCompareSecondary: true,
        hasActiveDetail: true,
        showRanking: true,
        mobileFilterOpen: true,
      }),
    ).toBe('compare-districts');

    // compare-months is highest priority
    expect(
      resolveMobileSheetKind({
        ...base,
        hasCompareMonths: true,
        hasComparePrimary: true,
        hasCompareSecondary: true,
        hasActiveDetail: true,
        showRanking: true,
        mobileFilterOpen: true,
      }),
    ).toBe('compare-months');

    // Grid 100m circles mode suppresses district comparison modals
    expect(
      resolveMobileSheetKind({
        ...base,
        isGridCirclesMode: true,
        hasCompareMonths: true,
        hasComparePrimary: true,
        hasCompareSecondary: true,
        hasActiveDetail: true,
      }),
    ).toBe('detail');
  });
});
