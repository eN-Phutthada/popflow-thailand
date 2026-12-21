# PopFlow Thailand

ระบบแผนที่วิเคราะห์ความหนาแน่นประชากร การย้ายถิ่น เส้นทางการเดินทาง และสถิติเข้า–ออกรายตำบลสำหรับ 3 จังหวัดเป้าหมาย (**เชียงใหม่ `50`, ลำพูน `51`, ร้อยเอ็ด `45`**) ขับเคลื่อนด้วย **`mobility_db`** เพียงแหล่งเดียวบน **Next.js**, **MapLibre GL JS**, **GeoServer** และ **PostGIS**

---

## ฟีเจอร์หลัก

1. **จำนวนประชากรและการย้ายถิ่น (Population & Migration)**
   - **โหมดรายตำบล (Choropleth WMS):** แสดงจำนวนผู้พำนักและการย้ายถิ่นรายเดือน (`Nov-24` – `Oct-25`) 4 สถานะ (`migrate-in`, `migrate-inzone`, `migrate-out`, `notmigrate`) ในเชียงใหม่และร้อยเอ็ด
   - **โหมดวงกลม Lat/Lng (Grid Density WMS):** แสดงจุดความหนาแน่นระดับพิกัดรายชั่วโมง (`00:00` – `23:00 น.`) สำหรับจังหวัดลำพูน พร้อมรายละเอียดรายจุด
2. **การเดินทาง (Origin–Destination Trips)**
   - แสดงเส้นทางสัญจร OD รายวัน (`2025-09-01` – `2025-09-30`) และรายชั่วโมง (`00:00` – `23:00 น.`) ในเชียงใหม่ ลำพูน และร้อยเอ็ด พร้อมกรองปริมาณเดินทางขั้นต่ำและตัวกรองประชากร
3. **เข้า–ออกพื้นที่ (Migration Net Flow)**
   - วิเคราะห์ยอดย้ายเข้า (`migrate-in`), ย้ายออก (`migrate-out`) และยอดสุทธิรายตำบล แยกตามเพศ 6 ช่วงอายุ และ 4 ระดับกำลังซื้อ
4. **ตัวกรอง 6 ช่วงอายุ & 4 ระดับกำลังซื้อ**
   - กรองตามเพศ (`ชาย`, `หญิง`), 6 ช่วงอายุ (`<18`, `18–25`, `26–35`, `36–45`, `46–60`, `60+`), และ 4 ระดับกำลังซื้อ (`สูงมาก`, `สูง`, `ปานกลาง`, `ต่ำ`) แบบเรียลไทม์ทั้ง SLD ฝั่ง GeoServer และ UI
5. **เครื่องมือวิเคราะห์และเสถียรภาพ**
   - **Top 10 Ranking**, **Compare 2 Subdistricts**, **Context Menu (คลิกขวา)**, **Export CSV / PNG**, **Data Dictionary** และ Error Banner + Auto-Retry เมื่อ GeoServer ขัดข้อง

---

## โครงสร้างโปรเจกต์

```text
app/
├── components/
│   ├── details/               # DistrictDetailCard, RouteDetailCard, HotspotDetailCard, CloseIcon
│   ├── filters/               # ProvinceSelector, LocationSearchInput, MobilityControls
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
    ├── dataSources.ts         # Metadata, จังหวัดเป้าหมาย, และชนิด Mobility slice
    ├── exportData.ts          # ตัวช่วยส่งออก CSV (UTF-8 BOM) / PNG
    ├── geoserver.ts           # ตัวสร้าง URL WMS/WFS/SLD stops, CSV parser และ BBox helpers
    ├── mapLayers.ts           # MapLibre expressions และตัวตรวจ Software WebGL
    └── population.ts          # คำนวณสัดส่วนเพศ, 6 ช่วงอายุ, 4 กำลังซื้อ และสถิติเข้า–ออก

scripts/
└── sync-sld-styles.mjs        # ซิงก์ Style SLD ขึ้น GeoServer จาก FIXED_*_STOPS

sql/
└── mobility_schema.sql        # โครงสร้าง PostGIS สำหรับ mobility_db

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

### 3. เลเยอร์ใน GeoServer (`workspace: geonext`, `store: mobility_postgis`)

- `geonext:thailand_provinces` (WFS) — รายชื่อและรหัสจังหวัดเป้าหมาย
- `geonext:mobility_migration` (WMS / WFS JSON & CSV) — ขอบเขตและข้อมูลประชากร/ย้ายถิ่นรายตำบล
- `geonext:mobility_density_grid` (WMS) — จุดพิกัดความหนาแน่นรายชั่วโมง (`lat`, `lng`, `density`)
- `geonext:mobility_od_trips` (WFS GeoJSON) — เส้นทาง OD รายชั่วโมง
- `geonext:labels` (LayerGroup WMS) — ป้ายชื่อและเส้นขอบเขตตำบล/อำเภอ/จังหวัด/ประเทศ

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
