# Demo Deployment Guide (Windows PC Host + Cloudflare Tunnel)

คู่มือสำหรับเปิด **PopFlow Thailand** เป็นลิงก์สาธารณะชั่วคราว (HTTPS + HTTP/2) จากเครื่องคอมพิวเตอร์ Windows โดยปลอดภัย — บริการฐานข้อมูลและ GIS ทั้งหมด (`postgis`, `geoserver`, `nginx-cache`, `osrm`) ถูกล็อกไว้ที่ `127.0.0.1` เท่านั้น และเปิดออกเฉพาะพอร์ต `3000` ของ Next.js ผ่าน `cloudflared`

---

## 1. โหมด Hybrid (แนะนำสำหรับ Demo บนโน้ตบุ๊ก / PC)

เร็วที่สุด ปรับแก้ง่าย และใช้ RAM น้อยกว่าการรัน Next.js ใน Docker

```powershell
# 1) เปิด GIS stack (PostGIS + GeoServer + Nginx Cache + OSRM)
docker compose up -d

# 2) Build production bundle (Next.js standalone)
$env:NODE_ENV = 'production'
yarn build

# 3) สตาร์ท Next.js แบบ bind เฉพาะ 127.0.0.1 และเปิดอ่าน cf-connecting-ip
$env:TRUST_CLOUDFLARE_TUNNEL = 'true'
yarn start -H 127.0.0.1 -p 3000
```

เปิดอีกหน้าต่าง PowerShell แล้วตรวจความพร้อมก่อนแชร์ลิงก์:

```powershell
yarn demo:check
```

ต้องได้ `All 3/3 preflight checks passed.` (`App Health`, `GeoServer Proxy`, และ `Proxy Allowlist Guard 403`)

---

## 2. โหมด Full Docker (All-in-One ด้วย Compose Profile `app`)

เหมาะสำหรับเครื่องที่ต้องการรันทุกอย่างใน container ชุดเดียวโดยไม่กระทบคำสั่ง `docker compose up -d` เดิม:

```powershell
# ตั้งค่า TRUST_CLOUDFLARE_TUNNEL=true ใน .env หรือส่งผ่าน environment
$env:TRUST_CLOUDFLARE_TUNNEL = 'true'
docker compose --profile app up -d --build

# ตรวจความพร้อม
yarn demo:check
```

- Container `geonext-web` (non-root user `nextjs`) จะ bind เฉพาะ `127.0.0.1:3000:3000` และยิง `/api/geo` ไปที่ `http://nginx-cache:80/geoserver` ภายใน Docker network โดยอัตโนมัติ

---

## 3. เปิดลิงก์สาธารณะ HTTPS + HTTP/2 ด้วย Cloudflare Tunnel (`cloudflared`)

ติดตั้ง `cloudflared` บน Windows (ครั้งเดียว):

```powershell
winget install --id Cloudflare.cloudflared
```

### 3.1 แบบด่วนไม่ต้องมีโดเมน (Quick Tunnel — แนะนำสำหรับ Demo)

สามารถสั่งรันผ่านสคริปต์ของโปรเจกต์ (`scripts/demo/demo-tunnel.mjs`) ซึ่งจะตรวจ `cloudflared`, รัน preflight (`yarn demo:check`), เปิด Tunnel และปิดทุกโปรเซสให้สะอาดเมื่อกด `Ctrl+C`:

```powershell
# แบบรันครบจบในคำสั่งเดียว (สตาร์ท Next.js 127.0.0.1:3000 + TRUST_CLOUDFLARE_TUNNEL=true + preflight + Quick Tunnel)
yarn demo:tunnel --with-app

# หรือ build production ใหม่ก่อนแล้วเปิด Tunnel ทันที
yarn demo:tunnel --with-app --build

# แบบ Private Demo (Build + เปิด Access Gate สุ่มรหัสผ่านชั่วคราว + ลายน้ำภายใน + Quick Tunnel)
yarn demo:tunnel:private

# หรือกำหนดรหัสผ่าน Access Gate / ข้อความลายน้ำเองผ่าน CLI flags
yarn demo:tunnel --with-app --build --passcode=YOUR-CODE --watermark="INTERNAL DEMO"

# หรือกรณีสตาร์ท Next.js / Docker ไว้แล้ว (ต้องตั้ง TRUST_CLOUDFLARE_TUNNEL=true) ต้องการแค่ preflight + เปิด Quick Tunnel
yarn demo:tunnel
```

- `--gate` จะใช้ `DEMO_ACCESS_CODE` จาก environment หากตั้งไว้ หรือสุ่มรหัสผ่านชั่วคราวต่อรอบ (`POP-XXXX-XXXX`) และพิมพ์แสดงในแบนเนอร์พร้อมลิงก์ `https://*.trycloudflare.com`
- `--passcode=<value>` ใช้กำหนด `DEMO_ACCESS_CODE` เอง (มีผลเหนือ `--gate`)
- `--watermark` / `--watermark=<text>` ใช้ตั้ง `NEXT_PUBLIC_WATERMARK_TEXT` (ค่าเริ่มต้น `CONFIDENTIAL — INTERNAL DEMO`) ซึ่งต้องใช้คู่กับ `--build` เพื่อให้ค่าถูกฝังลง client bundle
- `--verbose` / `-v` แสดง log `INF` เต็มของ `cloudflared` (ค่าเริ่มต้นซ่อน `INF` และแสดงเฉพาะ `ERR` / `WRN` สำคัญ)
- `--app-only` รันเฉพาะ Next.js standalone + preflight (ข้าม `cloudflared`) พร้อมพิมพ์คำสั่งต่อ Tunnel ทางเลือก

### 3.2 โหมด `--app-only` สำหรับใช้คู่กับ Tunnel ทางเลือก (หาก `trycloudflare.com` ติด `NXDOMAIN`)

```powershell
# สตาร์ท Next.js standalone + Access Gate + Watermark บน http://127.0.0.1:3000
yarn demo:private:local
```

จากนั้นเปิดอีกหน้าต่าง PowerShell เพื่อเปิด HTTPS Tunnel ด้วยบริการที่สะดวก:

```powershell
ssh -p 443 -R0:127.0.0.1:3000 a.pinggy.io           # Pinggy (ไม่ต้องลงโปรแกรมเพิ่ม)
ssh -R 80:127.0.0.1:3000 nokey@localhost.run        # localhost.run
ngrok http 3000                                     # ngrok
tailscale funnel 3000                               # Tailscale Funnel
```

หรือรัน `cloudflared` โดยตรง:

```powershell
cloudflared tunnel --url http://127.0.0.1:3000
```

จะได้ลิงก์สาธารณะ `https://<random-name>.trycloudflare.com` (รองรับ HTTPS + HTTP/2 อัตโนมัติ, ไม่ต้องเปิดพอร์ต Router)

### 3.3 แบบมีโดเมนถาวร (Named Tunnel — สรุปสั้น)

```powershell
cloudflared tunnel login
cloudflared tunnel create popflow-demo
cloudflared tunnel route dns popflow-demo demo.yourdomain.com
yarn demo:tunnel --name=popflow-demo --with-app
```

---

## 4. Demo Day Checklist

- **ป้องกันเครื่องหลับ (Windows Sleep):** เสียบสายชาร์จ และตั้งค่า *Settings → System → Power & battery → Screen and sleep → Never* (ขณะเสียบปลั๊ก) หรือรันชั่วคราว:
  ```powershell
  powercfg /change standby-timeout-ac 0
  ```
- **ตรวจ Mixed Content:** หากตั้งค่า `NEXT_PUBLIC_SATELLITE_TILE_URL` ใน `.env.local` ต้องใช้ URL แบบ `https://...` เท่านั้น (ส่วน `/api/geo` และ `/tiles/basemap.pmtiles` เป็น relative path อยู่แล้ว)
- **ตรวจ `X-Cache-Status` และ HTTP/2 (`h2`) บนลิงก์จริง:**
  1. เปิดลิงก์ `https://...` ใน Chrome → เปิด DevTools → แท็บ **Network** (เปิดคอลัมน์ `Protocol`)
  2. ยืนยันว่า request วิ่งผ่าน `h2` (หรือ `h3`), `/api/geo/...` มี `Cache-Control: public, max-age=300, stale-while-revalidate=3600` และแสดง `X-Cache-Status: HIT` เมื่อโหลดซ้ำ
  3. ทดสอบเปิดหน้าจากมือถือ (4G/5G) เพื่อยืนยันว่า `TRUST_CLOUDFLARE_TUNNEL=true` แยก rate-limit bucket ตาม IP ผู้ชมแต่ละคนได้ปกติ
- **ปิด Tunnel ทันทีหลังจบ Demo:**
  1. กด `Ctrl+C` ในหน้าต่างที่รัน `cloudflared` เพื่อตัดลิงก์สาธารณะทันที
  2. หยุด Next.js (`Ctrl+C` ในโหมด Hybrid หรือ `docker compose --profile app stop web` ในโหมด Full Docker)
