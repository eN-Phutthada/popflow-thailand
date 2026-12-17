'use client';

import { useBottomSheetDrag } from '../../hooks/useBottomSheetDrag';
import type { TravelRouteStats } from '../../types/geo';
import CloseIcon from './CloseIcon';

interface RouteDetailCardProps {
  route: TravelRouteStats & { filteredCommuters: number };
  onClose: () => void;
}

export default function RouteDetailCard({
  route,
  onClose,
}: RouteDetailCardProps) {
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose });

  return (
    <div
      ref={sheetRef}
      {...sheetTouchHandlers}
      className={`animate-sheet-in md:animate-panel-in pointer-events-auto thin-scrollbar w-full shrink-0 overflow-y-auto overscroll-y-contain rounded-t-2xl border border-zinc-200/85 bg-white p-4 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 md:max-h-[calc(100vh-3.5rem)] md:w-72 md:rounded-2xl md:p-3.5 lg:w-96 lg:p-5 ${snapHeightClass}`}
    >
      <div
        className="-mx-4 -mt-4 mb-2 cursor-grab touch-none pt-3 pb-1.5 active:cursor-grabbing md:hidden"
        {...handlePointerHandlers}
      >
        <button
          type="button"
          onClick={cycleSnap}
          aria-label={
            snap === 'expanded'
              ? 'ย่อหน้าต่าง'
              : snap === 'peek'
                ? 'เปิดขนาดกลาง'
                : 'ขยายหน้าต่าง'
          }
          className="mx-auto block h-1.5 w-11 rounded-full bg-zinc-300 transition-colors hover:bg-zinc-400"
        />
      </div>
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
        <div>
          <h2 className="text-base font-bold text-zinc-900">
            {route.fromName} → {route.toName}
          </h2>
          <p className="text-xs text-zinc-500">เส้นทางการเดินทาง (OSRM)</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดรายละเอียดเส้นทาง"
          className="hidden h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 md:flex"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="mt-3 space-y-2 text-sm">
        <div className="rounded-lg bg-zinc-50 p-3">
          <div className="text-xs text-zinc-500">ความหนาแน่นผู้เดินทาง</div>
          <div className="text-xl font-bold text-rose-600">
            {Number(route.filteredCommuters).toLocaleString()} คน/วัน
          </div>
        </div>
        <div className="flex justify-between text-xs text-zinc-600">
          <span>ระยะทาง / เวลา</span>
          <span className="font-semibold text-zinc-900">
            {route.distanceKm > 0
              ? `${route.distanceKm} กม. (${route.durationMin} นาที)`
              : '-'}
          </span>
        </div>
        <div className="flex justify-between text-xs text-zinc-600">
          <span>ช่วงเวลาเร่งด่วน</span>
          <span className="font-semibold text-zinc-900">{route.peakHour}</span>
        </div>
        <p className="border-t border-zinc-200 pt-2 text-[11px] text-zinc-400">
          ที่มา: แบบจำลองเส้นทางคมนาคมหลัก (OSRM / OpenStreetMap)
        </p>
      </div>
    </div>
  );
}
