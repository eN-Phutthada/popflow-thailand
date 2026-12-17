import type { Map as MapLibreMap } from 'maplibre-gl';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  TravelRouteStats,
} from '../types/geo';
import {
  computeEntryExitByGender,
  computeFilteredPopulation,
} from './population';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvLine(cells: Array<string | number>): string {
  return cells.map(escapeCsvCell).join(',');
}

export function buildDistrictsCsv(
  districts: GeoServerDistrictProps[],
  filter: DemographicFilter,
): string {
  const metricFilter: DemographicFilter = {
    search: '',
    male: filter.male,
    female: filter.female,
    age0To14: filter.age0To14,
    age15To24: filter.age15To24,
    age25To59: filter.age25To59,
    age60Plus: filter.age60Plus,
  };

  const header = toCsvLine([
    'district_code',
    'district_th',
    'district_en',
    'province_th',
    'area_sqkm',
    'filtered_population',
    'total_population',
    'male_percent',
    'female_percent',
    'age_0_14_percent',
    'age_15_24_percent',
    'age_25_59_percent',
    'age_60_plus_percent',
    'daily_entry',
    'daily_exit',
    'net_flow',
  ]);

  const rows = [...districts]
    .sort(
      (a, b) =>
        computeFilteredPopulation(b, metricFilter) -
        computeFilteredPopulation(a, metricFilter),
    )
    .map((d) => {
      const filteredPop = computeFilteredPopulation(d, metricFilter);
      const ee = computeEntryExitByGender(d, metricFilter);
      return toCsvLine([
        d.csv_id || d.amp_code,
        d.amp_th,
        d.amp_en,
        d.pro_th,
        d.area_sqkm,
        filteredPop,
        d.population,
        d.male_percent,
        d.female_percent,
        d.age_0_14_percent,
        d.age_15_24_percent,
        d.age_25_59_percent,
        d.age_60_plus_percent,
        ee.entryTotal,
        ee.exitTotal,
        ee.netFlow,
      ]);
    });

  // Prefix UTF-8 BOM so Microsoft Excel renders Thai characters cleanly
  return `\uFEFF${[header, ...rows].join('\r\n')}`;
}

export function buildRoutesCsv(routes: TravelRouteStats[]): string {
  const header = toCsvLine([
    'route_id',
    'origin',
    'destination',
    'province_city',
    'filtered_commuters_per_day',
    'total_commuters_per_day',
    'peak_hour',
    'distance_km',
    'duration_min',
  ]);

  const rows = [...routes]
    .sort((a, b) => b.filteredCommuters - a.filteredCommuters)
    .map((r) =>
      toCsvLine([
        r.id,
        r.fromName,
        r.toName,
        r.city,
        r.filteredCommuters,
        r.commuters,
        r.peakHour,
        r.distanceKm,
        r.durationMin,
      ]),
    );

  return `\uFEFF${[header, ...rows].join('\r\n')}`;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/csv;charset=utf-8',
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function captureMapPng(
  map: MapLibreMap,
  filename: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    map.once('render', () => {
      try {
        const dataUrl = map.getCanvas().toDataURL('image/png');
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        resolve(true);
      } catch {
        resolve(false);
      }
    });
    map.triggerRepaint();
  });
}
