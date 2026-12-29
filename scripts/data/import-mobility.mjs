#!/usr/bin/env node
/**
 * Step 4: Streaming CSV importer into `mobility_db` (geonext-postgis) via `psql \copy`.
 * Auto-detects CSV type from its header:
 *   1) Population_Density_*_int.csv          -> public.population_density_grid
 *   2) population_migration_report_*_int.csv -> public.population_migration
 *   3) OD_Trip_Analysis_Profile_*_int.csv    -> public.od_trips (+ od_corridor_geoms)
 *
 * Usage:
 *   node scripts/data/import-mobility.mjs <file_int.csv> [--province="CHIANG MAI"] [--db=mobility_db] [--container=geonext-postgis]
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';

function parseArgs(argv) {
  let filePath = '';
  let province = '';
  let db = 'mobility_db';
  let container = 'geonext-postgis';

  for (const arg of argv) {
    if (arg.startsWith('--province=')) {
      province = arg.slice('--province='.length).trim().toUpperCase();
    } else if (arg.startsWith('--db=')) {
      db = arg.slice('--db='.length).trim();
    } else if (arg.startsWith('--container=')) {
      container = arg.slice('--container='.length).trim();
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/data/import-mobility.mjs <file_int.csv> [--province="CHIANG MAI"] [--db=mobility_db] [--container=geonext-postgis]',
      );
      process.exit(0);
    } else if (!filePath) {
      filePath = arg;
    }
  }

  if (!filePath) {
    console.error(
      'Error: Missing CSV file path.\nUsage: node scripts/data/import-mobility.mjs <file_int.csv> [--province="CHIANG MAI"]',
    );
    process.exit(1);
  }

  const resolved = path.resolve(filePath);
  if (!province) {
    const upperName = path.basename(resolved).toUpperCase();
    if (upperName.includes('CHIANG_MAI')) province = 'CHIANG MAI';
    else if (upperName.includes('LAMPHUN')) province = 'LAMPHUN';
  }

  return { filePath: resolved, province, db, container };
}

async function readFirstLine(filePath) {
  const rl = readline.createInterface({
    input: fs.createReadStream(filePath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    rl.close();
    return line.replace(/^\uFEFF/, '').trim();
  }
  return '';
}

function escapeSqlLiteral(str) {
  return `'${str.replace(/'/g, "''")}'`;
}

function buildSqlPlan(header, province) {
  if (header.includes('grid_id') && header.includes('unique_visitor')) {
    return {
      kind: 'density',
      preCopySql: `
CREATE TEMP TABLE _stg_density (
  province TEXT, month VARCHAR(6), hour SMALLINT, grid_id VARCHAR(32),
  lat DOUBLE PRECISION, lng DOUBLE PRECISION, unique_visitor INTEGER,
  gender_male INTEGER, gender_female INTEGER,
  affordability_veryhigh INTEGER, affordability_high INTEGER, affordability_medium INTEGER, affordability_low INTEGER,
  age_lessthan_18 INTEGER, age_18to25 INTEGER, age_26to35 INTEGER, age_36to45 INTEGER, age_46to60 INTEGER, age_morethan_60 INTEGER
);
COPY _stg_density FROM STDIN WITH (FORMAT csv, HEADER true);
`,
      postCopySql: `
INSERT INTO public.population_density_grid
SELECT province, month, hour, grid_id, lat, lng, unique_visitor,
       gender_male, gender_female,
       affordability_veryhigh, affordability_high, affordability_medium, affordability_low,
       age_lessthan_18, age_18to25, age_26to35, age_36to45, age_46to60, age_morethan_60,
       ST_SetSRID(ST_MakePoint(lng, lat), 4326)
FROM _stg_density
ON CONFLICT (province, month, hour, grid_id) DO NOTHING;
`,
    };
  }

  if (header.includes('migration') && header.includes('unique_visitor')) {
    return {
      kind: 'migration',
      preCopySql: `
CREATE TEMP TABLE _stg_migration (
  province TEXT, district TEXT, sub_district TEXT, migration VARCHAR(24), month VARCHAR(16),
  unique_visitor INTEGER, gender_male INTEGER, gender_female INTEGER,
  affordability_veryhigh INTEGER, affordability_high INTEGER, affordability_medium INTEGER, affordability_low INTEGER,
  age_lessthan_18 INTEGER, age_18to25 INTEGER, age_26to35 INTEGER, age_36to45 INTEGER, age_46to60 INTEGER, age_morethan_60 INTEGER
);
COPY _stg_migration FROM STDIN WITH (FORMAT csv, HEADER true);
`,
      postCopySql: `
INSERT INTO public.population_migration
SELECT m.province, m.district, m.sub_district, m.migration, m.month,
       s.tam_code,
       m.unique_visitor, m.gender_male, m.gender_female,
       m.affordability_veryhigh, m.affordability_high, m.affordability_medium, m.affordability_low,
       m.age_lessthan_18, m.age_18to25, m.age_26to35, m.age_36to45, m.age_46to60, m.age_morethan_60
FROM _stg_migration m
LEFT JOIN public.mobility_subdistricts s
  ON UPPER(s.pro_en) = UPPER(m.province)
 AND UPPER(s.amp_en) = UPPER(m.district)
 AND UPPER(s.tam_en) = UPPER(m.sub_district)
ON CONFLICT (province, district, sub_district, migration, month) DO NOTHING;
`,
    };
  }

  if (header.includes('trip_origination') && header.includes('no_of_trip')) {
    if (!province) {
      throw new Error(
        'OD Trip CSV has no province column. Please pass --province="CHIANG MAI" (or "LAMPHUN").',
      );
    }
    const provLit = escapeSqlLiteral(province);
    return {
      kind: 'od_trips',
      preCopySql: `
CREATE TEMP TABLE _stg_od (
  trip_date DATE, hour SMALLINT, trip_origination TEXT, trip_destination TEXT,
  no_of_trip INTEGER, total_distance DOUBLE PRECISION, total_time DOUBLE PRECISION,
  gender_male INTEGER, gender_female INTEGER,
  affordability_veryhigh INTEGER, affordability_high INTEGER, affordability_medium INTEGER, affordability_low INTEGER,
  age_lessthan_18 INTEGER, age_18to25 INTEGER, age_26to35 INTEGER, age_36to45 INTEGER, age_46to60 INTEGER, age_morethan_60 INTEGER
);
COPY _stg_od FROM STDIN WITH (FORMAT csv, HEADER true);
`,
      postCopySql: `
INSERT INTO public.od_trips
SELECT ${provLit}, trip_date, hour, trip_origination, trip_destination,
       no_of_trip, total_distance, total_time,
       gender_male, gender_female,
       affordability_veryhigh, affordability_high, affordability_medium, affordability_low,
       age_lessthan_18, age_18to25, age_26to35, age_36to45, age_46to60, age_morethan_60
FROM _stg_od
ON CONFLICT (province, trip_date, hour, trip_origination, trip_destination) DO NOTHING;

INSERT INTO public.od_corridor_geoms (province, trip_origination, trip_destination, geom)
SELECT DISTINCT
  ${provLit},
  o.trip_origination,
  o.trip_destination,
  ST_Multi(ST_MakeLine(
    ST_SetSRID(ST_MakePoint(s1.center_lng, s1.center_lat), 4326),
    ST_SetSRID(ST_MakePoint(s2.center_lng, s2.center_lat), 4326)
  ))
FROM _stg_od o
JOIN public.mobility_subdistricts s1
  ON UPPER(s1.pro_en) = ${provLit} AND UPPER(s1.tam_en) = UPPER(o.trip_origination)
JOIN public.mobility_subdistricts s2
  ON UPPER(s2.pro_en) = ${provLit} AND UPPER(s2.tam_en) = UPPER(o.trip_destination)
ON CONFLICT (province, trip_origination, trip_destination) DO NOTHING;
`,
    };
  }

  throw new Error(`Unrecognized CSV header: ${header}`);
}

async function main() {
  const { filePath, province, db, container } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }

  const header = await readFirstLine(filePath);
  const plan = buildSqlPlan(header, province);
  console.log(`Detected [${plan.kind}] -> importing ${path.basename(filePath)} into ${db}...`);

  const psql = spawn(
    'docker',
    ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1'],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );

  psql.stdin.write(`${plan.preCopySql.trimEnd()}\n`);

  await new Promise((resolve, reject) => {
    let endsWithNewline = true;
    const stream = fs.createReadStream(filePath, { highWaterMark: 256 * 1024 });
    stream.on('data', (chunk) => {
      if (chunk.length > 0) {
        endsWithNewline = chunk[chunk.length - 1] === 0x0a;
      }
    });
    stream.on('error', reject);
    stream.on('end', () => {
      const prefix = endsWithNewline ? '' : '\n';
      psql.stdin.write(`${prefix}\\.\n${plan.postCopySql}\n`);
      psql.stdin.end();
      resolve();
    });
    stream.pipe(psql.stdin, { end: false });
  });

  const code = await new Promise((resolve) => psql.on('close', resolve));
  if (code !== 0) {
    process.exit(code ?? 1);
  }
  console.log(`Successfully imported [${plan.kind}] into ${db}.`);
}

main().catch((err) => {
  console.error('Import failed:', err.message);
  process.exit(1);
});
