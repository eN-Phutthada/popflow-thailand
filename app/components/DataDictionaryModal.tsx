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
              PopFlow Thailand — เชียงใหม่, ลำพูน, ร้อยเอ็ด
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
              1. จำนวนประชากรในพื้นที่รายตำบล
            </div>
            <p className="mt-0.5 text-zinc-600">
              รวมกลุ่มคนที่อยู่ในพื้นที่จริง ณ เดือนที่เลือก (พ.ย. 67 – ต.ค. 68):{' '}
              <strong>ไม่ย้ายถิ่น + ย้ายเข้า + ย้ายในเขต</strong> จำแนกเพศ, 6 ช่วงอายุ
              (&lt;18, 18–25, 26–35, 36–45, 46–60, 60+ ปี) และ 4 ระดับกำลังซื้อ
              (สูงมาก, สูง, ปานกลาง, ต่ำ) ครอบคลุมจังหวัดเชียงใหม่และร้อยเอ็ด
            </p>
          </div>

          <div className="rounded-lg bg-zinc-50 p-3">
            <div className="font-semibold text-zinc-900">
              2. ความหนาแน่นระดับพิกัด (วงกลม Lat/Lng)
            </div>
            <p className="mt-0.5 text-zinc-600">
              ข้อมูลความหนาแน่นระดับพิกัดรายชั่วโมง (00:00–23:00 น.) ประจำเดือน ต.ค.
              2568 สำหรับจังหวัดลำพูน (จุดที่มีผู้ใช้งาน{' '}
              <strong>&lt; 30 คน</strong>{' '}
              จะแสดงเป็นจุดเทาจางเมื่อซูมใกล้และปกปิดข้อมูลย่อยเพื่อความเป็นส่วนตัว)
            </p>
            <p className="mt-1 text-zinc-600">
              • <strong>โหมดจุดจริง</strong>: แสดงทุกพิกัดราย 55×55 ม. ตรงตามข้อมูลดิบ 1:1
              <br />• <strong>โหมดรวมกลุ่ม (Merged)</strong>: ยุบรวมวงขนาดใหญ่ที่ซ้อนทับกัน (≥ 1,200 คน) ไว้ที่จุดกึ่งกลางถ่วงน้ำหนักเพื่อลดการบังกัน โดยตัวเลขคือผลรวมการปรากฏตัวของกลุ่มจุดที่รวมเข้าด้วยกัน
            </p>
          </div>

          <div className="rounded-lg bg-zinc-50 p-3">
            <div className="font-semibold text-zinc-900">
              3. เส้นทางการเดินทางต้นทาง–ปลายทาง
            </div>
            <p className="mt-0.5 text-zinc-600">
              ข้อมูลปริมาณการเดินทางระหว่างคู่พื้นที่รายวัน (1–30 ก.ย. 2568) และรายชั่วโมง
              พร้อมระยะทางและเวลาเฉลี่ย ครอบคลุมทั้งเชียงใหม่ ลำพูน และร้อยเอ็ด
            </p>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="font-semibold text-emerald-950">
              4. เข้า–ออกเขตและการย้ายถิ่นรายตำบล
            </div>
            <p className="mt-0.5 text-emerald-900/90">
              ค่าเริ่มต้นแสดงส่วนต่างระหว่างกลุ่มย้ายเข้ากับกลุ่มย้ายออก
              ในเดือนที่เลือก และสามารถสลับดูแยกเฉพาะ{' '}
              <strong>ย้ายเข้า, ย้ายในเขต, ย้ายออก, ไม่ย้ายถิ่น</strong> ได้ในเมนูนี้
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
