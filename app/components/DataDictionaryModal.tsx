'use client';

interface DataDictionaryModalProps {
  onClose: () => void;
}

export default function DataDictionaryModal({
  onClose,
}: DataDictionaryModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-data-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="animate-panel-in thin-scrollbar max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200/85 bg-white p-5 text-sm text-zinc-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-3">
          <div>
            <h2
              id="about-data-title"
              className="text-base font-bold text-zinc-900"
            >
              แหล่งที่มาและคำอธิบายข้อมูล
            </h2>
            <p className="text-xs text-zinc-500">
              PopFlow Thailand — Data Dictionary
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างข้อมูล"
            className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            ✕
          </button>
        </div>

        <div className="mt-3.5 space-y-3 text-xs leading-relaxed text-zinc-700">
          <div className="rounded-lg bg-zinc-50 p-3">
            <div className="font-semibold text-zinc-900">
              1. ประชากรรายเขต / อำเภอ
            </div>
            <p className="mt-0.5 text-zinc-600">
              ข้อมูลจาก{' '}
              <strong>HDX Thailand Subnational Population (ปี 2023)</strong>{' '}
              จำแนกเพศและช่วงอายุ (0–14, 15–24, 25–59, 60+ ปี)
            </p>
          </div>

          <div className="rounded-lg bg-zinc-50 p-3">
            <div className="font-semibold text-zinc-900">
              2. ความหนาแน่นระดับพิกัด (วงกลม Lat/Lng)
            </div>
            <p className="mt-0.5 text-zinc-600">
              ข้อมูลความหนาแน่นเชิงพื้นที่จาก{' '}
              <strong>Meta / CIESIN HRSL (ปี 2020)</strong>{' '}
              ปรับเทียบสัดส่วนให้สอดคล้องกับประชากรระดับอำเภอ/เขตปี 2023
            </p>
          </div>

          <div className="rounded-lg bg-zinc-50 p-3">
            <div className="font-semibold text-zinc-900">
              3. เส้นทางการเดินทางหลัก
            </div>
            <p className="mt-0.5 text-zinc-600">
              เส้นทางจำลองบนโครงข่ายถนนจริงด้วย{' '}
              <strong>OSRM / OpenStreetMap</strong> แบ่งช่วงเวลาเร่งด่วน
              (เช้า / กลางวัน / เย็น)
            </p>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
            <div className="font-semibold text-amber-950">
              4. ปริมาณเข้า–ออกเขต (ค่าประมาณการ)
            </div>
            <p className="mt-0.5 text-amber-900/90">
              คำนวณจากแบบจำลองโดยปรับเทียบกับประชากรจริงปี 2023, ความหนาแน่น
              HRSL และปริมาณเส้นทางหลักที่เชื่อมต่อแต่ละเขต
              (ใช้เพื่อการวิเคราะห์เปรียบเทียบ ไม่ใช่ตัวเลขตรวจนับจริงจากเซ็นเซอร์)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
