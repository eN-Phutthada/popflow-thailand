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
  overlappingHotspots?: HotspotProps[];
  onSelectOverlappingHotspot?: (hotspot: HotspotProps) => void;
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

const EMPTY_OVERLAPPING_HOTSPOTS: HotspotProps[] = [];

export default function HotspotDetailCard({
  hotspot,
  overlappingHotspots = EMPTY_OVERLAPPING_HOTSPOTS,
  onSelectOverlappingHotspot,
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
      className={`animate-sheet-in md:animate-panel-in pointer-events-auto thin-scrollbar w-full shrink-0 overflow-y-auto overscroll-y-contain rounded-t-2xl border border-zinc-200/85 bg-white p-3.5 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 md:max-h-[calc(100vh-2.5rem)] md:w-72 md:rounded-2xl md:p-3 lg:w-96 lg:p-3 ${snapHeightClass}`}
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
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-1.5">
        <div>
          <h2 className="text-base font-bold leading-snug text-zinc-900">
            {title}
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-600">
            <span>{provinceText} • ความหนาแน่นระดับ Grid สะสมรายเดือน</span>
            {mergedCount > 1 && (
              <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 ring-1 ring-violet-200/80">
                รวมกลุ่ม {mergedCount.toLocaleString()} จุด (ค่าสูงสุด)
              </span>
            )}
          </div>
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

      <div className="mt-2 space-y-2 text-xs">
        {overlappingHotspots.length > 1 && onSelectOverlappingHotspot && (
          <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-1.5">
            <div className="mb-1 text-[11px] font-semibold text-zinc-700">
              พบ {overlappingHotspots.length} จุดซ้อนทับ (เลือกสลับดู)
            </div>
            <div className="thin-scrollbar max-h-24 space-y-1 overflow-y-auto pr-0.5">
              {overlappingHotspots.map((item, idx) => {
                const isSelected =
                  (item.hotspot_id &&
                    item.hotspot_id === hotspot.hotspot_id) ||
                  (!item.hotspot_id &&
                    item.lat === hotspot.lat &&
                    item.lng === hotspot.lng);
                const label =
                  item.amp_th ??
                  (Number(item.merged_count ?? 1) > 1
                    ? `กลุ่มรวม ${Number(item.merged_count).toLocaleString()} จุด`
                    : `จุด ${item.hotspot_id ?? idx + 1}`);
                return (
                  <button
                    key={item.hotspot_id ?? `${item.lat}-${item.lng}-${idx}`}
                    type="button"
                    onClick={() => onSelectOverlappingHotspot(item)}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[11px] transition-colors ${
                      isSelected
                        ? 'bg-zinc-900 font-semibold text-white'
                        : 'bg-white text-zinc-700 ring-1 ring-zinc-200/80 hover:bg-zinc-100'
                    }`}
                  >
                    <span className="truncate">
                      {idx + 1}. {label}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums">
                      {Number(item.raw_density ?? item.density) === 0
                        ? '< 30'
                        : Number(item.density).toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="rounded-lg bg-zinc-50 px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-600">
            <span>
              {isDemographicFiltered
                ? 'จำนวนผู้ใช้งานสะสม (ตามตัวกรอง)'
                : 'จำนวนผู้ใช้งานสะสม (ต.ค. 68)'}
            </span>
            <span className="font-mono text-[11px] font-medium text-zinc-600">
              {Number(hotspot.lat).toFixed(5)}, {Number(hotspot.lng).toFixed(5)}
            </span>
          </div>
          <div className="text-lg font-bold text-zinc-900 tabular-nums">
            {Number(hotspot.raw_density ?? hotspot.density) === 0
              ? '< 30 คน'
              : `${Number(hotspot.density).toLocaleString()} คน`}
            {isDemographicFiltered &&
              hotspot.raw_density !== undefined &&
              Number(hotspot.raw_density) > 0 && (
                <span className="ml-1.5 text-[11px] font-normal text-zinc-600">
                  (ยอดเต็ม {Number(hotspot.raw_density).toLocaleString()})
                </span>
              )}
          </div>
          {Number(hotspot.raw_density ?? hotspot.density) === 0 && (
            <div className="mt-1 text-[11px] text-zinc-500">
              ข้อมูลย่อยถูกปกปิดเพื่อความเป็นส่วนตัว (&lt; 30 คน)
            </div>
          )}
          {Number(hotspot.density) > 0 && (
            <div className="mt-0.5 text-[11px] font-medium text-zinc-600 tabular-nums">
              เฉลี่ย ~{Math.round(Number(hotspot.density) / 31).toLocaleString()} คน/วัน
              {mergedCount > 1 && (
                <> • ค่าสูงสุดในกลุ่ม {mergedCount.toLocaleString()} จุด (ไม่นับซ้ำ)</>
              )}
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
                {minDensityThreshold.toLocaleString()} คน)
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
          unit="คน"
          subtitle={
            mergedCount > 1
              ? 'กราฟแสดงแนวโน้ม 24 ชม. ของจุดสูงสุดในกลุ่ม'
              : undefined
          }
          loading={hourlyTrend.loading}
          onSelectHour={onSelectHour}
        />

        <DemographicBreakdownSection data={hotspot} filter={filter} />

        {matchedDistrict && (
          <button
            type="button"
            onClick={() => onSelectDistrict(matchedDistrict)}
            className="w-full rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-700"
          >
            ดูข้อมูลตำบล {matchedDistrict.tam_th}
          </button>
        )}

        <p className="border-t border-zinc-200 pt-1 text-[11px] text-zinc-600">
          ที่มา: ข้อมูลความหนาแน่นระดับพิกัด •{' '}
          {formatMobilityMonthTh(hotspot.month ?? '202510')}
        </p>
      </div>
    </div>
  );
}
