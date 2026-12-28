import type { GeoServerDistrictProps, ProvinceOption } from '../types/geo';
import {
  ENTRY_EXIT_MODE_LABELS,
  type EntryExitViewMode,
  formatMobilityMonthTh,
  formatMobilityProvinceTh,
  MIGRATION_TYPE_LABELS,
  type MigrationType,
} from '../utils/dataSources';
import type { Dictionary, GeoserverErrorKey, Locale } from './types';

const PROVINCE_LABELS_BY_CODE: Record<string, { th: string; en: string }> = {
  '50': { th: 'เชียงใหม่', en: 'Chiang Mai' },
  '51': { th: 'ลำพูน', en: 'Lamphun' },
  '45': { th: 'ร้อยเอ็ด', en: 'Roi Et' },
  ALL: { th: 'ทุกจังหวัด', en: 'All Provinces' },
};

const PROVINCE_EN_BY_RAW: Record<string, string> = {
  'CHIANG MAI': 'Chiang Mai',
  LAMPHUN: 'Lamphun',
  'ROI ET': 'Roi Et',
};

const EN_SHORT_MONTHS_BY_NUM: Record<string, string> = {
  '01': 'Jan',
  '02': 'Feb',
  '03': 'Mar',
  '04': 'Apr',
  '05': 'May',
  '06': 'Jun',
  '07': 'Jul',
  '08': 'Aug',
  '09': 'Sep',
  '10': 'Oct',
  '11': 'Nov',
  '12': 'Dec',
};

const TH_SHORT_MONTHS_BY_NUM: Record<string, string> = {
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

const ENTRY_EXIT_MODE_LABELS_EN: Record<EntryExitViewMode, string> = {
  net: 'Net (In − Out)',
  'migrate-in': 'Inbound',
  'migrate-inzone': 'In-zone Move',
  'migrate-out': 'Outbound',
  notmigrate: 'Resident / Non-migrant',
};

const MIGRATION_TYPE_LABELS_EN: Record<MigrationType, string> = {
  present: 'Present Population (Resident + Inbound + In-zone)',
  'migrate-in': 'Inbound',
  'migrate-inzone': 'In-zone Move',
  'migrate-out': 'Outbound',
  notmigrate: 'Resident / Non-migrant',
};

const MIGRATION_SOURCE_SHORT_LABELS: Record<
  MigrationType,
  { th: string; en: string }
> = {
  present: { th: 'ประชากรแฝง', en: 'Present Population' },
  'migrate-in': { th: 'ย้ายเข้า', en: 'Inbound' },
  'migrate-inzone': { th: 'ย้ายในเขต', en: 'In-zone Move' },
  'migrate-out': { th: 'ย้ายออก', en: 'Outbound' },
  notmigrate: { th: 'ไม่ย้ายถิ่น', en: 'Resident' },
};

export function toTitleCase(text: string): string {
  if (!text) return text;
  if (!/[A-Z]/.test(text) || text !== text.toUpperCase()) {
    return text;
  }
  return text
    .toLowerCase()
    .replace(
      /(^|[\s\-/(.])([a-z])/g,
      (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`,
    );
}

export function formatProvinceByCode(proCode: string, locale: Locale): string {
  const entry = PROVINCE_LABELS_BY_CODE[proCode];
  if (entry) return entry[locale];
  return proCode;
}

export function formatProvinceName(
  province: Pick<ProvinceOption, 'pro_code' | 'pro_th' | 'pro_en'>,
  locale: Locale,
): string {
  if (locale === 'en') {
    return (
      (province.pro_en ? toTitleCase(province.pro_en) : '') ||
      formatProvinceByCode(province.pro_code, 'en') ||
      province.pro_th
    );
  }
  return (
    province.pro_th ||
    formatProvinceByCode(province.pro_code, 'th') ||
    province.pro_en
  );
}

export function formatProvinceFromRaw(
  rawName: string | undefined,
  locale: Locale,
): string {
  if (!rawName) return '';
  if (locale === 'th') return formatMobilityProvinceTh(rawName);
  return PROVINCE_EN_BY_RAW[rawName.toUpperCase()] ?? toTitleCase(rawName);
}

export function formatSubdistrictName(
  district: Pick<GeoServerDistrictProps, 'tam_th' | 'tam_en'>,
  locale: Locale,
): string {
  if (locale === 'en') {
    return district.tam_en ? toTitleCase(district.tam_en) : district.tam_th;
  }
  return `ต.${district.tam_th}`;
}

export function formatAmphoeName(
  district: Pick<GeoServerDistrictProps, 'amp_th' | 'amp_en'>,
  locale: Locale,
): string {
  if (locale === 'en') {
    return district.amp_en ? toTitleCase(district.amp_en) : district.amp_th;
  }
  return `อ.${district.amp_th}`;
}

export function formatDistrictContext(
  district: Pick<GeoServerDistrictProps, 'amp_th' | 'amp_en' | 'pro_th' | 'pro_en'>,
  locale: Locale,
): string {
  const amp = formatAmphoeName(district, locale);
  const prov =
    locale === 'en'
      ? district.pro_en
        ? toTitleCase(district.pro_en)
        : district.pro_th
      : district.pro_th || district.pro_en;
  return `${amp} • ${prov}`;
}

export function formatMobilityMonth(
  value: string | undefined,
  locale: Locale,
): string {
  if (!value) return '';
  if (locale === 'th') return formatMobilityMonthTh(value);
  const monYear = value.match(/^([A-Za-z]{3})-(\d{2})$/);
  if (monYear) {
    return `${monYear[1]} 20${monYear[2]}`;
  }
  const yyyymm = value.match(/^(\d{4})(\d{2})$/);
  if (yyyymm) {
    const enMon = EN_SHORT_MONTHS_BY_NUM[yyyymm[2]] ?? yyyymm[2];
    return `${enMon} ${yyyymm[1]}`;
  }
  return value;
}

export function formatMobilityMonthCompact(
  value: string | undefined,
  locale: Locale,
): string {
  if (!value) return '';
  if (locale === 'th') return formatMobilityMonthTh(value);
  const monYear = value.match(/^([A-Za-z]{3})-(\d{2})$/);
  if (monYear) {
    return `${monYear[1]} '${monYear[2]}`;
  }
  const yyyymm = value.match(/^(\d{4})(\d{2})$/);
  if (yyyymm) {
    const enMon = EN_SHORT_MONTHS_BY_NUM[yyyymm[2]] ?? yyyymm[2];
    return `${enMon} '${yyyymm[1].slice(-2)}`;
  }
  return value;
}

export function formatTripDate(isoDate: string, locale: Locale): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthNum = match[2];
  const day = Number(match[3]);
  if (locale === 'en') {
    const mon = EN_SHORT_MONTHS_BY_NUM[monthNum] ?? monthNum;
    return `${day} ${mon} ${year}`;
  }
  const thMon = TH_SHORT_MONTHS_BY_NUM[monthNum] ?? monthNum;
  const beShort = String((year + 543) % 100).padStart(2, '0');
  return `${day} ${thMon} ${beShort}`;
}

export function formatHourLabel(hour: number, locale: Locale): string {
  const hh = String(hour).padStart(2, '0');
  return locale === 'th' ? `${hh}:00 น.` : `${hh}:00`;
}

export function formatHourRangeLabel(hour: number, locale: Locale): string {
  const start = String(hour).padStart(2, '0');
  const end = String((hour + 1) % 24).padStart(2, '0');
  return locale === 'th' ? `${start}:00 – ${end}:00 น.` : `${start}:00 – ${end}:00`;
}

export function resolveSubdistrictNameByRaw(
  rawName: string,
  districts: readonly Pick<GeoServerDistrictProps, 'tam_th' | 'tam_en'>[],
  locale: Locale,
): string {
  if (locale !== 'en' || !rawName) return rawName;
  const matched = districts.find(
    (d) => d.tam_th === rawName || d.tam_en === rawName,
  );
  return toTitleCase(matched?.tam_en || rawName);
}

export function getEntryExitModeLabel(
  mode: EntryExitViewMode,
  locale: Locale,
): string {
  return locale === 'en'
    ? ENTRY_EXIT_MODE_LABELS_EN[mode]
    : ENTRY_EXIT_MODE_LABELS[mode];
}

export function getMigrationTypeLabel(
  type: MigrationType,
  locale: Locale,
): string {
  return locale === 'en'
    ? MIGRATION_TYPE_LABELS_EN[type]
    : MIGRATION_TYPE_LABELS[type];
}

export function getMigrationSourceShortLabel(
  type: MigrationType,
  locale: Locale,
): string {
  const entry = MIGRATION_SOURCE_SHORT_LABELS[type];
  if (entry) return entry[locale];
  return type;
}

export function resolveGeoserverErrorMessage(
  rawError: string | null,
  t: Dictionary,
): string | null {
  if (!rawError) return null;
  const keyMap: Record<GeoserverErrorKey, string> = {
    geoserver_unreachable: t.banners.geoserverUnreachable,
    province_load_failed: t.banners.provinceLoadFailed,
    routes_load_failed: t.banners.routesLoadFailed,
  };
  if (rawError in keyMap) {
    return keyMap[rawError as GeoserverErrorKey];
  }
  return rawError;
}
