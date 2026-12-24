'use client';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { EntryExitViewMode, MenuTab } from '../../types/geo';
import {
  formatMobilityMonthTh,
  MOBILITY_LAYER_AVAILABILITY,
  MOBILITY_MONTHS,
  type MobilitySliceState,
} from '../../utils/dataSources';

interface MobilityControlsProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  selectedProvinceCode: string;
  mobilitySlice: MobilitySliceState;
  onSelectProvince: (proCode: string) => void;
  onMobilitySliceChange: (next: MobilitySliceState) => void;
}

export default function MobilityControls({
  activeTab,
  densityViewMode,
  selectedProvinceCode,
  mobilitySlice,
  onSelectProvince,
  onMobilitySliceChange,
}: MobilityControlsProps) {
  const update = (patch: Partial<MobilitySliceState>) => {
    onMobilitySliceChange({ ...mobilitySlice, ...patch });
  };

  const availability =
    MOBILITY_LAYER_AVAILABILITY[selectedProvinceCode] ??
    MOBILITY_LAYER_AVAILABILITY.ALL;

  const showMigrationMissingBanner =
    (activeTab === 'entry-exit' ||
      (activeTab === 'density' && densityViewMode === 'polygon')) &&
    !availability.migration;

  const showGridMissingBanner =
    activeTab === 'density' &&
    densityViewMode === 'circles' &&
    !availability.densityGrid;

  return (
    <div className="space-y-2 border-t border-zinc-200 pt-2">
      {activeTab === 'travel' && (
        <div>
          <label
            htmlFor="filter-trip-date"
            className="mb-1 block text-[11px] font-semibold text-zinc-700"
          >
            วันที่เดินทาง (ก.ย. 68)
          </label>
          <Select
            value={mobilitySlice.tripDate}
            onValueChange={(val) => update({ tripDate: val || '2025-09-01' })}
          >
            <SelectTrigger
              id="filter-trip-date"
              size="sm"
              className="w-full border-zinc-300 bg-white text-xs font-medium text-zinc-800"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-60 bg-white">
              {Array.from({ length: 30 }, (_, idx) => {
                const day = idx + 1;
                const iso = `2025-09-${String(day).padStart(2, '0')}`;
                return (
                  <SelectItem key={iso} value={iso} className="text-xs">
                    {day} ก.ย. 68
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      )}

      {activeTab !== 'travel' &&
        !(activeTab === 'density' && densityViewMode === 'circles') && (
          <div
            className={`grid gap-1.5 ${
              activeTab === 'entry-exit' ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            <div>
              <label
                htmlFor="filter-migration-month"
                className="mb-1 block text-[11px] font-semibold text-zinc-700"
              >
                เดือนข้อมูล
              </label>
              <Select
                value={mobilitySlice.migrationMonth}
                onValueChange={(val) => update({ migrationMonth: val })}
              >
                <SelectTrigger
                  id="filter-migration-month"
                  size="sm"
                  className="w-full border-zinc-300 bg-white text-xs font-medium text-zinc-800"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" className="bg-white">
                  {MOBILITY_MONTHS.map((m) => (
                    <SelectItem key={m} value={m} className="text-xs">
                      {formatMobilityMonthTh(m)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {activeTab === 'entry-exit' && (
              <div>
                <label
                  htmlFor="filter-entry-exit-mode"
                  className="mb-1 block text-[11px] font-semibold text-zinc-700"
                >
                  ประเภทการย้ายถิ่น
                </label>
                <Select
                  value={mobilitySlice.entryExitMode}
                  onValueChange={(val) =>
                    update({
                      entryExitMode: val as EntryExitViewMode,
                    })
                  }
                >
                  <SelectTrigger
                    id="filter-entry-exit-mode"
                    size="sm"
                    className="w-full border-zinc-300 bg-white text-xs font-medium text-zinc-800"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="bg-white">
                    <SelectItem value="net" className="text-xs">
                      สุทธิ (เข้า − ออก)
                    </SelectItem>
                    <SelectItem value="migrate-in" className="text-xs">
                      ย้ายเข้า
                    </SelectItem>
                    <SelectItem value="migrate-inzone" className="text-xs">
                      ย้ายในเขต
                    </SelectItem>
                    <SelectItem value="migrate-out" className="text-xs">
                      ย้ายออก
                    </SelectItem>
                    <SelectItem value="notmigrate" className="text-xs">
                      ไม่ย้าย / พำนักประจำ
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}

      {showMigrationMissingBanner && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
          <div className="font-semibold">
            ยังไม่มีข้อมูลย้ายถิ่นรายตำบลในจังหวัดนี้
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onSelectProvince('50')}
              className="h-5 rounded bg-amber-900/10 px-1.5 text-[11px] font-medium text-amber-900 hover:bg-amber-900/20 hover:text-amber-950"
            >
              ดูเชียงใหม่
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onSelectProvince('45')}
              className="h-5 rounded bg-amber-900/10 px-1.5 text-[11px] font-medium text-amber-900 hover:bg-amber-900/20 hover:text-amber-950"
            >
              ดูร้อยเอ็ด
            </Button>
          </div>
        </div>
      )}

      {showGridMissingBanner && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
          <div className="font-semibold">
            ยังไม่มีข้อมูล Grid Lat/Lng สำหรับจังหวัดนี้
          </div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onSelectProvince('51')}
            className="mt-1 h-5 rounded bg-amber-900/10 px-2 text-[11px] font-medium text-amber-900 hover:bg-amber-900/20 hover:text-amber-950"
          >
            สลับไปดูจังหวัดลำพูน →
          </Button>
        </div>
      )}
    </div>
  );
}
