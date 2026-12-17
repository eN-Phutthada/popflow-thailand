'use client';

import { useEffect } from 'react';

interface ExportConfirmModalProps {
  format: 'csv' | 'png';
  filename: string;
  scopeLabel: string;
  detailLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ExportConfirmModal({
  format,
  filename,
  scopeLabel,
  detailLabel,
  onConfirm,
  onCancel,
}: ExportConfirmModalProps) {
  const isCsv = format === 'csv';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-5 text-sm text-zinc-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-3">
          <div>
            <h2
              id="export-confirm-title"
              className="text-base font-bold text-zinc-900"
            >
              {isCsv ? 'ยืนยันการส่งออกไฟล์ CSV' : 'ยืนยันการบันทึกภาพแผนที่ PNG'}
            </h2>
            <p className="text-xs text-zinc-500">{scopeLabel}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="ปิดหน้าต่างยืนยัน"
            className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            ✕
          </button>
        </div>

        <div className="mt-3.5 space-y-2 rounded-lg bg-zinc-50 p-3 text-xs text-zinc-700">
          <div className="flex justify-between gap-2">
            <span className="text-zinc-500">ชื่อไฟล์</span>
            <span className="truncate font-mono font-semibold text-zinc-900">
              {filename}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-zinc-500">ข้อมูล</span>
            <span className="font-medium text-zinc-900">{detailLabel}</span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800"
          >
            ยืนยันดาวน์โหลด
          </button>
        </div>
      </div>
    </div>
  );
}
