export interface DataSourceMeta {
  provider: string;
  label: string;
  isEstimated: boolean;
}

export const MOBILITY_DATA_SOURCES: Record<
  'districts' | 'hotspots' | 'travel' | 'entryExit',
  DataSourceMeta
> = {
  districts: {
    provider: 'Mobility DB',
    label: 'Mobility DB — การย้ายถิ่นและโครงสร้างประชากรรายตำบล',
    isEstimated: false,
  },
  hotspots: {
    provider: 'Mobility DB',
    label: 'Mobility DB — ความหนาแน่นระดับ Grid รายชั่วโมง',
    isEstimated: false,
  },
  travel: {
    provider: 'Mobility DB',
    label: 'Mobility DB — เส้นทางการเดินทาง Origin–Destination รายชั่วโมง',
    isEstimated: false,
  },
  entryExit: {
    provider: 'Mobility DB',
    label: 'Mobility DB — เปรียบเทียบย้ายเข้า (migrate-in) กับย้ายออก (migrate-out) รายตำบล',
    isEstimated: false,
  },
};

export type MigrationType =
  | 'present'
  | 'migrate-in'
  | 'migrate-inzone'
  | 'migrate-out'
  | 'notmigrate';

export type EntryExitViewMode =
  | 'net'
  | 'migrate-in'
  | 'migrate-inzone'
  | 'migrate-out'
  | 'notmigrate';

export type AffordabilityTier =
  | 'all'
  | 'veryhigh'
  | 'high'
  | 'medium'
  | 'low';

export interface MobilitySliceState {
  hour: number;
  tripDate: string;
  densityMonth: string;
  migrationMonth: string;
  migrationType: MigrationType;
  entryExitMode: EntryExitViewMode;
}

export const DEFAULT_MOBILITY_SLICE: MobilitySliceState = {
  hour: 8,
  tripDate: '2025-09-01',
  densityMonth: '202510',
  migrationMonth: 'Oct-25',
  migrationType: 'present',
  entryExitMode: 'net',
};

export const MOBILITY_PROVINCE_MAP: Record<string, string> = {
  '50': 'CHIANG MAI',
  '51': 'LAMPHUN',
  '45': 'ROI ET',
};

export const MOBILITY_PROVINCE_CODE_BY_EN: Record<string, string> = {
  'CHIANG MAI': '50',
  LAMPHUN: '51',
  'ROI ET': '45',
};

export const MOBILITY_PROVINCE_TH_MAP: Record<string, string> = {
  'CHIANG MAI': 'เชียงใหม่',
  LAMPHUN: 'ลำพูน',
  'ROI ET': 'ร้อยเอ็ด',
};

const THAI_SHORT_MONTHS: Record<string, string> = {
  Jan: 'ม.ค.',
  Feb: 'ก.พ.',
  Mar: 'มี.ค.',
  Apr: 'เม.ย.',
  May: 'พ.ค.',
  Jun: 'มิ.ย.',
  Jul: 'ก.ค.',
  Aug: 'ส.ค.',
  Sep: 'ก.ย.',
  Oct: 'ต.ค.',
  Nov: 'พ.ย.',
  Dec: 'ธ.ค.',
};

const THAI_MONTH_BY_NUM: Record<string, string> = {
  '01': 'ม.ค.',
  '02': 'ก.พ.',
  '03': 'มี.ค.',
  '04': 'เม.ย.',
  '05': 'พ.ค.',
  '06': 'มิ.ย.',
  '07': 'ก.ค.',
  '08': 'ส.ค.',
  '09': 'ก.ย.',
  '10': 'ต.ค.',
  '11': 'พ.ย.',
  '12': 'ธ.ค.',
};

export function formatMobilityProvinceTh(name?: string): string {
  if (!name) return '';
  return MOBILITY_PROVINCE_TH_MAP[name.toUpperCase()] ?? name;
}

export function formatMobilityMonthTh(value?: string): string {
  if (!value) return '';
  const monYear = value.match(/^([A-Za-z]{3})-(\d{2})$/);
  if (monYear) {
    const thMon = THAI_SHORT_MONTHS[monYear[1]] ?? monYear[1];
    const beYearShort = String((2000 + Number(monYear[2]) + 543) % 100).padStart(
      2,
      '0',
    );
    return `${thMon} ${beYearShort}`;
  }
  const yyyymm = value.match(/^(\d{4})(\d{2})$/);
  if (yyyymm) {
    const thMon = THAI_MONTH_BY_NUM[yyyymm[2]] ?? yyyymm[2];
    const beYearShort = String((Number(yyyymm[1]) + 543) % 100).padStart(2, '0');
    return `${thMon} ${beYearShort}`;
  }
  return value;
}

export const MOBILITY_MONTHS = [
  'Nov-24',
  'Dec-24',
  'Jan-25',
  'Feb-25',
  'Mar-25',
  'Apr-25',
  'May-25',
  'Jun-25',
  'Jul-25',
  'Aug-25',
  'Sep-25',
  'Oct-25',
] as const;

export const MIGRATION_TYPE_LABELS: Record<MigrationType, string> = {
  present: 'ประชากรในพื้นที่ (ไม่ย้าย + ย้ายเข้า + ย้ายในเขต)',
  'migrate-in': 'ย้ายเข้า',
  'migrate-inzone': 'ย้ายในเขต',
  'migrate-out': 'ย้ายออก',
  notmigrate: 'ไม่ย้าย / พำนักประจำ',
};

export const ENTRY_EXIT_MODE_LABELS: Record<EntryExitViewMode, string> = {
  net: 'สุทธิ (เข้า − ออก)',
  'migrate-in': 'ย้ายเข้า',
  'migrate-inzone': 'ย้ายในเขต',
  'migrate-out': 'ย้ายออก',
  notmigrate: 'ไม่ย้าย / พำนักประจำ',
};

export interface ProvinceLayerAvailability {
  migration: boolean;
  densityGrid: boolean;
  odTrips: boolean;
}

export const MOBILITY_LAYER_AVAILABILITY: Record<string, ProvinceLayerAvailability> = {
  '50': { migration: true, densityGrid: false, odTrips: true },
  '51': { migration: false, densityGrid: true, odTrips: true },
  '45': { migration: true, densityGrid: false, odTrips: true },
  ALL: { migration: true, densityGrid: true, odTrips: true },
};

export function proCodeToMobilityProvince(proCode: string): string {
  if (!proCode || proCode === 'ALL') return 'ALL';
  return MOBILITY_PROVINCE_MAP[proCode] ?? 'ALL';
}
