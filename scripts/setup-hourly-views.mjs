#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

if (typeof process.loadEnvFile === 'function') {
  for (const envFile of ['.env.local', '.env']) {
    const envPath = path.resolve(process.cwd(), envFile);
    if (fs.existsSync(envPath)) {
      process.loadEnvFile(envPath);
    }
  }
}

const geoserverBase =
  process.env.GEOSERVER_INTERNAL_URL ?? 'http://localhost:8080/geoserver';
const authUser = process.env.GEOSERVER_ADMIN_USER ?? 'admin';
const authPass = process.env.GEOSERVER_ADMIN_PASSWORD;
if (!authPass) {
  throw new Error(
    'GEOSERVER_ADMIN_PASSWORD environment variable is required to configure GeoServer views.',
  );
}
const AUTH = 'Basic ' + Buffer.from(`${authUser}:${authPass}`).toString('base64');
const FT_BASE = `${geoserverBase}/rest/workspaces/geonext/datastores/mobility_postgis/featuretypes`;

const VIEWS = [
  {
    name: 'mobility_grid_hourly',
    title: 'Mobility Grid Hourly Trend (24h)',
    sql: `SELECT
  hour,
  unique_visitor AS density,
  gender_male,
  gender_female,
  affordability_veryhigh,
  affordability_high,
  affordability_medium,
  affordability_low,
  age_lessthan_18,
  age_18to25,
  age_26to35,
  age_36to45,
  age_46to60,
  age_morethan_60,
  geom
FROM public.population_density_grid
WHERE province = '%province%'
  AND month = '%month%'
  AND grid_id = '%grid_id%'
ORDER BY hour`,
    parameters: [
      { name: 'province', defaultValue: 'LAMPHUN', regexpValidator: '^[A-Za-z ]+$' },
      { name: 'month', defaultValue: '202510', regexpValidator: '^[0-9]{6}$' },
      { name: 'grid_id', defaultValue: '0', regexpValidator: '^[A-Za-z0-9_-]+$' },
    ],
  },
  {
    name: 'mobility_od_hourly',
    title: 'Mobility OD Route Hourly Trend (24h)',
    sql: `SELECT
  t.hour,
  t.no_of_trip AS commuters,
  t.gender_male,
  t.gender_female,
  t.affordability_veryhigh,
  t.affordability_high,
  t.affordability_medium,
  t.affordability_low,
  t.age_lessthan_18,
  t.age_18to25,
  t.age_26to35,
  t.age_36to45,
  t.age_46to60,
  t.age_morethan_60,
  ST_SetSRID(ST_MakePoint(99.0, 18.0), 4326) AS geom
FROM public.od_trips t
WHERE t.province = '%province%'
  AND t.trip_date = '%trip_date%'::date
  AND (t.trip_origination || '->' || t.trip_destination) = '%route_id%'
ORDER BY t.hour`,
    parameters: [
      { name: 'province', defaultValue: 'CHIANG MAI', regexpValidator: '^[A-Za-z ]+$' },
      { name: 'trip_date', defaultValue: '2025-09-01', regexpValidator: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' },
      { name: 'route_id', defaultValue: 'NONE->NONE', regexpValidator: "^[^';]+->[^';]+$" },
    ],
  },
  {
    name: 'mobility_migration_monthly',
    title: 'Mobility Subdistrict Monthly Trend (12m)',
    sql: `SELECT
  m.tam_code,
  m.month,
  ROUND(COALESCE(s.area_sqkm, 0)::numeric, 2) AS area_sqkm,
  COALESCE(m.unique_visitor, 0) AS population,
  COALESCE(m_in.unique_visitor, 0) AS daily_entry,
  COALESCE(m_out.unique_visitor, 0) AS daily_exit,
  COALESCE(m.gender_male, 0) AS male_count,
  COALESCE(m.gender_female, 0) AS female_count,
  CASE WHEN COALESCE(m.gender_male,0) + COALESCE(m.gender_female,0) > 0 THEN ROUND((m.gender_male * 100.0 / (m.gender_male + m.gender_female))::numeric, 2) ELSE 0 END AS male_percent,
  CASE WHEN COALESCE(m.gender_male,0) + COALESCE(m.gender_female,0) > 0 THEN ROUND((m.gender_female * 100.0 / (m.gender_male + m.gender_female))::numeric, 2) ELSE 0 END AS female_percent,
  COALESCE(m.age_lessthan_18, 0) AS age_lessthan_18,
  COALESCE(m.age_18to25, 0) AS age_18to25,
  COALESCE(m.age_26to35, 0) AS age_26to35,
  COALESCE(m.age_36to45, 0) AS age_36to45,
  COALESCE(m.age_46to60, 0) AS age_46to60,
  COALESCE(m.age_morethan_60, 0) AS age_morethan_60,
  COALESCE(m.affordability_veryhigh, 0) AS affordability_veryhigh,
  COALESCE(m.affordability_high, 0) AS affordability_high,
  COALESCE(m.affordability_medium, 0) AS affordability_medium,
  COALESCE(m.affordability_low, 0) AS affordability_low,
  ST_SetSRID(ST_MakePoint(s.center_lng, s.center_lat), 4326) AS geom
FROM public.mobility_subdistricts s
JOIN (
  SELECT
    tam_code,
    month,
    SUM(unique_visitor)::integer AS unique_visitor,
    SUM(gender_male)::integer AS gender_male,
    SUM(gender_female)::integer AS gender_female,
    SUM(age_lessthan_18)::integer AS age_lessthan_18,
    SUM(age_18to25)::integer AS age_18to25,
    SUM(age_26to35)::integer AS age_26to35,
    SUM(age_36to45)::integer AS age_36to45,
    SUM(age_46to60)::integer AS age_46to60,
    SUM(age_morethan_60)::integer AS age_morethan_60,
    SUM(affordability_veryhigh)::integer AS affordability_veryhigh,
    SUM(affordability_high)::integer AS affordability_high,
    SUM(affordability_medium)::integer AS affordability_medium,
    SUM(affordability_low)::integer AS affordability_low
  FROM public.population_migration
  WHERE tam_code = '%tam_code%'
    AND (
      ('%migration%' = 'present' AND migration IN ('notmigrate', 'migrate-in', 'migrate-inzone'))
      OR migration = '%migration%'
    )
  GROUP BY tam_code, month
) m ON m.tam_code = s.tam_code
LEFT JOIN public.population_migration m_in
  ON m_in.tam_code = s.tam_code AND m_in.month = m.month AND m_in.migration = 'migrate-in'
LEFT JOIN public.population_migration m_out
  ON m_out.tam_code = s.tam_code AND m_out.month = m.month AND m_out.migration = 'migrate-out'
WHERE s.tam_code = '%tam_code%'`,
    parameters: [
      { name: 'tam_code', defaultValue: '500101', regexpValidator: '^[0-9]{6}$' },
      { name: 'migration', defaultValue: 'present', regexpValidator: '^(present|migrate-in|migrate-inzone|migrate-out|notmigrate)$' },
    ],
  },
];

for (const view of VIEWS) {
  const payload = {
    featureType: {
      name: view.name,
      nativeName: view.name,
      title: view.title,
      srs: 'EPSG:4326',
      nativeBoundingBox: {
        minx: 97.0,
        maxx: 106.0,
        miny: 5.5,
        maxy: 21.0,
        crs: 'EPSG:4326',
      },
      latLonBoundingBox: {
        minx: 97.0,
        maxx: 106.0,
        miny: 5.5,
        maxy: 21.0,
        crs: 'EPSG:4326',
      },
      projectionPolicy: 'FORCE_DECLARED',
      enabled: true,
      advertised: true,
      metadata: {
        entry: [
          {
            '@key': 'JDBC_VIRTUAL_TABLE',
            virtualTable: {
              name: view.name,
              sql: view.sql,
              escapeSql: false,
              geometry: {
                name: 'geom',
                type: 'Point',
                srid: 4326,
              },
              parameter: view.parameters,
            },
          },
        ],
      },
    },
  };

  const checkRes = await fetch(`${FT_BASE}/${view.name}.json`, {
    headers: { Authorization: AUTH },
  });
  const method = checkRes.ok ? 'PUT' : 'POST';
  const targetUrl = checkRes.ok ? `${FT_BASE}/${view.name}` : FT_BASE;

  const res = await fetch(targetUrl, {
    method,
    headers: { Authorization: AUTH, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  console.log(`${method} ${view.name}: ${res.status}`);
  if (!res.ok) {
    console.error(await res.text());
    process.exit(1);
  }
}

for (const [name, viewparams] of [
  ['mobility_grid_hourly', 'province:LAMPHUN;month:202510;grid_id:0;merge:1'],
  ['mobility_od_hourly', 'province:CHIANG MAI;trip_date:2025-09-01;route_id:NONE->NONE'],
  ['mobility_migration_monthly', 'tam_code:500101;migration:present'],
]) {
  const url = `${geoserverBase}/geonext/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=geonext:${name}&outputFormat=application/json&viewparams=${encodeURIComponent(viewparams)}`;
  const r = await fetch(url);
  console.log(`WFS ${name}: ${r.status} ${r.headers.get('content-type')}`);
  if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) {
    console.error(await r.text());
    process.exit(1);
  }
}
