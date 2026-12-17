'use client';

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
  return (
    <div className="pointer-events-auto w-full shrink-0 rounded-t-2xl bg-white p-4 text-sm text-zinc-800 shadow-2xl md:w-72 md:rounded-xl md:p-3.5 md:shadow-lg lg:w-96 lg:p-5">
      <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-zinc-300 md:hidden" />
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
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900"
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
