'use client';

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

  const showHour =
    activeTab === 'travel' ||
    (activeTab === 'density' && densityViewMode === 'circles');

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
          <label className="mb-1 block text-[11px] font-semibold text-zinc-700">
            วันที่เดินทาง (ก.ย. 68)
          </label>
          <select
            value={mobilitySlice.tripDate}
            onChange={(e) =>
              update({ tripDate: e.target.value || '2025-09-01' })
            }
            className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 focus:border-zinc-900 focus:outline-none"
          >
            {Array.from({ length: 30 }, (_, idx) => {
              const day = idx + 1;
              const iso = `2025-09-${String(day).padStart(2, '0')}`;
              return (
                <option key={iso} value={iso}>
                  {day} ก.ย. 68
                </option>
              );
            })}
          </select>
        </div>
      )}

      {showHour && (
        <div>
          <div className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-700">
            <span>ชั่วโมงข้อมูล</span>
            <span className="font-mono font-bold text-zinc-900 tabular-nums">
              {String(mobilitySlice.hour).padStart(2, '0')}:00 น.
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={23}
            step={1}
            value={mobilitySlice.hour}
            onChange={(e) => update({ hour: Number(e.target.value) })}
            className="modern-range w-full cursor-pointer"
          />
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
              <label className="mb-1 block text-[11px] font-semibold text-zinc-700">
                เดือนข้อมูล
              </label>
              <select
                value={mobilitySlice.migrationMonth}
                onChange={(e) => update({ migrationMonth: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900/15 focus:outline-none"
              >
                {MOBILITY_MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {formatMobilityMonthTh(m)}
                  </option>
                ))}
              </select>
            </div>
            {activeTab === 'entry-exit' && (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-zinc-700">
                  ประเภทการย้ายถิ่น
                </label>
                <select
                  value={mobilitySlice.entryExitMode}
                  onChange={(e) =>
                    update({
                      entryExitMode: e.target.value as EntryExitViewMode,
                    })
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900/15 focus:outline-none"
                >
                  <option value="net">สุทธิ (เข้า − ออก)</option>
                  <option value="migrate-in">ย้ายเข้า</option>
                  <option value="migrate-inzone">ย้ายในเขต</option>
                  <option value="migrate-out">ย้ายออก</option>
                  <option value="notmigrate">ไม่ย้าย / พำนักประจำ</option>
                </select>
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
            <button
              type="button"
              onClick={() => onSelectProvince('50')}
              className="rounded bg-amber-900/10 px-1.5 py-0.5 font-medium hover:bg-amber-900/20"
            >
              ดูเชียงใหม่
            </button>
            <button
              type="button"
              onClick={() => onSelectProvince('45')}
              className="rounded bg-amber-900/10 px-1.5 py-0.5 font-medium hover:bg-amber-900/20"
            >
              ดูร้อยเอ็ด
            </button>
          </div>
        </div>
      )}

      {showGridMissingBanner && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
          <div className="font-semibold">
            ยังไม่มีข้อมูล Grid Lat/Lng สำหรับจังหวัดนี้
          </div>
          <button
            type="button"
            onClick={() => onSelectProvince('51')}
            className="mt-1 rounded bg-amber-900/10 px-2 py-0.5 font-medium hover:bg-amber-900/20"
          >
            สลับไปดูจังหวัดลำพูน →
          </button>
        </div>
      )}
    </div>
  );
}
