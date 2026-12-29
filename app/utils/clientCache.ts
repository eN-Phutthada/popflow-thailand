const SESSION_CACHE_PREFIX = 'geonext:wfs:v6:';

export function readSessionCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeSessionCache<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `${SESSION_CACHE_PREFIX}${key}`,
      JSON.stringify(value),
    );
  } catch {
    // Ignore sessionStorage quota or privacy-mode errors
  }
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Inserts/refreshes a key in an in-memory Map and evicts the oldest entries
 * when `maxEntries` is exceeded to prevent unbounded memory growth.
 */
export function setBoundedCache<K, V>(
  cache: Map<K, V>,
  key: K,
  value: V,
  maxEntries = 32,
): void {
  if (cache.has(key)) {
    cache.delete(key);
  }
  cache.set(key, value);
  while (cache.size > maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

/** Escapes HTML special characters before interpolating strings into MapLibre Popup HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function fetchWithRetry(
  url: string,
  options: RequestInit & { retries?: number; retryDelayMs?: number } = {},
): Promise<Response> {
  const { retries = 2, retryDelayMs = 800, ...fetchOptions } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, fetchOptions);
      if (
        res.ok ||
        (res.status >= 400 && res.status < 500) ||
        attempt === retries
      ) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (fetchOptions.signal?.aborted) throw err;
      lastError = err;
      if (attempt === retries) throw err;
    }

    const delay = retryDelayMs * Math.pow(2, attempt);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, delay);
      fetchOptions.signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        },
        { once: true },
      );
    });
  }

  throw lastError instanceof Error ? lastError : new Error('Network error');
}

export interface ResponsiveMapPaddingOptions {
  width: number;
  height: number;
  vertical?: number;
  horizontal?: number;
  isMobileSheetOpen?: boolean;
  mobileSheetInsetPx?: number;
  hasMobileTimeControls?: boolean;
}

/**
 * Pure helper that computes `fitBounds` / camera padding for Desktop, Mobile Portrait,
 * and Mobile Landscape (`height <= 520`) while accounting for open MobileBottomSheet
 * and expanded Time-Lapse controls inside MobileLegendBar.
 */
export function computeResponsiveMapPadding({
  width,
  height,
  vertical = 16,
  horizontal = 24,
  isMobileSheetOpen = false,
  mobileSheetInsetPx,
  hasMobileTimeControls = false,
}: ResponsiveMapPaddingOptions): {
  top: number;
  bottom: number;
  left: number;
  right: number;
} {
  if (height <= 520) {
    const bottom = hasMobileTimeControls ? 116 : 68;
    if (isMobileSheetOpen) {
      const sheetLeft = Math.min(
        Math.round(width * 0.52),
        Math.max(0, Math.round(mobileSheetInsetPx ?? Math.min(296, width * 0.45))) + 12,
      );
      return { top: 56, bottom, left: sheetLeft, right: 24 };
    }
    return { top: 56, bottom, left: 24, right: 24 };
  }

  if (width < 768) {
    if (isMobileSheetOpen) {
      const maxBottom = Math.max(160, Math.round(height * 0.6));
      const sheetBottom = Math.min(
        maxBottom,
        Math.max(140, Math.round(mobileSheetInsetPx ?? height * 0.5) + 12),
      );
      return { top: 68, bottom: sheetBottom, left: 20, right: 20 };
    }
    return {
      top: 68,
      bottom: hasMobileTimeControls ? 194 : 140,
      left: 20,
      right: 20,
    };
  }

  const isWideDesktop = width >= 1024;
  return {
    top: isWideDesktop ? vertical : 28,
    bottom: isWideDesktop ? 48 : 76,
    left: isWideDesktop ? 80 : 28,
    right: isWideDesktop ? horizontal : 28,
  };
}

function readLiveMobileHudInsets(
  width: number,
  height: number,
): Pick<
  ResponsiveMapPaddingOptions,
  'isMobileSheetOpen' | 'mobileSheetInsetPx' | 'hasMobileTimeControls'
> {
  if (typeof document === 'undefined' || (width >= 768 && height > 520)) {
    return {};
  }

  const hasMobileTimeControls = Boolean(
    document.querySelector('[data-has-time-controls="true"]'),
  );
  const sheetEl = document.querySelector('[data-slot="mobile-bottom-sheet"]');
  if (!sheetEl) {
    return { isMobileSheetOpen: false, hasMobileTimeControls };
  }

  const style = window.getComputedStyle(sheetEl);
  const rect = sheetEl.getBoundingClientRect();
  const isVisible =
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    Number(style.opacity) > 0.05 &&
    rect.width > 0 &&
    rect.height > 0;

  if (!isVisible) {
    return { isMobileSheetOpen: false, hasMobileTimeControls };
  }

  const mobileSheetInsetPx =
    height <= 520 ? Math.max(0, rect.right) : Math.max(0, height - rect.top);

  return {
    isMobileSheetOpen: true,
    mobileSheetInsetPx,
    hasMobileTimeControls,
  };
}

export function getResponsiveMapPadding(
  vertical = 16,
  horizontal = 24,
): { top: number; bottom: number; left: number; right: number } {
  if (typeof window === 'undefined') {
    return { top: 28, bottom: 76, left: 28, right: 28 };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const liveMobile = readLiveMobileHudInsets(width, height);

  return computeResponsiveMapPadding({
    width,
    height,
    vertical,
    horizontal,
    ...liveMobile,
  });
}
