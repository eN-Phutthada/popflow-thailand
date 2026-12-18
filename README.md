# PopFlow Thailand

ระบบแผนที่วิเคราะห์ความหนาแน่นประชากร เส้นทางการเดินทาง และสถิติเข้า–ออกรายเขต/อำเภอของประเทศไทย แบบอินเทอร์แอคทีฟ พัฒนาด้วย **Next.js**, **MapLibre GL JS**, **GeoServer** และ **PostGIS**

---

## ฟีเจอร์หลัก

1. **จำนวนประชากร (Population Density)**
   - **โหมดรายเขต (Choropleth WMS):** แสดงความหนาแน่นประชากรรายเขต/อำเภอ ครอบคลุม 77 จังหวัด (ข้อมูล HDX Thailand 2023)
   - **โหมดวงกลม Lat/Lng (Hotspots WMS):** แสดงจุดความหนาแน่นระดับพิกัด (Meta / CIESIN HRSL 2020 ปรับเทียบประชากรปี 2023) พร้อมรายละเอียดรายจุด
2. **การเดินทาง (Travel Corridors)**
   - แสดงเส้นทางสัญจรหลักระหว่างอำเภอ/เขตแบบ Vector GeoJSON (OSRM / OSM) พร้อมกรองตามช่วงเวลาเร่งด่วน (`เช้า`, `กลางวัน/เที่ยว`, `เย็น/ค่ำ`) และจำนวนผู้เดินทางขั้นต่ำ
3. **เข้า–ออกเขต (Daily Entry–Exit Flow)**
   - วิเคราะห์ปริมาณเข้าเขต ออกเขต และยอดสุทธิ (Net Flow) รายวัน แยกตามเพศและช่วงอายุ พร้อมแถบสัดส่วนเข้า–ออก
4. **เครื่องมือวิเคราะห์และเปรียบเทียบ**
   - **Top 10 Ranking:** จัดอันดับเขตประชากรสูงสุด, เข้า–ออกสุทธิสูงสุด และเส้นทางหนาแน่นสุด พร้อมคลิกบินกล้องไปที่เป้าหมาย
   - **Compare 2 Districts:** เปรียบเทียบ 2 เขต/อำเภอแบบ Side-by-side พร้อมแถบเปรียบเทียบสัดส่วนและเส้น Highlight คู่บนแผนที่
   - **Context Menu (คลิกขวา):** เปรียบเทียบเขตด่วน, ซูมเข้าจุดที่คลิก, คัดลอกพิกัด, เปิดใน Google Maps และล้างการเลือก
   - **Export CSV / PNG & Data Dictionary:** ส่งออกข้อมูลหรือภาพแผนที่ และดูคำอธิบายแหล่งที่มาของข้อมูล
5. **ตัวกรองแบบเรียลไทม์ & เสถียรภาพ**
   - กรองตามจังหวัด (หรือทุกจังหวัด `ALL` ผ่าน WFS CSV), เพศ และ 4 ช่วงอายุ
   - มี Error Banner + Auto-Retry เมื่อ GeoServer ขัดข้อง, การแจ้งเตือน Software WebGL, และซิงก์ SLD Style จาก Single Source

---

## เทคโนโลยีที่ใช้

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Mapping Engine:** MapLibre GL JS (Web Worker + GeoServer WMS/WFS)
- **GIS & Spatial Database:** GeoServer (WMS / WFS / SLD), PostgreSQL / PostGIS
- **Testing:** Vitest (Unit Tests), Playwright (E2E Smoke & Responsive Layout Tests)
- **Fonts:** Plus Jakarta Sans, IBM Plex Sans Thai, JetBrains Mono

---

## โครงสร้างโปรเจกต์

```text
app/
├── components/
│   ├── details/               # DistrictDetailCard, RouteDetailCard, HotspotDetailCard, CloseIcon
│   ├── filters/               # ProvinceSelector, LocationSearchInput
│   ├── CompareDistrictsCard.tsx
│   ├── DataDictionaryModal.tsx
│   ├── DetailCards.tsx
│   ├── ExportConfirmModal.tsx
│   ├── FilterPanel.tsx
│   ├── MapBanners.tsx
│   ├── MapContextMenu.tsx
│   ├── MapLegend.tsx
│   ├── MapView.tsx
│   ├── PopFlowLogo.tsx
│   ├── RankingPanel.tsx
│   └── SidebarPanel.tsx
├── types/
│   └── geo.ts
└── utils/
    ├── dataSources.ts         # Metadata แหล่งข้อมูล & GeoServer viewparams (รองรับ AIS)
    ├── exportData.ts          # ตัวช่วยส่งออก CSV / PNG
    ├── geoserver.ts           # ตัวสร้าง URL WMS/WFS, CSV parser และ BBox helpers
    ├── mapLayers.ts           # MapLibre expressions และตัวตรวจ Software WebGL
    └── population.ts          # คำนวณสัดส่วนประชากรและสถิติเข้า–ออก

scripts/
├── sync-sld-styles.mjs        # ซิงก์ Style SLD ขึ้น GeoServer จาก FIXED_*_STOPS
├── import-dopa.mjs
├── import-worldpop.mjs
└── calibrate-entry-exit.mjs

sql/
└── mobility_schema.sql        # โครงสร้าง PostGIS & viewparams สำหรับข้อมูล Mobility/OD ในอนาคต

tests/
├── unit/                      # Vitest unit tests
└── e2e/                       # Playwright smoke & responsive layout tests
```

---

## การติดตั้งและเริ่มต้นใช้งาน

### 1. ติดตั้ง Dependencies

```bash
yarn install
```

### 2. ตั้งค่า Environment Variables

สร้างไฟล์ `.env.local` ที่ Root ของโปรเจกต์:

```env
NEXT_PUBLIC_GEOSERVER_URL=http://localhost:8080/geoserver
NEXT_PUBLIC_SATELLITE_TILE_URL=https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}
NEXT_PUBLIC_LABELS_TILE_URL=
```

### 3. เลเยอร์ใน GeoServer (Workspace: `geonext`)

- `geonext:thailand_provinces` (WFS) — รายชื่อและรหัสจังหวัดทั้ง 77 จังหวัด
- `geonext:districts_population_web` (WMS / WFS JSON & CSV) — ขอบเขตและสถิติประชากรรายเขต/อำเภอ
- `geonext:population_hotspots` (WMS) — จุดพิกัดความหนาแน่นประชากร (`lat`, `lng`, `density`)
- `geonext:travel_corridors` (WFS GeoJSON) — เส้นทางสัญจรหลักระหว่างเขต/อำเภอ
- `geonext:labels` (LayerGroup WMS) — ป้ายชื่อและเส้นขอบเขต/จังหวัด/ประเทศ

ซิงก์ SLD Style จากโค้ดขึ้น GeoServer:

```bash
yarn sync:sld
```

### 4. รันเซิร์ฟเวอร์พัฒนาและทดสอบ

```bash
yarn dev          # รันเซิร์ฟเวอร์พัฒนาที่ http://localhost:3000
yarn test:unit    # รัน Unit Tests (Vitest)
yarn test:e2e     # รัน E2E Tests (Playwright)
yarn lint         # ตรวจสอบ ESLint
yarn build        # สร้าง Production Build
```
