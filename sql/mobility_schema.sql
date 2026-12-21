-- ============================================================================
-- PopFlow Thailand — Mobility & Population PostGIS Schema & GeoServer SQL Views
-- ============================================================================
-- Designed for integer-converted mobility CSV files:
--   1. Population_Density_*_int.csv         -> public.population_density_grid
--   2. population_migration_report_*_int.csv-> public.population_migration
--   3. OD_Trip_Analysis_Profile_*_int.csv   -> public.od_trips
-- ============================================================================

-- 0. Master Sub-district / District / Province Boundaries (for English name joins)
CREATE TABLE IF NOT EXISTS public.mobility_subdistricts (
  tam_code    VARCHAR(10) PRIMARY KEY,
  amp_code    VARCHAR(10) NOT NULL,
  pro_code    VARCHAR(10) NOT NULL,
  pro_en      TEXT NOT NULL,
  amp_en      TEXT NOT NULL,
  tam_en      TEXT NOT NULL,
  pro_th      TEXT NOT NULL,
  amp_th      TEXT NOT NULL,
  tam_th      TEXT NOT NULL,
  area_sqkm   DOUBLE PRECISION NOT NULL DEFAULT 0,
  center_lng  DOUBLE PRECISION NOT NULL DEFAULT 0,
  center_lat  DOUBLE PRECISION NOT NULL DEFAULT 0,
  has_grid_data BOOLEAN NOT NULL DEFAULT FALSE,
  geom        geometry(MultiPolygon, 4326) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mobility_subdistricts_geom
  ON public.mobility_subdistricts USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_mobility_subdistricts_en_lookup
  ON public.mobility_subdistricts (pro_en, amp_en, tam_en);
CREATE INDEX IF NOT EXISTS idx_mobility_subdistricts_pro_amp
  ON public.mobility_subdistricts (pro_code, amp_code);

-- 1. Hourly Grid Population Density (Population_Density_*_int.csv)
CREATE TABLE IF NOT EXISTS public.population_density_grid (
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
  geom                   geometry(Point, 4326) NOT NULL,
  PRIMARY KEY (province, month, hour, grid_id)
);

CREATE INDEX IF NOT EXISTS idx_population_density_grid_geom
  ON public.population_density_grid USING GIST (geom);

CREATE MATERIALIZED VIEW IF NOT EXISTS public.population_density_grid_cluster AS
SELECT
  province,
  month,
  hour,
  (province || '_' || month || '_' || hour || '_' || gy::text || '_' || gx::text) AS cluster_id,
  ROUND((gy * 0.005)::numeric, 4)::double precision AS lat,
  ROUND((gx * 0.005)::numeric, 4)::double precision AS lng,
  SUM(unique_visitor)::integer AS unique_visitor,
  SUM(gender_male)::integer AS gender_male,
  SUM(gender_female)::integer AS gender_female,
  SUM(affordability_veryhigh)::integer AS affordability_veryhigh,
  SUM(affordability_high)::integer AS affordability_high,
  SUM(affordability_medium)::integer AS affordability_medium,
  SUM(affordability_low)::integer AS affordability_low,
  SUM(age_lessthan_18)::integer AS age_lessthan_18,
  SUM(age_18to25)::integer AS age_18to25,
  SUM(age_26to35)::integer AS age_26to35,
  SUM(age_36to45)::integer AS age_36to45,
  SUM(age_46to60)::integer AS age_46to60,
  SUM(age_morethan_60)::integer AS age_morethan_60,
  ST_SetSRID(ST_MakePoint((gx * 0.005)::double precision, (gy * 0.005)::double precision), 4326) AS geom
FROM (
  SELECT
    province, month, hour,
    ROUND((lat / 0.005)::numeric) AS gy,
    ROUND((lng / 0.005)::numeric) AS gx,
    unique_visitor, gender_male, gender_female,
    affordability_veryhigh, affordability_high, affordability_medium, affordability_low,
    age_lessthan_18, age_18to25, age_26to35, age_36to45, age_46to60, age_morethan_60
  FROM public.population_density_grid
  WHERE unique_visitor > 0
) sub
GROUP BY province, month, hour, gy, gx;

CREATE UNIQUE INDEX IF NOT EXISTS idx_grid_cluster_pk
  ON public.population_density_grid_cluster (province, month, hour, cluster_id);
CREATE INDEX IF NOT EXISTS idx_grid_cluster_slice
  ON public.population_density_grid_cluster (province, month, hour);
CREATE INDEX IF NOT EXISTS idx_grid_cluster_geom
  ON public.population_density_grid_cluster USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_population_density_grid_slice
  ON public.population_density_grid (province, month, hour);
CREATE INDEX IF NOT EXISTS idx_population_density_grid_slice_density
  ON public.population_density_grid (province, month, hour, unique_visitor);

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

CREATE INDEX IF NOT EXISTS idx_grid_merged_slice
  ON public.population_density_grid_merged (province, month, hour);
CREATE INDEX IF NOT EXISTS idx_grid_merged_slice_density
  ON public.population_density_grid_merged (province, month, hour, unique_visitor);
CREATE INDEX IF NOT EXISTS idx_grid_merged_geom
  ON public.population_density_grid_merged USING GIST (geom);

-- 2. Sub-district Migration (population_migration_report_*_int.csv)
CREATE TABLE IF NOT EXISTS public.population_migration (
  province               TEXT NOT NULL,
  district               TEXT NOT NULL,
  sub_district           TEXT NOT NULL,
  migration              VARCHAR(24) NOT NULL, -- migrate-in | migrate-inzone | migrate-out | notmigrate
  month                  VARCHAR(16) NOT NULL,
  tam_code               VARCHAR(10) REFERENCES public.mobility_subdistricts(tam_code),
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
  PRIMARY KEY (province, district, sub_district, migration, month)
);

CREATE INDEX IF NOT EXISTS idx_population_migration_slice
  ON public.population_migration (month, migration);
CREATE INDEX IF NOT EXISTS idx_population_migration_tam_code
  ON public.population_migration (tam_code);

-- 3. OD Corridor Geometries (reusable OSRM / centroid line geometries per OD pair)
CREATE TABLE IF NOT EXISTS public.od_corridor_geoms (
  province          TEXT NOT NULL,
  trip_origination  TEXT NOT NULL,
  trip_destination  TEXT NOT NULL,
  geom              geometry(MultiLineString, 4326) NOT NULL,
  PRIMARY KEY (province, trip_origination, trip_destination)
);

CREATE INDEX IF NOT EXISTS idx_od_corridor_geoms_geom
  ON public.od_corridor_geoms USING GIST (geom);

-- 4. Hourly Origin-Destination Trips (OD_Trip_Analysis_Profile_*_int.csv)
CREATE TABLE IF NOT EXISTS public.od_trips (
  province               TEXT NOT NULL,
  trip_date              DATE NOT NULL,
  hour                   SMALLINT NOT NULL,
  trip_origination       TEXT NOT NULL,
  trip_destination       TEXT NOT NULL,
  no_of_trip             INTEGER NOT NULL DEFAULT 0,
  total_distance         DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_time             DOUBLE PRECISION NOT NULL DEFAULT 0,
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
  PRIMARY KEY (province, trip_date, hour, trip_origination, trip_destination)
);

CREATE INDEX IF NOT EXISTS idx_od_trips_slice
  ON public.od_trips (province, trip_date, hour);
CREATE INDEX IF NOT EXISTS idx_od_trips_pair
  ON public.od_trips (trip_origination, trip_destination);

-- ============================================================================
-- GeoServer Parameterized SQL View Examples (using viewparams)
-- ============================================================================
-- View 1: Grid Density Hotspots
-- viewparams: province (e.g. 'LAMPHUN'), month ('202510'), hour ('8')
/*
SELECT
  grid_id AS hotspot_id,
  province,
  month,
  hour,
  unique_visitor AS density,
  gender_male,
  gender_female,
  lat,
  lng,
  geom
FROM public.population_density_grid
WHERE province = '%province%'
  AND month = '%month%'
  AND hour = %hour%
  AND unique_visitor > 0
*/

-- View 2: Sub-district Migration Map
-- viewparams: month ('Nov-24'), migration ('migrate-in')
/*
SELECT
  s.tam_code AS fid,
  s.tam_code,
  s.amp_code,
  s.pro_code,
  s.tam_th,
  s.amp_th,
  s.pro_th,
  m.migration,
  m.month,
  m.unique_visitor AS population,
  m.gender_male AS male_count,
  m.gender_female AS female_count,
  s.geom
FROM public.mobility_subdistricts s
LEFT JOIN public.population_migration m
  ON (m.tam_code = s.tam_code OR (UPPER(m.sub_district) = UPPER(s.tam_en) AND UPPER(m.district) = UPPER(s.amp_en)))
 AND m.month = '%month%'
 AND m.migration = '%migration%'
*/

-- View 3: OD Travel Corridors
-- viewparams: province ('CHIANG MAI'), trip_date ('2025-09-01'), hour ('8')
/*
SELECT
  t.trip_origination || '->' || t.trip_destination AS id,
  t.province,
  t.trip_date,
  t.hour,
  t.trip_origination AS from_name,
  t.trip_destination AS to_name,
  t.no_of_trip AS commuters,
  ROUND((t.total_distance / NULLIF(t.no_of_trip, 0) / 1000.0)::numeric, 2) AS distance_km,
  ROUND((t.total_time / NULLIF(t.no_of_trip, 0))::numeric, 0) AS duration_min,
  g.geom
FROM public.od_trips t
JOIN public.od_corridor_geoms g
  ON g.province = t.province
 AND g.trip_origination = t.trip_origination
 AND g.trip_destination = t.trip_destination
WHERE t.province = '%province%'
  AND t.trip_date = '%trip_date%'::date
  AND t.hour = %hour%
  AND t.no_of_trip > 0
*/
