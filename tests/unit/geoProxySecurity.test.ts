import { describe, expect, it } from 'vitest';
import {
  GEO_PROXY_ERROR_CACHE_CONTROL,
  GEO_PROXY_SATELLITE_CACHE_CONTROL,
  GEO_PROXY_SUCCESS_CACHE_CONTROL,
  normalizeClientIp,
  parseSatelliteTilePath,
  resolveClientIp,
  resolveGeoProxyCacheControl,
  validateGeoProxyQuery,
} from '../../app/utils/geoProxySecurity';

describe('validateGeoProxyQuery', () => {
  it('allows normal WFS/WMS query parameters with hyphens, dates, and negative values', () => {
    const params = new URLSearchParams([
      ['service', 'WFS'],
      ['request', 'GetFeature'],
      ['typeName', 'geonext:mobility_migration'],
      ['outputFormat', 'application/json'],
      ['maxFeatures', '50'],
      ['viewparams', 'province:CHIANG MAI;trip_date:2025-09-01;migration:migrate-out'],
      ['cql_filter', 'net_flow>=-6000 AND has_data=true'],
    ]);

    expect(validateGeoProxyQuery(params)).toBeNull();
  });

  it('rejects duplicate case-insensitive security-critical query parameters', () => {
    const dupTypeName = new URLSearchParams([
      ['typeName', 'geonext:thailand_provinces'],
      ['TYPENAME', 'geonext:mobility_density_grid'],
    ]);
    expect(validateGeoProxyQuery(dupTypeName)).toContain('typename');

    const dupMaxFeatures = new URLSearchParams([
      ['maxFeatures', '10'],
      ['MAXFEATURES', '99999'],
    ]);
    expect(validateGeoProxyQuery(dupMaxFeatures)).toContain('maxfeatures');

    const dupLayers = new URLSearchParams([
      ['layers', 'geonext:labels'],
      ['Layers', 'geonext:secret'],
    ]);
    expect(validateGeoProxyQuery(dupLayers)).toContain('layers');

    const dupCql = new URLSearchParams([
      ['cql_filter', 'has_data=true'],
      ['CQL_FILTER', '1=1'],
    ]);
    expect(validateGeoProxyQuery(dupCql)).toContain('cql_filter');

    const dupViewparams = new URLSearchParams([
      ['viewparams', 'province:LAMPHUN'],
      ['VIEWPARAMS', 'province:ALL'],
    ]);
    expect(validateGeoProxyQuery(dupViewparams)).toContain('viewparams');

    const dupServiceRequestCount = new URLSearchParams([
      ['service', 'WFS'],
      ['SERVICE', 'WMS'],
    ]);
    expect(validateGeoProxyQuery(dupServiceRequestCount)).toContain('service');

    const dupCount = new URLSearchParams([
      ['count', '10'],
      ['COUNT', '9999'],
    ]);
    expect(validateGeoProxyQuery(dupCount)).toContain('count');
  });

  it('rejects SQL comment tokens in viewparams and cql_filter', () => {
    const lineCommentViewparams = new URLSearchParams([
      ['viewparams', 'province:LAMPHUN;month:202510--drop'],
    ]);
    expect(validateGeoProxyQuery(lineCommentViewparams)).toContain('viewparams');

    const lineCommentCql = new URLSearchParams([
      ['cql_filter', 'density>=100--comment'],
    ]);
    expect(validateGeoProxyQuery(lineCommentCql)).toContain('cql_filter');

    const blockCommentCql = new URLSearchParams([
      ['cql_filter', 'density>=100 /* bypass */'],
    ]);
    expect(validateGeoProxyQuery(blockCommentCql)).toContain('cql_filter');

    const closingCommentCql = new URLSearchParams([
      ['cql_filter', 'density>=100 */'],
    ]);
    expect(validateGeoProxyQuery(closingCommentCql)).toContain('cql_filter');
  });
});

describe('resolveGeoProxyCacheControl', () => {
  it('returns public SWR Cache-Control for HTTP 200 OK responses', () => {
    expect(resolveGeoProxyCacheControl(200)).toBe(
      GEO_PROXY_SUCCESS_CACHE_CONTROL,
    );
    expect(resolveGeoProxyCacheControl(200)).toBe(
      'public, max-age=300, stale-while-revalidate=3600',
    );
    expect(
      resolveGeoProxyCacheControl(200, { isSatelliteTile: true }),
    ).toBe(GEO_PROXY_SATELLITE_CACHE_CONTROL);
    expect(
      resolveGeoProxyCacheControl(200, { isSatelliteTile: true }),
    ).toBe('public, max-age=604800, immutable');
  });

  it('returns no-store for all non-200 error responses', () => {
    for (const status of [400, 403, 404, 429, 499, 500, 502, 504]) {
      expect(resolveGeoProxyCacheControl(status)).toBe(
        GEO_PROXY_ERROR_CACHE_CONTROL,
      );
      expect(
        resolveGeoProxyCacheControl(status, { isSatelliteTile: true }),
      ).toBe('no-store');
      expect(resolveGeoProxyCacheControl(status)).toBe('no-store');
    }
  });
});

describe('parseSatelliteTilePath', () => {
  it('accepts strictly valid 5-segment tiles/satellite/{z}/{y}/{x} paths within z=0..18', () => {
    expect(parseSatelliteTilePath(['tiles', 'satellite', '0', '0', '0'])).toEqual({
      z: 0,
      y: 0,
      x: 0,
    });
    expect(
      parseSatelliteTilePath(['tiles', 'satellite', '14', '7321', '12695']),
    ).toEqual({ z: 14, y: 7321, x: 12695 });
    expect(
      parseSatelliteTilePath(['tiles', 'satellite', '18', '100', '200']),
    ).toEqual({ z: 18, y: 100, x: 200 });
  });

  it('rejects out-of-range zoom, non-numeric segments, path traversal, and wrong segment counts', () => {
    expect(parseSatelliteTilePath(['tiles', 'satellite', '19', '0', '0'])).toBeNull();
    expect(parseSatelliteTilePath(['tiles', 'satellite', '-1', '0', '0'])).toBeNull();
    expect(parseSatelliteTilePath(['tiles', 'satellite', '12', 'abc', '0'])).toBeNull();
    expect(parseSatelliteTilePath(['tiles', 'satellite', '12', '..', '0'])).toBeNull();
    expect(parseSatelliteTilePath(['tiles', 'satellite', '12', '10'])).toBeNull();
    expect(
      parseSatelliteTilePath(['tiles', 'satellite', '12', '10', '20', 'extra']),
    ).toBeNull();
    expect(parseSatelliteTilePath(['tiles', 'labels', '12', '10', '20'])).toBeNull();
  });
});

describe('resolveClientIp & normalizeClientIp', () => {
  it('validates IPv4, IPv6, and IPv4-mapped IPv6 while rejecting malformed values', () => {
    expect(normalizeClientIp('203.0.113.42')).toBe('203.0.113.42');
    expect(normalizeClientIp('::ffff:198.51.100.7')).toBe('198.51.100.7');
    expect(normalizeClientIp('2001:db8::1')).toBe('2001:db8::1');
    expect(normalizeClientIp('999.999.999.999')).toBeNull();
    expect(normalizeClientIp('127.0.0.1; DROP TABLE')).toBeNull();
    expect(normalizeClientIp('')).toBeNull();
  });

  it('ignores cf-connecting-ip unless trustCloudflareTunnel is enabled', () => {
    const headers = new Headers({
      'cf-connecting-ip': '203.0.113.10',
      'x-forwarded-for': '198.51.100.20, 127.0.0.1',
    });

    expect(resolveClientIp(headers)).toBe('198.51.100.20');
    expect(
      resolveClientIp(headers, { trustCloudflareTunnel: false }),
    ).toBe('198.51.100.20');
    expect(
      resolveClientIp(headers, { trustCloudflareTunnel: true }),
    ).toBe('203.0.113.10');
  });

  it('falls back safely through x-forwarded-for, x-real-ip, and local when headers are missing or invalid', () => {
    expect(
      resolveClientIp(
        new Headers({
          'cf-connecting-ip': 'not-an-ip',
          'x-forwarded-for': 'bad-value, 10.0.0.1',
          'x-real-ip': '192.0.2.55',
        }),
        { trustCloudflareTunnel: true },
      ),
    ).toBe('192.0.2.55');

    expect(resolveClientIp(new Headers())).toBe('local');
  });
});
