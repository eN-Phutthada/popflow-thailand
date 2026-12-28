'use client';

import { memo, useMemo, useState } from 'react';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { useMonthlyTrend } from '../hooks/useMonthlyTrend';
import {
  formatDistrictContext,
  formatMobilityMonth,
  formatSubdistrictName,
  useLocale,
} from '../i18n';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  MigrationType,
} from '../types/geo';
import { MOBILITY_MONTHS } from '../utils/dataSources';
import {
  computeEntryExitByGender,
  computeFilteredPopulation,
} from '../utils/population';
import CloseIcon from './details/CloseIcon';
import MonthlySparkline from './details/MonthlySparkline';

interface CompareMonthsCardProps {
  district: GeoServerDistrictProps;
  initialMonthA: string;
  activeMapMonth?: string;
  migrationParam: MigrationType;
  filter: DemographicFilter;
  onSelectMapMonth?: (month: string) => void;
  onClose: () => void;
}

const CompareMonthsCard = memo(function CompareMonthsCard({
  district,
  initialMonthA,
  activeMapMonth,
  migrationParam,
  filter,
  onSelectMapMonth,
  onClose,
}: CompareMonthsCardProps) {
  const { locale, t } = useLocale();
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose });

  const [monthA, setMonthA] = useState<string>(initialMonthA || 'Nov-24');
  const [monthB, setMonthB] = useState<string>(
    initialMonthA === 'Oct-25' ? 'Nov-24' : 'Oct-25',
  );

  const metricFilter = useMemo<DemographicFilter>(
    () => ({ ...filter, search: '' }),
    [filter],
  );

  const monthlyTrend = useMonthlyTrend({
    tamCode: district.tam_code,
    migrationParam,
    filter: metricFilter,
    useTrafficVolume: false,
  });

  const rows = useMemo(() => {
    const buildStats = (d: GeoServerDistrictProps | undefined) => {
      if (!d) return null;
      const pop = computeFilteredPopulation(d, metricFilter);
      const ee = computeEntryExitByGender(d, metricFilter);
      const densityPerSqKm =
        d.area_sqkm > 0 ? Math.round(pop / d.area_sqkm) : 0;
      const totalAge =
        Number(d.age_lessthan_18) +
        Number(d.age_18to25) +
        Number(d.age_26to35) +
        Number(d.age_36to45) +
        Number(d.age_46to60) +
        Number(d.age_morethan_60);
      const age18to25Pct =
        totalAge > 0 ? (Number(d.age_18to25) * 100) / totalAge : 0;
      const elderlyPct =
        totalAge > 0 ? (Number(d.age_morethan_60) * 100) / totalAge : 0;
      return {
        pop,
        densityPerSqKm,
        entry: ee.entryTotal,
        exit: ee.exitTotal,
        netFlow: ee.netFlow,
        age18to25Pct,
        elderlyPct,
      };
    };

    const statsA = buildStats(monthlyTrend.rowsByMonth.get(monthA));
    const statsB = buildStats(monthlyTrend.rowsByMonth.get(monthB));

    const formatDelta = (valA: number, valB: number, suffix = '') => {
      const diff = valB - valA;
      if (diff === 0) return t.compare.deltaUnchanged;
      const pct =
        valA !== 0
          ? ` (${diff > 0 ? '+' : ''}${((diff * 100) / Math.abs(valA)).toFixed(1)}%)`
          : '';
      return `${diff > 0 ? '+' : ''}${diff.toLocaleString()}${suffix}${pct}`;
    };

    const computedRows =
      statsA && statsB
        ? [
            {
              label: t.compare.metricPopulationFiltered,
              valA: `${statsA.pop.toLocaleString()} ${t.common.peopleUnit}`,
              valB: `${statsB.pop.toLocaleString()} ${t.common.peopleUnit}`,
              delta: formatDelta(statsA.pop, statsB.pop),
              deltaColor:
                statsB.pop - statsA.pop >= 0
                  ? 'text-emerald-700'
                  : 'text-amber-700',
            },
            {
              label: t.compare.metricDensityShort,
              valA: `${statsA.densityPerSqKm.toLocaleString()} ${t.compare.densityUnitShort}`,
              valB: `${statsB.densityPerSqKm.toLocaleString()} ${t.compare.densityUnitShort}`,
              delta: formatDelta(statsA.densityPerSqKm, statsB.densityPerSqKm),
              deltaColor: 'text-zinc-600',
            },
            {
              label: t.compare.metricInbound,
              valA: `+${statsA.entry.toLocaleString()}`,
              valB: `+${statsB.entry.toLocaleString()}`,
              delta: formatDelta(statsA.entry, statsB.entry),
              deltaColor:
                statsB.entry - statsA.entry >= 0
                  ? 'text-emerald-700'
                  : 'text-amber-700',
            },
            {
              label: t.compare.metricOutbound,
              valA: `-${statsA.exit.toLocaleString()}`,
              valB: `-${statsB.exit.toLocaleString()}`,
              delta: formatDelta(statsA.exit, statsB.exit),
              deltaColor: 'text-zinc-600',
            },
            {
              label: t.compare.metricNetShort,
              valA: `${statsA.netFlow >= 0 ? '+' : ''}${statsA.netFlow.toLocaleString()}`,
              valB: `${statsB.netFlow >= 0 ? '+' : ''}${statsB.netFlow.toLocaleString()}`,
              delta: formatDelta(statsA.netFlow, statsB.netFlow),
              deltaColor:
                statsB.netFlow - statsA.netFlow >= 0
                  ? 'text-emerald-700'
                  : 'text-amber-700',
            },
            {
              label: t.compare.metricAge18To25Share,
              valA: `${statsA.age18to25Pct.toFixed(1)}%`,
              valB: `${statsB.age18to25Pct.toFixed(1)}%`,
              delta: `${statsB.age18to25Pct - statsA.age18to25Pct >= 0 ? '+' : ''}${(statsB.age18to25Pct - statsA.age18to25Pct).toFixed(1)} pp`,
              deltaColor: 'text-zinc-600',
            },
            {
              label: t.compare.metricElderlyShort,
              valA: `${statsA.elderlyPct.toFixed(1)}%`,
              valB: `${statsB.elderlyPct.toFixed(1)}%`,
              delta: `${statsB.elderlyPct - statsA.elderlyPct >= 0 ? '+' : ''}${(statsB.elderlyPct - statsA.elderlyPct).toFixed(1)} pp`,
              deltaColor: 'text-zinc-600',
            },
          ]
        : [];

    return computedRows;
  }, [
    monthlyTrend.rowsByMonth,
    monthA,
    monthB,
    metricFilter,
    t.common.peopleUnit,
    t.compare,
  ]);

  return (
    <div
      ref={sheetRef}
      {...sheetTouchHandlers}
      className={`animate-sheet-in md:animate-panel-in pointer-events-auto thin-scrollbar w-full shrink-0 overflow-y-auto overscroll-y-contain rounded-t-2xl border border-zinc-200/85 bg-white p-4 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 md:max-h-[calc(100vh-3.5rem)] md:w-80 md:rounded-2xl md:p-3.5 lg:w-[26rem] lg:p-4 short:max-h-[calc(100dvh-5.25rem)] short:w-72 short:rounded-2xl short:p-2.5 ${snapHeightClass}`}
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

      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
        <div>
          <h2 className="text-base font-bold text-zinc-900">
            {t.compare.monthsTitle(formatSubdistrictName(district, locale))}
          </h2>
          <p className="text-[11px] text-zinc-600">
            {formatDistrictContext(district, locale)}{' '}
            {t.compare.monthsDateRange}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.compare.closeCompareMonthsAriaLabel}
          className="hidden h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 md:flex short:flex"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="mt-2.5 space-y-2.5">
        <MonthlySparkline
          bars={monthlyTrend.bars}
          currentMonth={activeMapMonth ?? monthB}
          peakMonth={monthlyTrend.peakMonth}
          peakValue={monthlyTrend.peakValue}
          maxValue={monthlyTrend.maxValue}
          loading={monthlyTrend.loading}
          onSelectMonth={(m) => {
            setMonthB(m);
            onSelectMapMonth?.(m);
          }}
        />

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="compare-month-a"
                className="block text-[10px] font-semibold text-zinc-600"
              >
                {t.compare.monthALabel}
              </label>
              {onSelectMapMonth && (
                <button
                  type="button"
                  onClick={() => onSelectMapMonth(monthA)}
                  className={`rounded px-1.5 py-0.5 text-[9px] font-semibold transition-colors ${
                    activeMapMonth === monthA
                      ? 'bg-zinc-900 text-white'
                      : 'bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  {activeMapMonth === monthA
                    ? t.compare.onMapBadge
                    : t.compare.viewOnMapBtn}
                </button>
              )}
            </div>
            <select
              id="compare-month-a"
              name="monthA"
              value={monthA}
              onChange={(e) => {
                const next = e.target.value;
                setMonthA(next);
                if (activeMapMonth === monthA) {
                  onSelectMapMonth?.(next);
                }
              }}
              className="mt-1 w-full rounded border border-zinc-300 bg-white px-2 py-1 text-xs font-semibold text-zinc-900 focus:border-zinc-900 focus:outline-none"
            >
              {MOBILITY_MONTHS.map((m) => (
                <option key={m} value={m}>
                  {formatMobilityMonth(m, locale)}
                </option>
              ))}
            </select>
          </div>
          <div className="rounded-lg border border-violet-200 bg-violet-50/60 p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="compare-month-b"
                className="block text-[10px] font-semibold text-violet-700"
              >
                {t.compare.monthBLabel}
              </label>
              {onSelectMapMonth && (
                <button
                  type="button"
                  onClick={() => onSelectMapMonth(monthB)}
                  className={`rounded px-1.5 py-0.5 text-[9px] font-semibold transition-colors ${
                    activeMapMonth === monthB
                      ? 'bg-violet-700 text-white'
                      : 'bg-white text-violet-700 ring-1 ring-violet-200 hover:bg-violet-100'
                  }`}
                >
                  {activeMapMonth === monthB
                    ? t.compare.onMapBadge
                    : t.compare.viewOnMapBtn}
                </button>
              )}
            </div>
            <select
              id="compare-month-b"
              name="monthB"
              value={monthB}
              onChange={(e) => {
                const next = e.target.value;
                setMonthB(next);
                onSelectMapMonth?.(next);
              }}
              className="mt-1 w-full rounded border border-violet-300 bg-white px-2 py-1 text-xs font-semibold text-zinc-900 focus:border-zinc-900 focus:outline-none"
            >
              {MOBILITY_MONTHS.map((m) => (
                <option key={m} value={m}>
                  {formatMobilityMonth(m, locale)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {monthlyTrend.loading ? (
          <div className="rounded-lg bg-zinc-50 p-4 text-center text-xs text-zinc-600">
            {t.compare.loading12Months}
          </div>
        ) : rows.length > 0 ? (
          <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200/80">
            {rows.map((r) => (
              <div key={r.label} className="px-2.5 py-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-zinc-600">{r.label}</span>
                  <span className={`font-semibold tabular-nums ${r.deltaColor}`}>
                    {r.delta}
                  </span>
                </div>
                <div className="mt-0.5 grid grid-cols-2 gap-2 font-semibold text-zinc-900 tabular-nums">
                  <span>{r.valA}</span>
                  <span className="text-right text-violet-900">{r.valB}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-center text-xs text-amber-900">
            {t.compare.noMonthData}
          </div>
        )}
      </div>
    </div>
  );
});

export default CompareMonthsCard;
