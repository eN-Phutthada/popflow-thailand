import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { DemographicFilter, GeoServerDistrictProps } from '../types/geo';
import {
  computeFilteredCountFromBreakdown,
  type MobilityRawBreakdown,
} from './population';

export interface HotspotProps extends MobilityRawBreakdown {
  hotspot_id?: string;
  province?: string;
  month?: string;
  hour?: number;
  tam_code?: string;
  amp_code?: string;
  amp_th?: string;
  pro_code?: string;
  pro_th?: string;
  lat: number;
  lng: number;
  density: number;
  raw_density?: number;
}

export interface HourlyTrendRawPoint extends MobilityRawBreakdown {
  hour: number;
  rawCount: number;
}

function normalizeHotspotFeature(
  feature: Feature<Geometry, HotspotProps>,
  fallbackLngLat: { lng: number; lat: number },
  filter: DemographicFilter,
): { key: string; hotspotData: HotspotProps } | null {
  const pt = feature?.properties;
  if (!feature || !pt) return null;

  const geomCoords =
    feature.geometry?.type === 'Point'
      ? (feature.geometry.coordinates as [number, number])
      : null;
  const lng = Number(pt.lng ?? geomCoords?.[0] ?? fallbackLngLat.lng);
  const lat = Number(pt.lat ?? geomCoords?.[1] ?? fallbackLngLat.lat);
  const rawDensity = Number(pt.density ?? 0);
  const liveDensity = computeFilteredCountFromBreakdown(rawDensity, pt, filter);
  const key = pt.hotspot_id ?? `${pt.province ?? 'GRID'}-${lat}-${lng}`;

  return {
    key,
    hotspotData: {
      ...pt,
      lng,
      lat,
      raw_density: rawDensity,
      density: liveDensity,
    },
  };
}

export function parseHotspotFeatureInfo(
  info: FeatureCollection<Geometry, HotspotProps>,
  fallbackLngLat: { lng: number; lat: number },
  filter: DemographicFilter,
  preferredHotspotId?: string,
): {
  key: string;
  hotspotData: HotspotProps;
  overlappingHotspots: HotspotProps[];
} | null {
  const features = info.features ?? [];
  const seenKeys = new Set<string>();
  const normalizedList: Array<{ key: string; hotspotData: HotspotProps }> = [];
  for (const f of features) {
    const item = normalizeHotspotFeature(f, fallbackLngLat, filter);
    if (!item || seenKeys.has(item.key)) continue;
    seenKeys.add(item.key);
    normalizedList.push(item);
  }
  if (normalizedList.length === 0) return null;

  normalizedList.sort(
    (a, b) => Number(b.hotspotData.density) - Number(a.hotspotData.density),
  );

  const chosen =
    (preferredHotspotId
      ? normalizedList.find(
          (item) => item.hotspotData.hotspot_id === preferredHotspotId,
        )
      : undefined) ?? normalizedList[0];

  return {
    key: chosen.key,
    hotspotData: chosen.hotspotData,
    overlappingHotspots: normalizedList.map((item) => item.hotspotData),
  };
}

function parseCsvRow(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current);
  return values;
}

export function parseDistrictsWfsCsv(
  csvText: string,
): FeatureCollection<Geometry, GeoServerDistrictProps> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter(Boolean);
  if (lines.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }

  const headers = parseCsvRow(lines[0]);
  const features: FeatureCollection<Geometry, GeoServerDistrictProps>['features'] =
    [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvRow(lines[i]);
    if (cols.length !== headers.length) continue;

    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = cols[j] ?? '';
    }

    const centerLng = Number(row.center_lng ?? 0);
    const centerLat = Number(row.center_lat ?? 0);
    const props: GeoServerDistrictProps = {
      fid: Number(row.fid) || i,
      tam_code: row.tam_code ?? '',
      amp_code: row.amp_code ?? '',
      pro_code: row.pro_code ?? '',
      tam_th: row.tam_th ?? '',
      amp_th: row.amp_th ?? '',
      pro_th: row.pro_th ?? '',
      tam_en: row.tam_en ?? '',
      amp_en: row.amp_en ?? '',
      pro_en: row.pro_en ?? '',
      area_sqkm: Number(row.area_sqkm ?? 0),
      has_data: row.has_data === 'true',
      ...(row.has_grid_data !== undefined
        ? { has_grid_data: row.has_grid_data === 'true' }
        : {}),
      ...(row.has_od_data !== undefined
        ? { has_od_data: row.has_od_data === 'true' }
        : {}),
      migration: row.migration ?? '',
      month: row.month ?? '',
      population: Number(row.population ?? 0),
      daily_entry: Number(row.daily_entry ?? 0),
      daily_exit: Number(row.daily_exit ?? 0),
      male_count: Number(row.male_count ?? 0),
      female_count: Number(row.female_count ?? 0),
      male_percent: Number(row.male_percent ?? 0),
      female_percent: Number(row.female_percent ?? 0),
      age_lessthan_18: Number(row.age_lessthan_18 ?? 0),
      age_18to25: Number(row.age_18to25 ?? 0),
      age_26to35: Number(row.age_26to35 ?? 0),
      age_36to45: Number(row.age_36to45 ?? 0),
      age_46to60: Number(row.age_46to60 ?? 0),
      age_morethan_60: Number(row.age_morethan_60 ?? 0),
      age_lessthan_18_percent: Number(row.age_lessthan_18_percent ?? 0),
      age_18to25_percent: Number(row.age_18to25_percent ?? 0),
      age_26to35_percent: Number(row.age_26to35_percent ?? 0),
      age_36to45_percent: Number(row.age_36to45_percent ?? 0),
      age_46to60_percent: Number(row.age_46to60_percent ?? 0),
      age_morethan_60_percent: Number(row.age_morethan_60_percent ?? 0),
      affordability_veryhigh: Number(row.affordability_veryhigh ?? 0),
      affordability_high: Number(row.affordability_high ?? 0),
      affordability_medium: Number(row.affordability_medium ?? 0),
      affordability_low: Number(row.affordability_low ?? 0),
      affordability_veryhigh_percent: Number(
        row.affordability_veryhigh_percent ?? 0,
      ),
      affordability_high_percent: Number(row.affordability_high_percent ?? 0),
      affordability_medium_percent: Number(
        row.affordability_medium_percent ?? 0,
      ),
      affordability_low_percent: Number(row.affordability_low_percent ?? 0),
      center_lng: centerLng,
      center_lat: centerLat,
    };

    features.push({
      type: 'Feature',
      id: row.FID || props.tam_code,
      geometry: {
        type: 'Point',
        coordinates: [centerLng, centerLat],
      },
      properties: props,
    });
  }

  return { type: 'FeatureCollection', features };
}

export function computeCollectionBbox(
  fc: FeatureCollection<Geometry, GeoServerDistrictProps>,
): [[number, number], [number, number]] | null {
  const hasDataFeatures = fc.features.filter((f) => f.properties?.has_data);
  const capitalFeatures = fc.features.filter((f) =>
    String(f.properties?.amp_code ?? '').endsWith('01'),
  );
  const targetFeatures =
    hasDataFeatures.length > 0
      ? hasDataFeatures
      : capitalFeatures.length > 0
        ? capitalFeatures
        : fc.features;

  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visitRing = (ring: number[][]) => {
    for (const pt of ring) {
      if (pt[0] < minLng) minLng = pt[0];
      if (pt[1] < minLat) minLat = pt[1];
      if (pt[0] > maxLng) maxLng = pt[0];
      if (pt[1] > maxLat) maxLat = pt[1];
    }
  };

  for (const f of targetFeatures) {
    if (f.geometry?.type === 'Polygon') {
      visitRing(f.geometry.coordinates[0] ?? []);
    } else if (f.geometry?.type === 'MultiPolygon') {
      for (const poly of f.geometry.coordinates) {
        visitRing(poly[0] ?? []);
      }
    } else if (
      f.properties.center_lng !== undefined &&
      f.properties.center_lat !== undefined
    ) {
      const lng = Number(f.properties.center_lng);
      const lat = Number(f.properties.center_lat);
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        if (lng < minLng) minLng = lng;
        if (lat < minLat) minLat = lat;
        if (lng > maxLng) maxLng = lng;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  if (!Number.isFinite(minLng)) return null;
  const padLng = maxLng - minLng < 0.35 ? 0.03 : 0.08;
  const padLat = maxLat - minLat < 0.35 ? 0.03 : 0.08;
  return [
    [minLng - padLng, minLat - padLat],
    [maxLng + padLng, maxLat + padLat],
  ];
}

function computePolygonCenter(geometry: Geometry): [number, number] | null {
  const ring =
    geometry.type === 'Polygon'
      ? geometry.coordinates[0]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates[0]?.[0]
        : null;
  if (!ring || ring.length === 0) return null;

  let sumLng = 0;
  let sumLat = 0;
  for (const pt of ring) {
    sumLng += pt[0];
    sumLat += pt[1];
  }
  return [sumLng / ring.length, sumLat / ring.length];
}

export function normalizeDistrictsCollection(
  fc: FeatureCollection<Geometry, GeoServerDistrictProps>,
): FeatureCollection<Geometry, GeoServerDistrictProps> {
  return {
    ...fc,
    features: fc.features.map((f) => {
      const hasCenter =
        f.properties.center_lng !== undefined &&
        f.properties.center_lat !== undefined;
      const center = hasCenter
        ? null
        : f.geometry
          ? computePolygonCenter(f.geometry)
          : null;
      return {
        ...f,
        properties: {
          ...f.properties,
          center_lng: hasCenter ? Number(f.properties.center_lng) : center?.[0],
          center_lat: hasCenter ? Number(f.properties.center_lat) : center?.[1],
        },
      };
    }),
  };
}
