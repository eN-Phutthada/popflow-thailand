import { describe, expect, it } from 'vitest';
import { en } from '../../app/i18n/dictionaries/en';
import { th } from '../../app/i18n/dictionaries/th';
import {
  formatAmphoeName,
  formatDistrictContext,
  formatHourLabel,
  formatMobilityMonth,
  formatProvinceByCode,
  formatProvinceFromRaw,
  formatProvinceName,
  formatSubdistrictName,
  formatTripDate,
  getEntryExitModeLabel,
  getMigrationTypeLabel,
  resolveGeoserverErrorMessage,
} from '../../app/i18n/formatters';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectKeys(value as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

function assertNonEmptyValues(obj: Record<string, unknown>, prefix = ''): void {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      assertNonEmptyValues(value as Record<string, unknown>, path);
    } else if (typeof value === 'string') {
      expect(value.trim().length, `Empty string at ${path}`).toBeGreaterThan(0);
    } else {
      expect(typeof value, `Expected function at ${path}`).toBe('function');
    }
  }
}

describe('i18n dictionaries', () => {
  it('keeps identical key structures between TH and EN dictionaries', () => {
    const thKeys = collectKeys(th as unknown as Record<string, unknown>);
    const enKeys = collectKeys(en as unknown as Record<string, unknown>);
    expect(enKeys).toEqual(thKeys);
  });

  it('has non-empty translations for all TH and EN entries', () => {
    assertNonEmptyValues(th as unknown as Record<string, unknown>);
    assertNonEmptyValues(en as unknown as Record<string, unknown>);
  });
});

describe('i18n formatters', () => {
  it('formats mobility months in Thai Buddhist Era and English CE', () => {
    expect(formatMobilityMonth('Oct-25', 'th')).toBe('ต.ค. 68');
    expect(formatMobilityMonth('Oct-25', 'en')).toBe('Oct 2025');
    expect(formatMobilityMonth('202510', 'th')).toBe('ต.ค. 68');
    expect(formatMobilityMonth('202510', 'en')).toBe('Oct 2025');
  });

  it('formats trip dates and hour labels for TH and EN', () => {
    expect(formatTripDate('2025-09-01', 'th')).toBe('1 ก.ย. 68');
    expect(formatTripDate('2025-09-01', 'en')).toBe('1 Sep 2025');
    expect(formatHourLabel(8, 'th')).toBe('08:00 น.');
    expect(formatHourLabel(8, 'en')).toBe('08:00');
  });

  it('formats provinces, amphoe, and subdistricts for TH and EN', () => {
    expect(formatProvinceByCode('50', 'th')).toBe('เชียงใหม่');
    expect(formatProvinceByCode('50', 'en')).toBe('Chiang Mai');
    expect(formatProvinceFromRaw('ROI ET', 'th')).toBe('ร้อยเอ็ด');
    expect(formatProvinceFromRaw('ROI ET', 'en')).toBe('Roi Et');
    expect(
      formatProvinceName(
        { pro_code: '51', pro_th: 'ลำพูน', pro_en: 'Lamphun' },
        'en',
      ),
    ).toBe('Lamphun');

    const sample = {
      tam_th: 'สุเทพ',
      tam_en: 'Suthep',
      amp_th: 'เมืองเชียงใหม่',
      amp_en: 'Mueang Chiang Mai',
      pro_th: 'เชียงใหม่',
      pro_en: 'Chiang Mai',
    };
    expect(formatSubdistrictName(sample, 'th')).toBe('ต.สุเทพ');
    expect(formatSubdistrictName(sample, 'en')).toBe('Suthep');
    expect(formatAmphoeName(sample, 'th')).toBe('อ.เมืองเชียงใหม่');
    expect(formatAmphoeName(sample, 'en')).toBe('Mueang Chiang Mai');
    expect(formatDistrictContext(sample, 'th')).toBe(
      'อ.เมืองเชียงใหม่ • เชียงใหม่',
    );
    expect(formatDistrictContext(sample, 'en')).toBe(
      'Mueang Chiang Mai • Chiang Mai',
    );
  });

  it('resolves migration labels and geoserver error keys in both locales', () => {
    expect(getEntryExitModeLabel('net', 'th')).toBe('สุทธิ (เข้า − ออก)');
    expect(getEntryExitModeLabel('net', 'en')).toBe('Net (In − Out)');
    expect(getMigrationTypeLabel('migrate-in', 'en')).toBe('Inbound');
    expect(resolveGeoserverErrorMessage('geoserver_unreachable', th)).toBe(
      th.banners.geoserverUnreachable,
    );
    expect(resolveGeoserverErrorMessage('geoserver_unreachable', en)).toBe(
      en.banners.geoserverUnreachable,
    );
    expect(resolveGeoserverErrorMessage(null, en)).toBeNull();
  });
});
