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

export function getResponsiveMapPadding(
  vertical = 16,
  horizontal = 24,
): { top: number; bottom: number; left: number; right: number } {
  if (typeof window === 'undefined') {
    return { top: 28, bottom: 76, left: 28, right: 28 };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;

  if (height <= 520) {
    return { top: 68, bottom: 40, left: 24, right: 48 };
  }

  if (width < 768) {
    return { top: 72, bottom: 136, left: 24, right: 48 };
  }

  const isWideDesktop = width >= 1024;
  return {
    top: isWideDesktop ? vertical : 28,
    bottom: isWideDesktop ? 48 : 76,
    left: isWideDesktop ? 80 : 28,
    right: isWideDesktop ? horizontal : 28,
  };
}
