#!/usr/bin/env node
import fs from 'node:fs';
import readline from 'node:readline';
import { spawnSync, execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const filePath = args.find((a) => !a.startsWith('--'));
const dryRun = args.includes('--dry-run');
const appendMode = args.includes('--append');
const minDensity = Number(
  args.find((a) => a.startsWith('--min-density='))?.split('=')[1] ?? 500,
);
const container =
  args.find((a) => a.startsWith('--container='))?.split('=')[1] ??
  'geonext-postgis';
const nginxContainer =
  args.find((a) => a.startsWith('--nginx='))?.split('=')[1] ??
  'geonext-nginx-cache';

if (!filePath || args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: node scripts/import-worldpop.mjs <path-to-worldpop.csv> [options]

Options:
  --min-density=500   Ignore grid cells below this population/density (default: 500)
  --append            Append to population_hotspots instead of replacing all rows
  --dry-run           Validate and count matching points without writing to PostGIS
  --container=NAME    PostGIS container name (default: geonext-postgis)

Accepted CSV/XYZ columns (header optional):
  lng, lat, density  (or x, y, z / lon, lat, population)`);
  process.exit(filePath ? 0 : 1);
}

const rl = readline.createInterface({
  input: fs.createReadStream(filePath, { encoding: 'utf8' }),
  crlfDelay: Infinity,
});

const points = [];
let lineNum = 0;
let idxLng = 0;
let idxLat = 1;
let idxVal = 2;

for await (const rawLine of rl) {
  lineNum++;
  const line = rawLine.replace(/^\uFEFF/, '').trim();
  if (!line) continue;

  const sep = line.includes(',') ? ',' : /\s+/;
  const cols = line.split(sep).map((c) => c.trim());

  if (lineNum === 1 && Number.isNaN(Number(cols[0]))) {
    const lower = cols.map((c) => c.toLowerCase());
    const find = (names, fallback) => {
      const i = lower.findIndex((h) => names.includes(h));
      return i !== -1 ? i : fallback;
    };
    idxLng = find(['lng', 'lon', 'longitude', 'x'], 0);
    idxLat = find(['lat', 'latitude', 'y'], 1);
    idxVal = find(['density', 'population', 'pop', 'z', 'value'], 2);
    continue;
  }

  const lng = Number(cols[idxLng]);
  const lat = Number(cols[idxLat]);
  const val = Math.round(Number(cols[idxVal]));

  if (
    !Number.isFinite(lng) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(val) ||
    val < minDensity
  ) {
    continue;
  }
  if (lng < 97.3 || lng > 105.7 || lat < 5.6 || lat > 20.5) continue;

  points.push(`${lng},${lat},${val}`);
}

console.log(
  `Parsed ${points.length.toLocaleString()} hotspot points (>= ${minDensity}) from ${filePath}`,
);

if (points.length === 0) {
  process.exit(1);
}

if (dryRun) {
  console.log('Dry-run sample (first 5 lng,lat,density):', points.slice(0, 5));
  process.exit(0);
}

const sql = `
BEGIN;
CREATE TEMP TABLE tmp_worldpop_pts (
  lng double precision,
  lat double precision,
  density integer
);
COPY tmp_worldpop_pts (lng, lat, density) FROM STDIN WITH (FORMAT csv);
${points.join('\n')}
\\.

${appendMode ? '' : 'TRUNCATE TABLE population_hotspots;'}

WITH base AS (
  SELECT COALESCE(MAX(fid), 0) AS max_fid FROM population_hotspots
),
joined AS (
  SELECT
    d.amp_code,
    d.amp_th,
    d.pro_code,
    d.pro_th,
    t.lat,
    t.lng,
    t.density,
    ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326) AS geom
  FROM tmp_worldpop_pts t
  JOIN districts_population d
    ON ST_Contains(d.geom, ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326))
)
INSERT INTO population_hotspots (fid, amp_code, amp_th, pro_code, pro_th, lat, lng, density, geom)
SELECT
  base.max_fid + ROW_NUMBER() OVER (),
  amp_code,
  amp_th,
  pro_code,
  pro_th,
  lat,
  lng,
  density,
  geom
FROM joined, base;

WITH totals AS (
  SELECT h.amp_code, SUM(h.density)::double precision AS h_sum, d.population::double precision AS d_pop
  FROM population_hotspots h
  JOIN districts_population d ON d.amp_code = h.amp_code
  WHERE d.population > 0
  GROUP BY h.amp_code, d.population
),
scaled AS (
  SELECT
    h.fid,
    h.amp_code,
    GREATEST(1, ROUND(h.density * (t.d_pop / t.h_sum)))::int AS new_density,
    ROW_NUMBER() OVER (PARTITION BY h.amp_code ORDER BY h.density DESC, h.fid) AS rn
  FROM population_hotspots h
  JOIN totals t ON t.amp_code = h.amp_code
),
diffs AS (
  SELECT s.amp_code, (d.population - SUM(s.new_density))::int AS rem
  FROM scaled s
  JOIN districts_population d ON d.amp_code = s.amp_code
  GROUP BY s.amp_code, d.population
)
UPDATE population_hotspots h
SET density = GREATEST(1, s.new_density + CASE WHEN s.rn = 1 THEN df.rem ELSE 0 END)
FROM scaled s
JOIN diffs df ON df.amp_code = s.amp_code
WHERE h.fid = s.fid;

CLUSTER population_hotspots USING idx_hotspots_geom;
ANALYZE population_hotspots;
COMMIT;
SELECT COUNT(*) AS total_hotspots FROM population_hotspots;
`;

const res = spawnSync(
  'docker',
  ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'app_db', '-v', 'ON_ERROR_STOP=1'],
  { input: sql, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
);

if (res.status !== 0) {
  console.error(res.stderr || res.stdout);
  process.exit(res.status ?? 1);
}
console.log(res.stdout.trim());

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
