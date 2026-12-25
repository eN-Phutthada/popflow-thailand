'use client';

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useBottomSheetDrag } from '../../hooks/useBottomSheetDrag';
import { useHourlyTrend } from '../../hooks/useHourlyTrend';
import { DEFAULT_PROVINCE_CODE } from '../../config/map.config';
import type { DemographicFilter, TravelRouteStats } from '../../types/geo';
import { DEFAULT_MOBILITY_SLICE } from '../../utils/dataSources';
import CloseIcon from './CloseIcon';
import HourlySparkline from './HourlySparkline';

interface RouteDetailCardProps {
  route: TravelRouteStats & { filteredCommuters: number };
  overlappingRoutes?: Array<TravelRouteStats & { filteredCommuters: number }>;
  onSelectOverlappingRoute?: (
    route: TravelRouteStats & { filteredCommuters: number },
  ) => void;
  onHoverOverlappingRoute?: (
    route: (TravelRouteStats & { filteredCommuters: number }) | null,
  ) => void;
  minCommutersThreshold?: number;
  tripDate?: string;
  filter?: DemographicFilter;
  onSelectHour?: (hour: number) => void;
  onClose: () => void;
  onFocusSubdistrict?: (subdistrictName: string) => void;
}

const EMPTY_OVERLAPPING_ROUTES: Array<
  TravelRouteStats & { filteredCommuters: number }
> = [];

const RouteDetailCard = memo(function RouteDetailCard({
  route,
  overlappingRoutes = EMPTY_OVERLAPPING_ROUTES,
  onSelectOverlappingRoute,
  onHoverOverlappingRoute,
  minCommutersThreshold = 0,
  tripDate = DEFAULT_MOBILITY_SLICE.tripDate,
  filter,
  onSelectHour,
  onClose,
  onFocusSubdistrict,
}: RouteDetailCardProps) {
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose });

  const listRef = useRef<HTMLDivElement | null>(null);
  const [showBottomFade, setShowBottomFade] = useState(false);
  const hourlyTrend = useHourlyTrend({
    kind: 'route',
    proCode: route.proCode || DEFAULT_PROVINCE_CODE,
    targetId: route.id,
    sliceKey: tripDate,
    filter,
  });

  const updateScrollFade = useCallback(() => {
    const el = listRef.current;
    if (!el) {
      setShowBottomFade(false);
      return;
    }
    setShowBottomFade(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(updateScrollFade);
    return () => cancelAnimationFrame(frame);
  }, [overlappingRoutes, updateScrollFade]);

  return (
    <div
      ref={sheetRef}
      {...sheetTouchHandlers}
      className={`animate-sheet-in md:animate-panel-in pointer-events-auto thin-scrollbar w-full shrink-0 overflow-y-auto overscroll-y-contain rounded-t-2xl border border-zinc-200/85 bg-white p-4 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 md:max-h-[calc(100vh-3.5rem)] md:w-72 md:rounded-2xl md:p-3.5 lg:w-96 lg:p-5 short:max-h-[calc(100dvh-9.25rem)] short:w-72 short:rounded-2xl short:p-2.5 ${snapHeightClass}`}
    >
      <div
        className="-mx-4 -mt-4 mb-2 cursor-grab touch-none pt-3 pb-1.5 active:cursor-grabbing md:hidden short:hidden"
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
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-1.5 text-base font-bold text-zinc-900">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-200" />
              <span>{route.fromName}</span>
            </span>
            <span className="text-zinc-600">→</span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-rose-600 ring-2 ring-rose-200" />
              <span>{route.toName}</span>
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-zinc-600">
            เส้นทางเดินทาง • {route.city || 'ข้อมูลการเคลื่อนที่'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดรายละเอียดเส้นทาง"
          className="hidden h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 md:flex short:flex"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="mt-3 space-y-2 text-sm">
        {overlappingRoutes.length > 1 && onSelectOverlappingRoute && (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-2">
            <div className="mb-1.5 text-[11px] font-medium text-zinc-600">
              พบ {overlappingRoutes.length} เส้นทางซ้อนกัน (เลือกดูข้อมูล):
            </div>
            <div
              className="relative"
              onMouseLeave={() => onHoverOverlappingRoute?.(null)}
            >
              <div
                ref={listRef}
                onScroll={updateScrollFade}
                className="thin-scrollbar flex max-h-[118px] flex-col gap-1 overflow-y-auto pr-1 pb-2"
              >
                {overlappingRoutes.map((item, idx) => {
                  const active = item.id === route.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectOverlappingRoute(item)}
                      onMouseEnter={() =>
                        onHoverOverlappingRoute?.(active ? null : item)
                      }
                      onFocus={() =>
                        onHoverOverlappingRoute?.(active ? null : item)
                      }
                      className={`flex items-center justify-between gap-2 rounded-md border px-2 py-1 text-left text-[11px] transition-colors ${
                        active
                          ? 'border-zinc-900 bg-zinc-900 font-semibold text-white'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <span className="truncate">
                        {idx + 1}. {item.fromName} → {item.toName}
                      </span>
                      <span
                        className={`shrink-0 tabular-nums ${
                          active ? 'text-zinc-200' : 'text-zinc-600'
                        }`}
                      >
                        {item.filteredCommuters.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div
                className={`pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-zinc-50 via-zinc-50/80 to-transparent transition-opacity duration-150 ${
                  showBottomFade ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>
          </div>
        )}
        <div className="rounded-lg bg-zinc-50 p-3">
          <div className="text-xs text-zinc-600">ปริมาณการเดินทาง (ตามตัวกรอง)</div>
          <div className="text-xl font-bold text-zinc-900 tabular-nums">
            {Number(route.filteredCommuters).toLocaleString()} เที่ยว/ชั่วโมง
          </div>
          {route.filteredCommuters !== route.commuters && (
            <div className="mt-0.5 text-[11px] text-zinc-600">
              ยอดเต็ม {Number(route.commuters).toLocaleString()} เที่ยว
            </div>
          )}
          {minCommutersThreshold > 0 &&
            route.filteredCommuters < minCommutersThreshold && (
              <div className="mt-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                เส้นทางนี้ถูกซ่อนจากแผนที่เนื่องจากต่ำกว่าเกณฑ์ขั้นต่ำ (
                {minCommutersThreshold.toLocaleString()} เที่ยว/ชม.)
              </div>
            )}
        </div>
        <div className="flex justify-between text-xs text-zinc-600">
          <span>ระยะทาง / เวลาเฉลี่ย</span>
          <span className="font-semibold text-zinc-900">
            {route.distanceKm > 0
              ? `${route.distanceKm} กม. (${route.durationMin} นาที)`
              : '-'}
          </span>
        </div>
        <div className="flex justify-between text-xs text-zinc-600">
          <span>ช่วงเวลา</span>
          <span className="font-semibold text-zinc-900">{route.peakHour}</span>
        </div>
        <HourlySparkline
          bars={hourlyTrend.bars}
          currentHour={route.hour ?? 8}
          peakHour={hourlyTrend.peakHour}
          peakValue={hourlyTrend.peakValue}
          maxValue={hourlyTrend.maxValue}
          unit="เที่ยว/ชม."
          loading={hourlyTrend.loading}
          onSelectHour={onSelectHour}
        />
        {onFocusSubdistrict && (
          <div className="flex flex-col gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onFocusSubdistrict(route.fromName)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
              ดูเส้นเข้า–ออกของ {route.fromName}
            </button>
            <button
              type="button"
              onClick={() => onFocusSubdistrict(route.toName)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 transition-colors hover:bg-rose-100"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-rose-600" />
              ดูเส้นเข้า–ออกของ {route.toName}
            </button>
          </div>
        )}
        <p className="border-t border-zinc-200 pt-2 text-[11px] text-zinc-600">
          ที่มา: ข้อมูลเส้นทางเดินทาง (ฐานข้อมูลการเคลื่อนที่)
        </p>
      </div>
    </div>
  );
});

export default RouteDetailCard;
