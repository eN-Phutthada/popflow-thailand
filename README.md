# PopFlow Thailand

ระบบแผนที่วิเคราะห์ความหนาแน่นประชากร การย้ายถิ่น เส้นทางการเดินทาง และสถิติเข้า–ออกรายตำบลสำหรับ 3 จังหวัดเป้าหมาย (**เชียงใหม่ `50`, ลำพูน `51`, ร้อยเอ็ด `45`**) ขับเคลื่อนด้วย **`mobility_db`** บน **Next.js 16**, **React 19**, **Tailwind CSS 4**, **`shadcn/ui`**, **MapLibre GL JS**, **GeoServer**, **Nginx Cache**, **OSRM** และ **PostGIS**

---

## ฟีเจอร์หลัก

1. **จำนวนประชากรและการย้ายถิ่น (Population & Migration)**
   - **โหมดรายตำบล (Choropleth WMS):** แสดงจำนวนผู้พำนักและการย้ายถิ่นรายเดือน (`Nov-24` – `Oct-25`) 4 สถานะ (`migrate-in`, `migrate-inzone`, `migrate-out`, `notmigrate`) ในเชียงใหม่และร้อยเอ็ด พร้อมกราฟแนวโน้ม 12 เดือน (`MonthlySparkline`)
   - **โหมดวงกลม Lat/Lng (Grid 100 ม. WMS):** แสดงจุดความหนาแน่นระดับพิกัดรายชั่วโมง (`00:00` – `23:00 น.`) พร้อม Time-Lapse (`1x` / `2x`), แนวโน้ม 24 ชม. (`HourlySparkline`) และ Compact Switcher สำหรับจุดซ้อนทับในจังหวัดลำพูน
2. **การเดินทาง (Origin–Destination Trips)**
   - แสดงเส้นทางสัญจร OD รายวัน (`2025-09-01` – `2025-09-30`) และรายชั่วโมง (`00:00` – `23:00 น.`) ในเชียงใหม่ ลำพูน และร้อยเอ็ด พร้อมกรองปริมาณเดินทางขั้นต่ำ, Top 30/80/ทั้งหมด, โฟกัสตำบล (เข้า–ออก/ขาเข้า/ขาออก) และ GPU hover filter
3. **เข้า–ออกพื้นที่ (Migration Net Flow)**
   - วิเคราะห์ยอดย้ายเข้า (`migrate-in`), ย้ายออก (`migrate-out`) และยอดสุทธิรายตำบล แยกตามเพศ 6 ช่วงอายุ และ 4 ระดับกำลังซื้อ
4. **การค้นหาและเครื่องมือวิเคราะห์**
   - **Location & Coordinate Search (`lat, lng`)** พร้อมตรวจสอบขอบเขตพื้นที่ที่มีข้อมูล
   - **Top 10 Ranking**, **Compare 2 Subdistricts**, **Compare Months (เทียบข้ามเดือน)**, **Map Context Menu (คลิกขวา)**, **Data Dictionary**, และ Error Banner + Auto-Retry เมื่อ GeoServer ขัดข้อง
   - รองรับ Desktop, Mobile (3-snap Bottom Sheet) และมือถือแนวนอน (`short:` variant ที่ `max-height: 520px`)

---

## Tech Stack & Services

- **Frontend:** Next.js 16.5.1 (App Router, Turbopack), React 19.3.1, TypeScript (`strict: true`), Tailwind CSS 4.3.3, `shadcn/ui` (Radix + Lucide), MapLibre GL JS 6.22.0, `pmtiles`
- **Spatial Backend (`docker-compose.yml`):**
  - **PostGIS** (`postgis/postgis:17-3.5`, port `5434`, DB: `mobility_db`, schema: `sql/mobility_schema.sql`)
  - **GeoServer** (`kartoza/geoserver:3.0.3`, port `8080`, workspace: `geonext`)
  - **Nginx Cache** (`nginx:1.30.9-alpine`, port `8081`, config: `nginx/geoserver-cache.conf` — แคชและ gzip สำหรับ WMS tiles, WFS JSON/CSV และ MVT)
  - **OSRM** (`osrm-backend`, port `5000`)
- **API Routes:**
  - `app/api/geo/[...path]/route.ts` — GeoServer Proxy พร้อม allowlist, rate limit, `maxFeatures <= 50` สำหรับ grid, timeout `15_000ms`, และตัวตรวจ duplicate query params / SQL comments (`app/utils/geoProxySecurity.ts`)
  - `app/api/health/route.ts` — Healthcheck endpoint (`GET /api/health` → HTTP 200 `{ status: 'ok', timestamp }`)

---

## โครงสร้างโปรเจกต์

```text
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
│   ├── useDistrictHighlight.ts
│   ├── useHotspotData.ts
│   ├── useHourlyTrend.ts
│   ├── useMapInteractions.ts
│   ├── useMonthlyTrend.ts
│   ├── useTravelRoutes.ts
│   └── useWmsLayerSync.ts
├── types/
│   └── geo.ts
└── utils/
    ├── basemapStyles.ts       # Protomaps v4 vector layers (.pmtiles) สำหรับ Dark Minimal
    ├── dataSources.ts         # Metadata, จังหวัดเป้าหมาย, และชนิด Mobility slice
    ├── geoProxySecurity.ts    # ตรวจ duplicate critical query params และ SQL comment tokens
    ├── geoserver.ts           # ตัวสร้าง URL WMS/WFS, FIXED_*_STOPS, CSV parser, BBox & Cache helpers
    ├── mapLayers.ts           # MapLibre expressions, GPU hover filter, Software WebGL detection
    ├── mapSetup.ts            # ลงทะเบียน MapLibre sources/layers และ z-order
    ├── population.ts          # คำนวณสัดส่วนเพศ, 6 ช่วงอายุ, 4 กำลังซื้อ และสถิติเข้า–ออก
    ├── routeGeometry.ts       # แยกจุดต้นทาง–ปลายทาง, Top-N route selection, arrow icon
    └── searchParser.ts        # ตัวแปลงและตรวจขอบเขตพิกัด Lat/Lng

components/ui/                 # shadcn/ui primitives (Badge, Button, Card, Command, Dialog, Select, Tabs, Tooltip, ...)
nginx/
└── geoserver-cache.conf       # Nginx reverse proxy cache & gzip สำหรับ GeoServer และ basemap tiles
scripts/
└── sync-sld-styles.mjs        # ซิงก์ Style SLD ขึ้น GeoServer จาก FIXED_*_STOPS
sql/
└── mobility_schema.sql        # โครงสร้าง PostGIS สำหรับ mobility_db
tests/
├── unit/                      # Vitest unit tests
└── e2e/                       # Playwright smoke, responsive layout, และ feature/API E2E tests
```

---

## การติดตั้งและเริ่มต้นใช้งาน

### 1. ติดตั้ง Dependencies

```bash
yarn install
```

### 2. ตั้งค่า Environment Variables

คัดลอกไฟล์ `.env.example` เป็น `.env.local` แล้วกำหนดค่าให้ตรงกับสภาพแวดล้อมของคุณ (ตัวแปรหลัก ได้แก่ `GEOSERVER_PROXY_TARGET`, `NEXT_PUBLIC_GEOSERVER_PROXY_PATH`, `NEXT_PUBLIC_GEOSERVER_WORKSPACE`, `NEXT_PUBLIC_BASEMAP_PMTILES_URL`, `NEXT_PUBLIC_SATELLITE_TILE_URL`, `NEXT_PUBLIC_LABELS_TILE_URL`)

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
yarn dev              # รันเซิร์ฟเวอร์พัฒนาที่ http://localhost:3000
npx tsc --noEmit      # ตรวจ TypeScript strict
yarn lint             # ตรวจสอบ ESLint
yarn test:unit        # รัน Unit Tests (Vitest)
yarn build            # สร้าง Production Build (Next.js 16 Turbopack)
yarn test:e2e         # รัน E2E Tests (Playwright)
```
