# PopFlow Thailand

ระบบแผนที่วิเคราะห์ความหนาแน่นประชากร การย้ายถิ่น เส้นทางการเดินทาง และสถิติเข้า–ออกรายตำบลสำหรับ 3 จังหวัดเป้าหมาย (**เชียงใหม่ `50`, ลำพูน `51`, ร้อยเอ็ด `45`**) ขับเคลื่อนด้วย **`mobility_db`** บน **Next.js 16**, **React 19**, **Tailwind CSS 4**, **`shadcn/ui`**, **MapLibre GL JS**, **GeoServer**, **Nginx Cache**, **OSRM** และ **PostGIS** *(Release `v1.0.1`)*

---

## ฟีเจอร์หลัก

1. **จำนวนประชากรและการย้ายถิ่น (Population & Migration)**
   - **โหมดรายตำบล (Choropleth WMS):** แสดงจำนวนผู้พำนักและการย้ายถิ่นรายเดือน (`Nov-24` – `Oct-25`) 4 สถานะ (`migrate-in`, `migrate-inzone`, `migrate-out`, `notmigrate`) ในเชียงใหม่และร้อยเอ็ด พร้อมกราฟแนวโน้ม 12 เดือน (`MonthlySparkline`)
   - **โหมดวงกลม Lat/Lng (Grid 100 ม. WMS):** แสดงจุดความหนาแน่นระดับพิกัดรายชั่วโมง (`00:00` – `23:00 น.`) พร้อม Time-Lapse (`1x` / `2x`), Dropdown เลือกชั่วโมง (`00:00`–`23:00 น.`), ป้ายเวลาใต้ slider ที่คลิกกระโดดเวลาและจัดตรงกึ่งกลาง thumb จริง (`00:00`–`23:00` บน Desktop, `00`–`23` บน Mobile/`short:`), แนวโน้ม 24 ชม. (`HourlySparkline`), Compact Switcher สำหรับจุดซ้อนทับ และแยกพฤติกรรมออกจากโหมดรายตำบลอย่างสมบูรณ์
2. **การเดินทาง (Origin–Destination Trips)**
   - แสดงเส้นทางสัญจร OD รายวัน (`2025-09-01` – `2025-09-30`) และรายชั่วโมง (`00:00` – `23:00 น.`) ในเชียงใหม่ ลำพูน และร้อยเอ็ด พร้อมกรองปริมาณเดินทางขั้นต่ำ, Top 30/80/ทั้งหมด, โฟกัสตำบล (เข้า–ออก/ขาเข้า/ขาออก) และ GPU hover filter
3. **เข้า–ออกพื้นที่ (Migration Net Flow)**
   - วิเคราะห์ยอดย้ายเข้า (`migrate-in`), ย้ายออก (`migrate-out`) และยอดสุทธิรายตำบล แยกตามเพศ 6 ช่วงอายุ และ 4 ระดับกำลังซื้อ
4. **การค้นหาและเครื่องมือวิเคราะห์**
   - **Mode-Scoped Location & Coordinate Search (`lat, lng`)** รองรับค้นหาตำบลตามโหมดที่เปิดอยู่ (รายตำบล, Grid 100 ม., OD) พร้อมล้าง state ค้างครบทุกตัวเมื่อสลับจังหวัด
   - **Top 10 Ranking**, **Compare 2 Subdistricts**, **Compare Months (เทียบข้ามเดือน)**, **Map Context Menu (คลิกขวา)**, **Data Dictionary**, และ Error Banner + Auto-Retry เมื่อ GeoServer ขัดข้อง
   - รองรับ Desktop, Mobile Portrait (3-snap Bottom Sheet) และมือถือแนวนอน (`short:` variant ที่ `max-height: 520px`)

---

## Tech Stack & Services

- **Frontend:** Next.js 16.5.1 (App Router, Turbopack), React 19.3.1, TypeScript (`strict: true`), Tailwind CSS 4.3.3, `shadcn/ui` (Radix + Lucide), MapLibre GL JS 6.22.0, `pmtiles`
- **Spatial Backend (`docker-compose.yml` — bind เฉพาะ `127.0.0.1` ทุกพอร์ต):**
  - **PostGIS** (`postgis/postgis:17-3.5`, port `5434`, DB: `mobility_db`, schema: `sql/mobility_schema.sql`)
  - **GeoServer** (`kartoza/geoserver:3.0.3`, port `8080`, workspace: `geonext`)
  - **Nginx Cache** (`nginx:1.30.9-alpine`, port `8081`, config: `nginx/geoserver-cache.conf` — แคชและ gzip สำหรับ WMS tiles, WFS JSON/CSV และ MVT)
  - **OSRM** (`ghcr.io/project-osrm/osrm-backend` pinned by immutable digest, port `5000`)
- **API Routes:**
  - `app/api/geo/[...path]/route.ts` — GeoServer Proxy พร้อม allowlist, rate limit (`120 req/min/IP` สำหรับ WFS), `maxFeatures <= 50` สำหรับ grid, timeout `15_000ms`, และตัวตรวจ duplicate query params / SQL comments (`app/utils/geoProxySecurity.ts`)
  - `app/api/health/route.ts` — Healthcheck endpoint (`GET /api/health` → HTTP 200 `{ status: 'ok', timestamp }`, `Cache-Control: no-store`)

---

## โครงสร้างโปรเจกต์

```text
.github/workflows/
└── ci.yml                     # GitHub Actions CI (typecheck, lint, unit tests, production build)
app/
├── api/
│   ├── geo/[...path]/route.ts # GeoServer WMS/WFS/WMTS Proxy พร้อม security guardrails
│   └── health/route.ts        # Healthcheck endpoint สำหรับ container / load balancer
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
│   └── map.config.ts          # ค่าคงที่ Layer, Style, Map Defaults, Cache Limits, Hotspot radius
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
├── types/
│   └── geo.ts
└── utils/
    ├── basemapStyles.ts       # Protomaps v4 vector layers (.pmtiles) สำหรับ Dark Minimal
    ├── clientCache.ts         # Bounded LRU-like client cache และ fetch retry helper
    ├── dataSources.ts         # Metadata, จังหวัดเป้าหมาย, และชนิด Mobility slice
    ├── geoProxySecurity.ts    # ตรวจ duplicate critical query params และ SQL comment tokens
    ├── geoserver.ts           # Re-export hub สำหรับโมดูล GeoServer ทั้งหมด
    ├── geoserverParsers.ts    # CSV/GeoJSON parsers, BBox และ district normalization
    ├── geoserverUrls.ts       # ตัวสร้าง URL WMS/WFS และ FIXED_*_STOPS
    ├── mapLayers.ts           # MapLibre expressions, GPU hover filter, Software WebGL detection
    ├── mapSetup.ts            # ลงทะเบียน MapLibre sources/layers และ z-order
    ├── population.ts          # คำนวณสัดส่วนเพศ, 6 ช่วงอายุ, 4 กำลังซื้อ และสถิติเข้า–ออก
    ├── routeGeometry.ts       # แยกจุดต้นทาง–ปลายทาง, Top-N route selection, arrow icon
    └── searchParser.ts        # ตัวแปลงและตรวจขอบเขตพิกัด Lat/Lng

components/ui/                 # shadcn/ui primitives (Badge, Button, Card, Command, Dialog, Select, Tabs, Tooltip, ...)
nginx/
├── geoserver-cache.conf       # Internal Nginx cache & gzip สำหรับ GeoServer และ basemap tiles (:8081)
└── public-proxy.conf.example  # ต้นแบบ Public TLS/HTTPS Reverse Proxy + HSTS สำหรับ Production
scripts/
├── setup-hourly-views.mjs     # ตั้งค่า GeoServer SQL Views สำหรับข้อมูลรายชั่วโมง
└── sync-sld-styles.mjs        # ซิงก์ Style SLD ขึ้น GeoServer จาก FIXED_*_STOPS
sql/
└── mobility_schema.sql        # โครงสร้าง PostGIS สำหรับ mobility_db
tests/
├── unit/                      # Vitest unit tests (11 files, 52 tests)
└── e2e/                       # Playwright smoke, responsive layout, และ feature/API E2E tests (23 tests)
```

---

## การติดตั้งและเริ่มต้นใช้งาน

### 1. ติดตั้ง Dependencies

รองรับ **Node.js 22** และ **Yarn 1.22** (`packageManager: yarn@1.22.22`):

```bash
yarn install --frozen-lockfile
```

### 2. ตั้งค่า Environment Variables

คัดลอกไฟล์ `.env.example` ไปยัง:
- **`.env.local`** — สำหรับ Next.js runtime/build
- **`.env`** — สำหรับ `docker compose` (จำเป็นต้องกำหนด `POSTGRES_PASSWORD` และ `GEOSERVER_ADMIN_PASSWORD` มิฉะนั้น `docker compose` จะ fail-fast ทันที)

**ลำดับความสำคัญของ GeoServer Upstream URL:**
- **`app/api/geo/[...path]/route.ts`** ใช้ `GEOSERVER_PROXY_TARGET` ก่อน (แนะนำให้ชี้ผ่าน `nginx-cache` ที่ `http://127.0.0.1:8081/geoserver`) → หากไม่ตั้งจะ fallback ไปที่ `GEOSERVER_INTERNAL_URL` → ค่าเริ่มต้น `http://localhost:8081/geoserver`
- **สคริปต์แอดมิน (`scripts/sync-sld-styles.mjs`, `scripts/setup-hourly-views.mjs`)** ใช้ `GEOSERVER_INTERNAL_URL` (ชี้ตรง `http://127.0.0.1:8080/geoserver` เพื่อข้าม cache) และต้องตั้ง `GEOSERVER_ADMIN_PASSWORD` ใน environment เสมอ
- **หมายเหตุ:** ตัวแปร `NEXT_PUBLIC_*` จะถูกฝังเข้า bundle ตอน `yarn build` หากมีการแก้ไขต้องรัน `yarn build` ใหม่

### 3. เลเยอร์ใน GeoServer (`workspace: geonext`, `store: mobility_postgis`)

- `geonext:thailand_provinces` (WFS) — รายชื่อและรหัสจังหวัดเป้าหมาย
- `geonext:mobility_migration` (WMS / WFS JSON & CSV) — ขอบเขตและข้อมูลประชากร/ย้ายถิ่นรายตำบล
- `geonext:mobility_migration_monthly` (WFS) — แนวโน้มรายเดือน 12 เดือนรายตำบล
- `geonext:mobility_density_grid` (WMS / WFS) — จุดพิกัดความหนาแน่น Grid 100 ม. รายชั่วโมง (`lat`, `lng`, `density`)
- `geonext:mobility_grid_hourly` (WFS) — แนวโน้มรายชั่วโมง 24 ชม. ของจุด Grid 100 ม.
- `geonext:mobility_od_trips` (WFS GeoJSON) — เส้นทาง OD รายชั่วโมง
- `geonext:mobility_od_hourly` (WFS) — แนวโน้มรายชั่วโมง 24 ชม. ของเส้นทาง OD
- `geonext:labels` (LayerGroup WMS) — ป้ายชื่อและเส้นขอบเขตตำบล/อำเภอ/จังหวัด/ประเทศ

ซิงก์ SLD Style จากโค้ดขึ้น GeoServer (รันเมื่อแก้ `FIXED_*_STOPS` หรือ `scripts/sync-sld-styles.mjs`):

```bash
yarn sync:sld
```

### 4. รันเซิร์ฟเวอร์พัฒนาและชุดตรวจสอบ

```bash
yarn dev                 # รันเซิร์ฟเวอร์พัฒนาที่ http://localhost:3000
docker compose config -q # ตรวจความถูกต้องของ docker-compose.yml และ required env vars
npx tsc --noEmit         # ตรวจ TypeScript strict
yarn lint                # ตรวจสอบ ESLint
yarn test:unit           # รัน Unit Tests (Vitest: 11 files, 52 tests)
yarn build               # สร้าง Production Build (Next.js 16 Turbopack)
yarn test:e2e            # รัน E2E Tests (Playwright: 23 tests)
```

---

## Production Reverse Proxy & HTTPS (HSTS)

ใช้ต้นแบบ [nginx/public-proxy.conf.example](nginx/public-proxy.conf.example) สำหรับวาง Nginx เป็นชั้น TLS/HTTPS ด้านหน้า Next.js (`NODE_ENV=production yarn start` บน `127.0.0.1:3000`):

1. **HTTP → HTTPS Redirect & HSTS:**
   - บังคับ `301` จากพอร์ต `80` ไป `443`
   - เริ่มเปิด HSTS อย่างปลอดภัยด้วย `add_header Strict-Transport-Security "max-age=86400" always;` และเมื่อยืนยันว่า HTTPS ทำงานครบทุก subdomain แล้วจึงขยับเป็น `max-age=31536000; includeSubDomains`
2. **ป้องกันการปลอม IP เพื่อหลบ Rate Limit:**
   - ตั้ง `proxy_set_header X-Forwarded-For $remote_addr;` (ทับค่าเดิมจาก client แทนการต่อท้าย) เพื่อให้ rate limit ของ `/api/geo` (`120 req/min/IP`) อ่าน IP จริงเสมอ
3. **ห้ามส่ง Security Headers ซ้ำซ้อน:**
   - `next.config.ts` ส่ง `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` และ `Permissions-Policy` ให้ทุกเส้นทางอยู่แล้ว ไม่ต้องประกาศซ้ำที่ Nginx
4. **จำกัดพอร์ตภายใน:**
   - ห้ามเปิดพอร์ต `5434` (PostGIS), `8080` (GeoServer), **`8081` (`nginx-cache` ซึ่งมี `/geoserver/` Admin UI/REST)**, `5000` (OSRM) หรือ `3000` (Next.js) ออกสู่ public internet โดยตรง
   - สามารถชี้ healthcheck ของ Load Balancer มาที่ `GET /api/health` (`200 OK`, `Cache-Control: no-store`)
