#!/usr/bin/env node
/**
 * Pre-warms the Nginx WMS cache (default http://127.0.0.1:8081/geoserver)
 * for Lamphun's 24-hour hotspot tiles.
 */

const BASE_URL = (
  process.env.GEOSERVER_PROXY_TARGET ?? 'http://127.0.0.1:8081/geoserver'
).replace(/\/+$/, '');

const MONTH = process.env.WARM_MONTH ?? '202510';
const CONCURRENCY = Math.max(1, Number(process.env.WARM_CONCURRENCY ?? 6));

// Lamphun hotspot bounding box (EPSG:4326)
const MIN_LNG = 98.8;
const MAX_LNG = 99.22;
const MIN_LAT = 18.35;
const MAX_LAT = 18.72;

const ORIGIN_SHIFT = 20037508.342789244;

function lngLatToTile(lng, lat, z) {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { x, y };
}

function tileToMercatorBbox(x, y, z) {
  const n = 2 ** z;
  const tileSpan = (ORIGIN_SHIFT * 2) / n;
  const minX = -ORIGIN_SHIFT + x * tileSpan;
  const maxX = minX + tileSpan;
  const maxY = ORIGIN_SHIFT - y * tileSpan;
  const minY = maxY - tileSpan;
  return `${minX},${minY},${maxX},${maxY}`;
}

function buildUrl(hour, bbox) {
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: 'geonext:mobility_density_grid',
    styles: 'geonext:population_hotspots_style',
    srs: 'EPSG:3857',
    width: '512',
    height: '512',
    format: 'image/png8',
    transparent: 'true',
    buffer: '128',
    format_options: 'antialiasing:on',
    viewparams: [
      'province:LAMPHUN',
      `month:${MONTH}`,
      `hour:${hour}`,
      'merge:1',
      'm:1',
      'f:1',
      'a1:1',
      'a2:1',
      'a3:1',
      'a4:1',
      'a5:1',
      'a6:1',
      'af1:1',
      'af2:1',
      'af3:1',
      'af4:1',
    ].join(';'),
    cql_filter: 'density >= 150',
    v: 'c10',
  });
  return `${BASE_URL}/geonext/wms?${params.toString()}&bbox=${bbox}`;
}

async function main() {
  const bboxes = [];
  // 512px tileSize in MapLibre uses zoom-1 Slippy tiles (z 9..12 => MapLibre z 10..13)
  for (const z of [9, 10, 11, 12]) {
    const tl = lngLatToTile(MIN_LNG, MAX_LAT, z);
    const br = lngLatToTile(MAX_LNG, MIN_LAT, z);
    for (let x = tl.x; x <= br.x; x++) {
      for (let y = tl.y; y <= br.y; y++) {
        bboxes.push(tileToMercatorBbox(x, y, z));
      }
    }
  }

  const jobs = [];
  for (let hour = 0; hour < 24; hour++) {
    for (const bbox of bboxes) {
      jobs.push({ hour, bbox });
    }
  }

  console.log(
    `Warming ${jobs.length} tiles (${bboxes.length} bboxes x 24 hours) via ${BASE_URL}...`,
  );

  let idx = 0;
  let hits = 0;
  let misses = 0;
  let errors = 0;
  const started = performance.now();

  async function worker() {
    while (idx < jobs.length) {
      const current = jobs[idx++];
      try {
        const res = await fetch(buildUrl(current.hour, current.bbox));
        await res.arrayBuffer();
        if (!res.ok) {
          errors++;
        } else if (res.headers.get('x-cache-status') === 'HIT') {
          hits++;
        } else {
          misses++;
        }
      } catch {
        errors++;
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const elapsedSec = ((performance.now() - started) / 1000).toFixed(1);
  console.log(
    `Done in ${elapsedSec}s — HIT: ${hits}, MISS(cached): ${misses}, errors: ${errors}`,
  );
}

main();
