# PopFlow Thailand

ระบบแผนที่วิเคราะห์ความหนาแน่นประชากร เส้นทางการเดินทาง (OSRM) และสถิติเข้า-ออกรายเขต/อำเภอของประเทศไทย แบบอินเทอร์แอคทีฟ พัฒนาด้วย **Next.js**, **MapLibre GL JS**, **GeoServer**, **PostGIS** และ **OSRM**

---

## ฟีเจอร์หลัก

1. **จำนวนประชากร (Population Density)**
   * **โหมดรายเขต (Choropleth Polygon):** แสดงระดับความหนาแน่นประชากรรายเขต/อำเภอ ครอบคลุมทั้ง 77 จังหวัด
   * **โหมดวงกลม Lat/Lng (Hotspots):** แสดงจุดความหนาแน่นประชากรระดับพิกัด ปรับรัศมีและสีอัตโนมัติตามจำนวนประชากรและตัวกรอง พร้อมคลิกดูรายละเอียดรายจุด
2. **การเดินทาง (Commuter Routes — OSRM)**
   * แสดงเส้นทางสัญจรหลักระหว่างอำเภอ/เขตใน 77 จังหวัด คำนวณระยะทาง เวลาเดินทาง และปริมาณผู้เดินทางต่อวัน
3. **เข้า-ออกเขต (Daily Entry–Exit Flow)**
   * วิเคราะห์ปริมาณการเดินทางเข้าเขต ออกเขต และยอดสุทธิ (Net Flow) รายวัน แยกตามเพศและช่วงอายุ
4. **ตัวกรองประชากรและการค้นหาอัจฉริยะ**
   * กรองข้อมูลแบบเรียลไทม์ตาม **เพศ** (ชาย / หญิง) และ **ช่วงอายุ** (0–14, 15–24, 25–59, 60+ ปี)
   * ค้นหาจังหวัด เขต หรืออำเภอได้ทั้งการคลิกและปุ่มคีย์บอร์ด (`↑` / `↓` / `Enter` / `Esc`)
   * รองรับการสลับแผนที่ฐานระหว่าง **ภาพถ่ายดาวเทียม (Satellite)** และ **แผนที่เรียบ (Flat Basemap)** พร้อมหน้าจอแบบ Responsive สำหรับมือถือ

---

## เทคโนโลยีที่ใช้

* **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS v4
* **Mapping Engine:** MapLibre GL JS (Web Worker + Feature-State Rendering)
* **GIS & Spatial Database:** GeoServer (WFS / WMS), PostgreSQL / PostGIS
* **Routing Engine:** OSRM (Open Source Routing Machine)
* **Fonts:** Plus Jakarta Sans, IBM Plex Sans Thai, JetBrains Mono

---

## โครงสร้างโปรเจกต์

```text
app/
├── components/
│   ├── FilterPanel.tsx     # แผงเลือกจังหวัด ค้นหา และตัวกรองเพศ/ช่วงอายุ
│   ├── MapView.tsx         # แผนที่หลัก MapLibre, เลเยอร์ WFS/WMS, OSRM และการ์ดรายละเอียด
│   └── SidebarPanel.tsx    # แถบสลับโหมด 3 แท็บ และปุ่มเปิดตัวกรองบนมือถือ
├── types/
│   └── geo.ts              # TypeScript interfaces สำหรับข้อมูลเชิงพื้นที่และตัวกรอง
├── utils/
│   ├── osrm.ts             # ข้อมูลเส้นทาง 77 จังหวัดและการดึงเส้นทางจาก OSRM API
│   └── population.ts       # ฟังก์ชันคำนวณสัดส่วนประชากรและสถิติเข้า-ออก
├── globals.css
├── layout.tsx
└── page.tsx
```

---

## การติดตั้งและเริ่มต้นใช้งาน

### 1. ติดตั้ง Dependencies

```bash
npm install
```

### 2. ตั้งค่า Environment Variables

สร้างไฟล์ `.env.local` ที่ Root ของโปรเจกต์ และกำหนดค่า URL ของบริการแผนที่:

```env
NEXT_PUBLIC_GEOSERVER_URL=http://localhost:8080/geoserver
NEXT_PUBLIC_OSRM_URL=http://localhost:5000
NEXT_PUBLIC_SATELLITE_TILE_URL=[https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/){z}/{y}/{x}
NEXT_PUBLIC_LABELS_TILE_URL=
```

### 3. เตรียมข้อมูลเลเยอร์ใน GeoServer (Workspace: `geonext`)

ระบบเรียกใช้งานเลเยอร์จาก GeoServer ดังนี้:
* `geonext:thailand_provinces` (WFS) — รายชื่อและรหัสจังหวัดทั้ง 77 จังหวัด
* `geonext:districts_population_web` (WFS) — ขอบเขตและสถิติประชากรรายเขต/อำเภอ (ระดับจังหวัด)
* `geonext:districts_population_lite` (WFS) — ขอบเขตแบบลดความละเอียดสำหรับแสดงผลทั่วประเทศ (`ALL`)
* `geonext:population_hotspots` (WFS) — จุดพิกัดความหนาแน่นประชากร (`lat`, `lng`, `density`)
* `geonext:basemap` (WMS) — แผนที่พื้นหลังแบบเรียบ

### 4. รันเซิร์ฟเวอร์พัฒนา (Development Server)

```bash
npm run dev
```

เปิดเบราว์เซอร์ไปที่ [http://localhost:3000](http://localhost:3000) เพื่อเริ่มใช้งาน