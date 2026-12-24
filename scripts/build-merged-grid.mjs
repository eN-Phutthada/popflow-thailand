#!/usr/bin/env node
import { execFileSync } from 'node:child_process';

const MERGE_THRESHOLD = 4000;
const OVERLAP_FACTOR = 0.85;
const MAX_PASSES = 3;
const MAX_MERGE_RADIUS_M = 110;

const SUM_FIELDS = [
  'unique_visitor',
  'gender_male',
  'gender_female',
  'affordability_veryhigh',
  'affordability_high',
  'affordability_medium',
  'affordability_low',
  'age_lessthan_18',
  'age_18to25',
  'age_26to35',
  'age_36to45',
  'age_46to60',
  'age_morethan_60',
];

const BREAKDOWN_GROUPS = [
  ['gender_male', 'gender_female'],
  [
    'affordability_veryhigh',
    'affordability_high',
    'affordability_medium',
    'affordability_low',
  ],
  [
    'age_lessthan_18',
    'age_18to25',
    'age_26to35',
    'age_36to45',
    'age_46to60',
    'age_morethan_60',
  ],
];

function runPsql(sql, { tuplesOnly = false } = {}) {
  const args = [
    'exec',
    '-i',
    'geonext-postgis',
    'psql',
    '-U',
    'postgres',
    '-d',
    'mobility_db',
    '-v',
    'ON_ERROR_STOP=1',
  ];
  if (tuplesOnly) args.push('-t', '-A');
  return execFileSync('docker', args, {
    input: sql,
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
  });
}

function radiusMeters(density) {
  return Math.min(MAX_MERGE_RADIUS_M, 3 * Math.sqrt(Math.max(1, density) / 50));
}

function distanceMeters(a, b) {
  const midLatRad = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  const dx = (b.lng - a.lng) * 111320 * Math.cos(midLatRad);
  const dy = (b.lat - a.lat) * 111320;
  return Math.hypot(dx, dy);
}

function mergeOnePass(points) {
  const sorted = [...points].sort(
    (a, b) => b.unique_visitor - a.unique_visitor,
  );
  const consumed = new Uint8Array(sorted.length);
  const result = [];
  let merges = 0;

  for (let i = 0; i < sorted.length; i++) {
    if (consumed[i]) continue;
    const anchor = { ...sorted[i] };
    consumed[i] = 1;
    const rAnchor = radiusMeters(anchor.unique_visitor);

    // Accumulate pooled demographic counts across absorbed cells,
    // then normalize each group back to MAX(unique_visitor) to avoid double-counting.
    const pooled = {};
    for (const f of SUM_FIELDS) {
      if (f !== 'unique_visitor') pooled[f] = anchor[f];
    }

    for (let j = i + 1; j < sorted.length; j++) {
      if (consumed[j]) continue;
      const cand = sorted[j];
      const rCand = radiusMeters(cand.unique_visitor);
      if (distanceMeters(anchor, cand) < OVERLAP_FACTOR * (rAnchor + rCand)) {
        for (const f of SUM_FIELDS) {
          if (f !== 'unique_visitor') pooled[f] += cand[f];
        }
        anchor.merged_count += cand.merged_count;
        consumed[j] = 1;
        merges++;
      }
    }

    for (const group of BREAKDOWN_GROUPS) {
      const groupSum = group.reduce((s, f) => s + pooled[f], 0);
      if (groupSum > 0) {
        const scale = anchor.unique_visitor / groupSum;
        for (const f of group) {
          anchor[f] = Math.round(pooled[f] * scale);
        }
      }
    }
    result.push(anchor);
  }

  return { result, merges };
}

console.log('1) Ensuring population_density_grid_merged table exists...');
runPsql(`
CREATE TABLE IF NOT EXISTS public.population_density_grid_merged (
  province               TEXT NOT NULL,
  month                  VARCHAR(6) NOT NULL,
  hour                   SMALLINT NOT NULL,
  grid_id                VARCHAR(32) NOT NULL,
  lat                    DOUBLE PRECISION NOT NULL,
  lng                    DOUBLE PRECISION NOT NULL,
  unique_visitor         INTEGER NOT NULL DEFAULT 0,
  gender_male            INTEGER NOT NULL DEFAULT 0,
  gender_female          INTEGER NOT NULL DEFAULT 0,
  affordability_veryhigh INTEGER NOT NULL DEFAULT 0,
  affordability_high     INTEGER NOT NULL DEFAULT 0,
  affordability_medium   INTEGER NOT NULL DEFAULT 0,
  affordability_low      INTEGER NOT NULL DEFAULT 0,
  age_lessthan_18        INTEGER NOT NULL DEFAULT 0,
  age_18to25             INTEGER NOT NULL DEFAULT 0,
  age_26to35             INTEGER NOT NULL DEFAULT 0,
  age_36to45             INTEGER NOT NULL DEFAULT 0,
  age_46to60             INTEGER NOT NULL DEFAULT 0,
  age_morethan_60        INTEGER NOT NULL DEFAULT 0,
  merged_count           INTEGER NOT NULL DEFAULT 1,
  geom                   geometry(Point, 4326) NOT NULL,
  PRIMARY KEY (province, month, hour, grid_id)
);
TRUNCATE TABLE public.population_density_grid_merged;
`);

console.log(`2) Merging high-density points (>= ${MERGE_THRESHOLD}) across slices...`);

const slicesRaw = runPsql(
  `SELECT json_agg(t) FROM (SELECT DISTINCT province, month, hour FROM public.population_density_grid WHERE unique_visitor >= ${MERGE_THRESHOLD} ORDER BY province, month, hour) t;`,
  { tuplesOnly: true },
).trim();
const slices = JSON.parse(slicesRaw || '[]');
console.log(`   Slices to process: ${slices.length}`);

let totalBefore = 0;
let totalAfter = 0;

for (const slice of slices) {
  const rowsJson = runPsql(
    `SELECT COALESCE(json_agg(t), '[]'::json) FROM (
      SELECT grid_id, lat, lng, ${SUM_FIELDS.join(', ')}, 1 AS merged_count
      FROM public.population_density_grid
      WHERE province = '${slice.province}' AND month = '${slice.month}' AND hour = ${slice.hour} AND unique_visitor >= ${MERGE_THRESHOLD}
    ) t;`,
    { tuplesOnly: true },
  ).trim();
  let pts = JSON.parse(rowsJson);
  totalBefore += pts.length;

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const { result, merges } = mergeOnePass(pts);
    pts = result;
    if (merges === 0) break;
  }
  totalAfter += pts.length;

  const valuesSql = pts
    .map((p) => {
      const lat = Number(p.lat.toFixed(6));
      const lng = Number(p.lng.toFixed(6));
      const nums = SUM_FIELDS.map((f) => Math.round(p[f])).join(', ');
      return `('${slice.province}', '${slice.month}', ${slice.hour}, '${p.grid_id}', ${lat}, ${lng}, ${nums}, ${p.merged_count}, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326))`;
    })
    .join(',\n');

  if (valuesSql) {
    runPsql(`
      INSERT INTO public.population_density_grid_merged (
        province, month, hour, grid_id, lat, lng,
        ${SUM_FIELDS.join(', ')},
        merged_count, geom
      ) VALUES
      ${valuesSql};
    `);
  }
}

console.log(
  `   High-density points merged: ${totalBefore.toLocaleString()} -> ${totalAfter.toLocaleString()}`,
);

console.log('3) Creating indexes, reclaiming space & verifying population totals...');
runPsql(`
CREATE INDEX IF NOT EXISTS idx_grid_merged_slice
  ON public.population_density_grid_merged (province, month, hour);
CREATE INDEX IF NOT EXISTS idx_grid_merged_slice_density
  ON public.population_density_grid_merged (province, month, hour, unique_visitor);
CREATE INDEX IF NOT EXISTS idx_grid_merged_geom
  ON public.population_density_grid_merged USING GIST (geom);
VACUUM FULL ANALYZE public.population_density_grid_merged;
`);

const verifyOut = runPsql(
  `SELECT
    (SELECT MAX(unique_visitor) FROM public.population_density_grid) AS raw_max,
    (SELECT MAX(unique_visitor) FROM public.population_density_grid_merged) AS merged_max,
    (SELECT COUNT(*) FROM public.population_density_grid_merged) AS merged_rows,
    (SELECT COUNT(*) FILTER (WHERE merged_count > 1) FROM public.population_density_grid_merged) AS merged_hubs,
    pg_size_pretty(pg_total_relation_size('public.population_density_grid_merged')) AS merged_table_size;`,
  { tuplesOnly: true },
).trim();
console.log(
  '   Verification (raw_max|merged_max|merged_rows|merged_hubs|merged_table_size):',
  verifyOut,
);
