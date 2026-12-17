#!/usr/bin/env node
import { execFileSync } from 'node:child_process';

const container = 'geonext-postgis';
const nginxContainer = 'geonext-nginx-cache';

const sql = `
BEGIN;
WITH hs AS (
  SELECT
    amp_code,
    MAX(density)::double precision AS peak_hrsl,
    AVG(density)::double precision AS avg_hrsl
  FROM population_hotspots
  GROUP BY amp_code
),
corr AS (
  SELECT
    d.amp_code,
    COUNT(tc.id)::double precision AS corridor_hits,
    COALESCE(SUM(tc.commuters), 0)::double precision AS corridor_flow
  FROM districts_population d
  LEFT JOIN travel_corridors tc
    ON tc.pro_code = d.pro_code
    AND (tc.from_name = d.amp_th OR tc.to_name = d.amp_th)
  GROUP BY d.amp_code
),
features AS (
  SELECT
    d.amp_code,
    d.pro_code,
    d.population::double precision AS pop,
    GREATEST(0, COALESCE(d.age_15_24_count, 0) + COALESCE(d.age_25_59_count, 0))::double precision AS active_pop,
    (d.population::double precision / GREATEST(1.0, COALESCE(d.area_sqkm, 1.0))) AS pop_density,
    COALESCE(hs.peak_hrsl, 0) AS peak_hrsl,
    COALESCE(c.corridor_hits, 0) AS corridor_hits,
    COALESCE(c.corridor_flow, 0) AS corridor_flow
  FROM districts_population d
  LEFT JOIN hs ON hs.amp_code = d.amp_code
  LEFT JOIN corr c ON c.amp_code = d.amp_code
  WHERE d.has_data = true AND d.population > 0
),
rates AS (
  SELECT
    amp_code,
    pro_code,
    pop,
    -- Outbound commuters: 22%..62% of working+student population depending on urbanization
    ROUND(
      active_pop * LEAST(0.62, GREATEST(0.22,
        0.22 + 0.16 * LEAST(1.0, LN(1 + pop_density) / LN(1 + 15000))
             + 0.12 * LEAST(1.0, corridor_hits / 6.0)
      ))
    )::double precision AS raw_exit,
    -- Attraction score: job/commercial hubs (high density + corridor hub) get net inflow; outer residential get net outflow
    (
      0.72
      + 0.42 * LEAST(1.0, LN(1 + pop_density) / LN(1 + 18000))
      + 0.18 * LEAST(1.0, peak_hrsl / 120000.0)
      + 0.14 * LEAST(1.0, corridor_flow / 300000.0)
      - 0.20 * LEAST(1.0, pop / 450000.0)
    ) AS attract_factor
  FROM features
),
raw_flows AS (
  SELECT
    amp_code,
    pro_code,
    GREATEST(100, ROUND(raw_exit))::integer AS calc_exit,
    GREATEST(100, ROUND(raw_exit * attract_factor))::integer AS calc_entry_unbalanced
  FROM rates
),
prov_balance AS (
  SELECT
    pro_code,
    SUM(calc_exit)::double precision AS sum_exit,
    GREATEST(1.0, SUM(calc_entry_unbalanced)::double precision) AS sum_entry
  FROM raw_flows
  GROUP BY pro_code
)
UPDATE districts_population d
SET
  daily_exit = r.calc_exit,
  daily_entry = GREATEST(100, ROUND(r.calc_entry_unbalanced * (pb.sum_exit / pb.sum_entry)))::integer
FROM raw_flows r
JOIN prov_balance pb ON pb.pro_code = r.pro_code
WHERE d.amp_code = r.amp_code;

ANALYZE districts_population;
COMMIT;

SELECT amp_code, amp_th, population, daily_entry, daily_exit, (daily_entry - daily_exit) AS net_flow
FROM districts_population
WHERE amp_code IN ('1018', '1006', '1028', '1007', '1011', '1025')
ORDER BY population DESC;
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
} catch {
  // Ignore if nginx is not running
}
