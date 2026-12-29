'use client';

import { useMemo } from 'react';
import { CalendarRange, Crosshair, GitCompareArrows, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useBottomSheetDrag } from '../../hooks/useBottomSheetDrag';
import { useMonthlyTrend } from '../../hooks/useMonthlyTrend';
import {
  formatDistrictContext,
  formatMobilityMonth,
  formatSubdistrictName,
  getEntryExitModeLabel,
  getMigrationSourceShortLabel,
  getMigrationTypeLabel,
  useLocale,
} from '../../i18n';
import type {
  DemographicFilter,
  EntryExitViewMode,
  GeoServerDistrictProps,
  MenuTab,
} from '../../types/geo';
import {
  DEFAULT_MOBILITY_SLICE,
  type MigrationType,
} from '../../utils/dataSources';
import { resolveEffectiveMigrationParam } from '../../utils/geoserver';
import {
  type computeEntryExitByGender,
  computeFilteredPopulation,
  DEFAULT_DEMOGRAPHIC_FILTER,
} from '../../utils/population';
import DemographicBreakdownSection from './DemographicBreakdownSection';
import MonthlySparkline from './MonthlySparkline';

interface DistrictDetailCardProps {
  activeTab: MenuTab;
  entryExitMode?: EntryExitViewMode;
  district: GeoServerDistrictProps;
  districts: GeoServerDistrictProps[];
  isDemographicFiltered: boolean;
  filter?: DemographicFilter;
  filteredPop: number;
  entryExit: ReturnType<typeof computeEntryExitByGender>;
  onSelectMonth?: (month: string) => void;
  onFocusOnMap?: () => void;
  onClose: () => void;
  onStartCompare?: (district: GeoServerDistrictProps) => void;
  onStartCompareMonths?: (district: GeoServerDistrictProps) => void;
  embedded?: boolean;
}

export default function DistrictDetailCard({
  activeTab,
  entryExitMode = 'net',
  district,
  districts,
  isDemographicFiltered,
  filter,
  filteredPop,
  entryExit,
  onSelectMonth,
  onFocusOnMap,
  onClose,
  onStartCompare,
  onStartCompareMonths,
  embedded = false,
}: DistrictDetailCardProps) {
  const { locale, t } = useLocale();
  const showNetFlowSection =
    activeTab === 'entry-exit' && entryExitMode === 'net';
  const effectiveMigration = resolveEffectiveMigrationParam(activeTab, {
    ...DEFAULT_MOBILITY_SLICE,
    entryExitMode,
  });
  const trendFilter = useMemo<DemographicFilter>(
    () => ({ ...(filter ?? DEFAULT_DEMOGRAPHIC_FILTER), search: '' }),
    [filter],
  );
  const monthlyTrend = useMonthlyTrend({
    tamCode: district.has_data ? district.tam_code : null,
    migrationParam: effectiveMigration,
    filter: trendFilter,
    useTrafficVolume: showNetFlowSection,
  });
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose, enabled: !embedded });

  const districtInsights = useMemo(() => {
    const badges: { label: string; cls: string }[] = [];
    if (!district.has_data) {
      return { badges, ratioToAvg: 0, rankIndex: 0, activeCount: 0 };
    }
    if (Number(district.age_morethan_60_percent) >= 20) {
      badges.push({
        label: t.details.elderlyBadge(district.age_morethan_60_percent),
        cls: 'bg-zinc-100 text-zinc-700 ring-zinc-200',
      });
    }
    if (entryExit.netFlow >= 2000) {
      badges.push({
        label: t.details.highInflowBadge,
        cls: 'bg-emerald-50/50 text-emerald-800 ring-emerald-200/70',
      });
    } else if (entryExit.netFlow <= -2000) {
      badges.push({
        label: t.details.highOutflowBadge,
        cls: 'bg-amber-50/50 text-amber-800 ring-amber-200/70',
      });
    }
    const densityPerSqKm =
      district.area_sqkm > 0
        ? Number(district.population) / district.area_sqkm
        : 0;
    if (densityPerSqKm >= 1000) {
      badges.push({
        label: t.details.densityPerSqKmBadge(
          Math.round(densityPerSqKm).toLocaleString(),
        ),
        cls: 'bg-zinc-100 text-zinc-700 ring-zinc-200',
      });
    }

    const active = districts.filter((d) => d.has_data);
    const getPop = (d: GeoServerDistrictProps) =>
      isDemographicFiltered && filter
        ? computeFilteredPopulation(d, filter)
        : Number(d.population);
    const totalAvg =
      active.length > 0
        ? active.reduce((sum, d) => sum + getPop(d), 0) / active.length
        : 0;
    const ratioToAvg = totalAvg > 0 ? filteredPop / totalAvg : 1;
    const rankIndex =
      active.length > 0
        ? [...active]
            .sort((a, b) => getPop(b) - getPop(a))
            .findIndex((d) => d.tam_code === district.tam_code) + 1
        : 0;

    return { badges, ratioToAvg, rankIndex, activeCount: active.length };
  }, [
    district,
    entryExit,
    districts,
    isDemographicFiltered,
    filter,
    filteredPop,
    t.details,
  ]);

  const migrationLabel =
    getMigrationTypeLabel(district.migration as MigrationType, locale) ??
    district.migration;
  const migrationShortLabel =
    getMigrationSourceShortLabel(district.migration as MigrationType, locale) ??
    district.migration;

  const content = (
    <>
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-1.5">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-zinc-900">
            {formatSubdistrictName(district, locale)}
          </h2>
          <p className="text-[11px] text-zinc-600">
            {t.details.codePrefix} {district.tam_code} •{' '}
            {formatDistrictContext(district, locale)}
          </p>
          {districtInsights.badges.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {districtInsights.badges.map((b) => (
                <Badge
                  key={b.label}
                  variant="secondary"
                  className={`h-auto px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${b.cls}`}
                >
                  {b.label}
                </Badge>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {onFocusOnMap && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onFocusOnMap}
              title={t.map.focusOnMapTooltip}
              aria-label={t.map.focusOnMapAriaLabel}
              className="flex h-8 w-8 shrink-0 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900"
            >
              <Crosshair className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label={t.details.closeDistrictAriaLabel}
            className="flex h-8 w-8 shrink-0 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {!district.has_data ? (
        <div className="mt-3.5 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900">
          {t.details.noDistrictDataInMonth}
        </div>
      ) : (
        <div className="mt-2 space-y-1.5 text-xs">
          {!showNetFlowSection && (
            <>
              <div className="rounded-lg bg-zinc-50 px-2.5 py-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-600">
                  <span>
                    {isDemographicFiltered
                      ? t.details.filteredCountLabel
                      : activeTab === 'entry-exit'
                        ? getEntryExitModeLabel(entryExitMode, locale)
                        : t.details.presentPopulationLabel}
                  </span>
                  {districtInsights.rankIndex > 0 && (
                    <Badge
                      variant="outline"
                      className="h-auto bg-white px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 tabular-nums"
                    >
                      {t.details.rankBadge(
                        districtInsights.rankIndex,
                        districtInsights.activeCount,
                      )}
                    </Badge>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1.5">
                  <div className="text-lg font-bold text-zinc-900 tabular-nums">
                    {filteredPop.toLocaleString()} {t.common.peopleUnit}
                    {isDemographicFiltered && (
                      <span className="ml-1.5 text-[11px] font-normal text-zinc-600 tabular-nums">
                        {t.details.fullTotalLabel(
                          Number(district.population).toLocaleString(),
                        )}
                      </span>
                    )}
                  </div>
                  {districtInsights.ratioToAvg > 0 && (
                    <span className="text-[11px] font-medium text-zinc-600 tabular-nums">
                      {districtInsights.ratioToAvg >= 1
                        ? t.details.aboveAverageRatio(
                            districtInsights.ratioToAvg.toFixed(1),
                          )
                        : t.details.vsAverageRatio(
                            districtInsights.ratioToAvg.toFixed(1),
                          )}
                    </span>
                  )}
                </div>
              </div>

              <MonthlySparkline
                bars={monthlyTrend.bars}
                currentMonth={district.month}
                peakMonth={monthlyTrend.peakMonth}
                peakValue={monthlyTrend.peakValue}
                maxValue={monthlyTrend.maxValue}
                loading={monthlyTrend.loading}
                onSelectMonth={onSelectMonth}
              />

              <DemographicBreakdownSection data={district} filter={filter} />
            </>
          )}

          {showNetFlowSection && (
            <div className="space-y-3">
              <div className="rounded-lg bg-zinc-50 p-3">
                <div className="text-xs text-zinc-600">
                  {isDemographicFiltered
                    ? t.details.totalEntryExitFiltered
                    : t.details.totalEntryExitAll}
                </div>
                <div className="text-xl font-bold text-zinc-900 tabular-nums">
                  {entryExit.trafficVolume.toLocaleString()} {t.common.peopleUnit}
                </div>
                <div className="mt-0.5 text-xs text-zinc-600 tabular-nums">
                  {t.details.netLabel}{' '}
                  <span
                    className={
                      entryExit.netFlow >= 0
                        ? 'font-semibold text-emerald-700'
                        : 'font-semibold text-amber-700'
                    }
                  >
                    {entryExit.netFlow >= 0 ? '+' : ''}
                    {entryExit.netFlow.toLocaleString()} {t.common.peopleUnit}
                  </span>
                </div>
                {entryExit.trafficVolume > 0 && (
                  <div className="mt-2">
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                      <div
                        className="h-full bg-emerald-500 transition-[width] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none"
                        style={{
                          width: `${(entryExit.entryTotal / entryExit.trafficVolume) * 100}%`,
                        }}
                      />
                      <div
                        className="h-full bg-amber-500 transition-[width] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none"
                        style={{
                          width: `${(entryExit.exitTotal / entryExit.trafficVolume) * 100}%`,
                        }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] font-medium text-zinc-600 tabular-nums">
                      <span className="text-emerald-700">
                        {t.details.inboundLabel}{' '}
                        {Math.round(
                          (entryExit.entryTotal / entryExit.trafficVolume) *
                            100,
                        )}
                        %
                      </span>
                      <span className="text-amber-700">
                        {t.details.outboundLabel}{' '}
                        {Math.round(
                          (entryExit.exitTotal / entryExit.trafficVolume) * 100,
                        )}
                        %
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-emerald-50 p-3 text-emerald-950">
                  <div className="text-xs font-medium text-emerald-700">
                    {t.details.inboundInLabel}
                  </div>
                  <div className="text-base font-bold tabular-nums">
                    +{entryExit.entryTotal.toLocaleString()}
                  </div>
                  <div className="mt-1 space-y-0.5 text-xs text-emerald-800 tabular-nums">
                    <div>
                      {t.details.maleCountPrefix}{' '}
                      {entryExit.entryMale.toLocaleString()}
                    </div>
                    <div>
                      {t.details.femaleCountPrefix}{' '}
                      {entryExit.entryFemale.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-amber-50 p-3 text-amber-950">
                  <div className="text-xs font-medium text-amber-700">
                    {t.details.outboundOutLabel}
                  </div>
                  <div className="text-base font-bold tabular-nums">
                    -{entryExit.exitTotal.toLocaleString()}
                  </div>
                  <div className="mt-1 space-y-0.5 text-xs text-amber-800 tabular-nums">
                    <div>
                      {t.details.maleCountPrefix}{' '}
                      {entryExit.exitMale.toLocaleString()}
                    </div>
                    <div>
                      {t.details.femaleCountPrefix}{' '}
                      {entryExit.exitFemale.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
              <p className="truncate text-[11px] text-zinc-600">
                {t.details.sourceNetFlow(
                  formatMobilityMonth(district.month, locale),
                )}
              </p>
            </div>
          )}

          {(onStartCompare || onStartCompareMonths) && (
            <div
              className={`grid gap-1.5 ${
                onStartCompare && onStartCompareMonths
                  ? 'grid-cols-2'
                  : 'grid-cols-1'
              }`}
            >
              {onStartCompare && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onStartCompare(district)}
                  className="h-7 w-full gap-1 border-zinc-200 bg-zinc-50 px-2 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-100 hover:text-zinc-900"
                >
                  <GitCompareArrows
                    className="h-3.5 w-3.5 shrink-0 text-zinc-600"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {t.details.compareOtherDistrictBtn}
                  </span>
                </Button>
              )}
              {onStartCompareMonths && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onStartCompareMonths(district)}
                  className="h-7 w-full gap-1 border-zinc-200 bg-zinc-50 px-2 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-100 hover:text-zinc-900"
                >
                  <CalendarRange
                    className="h-3.5 w-3.5 shrink-0 text-zinc-600"
                    aria-hidden="true"
                  />
                  <span className="truncate">{t.details.compareMonthsBtn}</span>
                </Button>
              )}
            </div>
          )}
          {!showNetFlowSection && (
            <p
              title={migrationLabel}
              className="truncate text-[11px] text-zinc-600"
            >
              {t.details.sourceMigration(
                migrationShortLabel,
                formatMobilityMonth(district.month, locale),
              )}
            </p>
          )}
        </div>
      )}
    </>
  );

  if (embedded) {
    return (
      <div className="flex w-full flex-col text-sm text-zinc-800">
        {content}
      </div>
    );
  }

  return (
    <Card
      ref={sheetRef}
      {...sheetTouchHandlers}
      className={`pointer-events-auto ui-scrollbar w-full shrink-0 gap-0 overflow-x-hidden overflow-y-auto overscroll-y-contain rounded-t-2xl rounded-b-none border border-zinc-200/85 bg-white p-3.5 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none md:max-h-[calc(100vh-3.5rem)] md:w-72 md:rounded-2xl md:p-3 lg:w-[22rem] lg:p-3.5 short:max-h-[calc(100dvh-7.5rem)] short:w-72 short:rounded-2xl short:p-2.5 ${snapHeightClass}`}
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
              ? t.sheet.collapse
              : snap === 'peek'
                ? t.sheet.medium
                : t.sheet.expand
          }
          className="mx-auto block h-1.5 w-11 rounded-full bg-zinc-300 transition-colors hover:bg-zinc-400"
        />
      </div>
      {content}
    </Card>
  );
}
