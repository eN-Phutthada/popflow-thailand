import { describe, expect, it } from 'vitest';
import {
  GEO_PROXY_ERROR_CACHE_CONTROL,
  GEO_PROXY_SUCCESS_CACHE_CONTROL,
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
  });

  it('returns no-store for all non-200 error responses', () => {
    for (const status of [400, 403, 404, 429, 499, 500, 502, 504]) {
      expect(resolveGeoProxyCacheControl(status)).toBe(
        GEO_PROXY_ERROR_CACHE_CONTROL,
      );
      expect(resolveGeoProxyCacheControl(status)).toBe('no-store');
    }
  });
});
