#!/usr/bin/env node
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const filePath = args.find((a) => !a.startsWith('--'));
const dryRun = args.includes('--dry-run');
const container =
  args.find((a) => a.startsWith('--container='))?.split('=')[1] ??
  'geonext-postgis';
const nginxContainer =
  args.find((a) => a.startsWith('--nginx='))?.split('=')[1] ??
  'geonext-nginx-cache';

if (!filePath || args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: node scripts/import-dopa.mjs <path-to-dopa.csv> [--dry-run] [--container=geonext-postgis]

Expected CSV columns (UTF-8, flexible header names):
  amp_code   (or code, rcode, รหัสอำเภอ)
  male_count (or male, ชาย)
  female_count (or female, หญิง)
  age_0_14_count (or age_0_14, 0-14)
  age_15_24_count (or age_15_24, 15-24)
  age_25_59_count (or age_25_59, 25-59)
  age_60_plus_count (or age_60_plus, 60+)
  population (optional: computed from male+female if omitted)`);
  process.exit(filePath ? 0 : 1);
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function pickCol(headers, candidates) {
  for (const name of candidates) {
    const idx = headers.findIndex(
      (h) => h.toLowerCase() === name.toLowerCase(),
    );
    if (idx !== -1) return idx;
  }
  return -1;
}

function toInt(raw) {
  if (!raw) return 0;
  const cleaned = raw.replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

const rawText = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
const lines = rawText
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean);

if (lines.length < 2) {
  console.error('CSV must contain a header row and at least one data row.');
  process.exit(1);
}

const headers = parseCsvLine(lines[0]);
const idxCode = pickCol(headers, ['amp_code', 'ADM2_PCODE', 'rcode', 'code', 'รหัสอำเภอ']);
const idxMale = pickCol(headers, ['male_count', 'M_TL', 'male', 'ชาย']);
const idxFemale = pickCol(headers, ['female_count', 'F_TL', 'female', 'หญิง']);
const idxPop = pickCol(headers, ['population', 'T_TL', 'total', 'รวม', 'ประชากร']);
const idxA0 = pickCol(headers, ['age_0_14_count', 'age_0_14', '0-14']);
const idxA15 = pickCol(headers, ['age_15_24_count', 'age_15_24', '15-24']);
const idxA25 = pickCol(headers, ['age_25_59_count', 'age_25_59', '25-59']);
const idxA60 = pickCol(headers, ['age_60_plus_count', 'age_60_plus', '60+']);

const codpsSumIndices = (names) =>
  names.map((n) => pickCol(headers, [n])).filter((i) => i !== -1);
const codpsA0 = codpsSumIndices(['T_00_04', 'T_05_09', 'T_10_14']);
const codpsA15 = codpsSumIndices(['T_15_19', 'T_20_24']);
const codpsA25 = codpsSumIndices([
  'T_25_29',
  'T_30_34',
  'T_35_39',
  'T_40_44',
  'T_45_49',
  'T_50_54',
  'T_55_59',
]);
const codpsA60 = codpsSumIndices([
  'T_60_64',
  'T_65_69',
  'T_70_74',
  'T_75_79',
  'T_80Plus',
]);

if (idxCode === -1 || idxMale === -1 || idxFemale === -1) {
  console.error(
    'Missing required columns. Found headers:',
    headers.join(', '),
  );
  process.exit(1);
}

const rows = [];
for (let i = 1; i < lines.length; i++) {
  const cols = parseCsvLine(lines[i]);
  const ampCode = (cols[idxCode] ?? '').replace(/\D/g, '').padStart(4, '0');
  if (!ampCode || ampCode === '0000') continue;

  const male = toInt(cols[idxMale]);
  const female = toInt(cols[idxFemale]);
  const pop = idxPop !== -1 ? toInt(cols[idxPop]) : male + female;
  if (pop <= 0) continue;

  const sumCols = (indices) =>
    indices.reduce((acc, idx) => acc + toInt(cols[idx]), 0);

  const a0 =
    idxA0 !== -1
      ? toInt(cols[idxA0])
      : codpsA0.length > 0
        ? sumCols(codpsA0)
        : Math.round(pop * 0.16);
  const a15 =
    idxA15 !== -1
      ? toInt(cols[idxA15])
      : codpsA15.length > 0
        ? sumCols(codpsA15)
        : Math.round(pop * 0.13);
  const a25 =
    idxA25 !== -1
      ? toInt(cols[idxA25])
      : codpsA25.length > 0
        ? sumCols(codpsA25)
        : Math.round(pop * 0.51);
  const a60 =
    idxA60 !== -1
      ? toInt(cols[idxA60])
      : codpsA60.length > 0
        ? sumCols(codpsA60)
        : Math.max(0, pop - a0 - a15 - a25);

  const ageTotal = a0 + a15 + a25 + a60 || pop;
  const pct = (v, total) => Number(((v / total) * 100).toFixed(2));

  rows.push({
    ampCode,
    pop,
    male,
    female,
    malePct: pct(male, male + female || pop),
    femalePct: pct(female, male + female || pop),
    a0,
    a15,
    a25,
    a60,
    a0Pct: pct(a0, ageTotal),
    a15Pct: pct(a15, ageTotal),
    a25Pct: pct(a25, ageTotal),
    a60Pct: pct(a60, ageTotal),
  });
}

console.log(`Parsed ${rows.length} district rows from ${filePath}`);
if (rows.length === 0) {
  process.exit(1);
}

if (dryRun) {
  console.log('Dry-run sample (first 3 rows):', rows.slice(0, 3));
  process.exit(0);
}

const csvPayload = rows
  .map((r) =>
    [
      r.ampCode,
      r.pop,
      r.malePct,
      r.femalePct,
      r.male,
      r.female,
      r.a0Pct,
      r.a15Pct,
      r.a25Pct,
      r.a60Pct,
      r.a0,
      r.a15,
      r.a25,
      r.a60,
    ].join(','),
  )
  .join('\n');

const sql = `
BEGIN;
CREATE TEMP TABLE tmp_dopa_import (
  amp_code text,
  population integer,
  male_percent double precision,
  female_percent double precision,
  male_count integer,
  female_count integer,
  age_0_14_percent double precision,
  age_15_24_percent double precision,
  age_25_59_percent double precision,
  age_60_plus_percent double precision,
  age_0_14_count integer,
  age_15_24_count integer,
  age_25_59_count integer,
  age_60_plus_count integer
);
COPY tmp_dopa_import FROM STDIN WITH (FORMAT csv);
${csvPayload}
\\.

UPDATE districts_population d
SET
  has_data = true,
  population = t.population,
  male_percent = t.male_percent,
  female_percent = t.female_percent,
  male_count = t.male_count,
  female_count = t.female_count,
  age_0_14_percent = t.age_0_14_percent,
  age_15_24_percent = t.age_15_24_percent,
  age_25_59_percent = t.age_25_59_percent,
  age_60_plus_percent = t.age_60_plus_percent,
  age_0_14_count = t.age_0_14_count,
  age_15_24_count = t.age_15_24_count,
  age_25_59_count = t.age_25_59_count,
  age_60_plus_count = t.age_60_plus_count
FROM tmp_dopa_import t
WHERE d.amp_code = t.amp_code;

ANALYZE districts_population;
COMMIT;
`;

const out = execFileSync(
  'docker',
  ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'app_db', '-v', 'ON_ERROR_STOP=1'],
  { input: sql, encoding: 'utf8' },
);
console.log(out.trim());

try {
  execFileSync('docker', [
    'exec',
    nginxContainer,
    'sh',
    '-c',
    'rm -rf /var/cache/nginx/geoserver/[0-9a-f]',
  ]);
  console.log('Cleared Nginx WMS/WFS cache.');
} catch {
  // Ignore if nginx container is not running
}
