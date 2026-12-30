import { describe, expect, it } from 'vitest';
import { DEFAULT_MOBILITY_SLICE } from '../../app/utils/dataSources';
import {
  buildDistrictAtPointWfsUrl,
  buildDistrictMonthlyWfsUrl,
  buildHotspotByIdWfsUrl,
  buildHotspotHourlyWfsUrl,
  buildHotspotNearPointWfsUrl,
  buildLabelsTileUrl,
  buildRouteHourlyWfsUrl,
  buildSingleSubdistrictHighlightWfsUrl,
  buildTopHotspotsWfsUrl,
  resolveSatelliteTileUrl,
} from '../../app/utils/geoserverUrls';
import { DEFAULT_DEMOGRAPHIC_FILTER } from '../../app/utils/population';

describe('geoserverUrls', () => {
  it('builds labels tile URL with scoped CQL filter and locale env for TH and EN', () => {
    const singleTh = buildLabelsTileUrl('50');
    expect(singleTh).toContain('buffer=128');
    expect(singleTh).toContain('env=lang:th');
    expect(singleTh).toContain('cql_filter=');
    expect(decodeURIComponent(singleTh)).toContain(
      "pro_code='50';pro_code='50';pro_code='50'",
    );

    const singleEn = buildLabelsTileUrl('50', 'en');
    expect(singleEn).toContain('buffer=128');
    expect(singleEn).toContain('env=lang:en');
    expect(decodeURIComponent(singleEn)).toContain(
      "pro_code='50';pro_code='50';pro_code='50'",
    );

    const all = buildLabelsTileUrl('ALL', 'th');
    expect(all).toContain('env=lang:th');
    expect(decodeURIComponent(all)).toContain("pro_code IN ('50','51','45')");
  });

  it('builds top hotspots WFS URL with demographic viewparams and minDensity CQL', () => {
    const url = buildTopHotspotsWfsUrl(
      '51',
      300,
      { ...DEFAULT_MOBILITY_SLICE, hour: 14 },
      { ...DEFAULT_DEMOGRAPHIC_FILTER, female: false },
    );
    expect(url).toContain('maxFeatures=10');
    expect(url).toContain('sortBy=density+D');
    expect(url).toContain('cql_filter=density%3E%3D300');
    expect(url).toContain('f%3A0');
    expect(url).toContain('hour%3A14');
  });

  it('builds spatial point lookup WFS URLs for hotspots and districts', () => {
    const nearUrl = buildHotspotNearPointWfsUrl(
      '51',
      18.575,
      99.008,
      DEFAULT_MOBILITY_SLICE,
    );
    expect(nearUrl).toContain('maxFeatures=20');
    expect(decodeURIComponent(nearUrl)).toContain('BBOX(geom,');

    const atPointUrl = buildDistrictAtPointWfsUrl(
      'ALL',
      18.7883,
      98.9853,
      DEFAULT_MOBILITY_SLICE,
      'migrate-in',
    );
    expect(atPointUrl).toContain('maxFeatures=1');
    const parsedAtPoint = new URL(atPointUrl, 'http://localhost');
    expect(parsedAtPoint.searchParams.get('cql_filter')).toBe(
      'INTERSECTS(geom, POINT(98.98530 18.78830)) AND has_data=true',
    );
    expect(atPointUrl).toContain('migration%3Amigrate-in');
  });

  it('escapes single quotes in buildHotspotByIdWfsUrl and builds trend/highlight URLs', () => {
    const byId = buildHotspotByIdWfsUrl(
      '51',
      "grid'123",
      DEFAULT_MOBILITY_SLICE,
    );
    expect(byId).toContain('maxFeatures=1');
    expect(decodeURIComponent(byId)).toContain("hotspot_id='grid''123'");

    const hotspotHourly = buildHotspotHourlyWfsUrl('51', 'G-01', '202510');
    expect(hotspotHourly).toContain('typeName=geonext%3Amobility_grid_hourly');
    expect(hotspotHourly).toContain('grid_id%3AG-01');

    const routeHourly = buildRouteHourlyWfsUrl('50', 'R-99', '2025-09-01');
    expect(routeHourly).toContain('typeName=geonext%3Amobility_od_hourly');
    expect(routeHourly).toContain('route_id%3AR-99');

    const highlight = buildSingleSubdistrictHighlightWfsUrl(
      '500101',
      DEFAULT_MOBILITY_SLICE,
      'present',
    );
    expect(decodeURIComponent(highlight)).toContain("tam_code='500101'");

    const monthly = buildDistrictMonthlyWfsUrl('500101', 'migrate-out');
    expect(monthly).toContain('typeName=geonext%3Amobility_migration_monthly');
    expect(monthly).toContain('tam_code%3A500101%3Bmigration%3Amigrate-out');
  });

  it('resolves default Nginx-cached satellite tile URL and respects explicit env override', () => {
    expect(resolveSatelliteTileUrl(undefined)).toBe(
      '/api/geo/tiles/satellite/{z}/{y}/{x}',
    );
    expect(resolveSatelliteTileUrl('   ')).toBe(
      '/api/geo/tiles/satellite/{z}/{y}/{x}',
    );
    expect(
      resolveSatelliteTileUrl(
        'https://example.com/sat/{z}/{y}/{x}.jpg',
      ),
    ).toBe('https://example.com/sat/{z}/{y}/{x}.jpg');
  });
});
