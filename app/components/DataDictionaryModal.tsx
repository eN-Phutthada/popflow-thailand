'use client';

import { X } from 'lucide-react';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface DataDictionaryModalProps {
  open?: boolean;
  onClose: () => void;
}

export default function DataDictionaryModal({
  open = true,
  onClose,
}: DataDictionaryModalProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="thin-scrollbar max-h-[85dvh] w-full max-w-md gap-0 overflow-y-auto rounded-2xl border border-zinc-200/85 bg-white p-5 text-sm text-zinc-800 shadow-2xl sm:max-w-md"
      >
        <DialogHeader className="flex-row items-start justify-between gap-2 border-b border-zinc-200 pb-3 text-left">
          <div className="space-y-0.5">
            <DialogTitle className="text-base font-bold text-zinc-900">
              แหล่งที่มาและคำอธิบายข้อมูล
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-600">
              PopFlow Thailand — เชียงใหม่, ลำพูน, ร้อยเอ็ด
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="ปิดหน้าต่างข้อมูล"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </DialogClose>
        </DialogHeader>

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
              2. ความหนาแน่นระดับพิกัด (Grid 100 ม.)
            </div>
            <p className="mt-0.5 text-zinc-600">
              ข้อมูลความหนาแน่นระดับพิกัดรายชั่วโมง (00:00–23:00 น.) ประจำเดือน ต.ค.
              2568 สำหรับจังหวัดลำพูน แสดงจุดพิกัดจริงราย 100 ม. (จุดที่มีผู้ใช้งาน{' '}
              <strong>&lt; 30 คน</strong>{' '}
              จะแสดงเป็นจุดเทาจางเมื่อซูมใกล้และปกปิดข้อมูลย่อยเพื่อความเป็นส่วนตัว)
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
      </DialogContent>
    </Dialog>
  );
}
