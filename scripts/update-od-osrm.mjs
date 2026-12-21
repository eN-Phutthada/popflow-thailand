#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnvLocal();

const rawOsrmBase = (
  process.env.OSRM_BASE_URL ??
  process.env.NEXT_PUBLIC_OSRM_URL ??
  'http://localhost:5000'
).replace(/\/+$/, '');
const OSRM_DRIVING_BASE = rawOsrmBase.endsWith('/route/v1/driving')
  ? rawOsrmBase
  : `${rawOsrmBase}/route/v1/driving`;

const forceAll = process.argv.includes('--all');
const overviewMode = process.env.OSRM_OVERVIEW ?? 'full';

function runPsql(sql) {
  return execFileSync(
    'docker',
    ['exec', '-i', 'geonext-postgis', 'psql', '-U', 'postgres', '-d', 'mobility_db', '-t', '-A', '-c', sql],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
}

const whereClause = forceAll ? '' : 'WHERE ST_NPoints(geom) <= 2';
const rawRows = runPsql(`
  SELECT
    province || E'\\t' ||
    trip_origination || E'\\t' ||
    trip_destination || E'\\t' ||
    ST_X(ST_StartPoint(ST_GeometryN(geom, 1))) || E'\\t' ||
    ST_Y(ST_StartPoint(ST_GeometryN(geom, 1))) || E'\\t' ||
    ST_X(ST_EndPoint(ST_GeometryN(geom, 1))) || E'\\t' ||
    ST_Y(ST_EndPoint(ST_GeometryN(geom, 1)))
  FROM public.od_corridor_geoms
  ${whereClause}
  ORDER BY province, trip_origination, trip_destination;
`);

const rows = rawRows
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => {
    const [province, orig, dest, x1, y1, x2, y2] = line.split('\t');
    return {
      province,
      orig,
      dest,
      x1: Number(x1),
      y1: Number(y1),
      x2: Number(x2),
      y2: Number(y2),
    };
  });

console.log(
  `Using OSRM: ${OSRM_DRIVING_BASE} (overview=${overviewMode}) for ${rows.length} OD pairs...`,
);

const sqlEsc = (s) => String(s).replace(/'/g, "''");

async function fetchOsrmGeometry(row) {
  if (
    Math.abs(row.x1 - row.x2) < 1e-6 &&
    Math.abs(row.y1 - row.y2) < 1e-6
  ) {
    return null;
  }
  const url = `${OSRM_DRIVING_BASE}/${row.x1.toFixed(6)},${row.y1.toFixed(6)};${row.x2.toFixed(6)},${row.y2.toFixed(6)}?overview=${overviewMode}&geometries=geojson`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) return null;
      const data = await res.json();
      const geom = data?.routes?.[0]?.geometry;
      if (
        geom?.type === 'LineString' &&
        Array.isArray(geom.coordinates) &&
        geom.coordinates.length >= 2
      ) {
        return JSON.stringify(geom);
      }
      return null;
    } catch {
      // retry once on transient socket error
    }
  }
  return null;
}

const CONCURRENCY = rawOsrmBase.includes('localhost') ? 16 : 4;
let updated = 0;
let skipped = 0;
const updates = [];

for (let i = 0; i < rows.length; i += CONCURRENCY) {
  const batch = rows.slice(i, i + CONCURRENCY);
  const results = await Promise.all(
    batch.map(async (row) => ({
      row,
      geojson: await fetchOsrmGeometry(row),
    })),
  );
  for (const { row, geojson } of results) {
    if (geojson) {
      updates.push(
        `UPDATE public.od_corridor_geoms SET geom = ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON('${sqlEsc(geojson)}'), 4326)) WHERE province = '${sqlEsc(row.province)}' AND trip_origination = '${sqlEsc(row.orig)}' AND trip_destination = '${sqlEsc(row.dest)}';`,
      );
      updated++;
    } else {
      skipped++;
    }
  }
  if ((i + batch.length) % 200 === 0 || i + batch.length === rows.length) {
    console.log(
      `Progress: ${i + batch.length}/${rows.length} (routed: ${updated}, skipped: ${skipped})`,
    );
  }
}

if (updates.length > 0) {
  const sqlScript = [
    'BEGIN;',
    ...updates,
    'COMMIT;',
    'ANALYZE public.od_corridor_geoms;',
  ].join('\n');
  execFileSync(
    'docker',
    ['exec', '-i', 'geonext-postgis', 'psql', '-U', 'postgres', '-d', 'mobility_db', '-q'],
    { input: sqlScript, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 },
  );
  console.log(`Committed ${updates.length} OSRM road geometries to mobility_db.`);
}
