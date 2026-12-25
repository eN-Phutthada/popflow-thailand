import type { ExpressionSpecification, Map as MapLibreMap } from 'maplibre-gl';
import {
  buildTravelLineColorExpr,
  buildTravelLineWidthExpr,
} from './mapLayers';
import { createRouteArrowImage } from './routeGeometry';

export interface RegisterMapLayersParams {
  map: MapLibreMap;
  initialDistrictsWmsUrl: string;
  initialHotspotsWmsUrl: string;
  vectorTransitionMs: number;
}

/**
 * Registers all GeoServer WMS raster sources/layers, GeoJSON highlight/route
 * sources/layers, and symbol ordering on the loaded MapLibre map instance.
 */
export function registerMapLayers({
  map,
  initialDistrictsWmsUrl,
  initialHotspotsWmsUrl,
  vectorTransitionMs,
}: RegisterMapLayersParams): void {
  const opacityTransition = { duration: vectorTransitionMs, delay: 0 };

  map.addSource('districts-wms', {
    type: 'raster',
    tiles: [initialDistrictsWmsUrl],
    tileSize: 512,
    bounds: [97.34, 5.61, 105.64, 20.47],
  });

  map.addLayer({
    id: 'districts-wms-layer',
    type: 'raster',
    source: 'districts-wms',
    paint: {
      'raster-opacity': 1,
      'raster-fade-duration': vectorTransitionMs,
    },
  });

  map.addSource('selected-district-highlight', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
    tolerance: 0,
  });

  map.addLayer({
    id: 'districts-selected-casing',
    type: 'line',
    source: 'selected-district-highlight',
    paint: {
      'line-color': '#09090b',
      'line-opacity': 0.75,
      'line-opacity-transition': opacityTransition,
      'line-width': 6.5,
    },
  });

  map.addLayer({
    id: 'districts-selected-outline',
    type: 'line',
    source: 'selected-district-highlight',
    paint: {
      'line-color': '#facc15',
      'line-opacity': 1,
      'line-opacity-transition': opacityTransition,
      'line-width': 3.5,
    },
  });

  map.addSource('compare-district-highlight', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
    tolerance: 0,
  });

  map.addLayer({
    id: 'districts-compare-casing',
    type: 'line',
    source: 'compare-district-highlight',
    paint: {
      'line-color': '#09090b',
      'line-opacity': 0.75,
      'line-opacity-transition': opacityTransition,
      'line-width': 6.5,
    },
  });

  map.addLayer({
    id: 'districts-compare-outline',
    type: 'line',
    source: 'compare-district-highlight',
    paint: {
      'line-color': '#22d3ee',
      'line-opacity': 1,
      'line-opacity-transition': opacityTransition,
      'line-width': 3.5,
      'line-dasharray': [3, 1.5],
    },
  });

  map.addSource('hotspots-wms', {
    type: 'raster',
    tiles: [initialHotspotsWmsUrl],
    tileSize: 512,
    maxzoom: 18,
  });

  map.addLayer({
    id: 'hotspots-wms-layer',
    type: 'raster',
    source: 'hotspots-wms',
    layout: {
      visibility: 'none',
    },
    paint: {
      'raster-opacity': 1,
      'raster-fade-duration': vectorTransitionMs,
    },
  });

  map.addSource('selected-hotspot-highlight', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  map.addLayer({
    id: 'hotspots-selected-halo',
    type: 'circle',
    source: 'selected-hotspot-highlight',
    paint: {
      'circle-radius': 15,
      'circle-color': 'transparent',
      'circle-stroke-color': '#0f172a',
      'circle-stroke-width': 5,
      'circle-stroke-opacity': 0.75,
      'circle-stroke-opacity-transition': opacityTransition,
    },
  });

  map.addLayer({
    id: 'hotspots-selected-ring',
    type: 'circle',
    source: 'selected-hotspot-highlight',
    paint: {
      'circle-radius': 15,
      'circle-color': 'transparent',
      'circle-stroke-color': '#facc15',
      'circle-stroke-width': 2.5,
      'circle-stroke-opacity': 1,
      'circle-stroke-opacity-transition': opacityTransition,
    },
  });

  const routeLineOffsetExpr = [
    'step',
    ['zoom'],
    0,
    12,
    ['*', ['coalesce', ['get', 'lane_index'], 0], 3],
    13,
    ['*', ['coalesce', ['get', 'lane_index'], 0], 6],
  ] as unknown as ExpressionSpecification;

  const routeLineWidthExpr = [
    'interpolate',
    ['linear'],
    ['zoom'],
    8,
    3.5,
    10,
    5,
    12,
    8,
    14,
    12,
    16,
    15,
  ] as unknown as ExpressionSpecification;

  map.addSource('travel-routes-hit-source', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  if (!map.hasImage('route-arrow')) {
    map.addImage('route-arrow', createRouteArrowImage(24));
  }

  map.addLayer({
    id: 'travel-routes-casing',
    type: 'line',
    source: 'travel-routes-hit-source',
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
      'line-sort-key': ['coalesce', ['get', 'commuters'], 0],
      visibility: 'none',
    },
    paint: {
      'line-color': '#0f172a',
      'line-opacity': 0.83,
      'line-opacity-transition': opacityTransition,
      'line-offset': routeLineOffsetExpr,
      'line-width': buildTravelLineWidthExpr(1, true),
    },
  });

  map.addLayer({
    id: 'travel-routes-line',
    type: 'line',
    source: 'travel-routes-hit-source',
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
      'line-sort-key': ['coalesce', ['get', 'commuters'], 0],
      visibility: 'none',
    },
    paint: {
      'line-color': buildTravelLineColorExpr(1),
      'line-opacity': 0.94,
      'line-opacity-transition': opacityTransition,
      'line-offset': routeLineOffsetExpr,
      'line-width': buildTravelLineWidthExpr(1, false),
    },
  });

  map.addLayer({
    id: 'travel-routes-arrows',
    type: 'symbol',
    source: 'travel-routes-hit-source',
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 95,
      'icon-image': 'route-arrow',
      'icon-size': [
        'interpolate',
        ['linear'],
        ['zoom'],
        8,
        0.5,
        11,
        0.68,
        14,
        0.88,
      ],
      'icon-rotation-alignment': 'map',
      'icon-keep-upright': false,
      'icon-allow-overlap': false,
      'icon-ignore-placement': false,
      visibility: 'none',
    },
    paint: {
      'icon-opacity': 0.92,
    },
  });

  map.addLayer({
    id: 'travel-routes-hit',
    type: 'line',
    source: 'travel-routes-hit-source',
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
      visibility: 'none',
    },
    paint: {
      'line-color': '#000000',
      'line-opacity': 0.001,
      'line-offset': routeLineOffsetExpr,
      'line-width': 16,
    },
  });

  map.addLayer({
    id: 'travel-routes-hover',
    type: 'line',
    source: 'travel-routes-hit-source',
    filter: [
      '==',
      ['to-string', ['coalesce', ['get', 'id'], ['id']]],
      '__none__',
    ] as unknown as ExpressionSpecification,
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
      visibility: 'none',
    },
    paint: {
      'line-color': '#ffffff',
      'line-opacity': 0.7,
      'line-opacity-transition': opacityTransition,
      'line-offset': routeLineOffsetExpr,
      'line-width': routeLineWidthExpr,
    },
  });

  map.addSource('selected-route-highlight', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  map.addLayer({
    id: 'travel-routes-selected',
    type: 'line',
    source: 'selected-route-highlight',
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
      visibility: 'none',
    },
    paint: {
      'line-color': '#facc15',
      'line-opacity': 0.95,
      'line-opacity-transition': opacityTransition,
      'line-offset': routeLineOffsetExpr,
      'line-width': routeLineWidthExpr,
    },
  });

  map.addLayer({
    id: 'travel-routes-selected-arrows',
    type: 'symbol',
    source: 'selected-route-highlight',
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 65,
      'icon-image': 'route-arrow',
      'icon-size': 0.95,
      'icon-rotation-alignment': 'map',
      'icon-keep-upright': false,
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      visibility: 'none',
    },
    paint: {
      'icon-opacity': 1,
    },
  });

  map.addSource('selected-route-endpoints', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  map.addLayer({
    id: 'travel-route-endpoints-circle',
    type: 'circle',
    source: 'selected-route-endpoints',
    layout: {
      visibility: 'none',
    },
    paint: {
      'circle-radius': ['match', ['get', 'role'], 'focus', 8, 7],
      'circle-color': [
        'match',
        ['get', 'role'],
        'origin',
        '#10b981',
        'destination',
        '#e11d48',
        'focus',
        '#f59e0b',
        '#2563eb',
      ],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2.5,
    },
  });

  // Place basemap labels above district polygons (so choropleth keeps its labels)
  // but below 100m grid hotspots/routes (so area names don't cover circle numbers).
  if (map.getLayer('satellite-labels-layer')) {
    map.moveLayer('satellite-labels-layer', 'hotspots-selected-halo');
  }
}
