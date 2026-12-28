# PopFlow Thailand

An interactive geospatial analytics platform for exploring population density, subdistrict migration, origin–destination (OD) travel corridors, and entry–exit flow statistics across three target provinces in Thailand (**Chiang Mai `50`, Lamphun `51`, and Roi Et `45`**). Powered by **`mobility_db`** on **Next.js 16**, **React 19**, **Tailwind CSS 4**, **`shadcn/ui`**, **MapLibre GL JS**, **GeoServer**, **Nginx Cache**, **OSRM**, and **PostGIS** *(Release `v1.2.0`)*.

---

## Key Features

1. **Population & Migration Analytics**
   - **Subdistrict Choropleth (WMS):** Visualizes monthly present population and migration (`Nov-24` – `Oct-25`) across four migration types (`migrate-in`, `migrate-inzone`, `migrate-out`, `notmigrate`) for Chiang Mai and Roi Et, paired with a single-line 12-month trend sparkline (`MonthlySparkline`) and demographic breakdowns (gender, 6 age brackets, 4 purchasing power tiers).
   - **100m Grid Density Circles (WMS):** Displays hourly spatial density (`00:00` – `23:00`) in Lamphun with piecewise meter-scaled circle rendering, 24-hour Time-Lapse (`1x` / `2x`), compact hour dropdown (`00:00`–`23:00`), clickable thumb-aligned slider ticks, 24-hour trend (`HourlySparkline`), overlapping-point switcher, and full isolation from subdistrict polygon interactions.
2. **Origin–Destination Travel Flows**
   - Renders daily (`2025-09-01` – `2025-09-30`) and hourly (`00:00` – `23:00`) OD travel corridors across Chiang Mai, Lamphun, and Roi Et with minimum-volume filtering, `Top 30` / `Top 80` / `All` route caps, subdistrict focus (`All` / `Inbound` / `Outbound`), and GPU-accelerated hover filtering.
3. **Subdistrict Entry–Exit & Migration Net Flow**
   - Analyzes inbound, outbound, and net migration flows per subdistrict with 3-state demographic filtering (`More Filters` with per-group `All` reset).
4. **Full Bilingual TH/EN Experience**
   - **Zero-Reload Live Switching:** Switches between Thai (`TH`) and English (`EN`) client-side without remounting the MapLibre WebGL `<canvas>`.
   - **Persistence & Deep Linking:** Persists the active locale in `localStorage` (`popflow-locale`) and supports direct URL overrides via `/?lang=th` and `/?lang=en` (starting with SSR-safe default `th` to avoid hydration mismatches).
   - **Typography & Localization:** Automatically normalizes ALL-CAPS English PostGIS area names to Title Case (`toTitleCase()`), formats Buddhist Era (TH) and Common Era (EN) months/dates, and updates document `<html lang>` and `<title>` dynamically.
   - **Bidirectional Cross-Language & Coordinate Search:** Searches provinces, districts, subdistricts, area codes, and `lat, lng` coordinates in either language regardless of the active UI locale—stripping common Thai/English administrative prefixes (`ต.`, `อ.`, `จ.`, `ตำบล`, `อำเภอ`, `จังหวัด`, `Province`, `District`, `Amphoe`, `Subdistrict`, `Tambon`) across all map modes.
5. **Bilingual GeoServer Map Labels (`geonext:labels`)**
   - Switches map label tiles live via `&env=lang:th|en` (isolated in Nginx cache per locale via `$request_uri`) using `Plus Jakarta Sans` for EN (`strCapitalize(strToLowerCase(...))`) and `Noto Sans Thai` for TH.
   - Uses `interiorPoint(geom)` in `<sld:TextSymbolizer>` with `partials=true`, `group=yes`, and `buffer=128` to eliminate duplicate labels across tile boundaries, plus `MinScaleDenominator=200000` on district labels so amphoe names never overlap subdistrict labels when zoomed in.
6. **Analysis Tools & Responsive UX**
   - **Top 10 Ranking**, **Compare 2 Subdistricts**, **Compare Months**, **Right-Click Context Menu**, **Data Dictionary**, and automatic GeoServer retry banners.
   - Responsive across Desktop, Mobile Portrait (3-snap Bottom Sheet), and short mobile landscape viewports (`short:` variant at `max-height: 520px`), with WCAG 2.1 AA contrast and zero `backdrop-blur` over WebGL.

---

## Tech Stack & Services

- **Frontend:** Next.js 16.5.1 (App Router, Turbopack), React 19.3.1, TypeScript (`strict: true`), Tailwind CSS 4.3.3, `shadcn/ui` (Radix UI + Lucide Icons), MapLibre GL JS 6.22.0, `pmtiles` 4.5.0
- **Spatial Backend (`docker-compose.yml` — all ports bound to `127.0.0.1`):**
  - **PostGIS** (`postgis/postgis:17-3.5`, port `5434`, DB: `mobility_db`, schema: `sql/mobility_schema.sql`)
  - **GeoServer** (`kartoza/geoserver:3.0.3`, port `8080`, workspace: `geonext`)
  - **Nginx Cache** (`nginx:1.30.9-alpine`, port `8081`, config: `nginx/geoserver-cache.conf` — caches and gzips WMS tiles, WFS JSON/CSV, and MVT responses)
  - **OSRM** (`ghcr.io/project-osrm/osrm-backend` pinned by immutable digest, port `5000`)
- **API Routes:**
  - `app/api/geo/[...path]/route.ts` — Hardened GeoServer proxy with path/operation/layer allowlists, WFS rate limiting (`120 req/min/IP`), `maxFeatures <= 50` cap for 100m grid queries, `15_000ms` timeout, and duplicate critical parameter / SQL comment rejection (`app/utils/geoProxySecurity.ts`)
  - `app/api/health/route.ts` — Minimal healthcheck endpoint (`GET /api/health` → HTTP 200 `{ status: 'ok', timestamp }`, `Cache-Control: no-store`)

---

## Project Structure

```text
.github/workflows/
└── ci.yml                     # GitHub Actions CI (next typegen, tsc, lint, unit tests, production build)
app/
├── api/
│   ├── geo/[...path]/route.ts # Hardened GeoServer WMS/WFS/WMTS proxy
│   └── health/route.ts        # Healthcheck endpoint for containers / load balancers
├── components/
│   ├── details/               # DistrictDetailCard, HotspotDetailCard, RouteDetailCard,
│   │                          # DemographicBreakdownSection, HourlySparkline, MonthlySparkline
│   ├── filters/               # ProvinceSelector, LocationSearchInput, MobilityControls,
│   │                          # DemographicFilters, ThresholdSlider, FilterSummaryBox
│   ├── CompareDistrictsCard.tsx
│   ├── CompareMonthsCard.tsx
│   ├── DataDictionaryModal.tsx
│   ├── DetailCards.tsx
│   ├── FilterPanel.tsx
│   ├── MapBanners.tsx
│   ├── MapContextMenu.tsx
│   ├── MapLegend.tsx
│   ├── MapView.tsx
│   ├── PopFlowLogo.tsx
│   ├── RankingPanel.tsx
│   ├── SecondaryFilterPanel.tsx
│   └── SidebarPanel.tsx
├── config/
│   └── map.config.ts          # Layer/style names, map defaults, cache limits, hotspot meter radii
├── hooks/
│   ├── useBottomSheetDrag.ts
│   ├── useCoordinateSearch.ts
│   ├── useDistrictHighlight.ts
│   ├── useHotspotData.ts
│   ├── useHourlyTrend.ts
│   ├── useMapInstance.ts
│   ├── useMapInteractions.ts
│   ├── useMonthlyTrend.ts
│   ├── useProvinceData.ts
│   ├── useTimelapse.ts
│   ├── useTravelRoutes.ts
│   └── useWmsLayerSync.ts
├── i18n/
│   ├── dictionaries/          # th.ts, en.ts typed translation dictionaries
│   ├── formatters.ts          # toTitleCase(), BE/CE date formatters, area & migration formatters
│   ├── index.ts
│   ├── LocaleProvider.tsx     # Client-side TH/EN provider (localStorage + ?lang= override)
│   └── types.ts
├── types/
│   └── geo.ts
└── utils/
    ├── basemapStyles.ts       # Protomaps v4 vector layers (.pmtiles) for Dark Minimal basemap
    ├── clientCache.ts         # Bounded client cache and fetch retry helper
    ├── dataSources.ts         # Province availability metadata and mobility slice definitions
    ├── geoProxySecurity.ts    # Duplicate critical query parameter and SQL comment validation
    ├── geoserver.ts           # Re-export hub for GeoServer modules
    ├── geoserverParsers.ts    # CSV/GeoJSON parsers, BBox helpers, and district normalization
    ├── geoserverUrls.ts       # WMS/WFS URL builders (including bilingual labels) & FIXED_*_STOPS
    ├── mapLayers.ts           # MapLibre expressions, GPU hover filter, Software WebGL detection
    ├── mapSetup.ts            # MapLibre source/layer registration and z-order management
    ├── population.ts          # Gender, 6 age brackets, 4 purchasing power tiers, and entry–exit math
    ├── routeGeometry.ts       # Route endpoints, Top-N route selection, arrow glyph generator
    └── searchParser.ts        # Cross-language area search, admin prefix normalization, lat/lng parser

components/ui/                 # shadcn/ui primitives (Badge, Button, Card, Command, Dialog, Select, Tabs, Tooltip, ...)
nginx/
├── geoserver-cache.conf       # Internal Nginx tile/WFS cache & gzip proxy (:8081)
└── public-proxy.conf.example  # Production public TLS/HTTPS reverse proxy + HSTS template
scripts/
├── setup-hourly-views.mjs     # GeoServer SQL Views bootstrapper (auto-loads .env.local -> .env)
└── sync-sld-styles.mjs        # Syncs all 7 GeoServer SLD styles + purges Nginx cache
sql/
└── mobility_schema.sql        # PostGIS schema for mobility_db
tests/
├── unit/                      # Vitest unit tests (12 files, 62 tests)
└── e2e/                       # Playwright smoke, responsive, i18n, and API E2E tests (26 tests)
```

---

## Setup & Local Development

### 1. Install Dependencies

Requires **Node.js 22** and **Yarn 1.22** (`packageManager: yarn@1.22.22`):

```bash
yarn install --frozen-lockfile
```

### 2. Configure Environment Variables

Copy `.env.example` into:
- **`.env.local`** — for Next.js runtime and build configuration
- **`.env`** — for `docker compose` (`POSTGRES_PASSWORD` and `GEOSERVER_ADMIN_PASSWORD` are required; `docker compose` fails fast if either is missing)

**GeoServer Upstream URL Precedence:**
- **`app/api/geo/[...path]/route.ts`** resolves `GEOSERVER_PROXY_TARGET` first (recommended: `http://127.0.0.1:8081/geoserver` through `nginx-cache`) → falls back to `GEOSERVER_INTERNAL_URL` → defaults to `http://localhost:8081/geoserver`.
- **Admin scripts (`scripts/sync-sld-styles.mjs`, `scripts/setup-hourly-views.mjs`)** target `GEOSERVER_INTERNAL_URL` (`http://127.0.0.1:8080/geoserver` to bypass cache) and auto-load `.env.local` then `.env` using Node 22+'s built-in `process.loadEnvFile`. Precedence is strictly **Shell > `.env.local` > `.env`**, and both scripts fail fast if `GEOSERVER_ADMIN_PASSWORD` is unset (except `sync-sld-styles.mjs --dry-run`).
- **Note:** `NEXT_PUBLIC_*` variables are baked into the bundle during `yarn build`; re-run `yarn build` after changing them.

### 3. GeoServer Layers & SLD Management (`workspace: geonext`, `store: mobility_postgis`)

Published layers:
- `geonext:thailand_provinces` (WFS) — Scoped province metadata
- `geonext:mobility_migration` (WMS / WFS JSON & CSV) — Monthly subdistrict population & migration polygons
- `geonext:mobility_migration_monthly` (WFS) — 12-month subdistrict trend series
- `geonext:mobility_density_grid` (WMS / WFS) — Hourly 100m grid density points (`lat`, `lng`, `density`)
- `geonext:mobility_grid_hourly` (WFS) — 24-hour trend series for 100m grid cells
- `geonext:mobility_od_trips` (WFS GeoJSON) — Hourly OD travel corridors
- `geonext:mobility_od_hourly` (WFS) — 24-hour trend series for OD corridors
- `geonext:labels` (LayerGroup WMS) — Province borders + deduplicated bilingual (`TH`/`EN`) province, district, and subdistrict labels

`scripts/sync-sld-styles.mjs` manages **all 7 GeoServer SLD styles** from source:
- **4 data layer styles:** `districts_density_style`, `population_hotspots_style`, `districts_entry_exit_style`, `travel_corridors_style`
- **3 bilingual label styles:** `thailand_provinces_labels_style`, `districts_labels_style`, `thailand_subdistricts_labels_style`

```bash
node scripts/sync-sld-styles.mjs --dry-run  # Validate generated SLD XML without writing to GeoServer
yarn sync:sld                               # PUT all 7 styles, verify TH/EN GetMap PNGs, and purge Nginx cache
```

### 4. Development Server & Verification Commands

```bash
yarn dev                 # Start development server at http://localhost:3000
docker compose config -q # Validate docker-compose.yml and required env vars
npx next typegen         # Generate .next/types route helpers (LayoutProps / PageProps)
npx tsc --noEmit         # Strict TypeScript typecheck
yarn lint                # ESLint check
yarn test:unit           # Vitest unit test suite (12 files, 62 tests)
yarn build               # Production build (Next.js 16 Turbopack)
yarn test:e2e            # Playwright E2E suite (26 tests, workers: 1)
```

---

## Continuous Integration

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push and pull request targeting `main` using Node.js 22 (`actions/checkout@v5`, `actions/setup-node@v5`):

1. `yarn install --frozen-lockfile`
2. `npx next typegen`
3. `npx tsc --noEmit`
4. `yarn lint`
5. `yarn test:unit`
6. `NODE_ENV=production yarn build`

---

## Production Reverse Proxy & HTTPS (HSTS)

Use [nginx/public-proxy.conf.example](nginx/public-proxy.conf.example) as the TLS/HTTPS reverse proxy template in front of Next.js (`NODE_ENV=production yarn start` on `127.0.0.1:3000`):

1. **HTTP → HTTPS Redirect & Staged HSTS:**
   - Redirect port `80` → `443` with `301`.
   - Start with `add_header Strict-Transport-Security "max-age=86400" always;`, then promote to `max-age=31536000; includeSubDomains` once HTTPS is verified across all subdomains.
2. **Prevent IP Spoofing on Rate Limits:**
   - Set `proxy_set_header X-Forwarded-For $remote_addr;` (overwriting client headers instead of appending) so `/api/geo` WFS rate limiting (`120 req/min/IP`) always enforces against the real client IP.
3. **Avoid Duplicate Security Headers:**
   - `next.config.ts` already emits `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` on every route; do not duplicate them in Nginx.
4. **Keep Internal Ports Private:**
   - Never expose ports `5434` (PostGIS), `8080` (GeoServer), **`8081` (`nginx-cache`, which proxies `/geoserver/` Admin UI/REST)**, `5000` (OSRM), or `3000` (Next.js) directly to the public internet.
   - Point load-balancer health checks to `GET /api/health` (`200 OK`, `Cache-Control: no-store`).
