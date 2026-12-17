-- ============================================================================
-- PopFlow Thailand — AIS-Only PostGIS Schema & GeoServer Parameterized Views
-- ============================================================================
-- Designed for single-source AIS Mobility / Footfall / OD Matrix ingestion.
-- Supports GeoServer SQL View `viewparams`:
--   day_type  : all | weekday | weekend       (regex: ^(all|weekday|weekend)$)
--   time_slot : all | morning | midday | evening | 00..23
--               (regex: ^(all|morning|midday|evening|[01][0-9]|2[0-3])$)
-- ============================================================================

-- 1. District-level boundary geometry (static reference, 4-digit DOPA amp_code)
CREATE TABLE IF NOT EXISTS public.ais_district_boundaries (
  amp_code      VARCHAR(10) PRIMARY KEY,
  pro_code      VARCHAR(10) NOT NULL,
  amp_th        TEXT NOT NULL,
  amp_en        TEXT NOT NULL DEFAULT '',
  pro_th        TEXT NOT NULL,
  pro_en        TEXT NOT NULL DEFAULT '',
  sub_districts TEXT NOT NULL DEFAULT '',
  area_sqkm     DOUBLE PRECISION NOT NULL DEFAULT 0,
  geom          geometry(MultiPolygon, 4326) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ais_district_boundaries_geom
  ON public.ais_district_boundaries USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_ais_district_boundaries_pro
  ON public.ais_district_boundaries (pro_code);

-- 2. AIS District Mobility & Demographics (by day_type & time_slot)
CREATE TABLE IF NOT EXISTS public.ais_district_mobility (
  amp_code            VARCHAR(10) NOT NULL REFERENCES public.ais_district_boundaries(amp_code),
  day_type            VARCHAR(16) NOT NULL DEFAULT 'all',   -- all | weekday | weekend
  time_slot           VARCHAR(16) NOT NULL DEFAULT 'all',   -- all | morning | midday | evening | 00..23
  population          INTEGER NOT NULL DEFAULT 0,
  male_count          INTEGER NOT NULL DEFAULT 0,
  female_count        INTEGER NOT NULL DEFAULT 0,
  age_0_14_count      INTEGER NOT NULL DEFAULT 0,
  age_15_24_count     INTEGER NOT NULL DEFAULT 0,
  age_25_59_count     INTEGER NOT NULL DEFAULT 0,
  age_60_plus_count   INTEGER NOT NULL DEFAULT 0,
  daily_entry         INTEGER NOT NULL DEFAULT 0,
  daily_exit          INTEGER NOT NULL DEFAULT 0,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (amp_code, day_type, time_slot)
);

CREATE INDEX IF NOT EXISTS idx_ais_district_mobility_slice
  ON public.ais_district_mobility (day_type, time_slot);

-- 3. AIS Point/Grid Hotspots (Footfall Density, PDPA k-anonymity >= 15)
CREATE TABLE IF NOT EXISTS public.ais_hotspots (
  hotspot_id  TEXT NOT NULL,
  amp_code    VARCHAR(10) NOT NULL,
  pro_code    VARCHAR(10) NOT NULL,
  amp_th      TEXT NOT NULL,
  pro_th      TEXT NOT NULL,
  day_type    VARCHAR(16) NOT NULL DEFAULT 'all',
  time_slot   VARCHAR(16) NOT NULL DEFAULT 'all',
  density     INTEGER NOT NULL DEFAULT 0,
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  geom        geometry(Point, 4326) NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (hotspot_id, day_type, time_slot)
);

CREATE INDEX IF NOT EXISTS idx_ais_hotspots_geom
  ON public.ais_hotspots USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_ais_hotspots_slice_pro
  ON public.ais_hotspots (day_type, time_slot, pro_code);

-- 4. AIS Origin-Destination (OD) Corridors
CREATE TABLE IF NOT EXISTS public.ais_od_corridors (
  id           TEXT NOT NULL,
  pro_code     VARCHAR(10) NOT NULL,
  city         TEXT NOT NULL DEFAULT '',
  from_name    TEXT NOT NULL,
  to_name      TEXT NOT NULL,
  day_type     VARCHAR(16) NOT NULL DEFAULT 'all',
  time_slot    VARCHAR(16) NOT NULL DEFAULT 'all',
  peak_hour    TEXT NOT NULL DEFAULT '-',
  commuters    INTEGER NOT NULL DEFAULT 0,
  distance_km  DOUBLE PRECISION NOT NULL DEFAULT 0,
  duration_min INTEGER NOT NULL DEFAULT 0,
  geom         geometry(MultiLineString, 4326) NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, day_type, time_slot)
);

CREATE INDEX IF NOT EXISTS idx_ais_od_corridors_geom
  ON public.ais_od_corridors USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_ais_od_corridors_slice_pro
  ON public.ais_od_corridors (day_type, time_slot, pro_code);

-- ============================================================================
-- GeoServer Parameterized SQL View Definitions
-- ============================================================================
-- Layer 1: geonext:districts_population_web
-- Default params: day_type = 'all', time_slot = 'all'
-- Note: Enforces PDPA privacy threshold (population >= 15)
/*
SELECT
  b.amp_code AS fid,
  b.amp_code AS csv_id,
  b.amp_code,
  b.pro_code,
  b.amp_th,
  b.amp_en,
  b.pro_th,
  b.pro_en,
  b.sub_districts,
  b.area_sqkm,
  (m.population >= 15) AS has_data,
  COALESCE(m.population, 0) AS population,
  COALESCE(m.male_count, 0) AS male_count,
  COALESCE(m.female_count, 0) AS female_count,
  CASE WHEN m.population > 0 THEN ROUND((m.male_count * 100.0 / m.population)::numeric, 2) ELSE 0 END AS male_percent,
  CASE WHEN m.population > 0 THEN ROUND((m.female_count * 100.0 / m.population)::numeric, 2) ELSE 0 END AS female_percent,
  COALESCE(m.age_0_14_count, 0) AS age_0_14_count,
  COALESCE(m.age_15_24_count, 0) AS age_15_24_count,
  COALESCE(m.age_25_59_count, 0) AS age_25_59_count,
  COALESCE(m.age_60_plus_count, 0) AS age_60_plus_count,
  CASE WHEN m.population > 0 THEN ROUND((m.age_0_14_count * 100.0 / m.population)::numeric, 2) ELSE 0 END AS age_0_14_percent,
  CASE WHEN m.population > 0 THEN ROUND((m.age_15_24_count * 100.0 / m.population)::numeric, 2) ELSE 0 END AS age_15_24_percent,
  CASE WHEN m.population > 0 THEN ROUND((m.age_25_59_count * 100.0 / m.population)::numeric, 2) ELSE 0 END AS age_25_59_percent,
  CASE WHEN m.population > 0 THEN ROUND((m.age_60_plus_count * 100.0 / m.population)::numeric, 2) ELSE 0 END AS age_60_plus_percent,
  COALESCE(m.daily_entry, 0) AS daily_entry,
  COALESCE(m.daily_exit, 0) AS daily_exit,
  b.geom
FROM public.ais_district_boundaries b
LEFT JOIN public.ais_district_mobility m
  ON m.amp_code = b.amp_code
 AND m.day_type = '%day_type%'
 AND m.time_slot = '%time_slot%'
*/

-- Layer 2: geonext:population_hotspots
-- Default params: day_type = 'all', time_slot = 'all'
/*
SELECT
  hotspot_id, amp_code, pro_code, amp_th, pro_th,
  density, lat, lng, geom
FROM public.ais_hotspots
WHERE day_type = '%day_type%'
  AND time_slot = '%time_slot%'
  AND density >= 15
*/

-- Layer 3: geonext:travel_corridors
-- Default params: day_type = 'all', time_slot = 'all'
/*
SELECT
  id, pro_code, city, from_name, to_name,
  peak_hour, commuters, distance_km, duration_min, geom
FROM public.ais_od_corridors
WHERE day_type = '%day_type%'
  AND time_slot = '%time_slot%'
  AND commuters >= 15
*/
