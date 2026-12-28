'use client';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  formatMobilityMonth,
  formatTripDate,
  getEntryExitModeLabel,
  useLocale,
} from '../../i18n';
import type { EntryExitViewMode, MenuTab } from '../../types/geo';
import {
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
  const { locale, t } = useLocale();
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
            {t.filters.tripDateLabel}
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
                    {formatTripDate(iso, locale)}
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
                {t.filters.migrationMonthLabel}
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
                      {formatMobilityMonth(m, locale)}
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
                  {t.filters.migrationTypeLabel}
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
                    {(
                      [
                        'net',
                        'migrate-in',
                        'migrate-inzone',
                        'migrate-out',
                        'notmigrate',
                      ] as const satisfies readonly EntryExitViewMode[]
                    ).map((mode) => (
                      <SelectItem key={mode} value={mode} className="text-xs">
                        {getEntryExitModeLabel(mode, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}

      {showMigrationMissingBanner && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
          <div className="font-semibold">
            {t.filters.missingMigrationTitle}
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onSelectProvince('50')}
              className="h-5 rounded bg-amber-900/10 px-1.5 text-[11px] font-medium text-amber-900 hover:bg-amber-900/20 hover:text-amber-950"
            >
              {t.filters.viewChiangMai}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onSelectProvince('45')}
              className="h-5 rounded bg-amber-900/10 px-1.5 text-[11px] font-medium text-amber-900 hover:bg-amber-900/20 hover:text-amber-950"
            >
              {t.filters.viewRoiEt}
            </Button>
          </div>
        </div>
      )}

      {showGridMissingBanner && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
          <div className="font-semibold">{t.filters.missingGridTitle}</div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onSelectProvince('51')}
            className="mt-1 h-5 rounded bg-amber-900/10 px-2 text-[11px] font-medium text-amber-900 hover:bg-amber-900/20 hover:text-amber-950"
          >
            {t.filters.switchToLamphun}
          </Button>
        </div>
      )}
    </div>
  );
}
