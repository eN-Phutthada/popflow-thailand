'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { useBottomSheetDrag } from '../../hooks/useBottomSheetDrag';
import { useHourlyTrend } from '../../hooks/useHourlyTrend';
import type { DemographicFilter, GeoServerDistrictProps } from '../../types/geo';
import {
  DEFAULT_MOBILITY_SLICE,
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

  const title =
    hotspot.amp_th ??
    (matchedDistrict
      ? `จุดพิกัด 100 ม. • ต.${matchedDistrict.tam_th}`
      : `จุดพิกัด 100 ม. (${Number(hotspot.lat).toFixed(4)}, ${Number(hotspot.lng).toFixed(4)})`);
  const provinceText = formatMobilityProvinceTh(
    hotspot.pro_th ?? hotspot.province ?? 'LAMPHUN',
  );
  const hourlyTrend = useHourlyTrend({
    kind: 'hotspot',
    proCode: hotspot.pro_code ?? '51',
    targetId: hotspot.hotspot_id,
    sliceKey: hotspot.month ?? DEFAULT_MOBILITY_SLICE.densityMonth,
    filter,
  });

  return (
    <Card
      ref={sheetRef}
      {...sheetTouchHandlers}
      className={`animate-sheet-in md:animate-panel-in pointer-events-auto thin-scrollbar w-full shrink-0 gap-0 overflow-x-hidden overflow-y-auto overscroll-y-contain rounded-t-2xl rounded-b-none border border-zinc-200/85 bg-white p-3.5 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 md:max-h-[calc(100vh-2.5rem)] md:w-72 md:rounded-2xl md:p-3 lg:w-96 lg:p-3 short:max-h-[calc(100dvh-9.25rem)] short:w-72 short:rounded-2xl short:p-2.5 ${snapHeightClass}`}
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
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-1.5">
        <div>
          <h2 className="text-base font-bold leading-snug text-zinc-900">
            {title}
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-600">
            <span>{provinceText} • ความหนาแน่นระดับ Grid สะสมรายเดือน</span>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="ปิดรายละเอียดจุดพิกัด"
          className="hidden text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900 md:flex short:flex"
        >
          <CloseIcon />
        </Button>
      </div>

      <div className="mt-2 space-y-2 text-xs">
        {overlappingHotspots.length > 1 &&
          onSelectOverlappingHotspot &&
          (() => {
            const matchedIdx = overlappingHotspots.findIndex(
              (item) =>
                (item.hotspot_id && item.hotspot_id === hotspot.hotspot_id) ||
                (!item.hotspot_id &&
                  item.lat === hotspot.lat &&
                  item.lng === hotspot.lng),
            );
            const selectedIdx = matchedIdx >= 0 ? matchedIdx : 0;
            const total = overlappingHotspots.length;
            const formatDensity = (item: HotspotProps) =>
              Number(item.raw_density ?? item.density) === 0
                ? '< 30'
                : Number(item.density).toLocaleString();
            const formatLabel = (item: HotspotProps) =>
              item.amp_th ??
              `(${Number(item.lat).toFixed(4)}, ${Number(item.lng).toFixed(4)})`;

            if (total === 2) {
              return (
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-200/80 bg-zinc-50/80 p-1">
                  {overlappingHotspots.map((item, idx) => {
                    const isSelected = idx === selectedIdx;
                    return (
                      <Button
                        key={`${idx}-${Number(item.lat).toFixed(5)}-${Number(item.lng).toFixed(5)}`}
                        type="button"
                        variant={isSelected ? 'default' : 'outline'}
                        size="xs"
                        onClick={() => onSelectOverlappingHotspot(item)}
                        className={`h-7 justify-between gap-1.5 px-2 text-[11px] ${
                          isSelected
                            ? 'bg-zinc-900 font-semibold text-white hover:bg-zinc-800'
                            : 'border-zinc-200/80 bg-white text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        <span className="truncate">
                          {idx + 1}. {formatLabel(item)}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums">
                          {formatDensity(item)}
                        </span>
                      </Button>
                    );
                  })}
                </div>
              );
            }

            return (
              <div className="flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-zinc-50/80 p-1">
                <Badge
                  variant="secondary"
                  className="h-6 shrink-0 rounded-md bg-zinc-200/80 px-1.5 font-mono text-[10px] font-semibold text-zinc-800 tabular-nums"
                >
                  จุด {selectedIdx + 1}/{total}
                </Badge>
                <Select
                  value={String(selectedIdx)}
                  onValueChange={(val) => {
                    const next = overlappingHotspots[Number(val)];
                    if (next) onSelectOverlappingHotspot(next);
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    aria-label="เลือกจุดพิกัดที่ซ้อนทับ"
                    className="h-6 min-w-0 flex-1 border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-900 *:data-[slot=select-value]:w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="max-h-56 w-(--radix-select-trigger-width) min-w-56 max-w-[calc(100vw-2rem)] bg-white"
                  >
                    {overlappingHotspots.map((item, idx) => (
                      <SelectItem
                        key={`${idx}-${Number(item.lat).toFixed(5)}-${Number(item.lng).toFixed(5)}`}
                        value={String(idx)}
                        className="text-xs"
                      >
                        <span className="flex w-full min-w-0 items-center justify-between gap-2">
                          <span className="min-w-0 truncate">
                            {idx + 1}. {formatLabel(item)}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-zinc-900 tabular-nums">
                            {formatDensity(item)} คน
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  aria-label="จุดซ้อนทับก่อนหน้า"
                  onClick={() =>
                    onSelectOverlappingHotspot(
                      overlappingHotspots[(selectedIdx - 1 + total) % total],
                    )
                  }
                  className="border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  aria-label="จุดซ้อนทับถัดไป"
                  onClick={() =>
                    onSelectOverlappingHotspot(
                      overlappingHotspots[(selectedIdx + 1) % total],
                    )
                  }
                  className="border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })()}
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
            <div className="mt-1 text-[11px] text-zinc-600">
              ข้อมูลย่อยถูกปกปิดเพื่อความเป็นส่วนตัว (&lt; 30 คน)
            </div>
          )}
          {Number(hotspot.density) > 0 && (
            <div className="mt-0.5 text-[11px] font-medium text-zinc-600 tabular-nums">
              เฉลี่ย ~{Math.round(Number(hotspot.density) / 31).toLocaleString()} คน/วัน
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
          loading={hourlyTrend.loading}
          onSelectHour={onSelectHour}
        />

        <DemographicBreakdownSection data={hotspot} filter={filter} />

        {matchedDistrict && (
          <Button
            type="button"
            size="sm"
            onClick={() => onSelectDistrict(matchedDistrict)}
            className="w-full bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-700"
          >
            ดูข้อมูลตำบล {matchedDistrict.tam_th}
          </Button>
        )}

        <p className="border-t border-zinc-200 pt-1 text-[11px] text-zinc-600">
          ที่มา: ข้อมูลความหนาแน่นระดับพิกัด •{' '}
          {formatMobilityMonthTh(
            hotspot.month ?? DEFAULT_MOBILITY_SLICE.densityMonth,
          )}
        </p>
      </div>
    </Card>
  );
}
