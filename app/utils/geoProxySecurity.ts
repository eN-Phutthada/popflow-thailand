export const GEO_PROXY_SUCCESS_CACHE_CONTROL =
  'public, max-age=300, stale-while-revalidate=3600';

export const GEO_PROXY_ERROR_CACHE_CONTROL = 'no-store';

/**
 * Resolves the Cache-Control header for read-only GeoServer proxy responses.
 * Only HTTP 200 OK responses are cacheable; all errors return `no-store`.
 */
export function resolveGeoProxyCacheControl(status: number): string {
  return status === 200
    ? GEO_PROXY_SUCCESS_CACHE_CONTROL
    : GEO_PROXY_ERROR_CACHE_CONTROL;
}

const CRITICAL_QUERY_PARAMS = new Set([
  'service',
  'request',
  'typename',
  'typenames',
  'layers',
  'query_layers',
  'outputformat',
  'maxfeatures',
  'count',
  'viewparams',
  'cql_filter',
]);

const SQL_COMMENT_TOKEN_RE = /--|\/\*|\*\//;

/**
 * Validates GeoServer proxy query parameters against duplicate case-insensitive
 * security-critical keys and SQL comment tokens in `viewparams` / `cql_filter`.
 * Returns an error message string when invalid, or `null` when valid.
 */
export function validateGeoProxyQuery(params: URLSearchParams): string | null {
  const seenCritical = new Set<string>();

  for (const [rawKey, value] of params.entries()) {
    const key = rawKey.toLowerCase();
    if (CRITICAL_QUERY_PARAMS.has(key)) {
      if (seenCritical.has(key)) {
        return `Duplicate query parameter: ${key}`;
      }
      seenCritical.add(key);
    }

    if (
      (key === 'viewparams' || key === 'cql_filter') &&
      SQL_COMMENT_TOKEN_RE.test(value)
    ) {
      return `Invalid syntax in ${key}`;
    }
  }

  return null;
}
