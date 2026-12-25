import { type NextRequest, NextResponse } from 'next/server';
import {
  GEOSERVER_LAYERS,
  GEOSERVER_WORKSPACE,
  MAP_DEFAULTS,
} from '../../../config/map.config';
import { validateGeoProxyQuery } from '../../../utils/geoProxySecurity';

const ALLOWED_UPSTREAM_PATHS = new Set([
  `${GEOSERVER_WORKSPACE}/wms`,
  `${GEOSERVER_WORKSPACE}/ows`,
  `${GEOSERVER_WORKSPACE}/gwc/service/wmts`,
]);
const ALLOWED_WMS_REQUESTS = new Set(['getmap', 'getfeatureinfo']);
const ALLOWED_WMS_LAYERS = new Set<string>([
  GEOSERVER_LAYERS.labels,
  GEOSERVER_LAYERS.provinces,
  GEOSERVER_LAYERS.migration,
  GEOSERVER_LAYERS.odTrips,
  GEOSERVER_LAYERS.densityGrid,
]);
const ALLOWED_OWS_REQUESTS = new Set(['getfeature']);
const ALLOWED_WFS_TYPENAMES = new Set<string>([
  GEOSERVER_LAYERS.provinces,
  GEOSERVER_LAYERS.migration,
  GEOSERVER_LAYERS.migrationMonthly,
  GEOSERVER_LAYERS.odTrips,
  GEOSERVER_LAYERS.odHourly,
  GEOSERVER_LAYERS.gridHourly,
  GEOSERVER_LAYERS.densityGrid,
]);
const ALLOWED_WFS_FORMATS = new Set(['application/json', 'csv']);
const ALLOWED_WMTS_REQUESTS = new Set(['gettile']);
const MAX_DENSITY_GRID_WFS_FEATURES = MAP_DEFAULTS.maxDensityGridWfsFeatures;

const WFS_RATE_LIMIT_MAX = MAP_DEFAULTS.wfsRateLimitMax;
const WFS_RATE_LIMIT_WINDOW_MS = MAP_DEFAULTS.wfsRateLimitWindowMs;
const wfsRateBuckets = new Map<string, { count: number; resetAt: number }>();

function getUpstreamBaseUrl(): string {
  const raw =
    process.env.GEOSERVER_PROXY_TARGET ??
    process.env.GEOSERVER_INTERNAL_URL ??
    'http://localhost:8081/geoserver';
  return raw.replace(/\/+$/, '');
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return req.headers.get('x-real-ip') ?? 'local';
}

function getParamCI(params: URLSearchParams, name: string): string {
  const target = name.toLowerCase();
  for (const [k, v] of params.entries()) {
    if (k.toLowerCase() === target) return v;
  }
  return '';
}

function checkWfsRateLimit(ip: string): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  if (wfsRateBuckets.size > 500) {
    for (const [key, bucket] of wfsRateBuckets.entries()) {
      if (now >= bucket.resetAt) {
        wfsRateBuckets.delete(key);
      }
    }
  }
  const existing = wfsRateBuckets.get(ip);
  if (!existing || now >= existing.resetAt) {
    wfsRateBuckets.set(ip, { count: 1, resetAt: now + WFS_RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfter: 0 };
  }
  if (existing.count >= WFS_RATE_LIMIT_MAX) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfter: 0 };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const upstreamPath = (path ?? []).join('/');
  if (!ALLOWED_UPSTREAM_PATHS.has(upstreamPath)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const queryValidationError = validateGeoProxyQuery(req.nextUrl.searchParams);
  if (queryValidationError) {
    return NextResponse.json({ error: queryValidationError }, { status: 400 });
  }

  const reqOp = getParamCI(req.nextUrl.searchParams, 'request').toLowerCase();
  if (upstreamPath === `${GEOSERVER_WORKSPACE}/wms`) {
    if (!ALLOWED_WMS_REQUESTS.has(reqOp)) {
      return NextResponse.json({ error: 'Forbidden WMS operation' }, { status: 403 });
    }
    const layersParam = getParamCI(req.nextUrl.searchParams, 'layers');
    const queryLayersParam = getParamCI(req.nextUrl.searchParams, 'query_layers');
    const requestedLayers = [layersParam, queryLayersParam]
      .filter(Boolean)
      .flatMap((v) => v.split(',').map((s) => s.trim()).filter(Boolean));
    if (
      requestedLayers.length === 0 ||
      requestedLayers.some((l) => !ALLOWED_WMS_LAYERS.has(l))
    ) {
      return NextResponse.json({ error: 'Forbidden WMS layer' }, { status: 403 });
    }
  }
  if (
    upstreamPath === `${GEOSERVER_WORKSPACE}/gwc/service/wmts` &&
    !ALLOWED_WMTS_REQUESTS.has(reqOp)
  ) {
    return NextResponse.json({ error: 'Forbidden WMTS operation' }, { status: 403 });
  }
  if (upstreamPath === `${GEOSERVER_WORKSPACE}/ows`) {
    if (!ALLOWED_OWS_REQUESTS.has(reqOp)) {
      return NextResponse.json({ error: 'Forbidden OWS operation' }, { status: 403 });
    }
    const typeName = getParamCI(req.nextUrl.searchParams, 'typeName');
    if (!ALLOWED_WFS_TYPENAMES.has(typeName)) {
      return NextResponse.json({ error: 'Forbidden WFS typeName' }, { status: 403 });
    }
    const outputFormat = getParamCI(
      req.nextUrl.searchParams,
      'outputFormat',
    ).toLowerCase();
    if (outputFormat && !ALLOWED_WFS_FORMATS.has(outputFormat)) {
      return NextResponse.json(
        { error: 'Forbidden WFS outputFormat' },
        { status: 403 },
      );
    }
    if (typeName === GEOSERVER_LAYERS.densityGrid) {
      const maxFeaturesRaw = getParamCI(req.nextUrl.searchParams, 'maxFeatures');
      const maxFeatures = Number(maxFeaturesRaw);
      if (
        !Number.isFinite(maxFeatures) ||
        maxFeatures <= 0 ||
        maxFeatures > MAX_DENSITY_GRID_WFS_FEATURES
      ) {
        return NextResponse.json(
          { error: 'Forbidden WFS bulk query' },
          { status: 403 },
        );
      }
    }
    const rate = checkWfsRateLimit(getClientIp(req));
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many requests' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } },
      );
    }
  }

  const query = req.nextUrl.searchParams.toString();
  const targetUrl = `${getUpstreamBaseUrl()}/${upstreamPath}${query ? `?${query}` : ''}`;

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: 'GET',
      signal: AbortSignal.any([
        req.signal,
        AbortSignal.timeout(MAP_DEFAULTS.proxyTimeoutMs),
      ]),
    });

    if (!upstreamRes.ok) {
      await upstreamRes.body?.cancel();
      return NextResponse.json(
        { error: 'Spatial service request failed' },
        { status: upstreamRes.status >= 500 ? 502 : 400 },
      );
    }

    const responseHeaders = new Headers();
    const contentType = upstreamRes.headers.get('content-type');
    if (contentType) responseHeaders.set('Content-Type', contentType);

    const cacheControl = upstreamRes.headers.get('cache-control');
    if (cacheControl) {
      responseHeaders.set('Cache-Control', cacheControl);
    } else if (upstreamRes.ok) {
      responseHeaders.set(
        'Cache-Control',
        'public, max-age=300, stale-while-revalidate=600',
      );
    }

    const cacheStatus = upstreamRes.headers.get('x-cache-status');
    if (cacheStatus) responseHeaders.set('X-Cache-Status', cacheStatus);

    return new NextResponse(upstreamRes.body, {
      status: upstreamRes.status,
      headers: responseHeaders,
    });
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return new NextResponse(null, { status: 499 });
    }
    if ((err as { name?: string })?.name === 'TimeoutError') {
      return NextResponse.json({ error: 'Upstream timeout' }, { status: 504 });
    }
    return NextResponse.json(
      { error: 'Upstream spatial service unavailable' },
      { status: 502 },
    );
  }
}
