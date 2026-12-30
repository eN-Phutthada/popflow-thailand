import { describe, expect, it } from 'vitest';
import {
  formatSuppressedCount,
  isPrivacySuppressed,
  PRIVACY_SUPPRESSED_LABEL,
  PRIVACY_SUPPRESSION_THRESHOLD,
} from '../../app/utils/privacy';

describe('privacy K-Anonymity suppression utilities', () => {
  it('suppresses counts strictly below 30 (including 0) and preserves >= 30', () => {
    expect(PRIVACY_SUPPRESSION_THRESHOLD).toBe(30);
    expect(isPrivacySuppressed(0)).toBe(true);
    expect(isPrivacySuppressed(1)).toBe(true);
    expect(isPrivacySuppressed(29)).toBe(true);
    expect(isPrivacySuppressed(30)).toBe(false);
    expect(isPrivacySuppressed(1250)).toBe(false);
    expect(isPrivacySuppressed(null)).toBe(false);
    expect(isPrivacySuppressed(undefined)).toBe(false);
  });

  it('formats suppressed counts consistently across locales and handles null/undefined', () => {
    expect(formatSuppressedCount(0)).toBe(PRIVACY_SUPPRESSED_LABEL);
    expect(formatSuppressedCount(1)).toBe('< 30');
    expect(formatSuppressedCount(29, 'en')).toBe('< 30');
    expect(formatSuppressedCount(30, 'en')).toBe('30');
    expect(formatSuppressedCount(1250, 'en')).toBe('1,250');
    expect(formatSuppressedCount(1250, 'th')).toBe('1,250');
    expect(formatSuppressedCount(null)).toBe('—');
    expect(formatSuppressedCount(undefined)).toBe('—');
    expect(formatSuppressedCount(Number.NaN)).toBe('—');
  });
});
