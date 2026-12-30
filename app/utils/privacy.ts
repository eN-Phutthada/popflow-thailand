import type { Locale } from '../i18n/types';

/**
 * K-Anonymity / PDPA suppression threshold for granular population & trip counts.
 * Counts strictly below this threshold (including 0) are displayed as `< 30`.
 */
export const PRIVACY_SUPPRESSION_THRESHOLD = 30;
export const PRIVACY_SUPPRESSED_LABEL = '< 30';

/**
 * Returns true when a numeric count falls below the K-Anonymity suppression threshold.
 */
export function isPrivacySuppressed(
  value: number | null | undefined,
): boolean {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return false;
  }
  return value < PRIVACY_SUPPRESSION_THRESHOLD;
}

/**
 * Formats a granular population or trip count with K-Anonymity suppression:
 * - `null` / `undefined` / non-finite -> `'—'`
 * - `< 30` (including `0`) -> `'< 30'`
 * - `>= 30` -> locale-formatted integer string (e.g. `'1,250'`)
 */
export function formatSuppressedCount(
  value: number | null | undefined,
  locale: Locale = 'th',
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  if (value < PRIVACY_SUPPRESSION_THRESHOLD) {
    return PRIVACY_SUPPRESSED_LABEL;
  }
  return Math.round(value).toLocaleString(locale === 'en' ? 'en-US' : 'th-TH');
}
