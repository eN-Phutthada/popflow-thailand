# PopFlow Thailand — Scripts Directory

สคริปต์ทั้งหมดในโฟลเดอร์นี้ใช้ Node.js 22+ มาตรฐาน (หรือ PowerShell สำหรับ GDAL) และถูกจัดแบ่งออกเป็น **4 โฟลเดอร์ตามโดเมน**:

```text
scripts/
├── audit/        # Playwright visual & interactive UI audit
├── data/         # Data ETL, PostGIS import, OSRM routing, and COG prep
├── demo/         # PC-host demo preflight checks & Cloudflare Tunnel runner
└── geoserver/    # GeoServer SLD styles, SQL Views, and tile cache warming
```

---

## 1. `scripts/audit/` — UI & Responsive Visual Audit

| สคริปต์ | คำสั่งหลัก | หน้าที่ |
| --- | --- | --- |
| `ui-button-audit.mjs` | `yarn audit:ui` | ทดสอบปุ่ม, แท็บ, การ์ด, และ responsive viewports (`1440×900`, `390×844`, `667×375`) ทั้ง TH/EN พร้อมสร้าง `summary.json` และ `report.html` ลง `artifacts/ui-audit/` |

```powershell
yarn audit:ui --lang=both --all-viewports               # 92 steps (TH/EN + Desktop + Mobile + Landscape)
yarn audit:ui --only-responsive --parallel              # 20 steps (Mobile Portrait + Landscape)
node scripts/audit/ui-button-audit.mjs --help           # ดู CLI flags ทั้งหมด
```

---

## 2. `scripts/demo/` — Demo Preflight & Cloudflare Tunnel

| สคริปต์ | คำสั่งหลัก | หน้าที่ |
| --- | --- | --- |
| `demo-preflight.mjs` | `yarn demo:check` | ตรวจ `/api/health`, Access Gate (`401` + login เมื่อตั้ง `DEMO_ACCESS_CODE`), GeoServer `/api/geo` WFS, และ allowlist `403` guard โดยไม่พิมพ์ secrets หรือข้อมูลดิบ |
| `demo-tunnel.mjs` | `yarn demo:tunnel` | สตาร์ท Next.js standalone (`127.0.0.1`), รัน preflight, เปิด Cloudflare Quick/Named Tunnel หรือโหมด `--app-only` (สำหรับ Pinggy/ngrok/Tailscale), รองรับ `--gate` / `--passcode` / `--watermark` / `--verbose` (`-v`) และปิด process tree สะอาดเมื่อกด `Ctrl+C` |

```powershell
yarn demo:check --url=http://127.0.0.1:3000
yarn demo:tunnel --with-app --build                     # Build + Start + Preflight + Quick Tunnel
yarn demo:tunnel:private                                # Build + Start + Access Gate (สุ่มรหัส) + Watermark + Quick Tunnel
yarn demo:private:local                                 # Build + Start + Access Gate + Watermark (เฉพาะ local สำหรับต่อ Pinggy/ngrok/Tailscale)
yarn demo:tunnel --with-app --passcode=MY-CODE          # เปิด Access Gate ด้วยรหัสที่กำหนดเอง
yarn demo:tunnel --name=popflow-demo --with-app         # Named Tunnel
node scripts/demo/demo-tunnel.mjs --help                # ดู CLI flags ทั้งหมด
```

---

## 3. `scripts/geoserver/` — GeoServer Styles, SQL Views & Cache

| สคริปต์ | คำสั่งหลัก | หน้าที่ |
| --- | --- | --- |
| `sync-sld-styles.mjs` | `yarn sync:sld` | ซิงก์ SLD ทั้ง **7 ตัว** (4 data layers + 3 bilingual TH/EN label layers) จาก `FIXED_*_STOPS` ใน `app/utils/geoserverUrls.ts`, ตรวจ GetMap PNG และล้าง Nginx cache |
| `setup-hourly-views.mjs` | `node scripts/geoserver/setup-hourly-views.mjs` | สร้าง/อัปเดต GeoServer parameterized SQL Views (`mobility_density_grid`, `mobility_grid_hourly`, `mobility_od_trips`, `mobility_od_hourly`, `mobility_migration`, `mobility_migration_monthly`) |
| `warm-hotspot-cache.mjs` | `node scripts/geoserver/warm-hotspot-cache.mjs` | อุ่น Nginx tile cache สำหรับเลเยอร์ 100m Grid (`WARM_MONTH`, `WARM_CONCURRENCY`) |

> `sync-sld-styles.mjs` และ `setup-hourly-views.mjs` โหลด `.env.local` → `.env` อัตโนมัติ (ลำดับความสำคัญ: **Shell > `.env.local` > `.env`**) และต้องตั้ง `GEOSERVER_ADMIN_PASSWORD` (ยกเว้น `--dry-run`)

```powershell
node scripts/geoserver/sync-sld-styles.mjs --dry-run    # ตรวจความถูกต้องของ SLD XML โดยไม่เขียนขึ้น GeoServer
yarn sync:sld                                           # อัปเดต SLD ทั้งหมดและล้าง Nginx cache
```

---

## 4. `scripts/data/` — Data ETL, PostGIS Import, OSRM & Basemap COG

| สคริปต์ | หน้าที่ |
| --- | --- |
| `convert-ais-csv-to-int.mjs` | แปลงคอลัมน์สัดส่วน/ค่าทศนิยมในไฟล์ mobility CSV ให้เป็นจำนวนเต็มที่ผลรวมตรงกับยอดรวม |
| `import-mobility.mjs` | นำเข้าไฟล์ mobility CSV (`*_int.csv`) เข้า PostGIS (`mobility_db`) ใน container `geonext-postgis` |
| `update-od-osrm.mjs` | คำนวณเส้นทางถนนจริงสำหรับ OD corridors ผ่าน OSRM (`OSRM_BASE_URL`) และอัปเดต geometry ใน PostGIS |
| `update-subdistrict-boundaries.mjs` | อัปเดตขอบเขตตำบลใน PostGIS จากไฟล์ GeoJSON มาตรฐาน |
| `prepare-satellite-cog.ps1` | แปลงไฟล์ Sentinel-2 Cloudless GeoTIFF เป็น Cloud Optimized GeoTIFF (COG) ด้วย `gdal_translate` |

```powershell
node scripts/data/convert-ais-csv-to-int.mjs <input.csv> [output.csv] [--masked=0|keep]
node scripts/data/import-mobility.mjs <file_int.csv> [--province="CHIANG MAI"] [--db=mobility_db] [--container=geonext-postgis]
node scripts/data/update-od-osrm.mjs
node scripts/data/update-subdistrict-boundaries.mjs [path/to/subdistricts.geojson]
.\scripts\data\prepare-satellite-cog.ps1 -InputTif path\to\sentinel2_th.tif -OutputCogTif path\to\sentinel2_cog.tif
```
