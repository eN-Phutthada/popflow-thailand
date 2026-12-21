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
    ...filter,
    search: '',
  };

  const header = toCsvLine([
    'tam_code',
    'subdistrict_th',
    'district_th',
    'province_th',
    'migration',
    'month',
    'area_sqkm',
    'filtered_population',
    'total_population',
    'male_percent',
    'female_percent',
    'age_lessthan_18_percent',
    'age_18to25_percent',
    'age_26to35_percent',
    'age_36to45_percent',
    'age_46to60_percent',
    'age_morethan_60_percent',
    'affordability_veryhigh_percent',
    'affordability_high_percent',
    'affordability_medium_percent',
    'affordability_low_percent',
    'daily_entry',
    'daily_exit',
    'net_flow',
  ]);

  const rows = [...districts]
    .filter((d) => d.has_data)
    .sort(
      (a, b) =>
        computeFilteredPopulation(b, metricFilter) -
        computeFilteredPopulation(a, metricFilter),
    )
    .map((d) => {
      const filteredPop = computeFilteredPopulation(d, metricFilter);
      const ee = computeEntryExitByGender(d, metricFilter);
      return toCsvLine([
        d.tam_code,
        d.tam_th,
        d.amp_th,
        d.pro_th,
        d.migration,
        d.month,
        d.area_sqkm,
        filteredPop,
        d.population,
        d.male_percent,
        d.female_percent,
        d.age_lessthan_18_percent,
        d.age_18to25_percent,
        d.age_26to35_percent,
        d.age_36to45_percent,
        d.age_46to60_percent,
        d.age_morethan_60_percent,
        d.affordability_veryhigh_percent,
        d.affordability_high_percent,
        d.affordability_medium_percent,
        d.affordability_low_percent,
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
    'province',
    'hour',
    'filtered_trips',
    'total_trips',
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
        r.peakHour,
        r.filteredCommuters,
        r.commuters,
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
