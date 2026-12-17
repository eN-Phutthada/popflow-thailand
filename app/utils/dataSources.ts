export type DayTypeFilter = 'all' | 'weekday' | 'weekend';

export interface DataTimeFilter {
  dayType: DayTypeFilter;
  /** 'all' | 'morning' | 'midday' | 'evening' | '00'..'23' */
  timeSlot: string;
}

export const DEFAULT_DATA_TIME_FILTER: DataTimeFilter = {
  dayType: 'all',
  timeSlot: 'all',
};

export interface DataSourceMeta {
  provider: string;
  label: string;
  isEstimated: boolean;
}

/**
 * Central data source metadata.
 * Switch `ACTIVE_DATA_SOURCE_MODE` to `'ais'` once AIS PostGIS views are live.
 */
export const ACTIVE_DATA_SOURCE_MODE: 'current' | 'ais' = 'current';

export const DATA_SOURCES: Record<
  'current' | 'ais',
  Record<'districts' | 'hotspots' | 'travel' | 'entryExit', DataSourceMeta>
> = {
  current: {
    districts: {
      provider: 'HDX Thailand',
      label: 'HDX Thailand Subnational Population (2023)',
      isEstimated: false,
    },
    hotspots: {
      provider: 'Meta / CIESIN',
      label: 'Meta / CIESIN HRSL 2020 ปรับเทียบประชากรปี 2023',
      isEstimated: true,
    },
    travel: {
      provider: 'OSRM / OSM',
      label: 'แบบจำลองเส้นทางหลัก (OSRM / OSM)',
      isEstimated: true,
    },
    entryExit: {
      provider: 'Model',
      label: 'ค่าประมาณการจากแบบจำลอง (ประชากร 2023, HRSL, เส้นทางหลัก)',
      isEstimated: true,
    },
  },
  ais: {
    districts: {
      provider: 'AIS Mobility',
      label: 'AIS Mobility & Footfall Data',
      isEstimated: false,
    },
    hotspots: {
      provider: 'AIS Mobility',
      label: 'AIS Cell/Grid Footfall Density (PDPA Aggregated)',
      isEstimated: false,
    },
    travel: {
      provider: 'AIS OD Matrix',
      label: 'AIS Origin–Destination Mobility Corridors',
      isEstimated: false,
    },
    entryExit: {
      provider: 'AIS OD Matrix',
      label: 'AIS ข้อมูลเข้า–ออกเขตจริงจากเครือข่ายมือถือ',
      isEstimated: false,
    },
  },
};

export function getActiveDataSources() {
  return DATA_SOURCES[ACTIVE_DATA_SOURCE_MODE];
}

const VALID_DAY_TYPES = new Set<string>(['all', 'weekday', 'weekend']);
const VALID_TIME_SLOT_RE = /^(all|morning|midday|evening|[01][0-9]|2[0-3])$/;

/**
 * Formats GeoServer `viewparams` string (`day_type:...;time_slot:...`)
 * only when a non-default slice is requested (or `force = true`).
 */
export function buildGeoServerViewParams(
  timeFilter: DataTimeFilter = DEFAULT_DATA_TIME_FILTER,
  force = false,
): string | null {
  const dayType = VALID_DAY_TYPES.has(timeFilter.dayType)
    ? timeFilter.dayType
    : 'all';
  const timeSlot = VALID_TIME_SLOT_RE.test(timeFilter.timeSlot)
    ? timeFilter.timeSlot
    : 'all';

  if (!force && dayType === 'all' && timeSlot === 'all') {
    return null;
  }
  return `day_type:${dayType};time_slot:${timeSlot}`;
}
