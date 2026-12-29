'use client';

import { useState } from 'react';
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
  MOBILITY_MONTHS,
  type MobilitySliceState,
} from '../../utils/dataSources';
import { CollapsibleRegion } from '@/components/ui/collapsible-region';

interface MobilityControlsProps {
  activeTab: MenuTab;
  densityViewMode: 'polygon' | 'circles';
  selectedProvinceCode: string;
  mobilitySlice: MobilitySliceState;
  onSelectProvince: (proCode: string) => void;
  onMobilitySliceChange: (next: MobilitySliceState) => void;
}

type VisibleControlMode = 'trip-date' | 'migration-single' | 'migration-entry-exit';

export default function MobilityControls({
  activeTab,
  densityViewMode,
  mobilitySlice,
  onMobilitySliceChange,
}: MobilityControlsProps) {
  const { locale, t } = useLocale();
  const update = (patch: Partial<MobilitySliceState>) => {
    onMobilitySliceChange({ ...mobilitySlice, ...patch });
  };

  const showTripDate = activeTab === 'travel';
  const showMigrationControls =
    activeTab !== 'travel' &&
    !(activeTab === 'density' && densityViewMode === 'circles');
  const isOpen = showTripDate || showMigrationControls;

  const currentMode: VisibleControlMode | null = showTripDate
    ? 'trip-date'
    : showMigrationControls
      ? activeTab === 'entry-exit'
        ? 'migration-entry-exit'
        : 'migration-single'
      : null;

  // Preserve the last visible control layout during smooth collapse (e.g. Subdistrict -> 100m Grid)
  const [lastMode, setLastMode] = useState<VisibleControlMode>(
    currentMode ?? 'migration-single',
  );
  if (currentMode !== null && currentMode !== lastMode) {
    setLastMode(currentMode);
  }
  const renderMode = currentMode ?? lastMode;

  const triggerClass =
    'w-full border-zinc-300 bg-white text-xs font-medium text-zinc-800 transition-[border-color,box-shadow,background-color] duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] hover:border-zinc-400';

  return (
    <CollapsibleRegion open={isOpen}>
      <div className="pt-1.5">
        <div
          key={renderMode}
          className="animate-swap-in space-y-2 border-t border-zinc-200 pt-2"
        >
          {renderMode === 'trip-date' ? (
            <div>
              <label
                htmlFor="filter-trip-date"
                className="mb-1 block text-[11px] font-semibold text-zinc-700"
              >
                {t.filters.tripDateLabel}
              </label>
              <Select
                value={mobilitySlice.tripDate}
                onValueChange={(val) =>
                  update({ tripDate: val || '2025-09-01' })
                }
              >
                <SelectTrigger
                  id="filter-trip-date"
                  size="sm"
                  className={triggerClass}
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
          ) : (
            <div
              className={`grid gap-1.5 ${
                renderMode === 'migration-entry-exit'
                  ? 'grid-cols-2'
                  : 'grid-cols-1'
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
                    className={triggerClass}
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
              {renderMode === 'migration-entry-exit' && (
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
                      className={triggerClass}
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
        </div>
      </div>
    </CollapsibleRegion>
  );
}
