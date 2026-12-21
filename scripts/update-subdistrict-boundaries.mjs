#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const inputPath = path.resolve(
  process.cwd(),
  process.argv[2] ?? 'boundaries/tha_admin3.geojson',
);

if (!fs.existsSync(inputPath)) {
  console.error(`File not found: ${inputPath}`);
  process.exit(1);
}

console.log(`Streaming high-res subdistrict boundaries from ${inputPath}...`);

execFileSync('docker', [
  'exec',
  'geonext-postgis',
  'psql',
  '-U',
  'postgres',
  '-d',
  'mobility_db',
  '-c',
  'DROP TABLE IF EXISTS public._tmp_adm3; CREATE TABLE public._tmp_adm3 (adm3_code varchar(10) PRIMARY KEY, amp_code varchar(10), name_th text, area_sqkm double precision, geom_json text);',
]);

const copyProc = spawn('docker', [
  'exec',
  '-i',
  'geonext-postgis',
  'psql',
  '-U',
  'postgres',
  '-d',
  'mobility_db',
  '-c',
  'COPY public._tmp_adm3 (adm3_code, amp_code, name_th, area_sqkm, geom_json) FROM STDIN',
]);

let copyErr = '';
copyProc.stderr.on('data', (chunk) => {
  copyErr += chunk.toString();
});

const copyDone = new Promise((resolve, reject) => {
  copyProc.on('close', (code) => {
    if (code === 0) resolve();
    else reject(new Error(`COPY failed (${code}): ${copyErr}`));
  });
});

const rl = readline.createInterface({
  input: fs.createReadStream(inputPath, { encoding: 'utf8' }),
  crlfDelay: Infinity,
});

const seen = new Set();
let parsedCount = 0;

for await (const rawLine of rl) {
  const line = rawLine.trim().replace(/,$/, '');
  if (!line.startsWith('{"type":"Feature"')) continue;
  let feature;
  try {
    feature = JSON.parse(line);
  } catch {
    continue;
  }
  const srcId = String(feature?.properties?.adm3_srcid ?? '');
  const adm3Code = srcId.replace(/^TH/i, '').trim();
  const ampCode = String(feature?.properties?.adm2_srcid ?? '')
    .replace(/^TH/i, '')
    .trim();
  const nameTh = String(feature?.properties?.adm3_name1 ?? '').trim();
  if (!/^\d{6}$/.test(adm3Code) || seen.has(adm3Code)) continue;
  if (!feature.geometry) continue;

  seen.add(adm3Code);
  const areaSqkm = Number(feature.properties?.area_sqkm ?? 0);
  const rowLine = `${adm3Code}\t${ampCode}\t${nameTh.replace(/\t/g, ' ')}\t${Number.isFinite(areaSqkm) ? areaSqkm : 0}\t${JSON.stringify(feature.geometry)}\n`;
  if (!copyProc.stdin.write(rowLine)) {
    await new Promise((r) => copyProc.stdin.once('drain', r));
  }
  parsedCount++;
  if (parsedCount % 1500 === 0) {
    console.log(`Streamed ${parsedCount} subdistricts...`);
  }
}

copyProc.stdin.end();
await copyDone;
console.log(
  `Loaded ${parsedCount} subdistricts into staging table. Matching by (amp_code, name_th) first, then adm3_code fallback...`,
);

const updateOut = execFileSync(
  'docker',
  [
    'exec',
    'geonext-postgis',
    'psql',
    '-U',
    'postgres',
    '-d',
    'mobility_db',
    '-c',
    `WITH matched AS (
       SELECT
         s.tam_code,
         COALESCE(by_name.adm3_code, by_code.adm3_code) AS matched_adm3,
         COALESCE(by_name.area_sqkm, by_code.area_sqkm) AS area_sqkm,
         COALESCE(by_name.geom_json, by_code.geom_json) AS geom_json,
         (by_name.adm3_code IS NOT NULL AND by_name.adm3_code <> s.tam_code) AS was_remapped,
         s.tam_th,
         COALESCE(by_name.name_th, by_code.name_th) AS adm3_name_th
       FROM public.mobility_subdistricts s
       LEFT JOIN public._tmp_adm3 by_name
         ON by_name.amp_code = s.amp_code
        AND regexp_replace(by_name.name_th, '\\s+', '', 'g') = regexp_replace(s.tam_th, '\\s+', '', 'g')
       LEFT JOIN public._tmp_adm3 by_code
         ON by_code.adm3_code = s.tam_code
       WHERE by_name.adm3_code IS NOT NULL OR by_code.adm3_code IS NOT NULL
     ),
     upd AS (
       UPDATE public.mobility_subdistricts s
       SET geom = ST_Multi(
             ST_SimplifyPreserveTopology(
               ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(m.geom_json), 4326)),
               0.00005
             )
           ),
           area_sqkm = CASE WHEN m.area_sqkm > 0 THEN ROUND(m.area_sqkm::numeric, 2) ELSE s.area_sqkm END,
           center_lng = ST_X(ST_PointOnSurface(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(m.geom_json), 4326)))),
           center_lat = ST_Y(ST_PointOnSurface(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(m.geom_json), 4326))))
       FROM matched m
       WHERE s.tam_code = m.tam_code
       RETURNING s.pro_code, s.tam_code, m.matched_adm3, m.tam_th, m.adm3_name_th, m.was_remapped
     )
     SELECT pro_code, tam_code, matched_adm3, tam_th, adm3_name_th
     FROM upd
     WHERE pro_code IN ('50','51','45') AND was_remapped
     ORDER BY pro_code, tam_code;
     DROP TABLE public._tmp_adm3;
     ANALYZE public.mobility_subdistricts;
     SELECT COUNT(*), ROUND(AVG(ST_NPoints(geom))::numeric, 1) AS avg_pts FROM public.mobility_subdistricts WHERE pro_code IN ('50','51','45');`,
  ],
  { encoding: 'utf8' },
);

console.log(updateOut);
