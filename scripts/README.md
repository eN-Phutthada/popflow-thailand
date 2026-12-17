# สคริปต์นำเข้าข้อมูลสำรวจจริงเข้า PostGIS

สคริปต์ทั้ง 2 ตัวใช้ Node.js มาตรฐาน (ไม่ต้องติดตั้ง package เพิ่ม) และนำเข้าข้อมูลตรงเข้า container `geonext-postgis` พร้อมล้าง Nginx cache อัตโนมัติ

## 1. นำเข้าข้อมูลประชากรรายอำเภอ/เขตจากกรมการปกครอง (DOPA)
- **แหล่งข้อมูล**: [สถิติประชากรทางการทะเบียนราษฎร์ (DOPA)](https://stat.bora.dopa.go.th/stat/statnew/statMONTH/statmonth/)
- เตรียมไฟล์ CSV (UTF-8) ที่มีคอลัมน์ `amp_code`, `male_count`, `female_count`, และช่วงอายุ `age_0_14_count`, `age_15_24_count`, `age_25_59_count`, `age_60_plus_count` (รองรับหัวตารางภาษาไทย เช่น `รหัสอำเภอ`, `ชาย`, `หญิง`)

```powershell
# ทดสอบอ่านไฟล์ก่อน (ยังไม่เขียนลง DB)
node scripts/import-dopa.mjs path\to\dopa_districts.csv --dry-run

# นำเข้าจริงเข้า districts_population และล้าง Nginx cache
node scripts/import-dopa.mjs path\to\dopa_districts.csv
```

## 2. นำเข้าจุดความหนาแน่นประชากรจาก WorldPop (หรือ HRSL)
- **แหล่งข้อมูล**: [WorldPop Thailand](https://hub.worldpop.org/geodata/listing?id=75)
- หากเริ่มต้นจากไฟล์ GeoTIFF (`.tif`) แปลงเป็น CSV ด้วย GDAL ก่อน:
  ```powershell
  gdal2xyz.py -csv -skipnodata tha_ppp_2020_constrained.tif worldpop_th.csv
  ```
- สคริปต์จะกรองเฉพาะจุดภายในประเทศไทย, ทำ Spatial Join (`ST_Contains`) เพื่อติด `amp_code`/`pro_code` ให้อัตโนมัติ, จัดเรียง index (`CLUSTER`), และล้าง Nginx cache

```powershell
# ทดสอบอ่านไฟล์ก่อน (ยังไม่เขียนลง DB)
node scripts/import-worldpop.mjs path\to\worldpop_th.csv --min-density=500 --dry-run

# แทนที่ข้อมูล population_hotspots ทั้งหมด (หรือเติม --append เพื่อเพิ่มต่อท้าย)
node scripts/import-worldpop.mjs path\to\worldpop_th.csv --min-density=500
```

## 3. Sync เกณฑ์สี & Scale จาก `app/utils/geoserver.ts` ไป GeoServer SLD
เมื่อแก้ไข `FIXED_POPULATION_STOPS`, `FIXED_HOTSPOT_STOPS`, `FIXED_ENTRY_EXIT_STOPS`, หรือ `FIXED_TRAVEL_STOPS` ใน `app/utils/geoserver.ts` ให้รันคำสั่งนี้เพื่ออัปเดต SLD ทั้ง 4 ตัวบน GeoServer ให้ตรงกันอัตโนมัติ:

```powershell
yarn sync:sld
```
