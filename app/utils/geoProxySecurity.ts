export const GEO_PROXY_SUCCESS_CACHE_CONTROL =
  'public, max-age=300, stale-while-revalidate=3600';

export const GEO_PROXY_SATELLITE_CACHE_CONTROL =
  'public, max-age=604800, immutable';

export const GEO_PROXY_ERROR_CACHE_CONTROL = 'no-store';

export interface GeoProxyCacheControlOptions {
  isSatelliteTile?: boolean;
}

/**
 * Resolves the Cache-Control header for read-only GeoServer/Basemap proxy responses.
 * Only HTTP 200 OK responses are cacheable; all errors return `no-store`.
 */
export function resolveGeoProxyCacheControl(
  status: number,
  options: GeoProxyCacheControlOptions = {},
): string {
  if (status !== 200) return GEO_PROXY_ERROR_CACHE_CONTROL;
  return options.isSatelliteTile
    ? GEO_PROXY_SATELLITE_CACHE_CONTROL
    : GEO_PROXY_SUCCESS_CACHE_CONTROL;
}

const NON_NEGATIVE_INT_RE = /^\d+$/;

/**
 * Strictly validates and parses `tiles/satellite/{z}/{y}/{x}` proxy segments.
 * Enforces exact 5-segment structure, integer `z` in `0..18`, and non-negative
 * integer `y`/`x` coordinates (blocking path traversal or malformed segments).
 */
export function parseSatelliteTilePath(
  segments: readonly string[],
): { z: number; y: number; x: number } | null {
  if (segments.length !== 5) return null;
  if (segments[0] !== 'tiles' || segments[1] !== 'satellite') return null;

  const [, , zRaw, yRaw, xRaw] = segments;
  if (
    !NON_NEGATIVE_INT_RE.test(zRaw) ||
    !NON_NEGATIVE_INT_RE.test(yRaw) ||
    !NON_NEGATIVE_INT_RE.test(xRaw)
  ) {
    return null;
  }

  const z = Number(zRaw);
  const y = Number(yRaw);
  const x = Number(xRaw);
  if (!Number.isSafeInteger(z) || z < 0 || z > 18) return null;
  if (!Number.isSafeInteger(y) || !Number.isSafeInteger(x)) return null;

  return { z, y, x };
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
const IPV4_RE =
  /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6_RE = /^[0-9a-fA-F:]{2,45}$/;

export function normalizeClientIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 45) return null;
  if (IPV4_RE.test(trimmed)) return trimmed;
  // Support IPv4-mapped IPv6 addresses like ::ffff:203.0.113.10
  if (trimmed.toLowerCase().startsWith('::ffff:')) {
    const v4Part = trimmed.slice(7);
    if (IPV4_RE.test(v4Part)) return v4Part;
  }
  if (trimmed.includes(':') && IPV6_RE.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return null;
}

export interface ClientIpHeaders {
  get(name: string): string | null;
}

export interface ResolveClientIpOptions {
  trustCloudflareTunnel?: boolean;
}

/**
 * Resolves a validated client IP for WFS rate-limiting.
 * Only trusts `cf-connecting-ip` when `trustCloudflareTunnel` is explicitly enabled
 * (e.g., `TRUST_CLOUDFLARE_TUNNEL=true` behind `cloudflared`), preventing header
 * spoofing on non-Cloudflare hosts while avoiding shared `127.0.0.1` rate-limit
 * collisions across Demo viewers behind a Cloudflare Tunnel.
 */
export function resolveClientIp(
  headers: ClientIpHeaders,
  options: ResolveClientIpOptions = {},
): string {
  if (options.trustCloudflareTunnel) {
    const cfIp = normalizeClientIp(headers.get('cf-connecting-ip'));
    if (cfIp) return cfIp;
  }

  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const first = normalizeClientIp(forwarded.split(',')[0]);
    if (first) return first;
  }

  const realIp = normalizeClientIp(headers.get('x-real-ip'));
  if (realIp) return realIp;

  return 'local';
}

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
