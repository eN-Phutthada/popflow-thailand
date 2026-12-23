'use client';

import { useBottomSheetDrag } from '../../hooks/useBottomSheetDrag';
import { useHourlyTrend } from '../../hooks/useHourlyTrend';
import type { DemographicFilter, GeoServerDistrictProps } from '../../types/geo';
import {
  formatMobilityMonthTh,
  formatMobilityProvinceTh,
} from '../../utils/dataSources';
import type { HotspotProps } from '../../utils/geoserver';
import CloseIcon from './CloseIcon';
import DemographicBreakdownSection from './DemographicBreakdownSection';
import HourlySparkline from './HourlySparkline';

interface HotspotDetailCardProps {
  hotspot: HotspotProps;
  matchedDistrict: GeoServerDistrictProps | null;
  isDemographicFiltered: boolean;
  filter?: DemographicFilter;
  minDensityThreshold?: number;
  missingInSlice?: boolean;
  currentHour?: number;
  mergeHotspots?: boolean;
  onSelectHour?: (hour: number) => void;
  onClose: () => void;
  onSelectDistrict: (district: GeoServerDistrictProps) => void;
}

export default function HotspotDetailCard({
  hotspot,
  matchedDistrict,
  isDemographicFiltered,
  filter,
  minDensityThreshold = 0,
  missingInSlice = false,
  currentHour = hotspot.hour ?? 8,
  mergeHotspots = true,
  onSelectHour,
  onClose,
  onSelectDistrict,
}: HotspotDetailCardProps) {
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose });

  const mergedCount = Number(hotspot.merged_count ?? 1);
  const title =
    hotspot.amp_th ??
    (mergedCount > 1
      ? `กลุ่มความหนาแน่น (รวม ${mergedCount.toLocaleString()} จุด)`
      : `จุดพิกัด ${hotspot.hotspot_id ?? '-'}`);
  const provinceText = formatMobilityProvinceTh(
    hotspot.pro_th ?? hotspot.province ?? 'LAMPHUN',
  );
  const hourlyTrend = useHourlyTrend({
    kind: 'hotspot',
    proCode: hotspot.pro_code ?? '51',
    targetId: hotspot.hotspot_id,
    sliceKey: hotspot.month ?? '202510',
    mergeHotspots,
    filter,
  });

  return (
    <div
      ref={sheetRef}
      {...sheetTouchHandlers}
      className={`animate-sheet-in md:animate-panel-in pointer-events-auto thin-scrollbar w-full shrink-0 overflow-y-auto overscroll-y-contain rounded-t-2xl border border-zinc-200/85 bg-white p-3.5 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 md:max-h-[calc(100vh-3.5rem)] md:w-72 md:rounded-2xl md:p-3 lg:w-96 lg:p-3.5 ${snapHeightClass}`}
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
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2">
        <div>
          <h2 className="text-base font-bold text-zinc-900">
            {title}
          </h2>
          <p className="text-[11px] text-zinc-500">
            {provinceText} • ความหนาแน่นระดับ Grid รายชั่วโมง
          </p>
          {mergedCount > 1 && (
            <span className="mt-1 inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 ring-1 ring-violet-200/80">
              ยุบรวม {mergedCount.toLocaleString()} จุดพิกัดที่ทับซ้อน
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดรายละเอียดจุดพิกัด"
          className="hidden h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 md:flex"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="mt-2 space-y-1.5 text-xs">
        <div className="rounded-lg bg-zinc-50 px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
            <span>
              {isDemographicFiltered
                ? 'จำนวนผู้ใช้งาน (ตามตัวกรอง)'
                : 'จำนวนผู้ใช้งานระดับพิกัด'}
            </span>
            <span className="font-mono text-[10px] font-medium text-zinc-500">
              {Number(hotspot.lat).toFixed(5)}, {Number(hotspot.lng).toFixed(5)}
            </span>
          </div>
          <div className="text-lg font-bold text-zinc-900 tabular-nums">
            {Number(hotspot.raw_density ?? hotspot.density) === 0
              ? '< 30 คน/ชั่วโมง'
              : `${Number(hotspot.density).toLocaleString()} คน/ชั่วโมง`}
            {isDemographicFiltered &&
              hotspot.raw_density !== undefined &&
              Number(hotspot.raw_density) > 0 && (
                <span className="ml-1.5 text-[11px] font-normal text-zinc-500">
                  (ยอดเต็ม {Number(hotspot.raw_density).toLocaleString()})
                </span>
              )}
          </div>
          {Number(hotspot.raw_density ?? hotspot.density) === 0 && (
            <div className="mt-1 text-[11px] text-zinc-500">
              ข้อมูลย่อยถูกปกปิดเพื่อความเป็นส่วนตัว (&lt; 30 คน)
            </div>
          )}
          {mergedCount > 1 && Number(hotspot.density) > 0 && (
            <div className="mt-1 text-[11px] font-medium text-zinc-600">
              เฉลี่ย ~{Math.round(Number(hotspot.density) / mergedCount).toLocaleString()} คน/จุด (จาก{' '}
              {mergedCount.toLocaleString()} จุดพิกัด)
            </div>
          )}
          {missingInSlice ? (
            <div className="mt-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
              ไม่พบข้อมูลจุดพิกัดนี้ในชั่วโมงที่เลือก (แสดงข้อมูลล่าสุดก่อนหน้า)
            </div>
          ) : (
            minDensityThreshold > 0 &&
            Number(hotspot.density) < minDensityThreshold && (
              <div className="mt-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                จุดนี้ถูกซ่อนจากแผนที่เนื่องจากต่ำกว่าเกณฑ์ขั้นต่ำ (
                {minDensityThreshold.toLocaleString()} คน/ชม.)
              </div>
            )
          )}
        </div>

        <HourlySparkline
          bars={hourlyTrend.bars}
          currentHour={currentHour}
          peakHour={hourlyTrend.peakHour}
          peakValue={hourlyTrend.peakValue}
          maxValue={hourlyTrend.maxValue}
          unit="คน/ชม."
          loading={hourlyTrend.loading}
          onSelectHour={onSelectHour}
        />

        <DemographicBreakdownSection data={hotspot} filter={filter} />

        {matchedDistrict && (
          <button
            type="button"
            onClick={() => onSelectDistrict(matchedDistrict)}
            className="w-full rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-700"
          >
            ดูข้อมูลตำบล {matchedDistrict.tam_th}
          </button>
        )}

        <p className="border-t border-zinc-200 pt-1.5 text-[11px] text-zinc-400">
          ที่มา: ข้อมูลความหนาแน่นระดับพิกัด •{' '}
          {formatMobilityMonthTh(hotspot.month ?? '202510')}
        </p>
      </div>
    </div>
  );
}
