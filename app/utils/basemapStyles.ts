import type { LayerSpecification } from 'maplibre-gl';

export const BASEMAP_PMTILES_URL =
  process.env.NEXT_PUBLIC_BASEMAP_PMTILES_URL ?? '';

export const BASEMAP_VECTOR_SOURCE_ID = 'basemap-vector';

/**
 * Protomaps v4 vector layers styled for Light Minimal and Dark Minimal themes.
 * Uses OpenStreetMap (ODbL) data from a self-hosted .pmtiles archive.
 */
export function buildBasemapVectorLayers(
  initialMode: 'light' | 'dark' | 'satellite',
): LayerSpecification[] {
  const lightVis = initialMode === 'light' ? 'visible' : 'none';
  const darkVis = initialMode === 'dark' ? 'visible' : 'none';

  return [
    // --- Light Minimal Vector Layers ---
    {
      id: 'basemap-light-earth',
      type: 'fill',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'earth',
      layout: { visibility: lightVis },
      paint: { 'fill-color': '#f4f4f5' },
    },
    {
      id: 'basemap-light-landuse',
      type: 'fill',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'landuse',
      layout: { visibility: lightVis },
      paint: {
        'fill-color': [
          'match',
          ['get', 'kind'],
          ['park', 'forest', 'garden', 'wood', 'grass'],
          '#e8f3ea',
          ['urban_area', 'residential', 'commercial', 'industrial'],
          '#ececef',
          '#f0f0f2',
        ],
        'fill-opacity': 0.75,
      },
    },
    {
      id: 'basemap-light-water',
      type: 'fill',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'water',
      filter: ['==', ['geometry-type'], 'Polygon'],
      layout: { visibility: lightVis },
      paint: { 'fill-color': '#cfe8fc' },
    },
    {
      id: 'basemap-light-water-line',
      type: 'line',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'water',
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { visibility: lightVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#cfe8fc',
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          10,
          0.8,
          14,
          2,
          16,
          3.5,
        ],
      },
    },
    {
      id: 'basemap-light-buildings',
      type: 'fill',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'buildings',
      minzoom: 13,
      layout: { visibility: lightVis },
      paint: {
        'fill-color': '#e4e4e7',
        'fill-opacity': 0.7,
      },
    },
    {
      id: 'basemap-light-roads-casing',
      type: 'line',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'roads',
      layout: { visibility: lightVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#d4d4d8',
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          10,
          0.6,
          14,
          3.2,
          16,
          8,
        ],
      },
    },
    {
      id: 'basemap-light-roads',
      type: 'line',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'roads',
      layout: { visibility: lightVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'match',
          ['get', 'kind'],
          ['highway', 'major_road'],
          '#ffffff',
          '#fafafa',
        ],
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          10,
          0.4,
          14,
          2.2,
          16,
          6,
        ],
      },
    },

    // --- Dark Minimal Vector Layers ---
    {
      id: 'basemap-dark-earth',
      type: 'fill',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'earth',
      layout: { visibility: darkVis },
      paint: { 'fill-color': '#0f172a' },
    },
    {
      id: 'basemap-dark-landuse',
      type: 'fill',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'landuse',
      layout: { visibility: darkVis },
      paint: {
        'fill-color': [
          'match',
          ['get', 'kind'],
          ['park', 'forest', 'garden', 'wood', 'grass'],
          '#112622',
          '#162033',
        ],
        'fill-opacity': 0.75,
      },
    },
    {
      id: 'basemap-dark-water',
      type: 'fill',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'water',
      filter: ['==', ['geometry-type'], 'Polygon'],
      layout: { visibility: darkVis },
      paint: { 'fill-color': '#0c2340' },
    },
    {
      id: 'basemap-dark-water-line',
      type: 'line',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'water',
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { visibility: darkVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0c2340',
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          10,
          0.8,
          14,
          2,
          16,
          3.5,
        ],
      },
    },
    {
      id: 'basemap-dark-buildings',
      type: 'fill',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'buildings',
      minzoom: 13,
      layout: { visibility: darkVis },
      paint: {
        'fill-color': '#1e293b',
        'fill-opacity': 0.8,
      },
    },
    {
      id: 'basemap-dark-roads',
      type: 'line',
      source: BASEMAP_VECTOR_SOURCE_ID,
      'source-layer': 'roads',
      layout: { visibility: darkVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'match',
          ['get', 'kind'],
          ['highway', 'major_road'],
          '#475569',
          '#273549',
        ],
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          10,
          0.5,
          14,
          2.2,
          16,
          6,
        ],
      },
    },
  ];
}

export const LIGHT_VECTOR_LAYER_IDS = [
  'basemap-light-earth',
  'basemap-light-landuse',
  'basemap-light-water',
  'basemap-light-water-line',
  'basemap-light-buildings',
  'basemap-light-roads-casing',
  'basemap-light-roads',
] as const;

export const DARK_VECTOR_LAYER_IDS = [
  'basemap-dark-earth',
  'basemap-dark-landuse',
  'basemap-dark-water',
  'basemap-dark-water-line',
  'basemap-dark-buildings',
  'basemap-dark-roads',
] as const;
