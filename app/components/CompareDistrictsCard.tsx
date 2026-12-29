'use client';

import { memo, useMemo } from 'react';
import { Crosshair, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import {
  formatDistrictContext,
  formatSubdistrictName,
  useLocale,
} from '../i18n';
import type { DemographicFilter, GeoServerDistrictProps } from '../types/geo';
import {
  computeEntryExitByGender,
  computeFilteredPopulation,
  isFullDemographicFilter,
} from '../utils/population';

interface CompareDistrictsCardProps {
  primary: GeoServerDistrictProps;
  secondary: GeoServerDistrictProps | null;
  districts: GeoServerDistrictProps[];
  filter: DemographicFilter;
  onSelectSecondary: (district: GeoServerDistrictProps) => void;
  onFocusOnMap?: () => void;
  onFocusDistrict?: (district: GeoServerDistrictProps) => void;
  onClose: () => void;
  embedded?: boolean;
}

const CompareDistrictsCard = memo(function CompareDistrictsCard({
  primary,
  secondary,
  districts,
  filter,
  onSelectSecondary,
  onFocusOnMap,
  onFocusDistrict,
  onClose,
  embedded = false,
}: CompareDistrictsCardProps) {
  const { locale, t } = useLocale();
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose, enabled: !embedded });

  const metricFilter = useMemo<DemographicFilter>(
    () => ({
      ...filter,
      search: '',
    }),
    [filter],
  );

  const options = useMemo(() => {
    const list = districts
      .filter((d) => d.has_data && d.tam_code !== primary.tam_code)
      .sort((a, b) =>
        (locale === 'en' ? a.tam_en || a.tam_th : a.tam_th).localeCompare(
          locale === 'en' ? b.tam_en || b.tam_th : b.tam_th,
          locale,
        ),
      );
    if (
      secondary &&
      secondary.tam_code !== primary.tam_code &&
      !list.some((d) => d.tam_code === secondary.tam_code)
    ) {
      return [secondary, ...list];
    }
    return list;
  }, [districts, primary.tam_code, secondary, locale]);

  const buildStats = (d: GeoServerDistrictProps) => {
    const pop = computeFilteredPopulation(d, metricFilter);
    const ee = computeEntryExitByGender(d, metricFilter);
    const densityPerSqKm =
      d.area_sqkm > 0 ? Math.round(pop / d.area_sqkm) : 0;
    const totalAge =
      d.age_lessthan_18 +
      d.age_18to25 +
      d.age_26to35 +
      d.age_36to45 +
      d.age_46to60 +
      d.age_morethan_60;
    const elderlyPct =
      totalAge > 0
        ? ((d.age_morethan_60 / totalAge) * 100).toFixed(1)
        : '0.0';
    return {
      pop,
      densityPerSqKm,
      elderlyPct: `${elderlyPct}%`,
      elderlyNum: Number(elderlyPct),
      entry: ee.entryTotal,
      exit: ee.exitTotal,
      netFlow: ee.netFlow,
    };
  };

  const isDemographicFiltered = !isFullDemographicFilter(filter);
  const a = buildStats(primary);
  const b = secondary ? buildStats(secondary) : null;

  const rows = b
    ? [
        {
          label: isDemographicFiltered
            ? t.compare.metricFilteredCount
            : t.compare.metricCountAll,
          av: a.pop.toLocaleString(),
          bv: b.pop.toLocaleString(),
          na: a.pop,
          nb: b.pop,
          winA: a.pop > b.pop,
          winB: b.pop > a.pop,
        },
        {
          label: t.compare.metricDensityPerSqKm,
          av: a.densityPerSqKm.toLocaleString(),
          bv: b.densityPerSqKm.toLocaleString(),
          na: a.densityPerSqKm,
          nb: b.densityPerSqKm,
          winA: a.densityPerSqKm > b.densityPerSqKm,
          winB: b.densityPerSqKm > a.densityPerSqKm,
        },
        {
          label: t.compare.metricElderlyShare,
          av: a.elderlyPct,
          bv: b.elderlyPct,
          na: a.elderlyNum,
          nb: b.elderlyNum,
          winA: a.elderlyNum > b.elderlyNum,
          winB: b.elderlyNum > a.elderlyNum,
        },
        {
          label: t.compare.metricInbound,
          av: `+${a.entry.toLocaleString()}`,
          bv: `+${b.entry.toLocaleString()}`,
          na: a.entry,
          nb: b.entry,
          winA: a.entry > b.entry,
          winB: b.entry > a.entry,
        },
        {
          label: t.compare.metricOutbound,
          av: `-${a.exit.toLocaleString()}`,
          bv: `-${b.exit.toLocaleString()}`,
          na: a.exit,
          nb: b.exit,
          winA: a.exit > b.exit,
          winB: b.exit > a.exit,
        },
        {
          label: t.compare.metricNetFlow,
          av: `${a.netFlow >= 0 ? '+' : ''}${a.netFlow.toLocaleString()}`,
          bv: `${b.netFlow >= 0 ? '+' : ''}${b.netFlow.toLocaleString()}`,
          na: a.netFlow,
          nb: b.netFlow,
          showBar: false,
          winA: a.netFlow > b.netFlow,
          winB: b.netFlow > a.netFlow,
        },
      ]
    : [];

  const primaryLabel = formatSubdistrictName(primary, locale);
  const secondaryLabel = secondary
    ? formatSubdistrictName(secondary, locale)
    : '';

  const content = (
    <>
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-zinc-900">
            {t.compare.districtsTitle}
          </h2>
          <p className="text-xs text-zinc-600">
            {secondary
              ? t.compare.districtsSubtitlePair(primaryLabel, secondaryLabel)
              : t.compare.districtsSubtitleEmpty}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {onFocusOnMap && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onFocusOnMap}
              title={
                secondary
                  ? t.compare.focusBothAriaLabel
                  : t.map.focusOnMapTooltip
              }
              aria-label={
                secondary
                  ? t.compare.focusBothAriaLabel
                  : t.map.focusOnMapAriaLabel
              }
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
            aria-label={t.compare.closeCompareAriaLabel}
            className="flex h-8 w-8 shrink-0 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="mt-3">
        <label
          htmlFor="compare-secondary-district"
          className="mb-1 block text-xs font-medium text-zinc-600"
        >
          {t.compare.selectSecondaryLabel(primaryLabel)}
        </label>
        <Select
          value={secondary?.tam_code ?? ''}
          onValueChange={(val) => {
            const found = options.find((d) => d.tam_code === val);
            if (found) onSelectSecondary(found);
          }}
        >
          <SelectTrigger
            id="compare-secondary-district"
            size="sm"
            className="w-full border-zinc-200 bg-white text-xs font-medium text-zinc-800"
          >
            <SelectValue placeholder={t.compare.selectSecondaryPlaceholder} />
          </SelectTrigger>
          <SelectContent position="popper" className="max-h-60 bg-white">
            {options.map((d) => (
              <SelectItem key={d.tam_code} value={d.tam_code} className="text-xs">
                {formatSubdistrictName(d, locale)} (
                {formatDistrictContext(d, locale)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {secondary && b ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-zinc-200">
          <div className="grid grid-cols-3 bg-zinc-100 px-2.5 py-2 text-[11px] font-bold text-zinc-700">
            <div className="self-center">{t.compare.metricHeader}</div>
            {onFocusDistrict ? (
              <button
                type="button"
                onClick={() => onFocusDistrict(primary)}
                title={t.compare.focusDistrictAriaLabel(primaryLabel)}
                aria-label={t.compare.focusDistrictAriaLabel(primaryLabel)}
                className="group flex min-w-0 items-center justify-end gap-1 rounded px-1 py-0.5 text-amber-700 transition-colors hover:bg-amber-100/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400 ring-1 ring-zinc-900/30" />
                <span className="truncate">{primaryLabel}</span>
                <Crosshair
                  className="h-3 w-3 shrink-0 opacity-65 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <div className="flex items-center justify-end gap-1 text-amber-700">
                <span className="h-2 w-2 rounded-full bg-amber-400 ring-1 ring-zinc-900/30" />
                <span className="truncate">{primaryLabel}</span>
              </div>
            )}
            {onFocusDistrict ? (
              <button
                type="button"
                onClick={() => onFocusDistrict(secondary)}
                title={t.compare.focusDistrictAriaLabel(secondaryLabel)}
                aria-label={t.compare.focusDistrictAriaLabel(secondaryLabel)}
                className="group flex min-w-0 items-center justify-end gap-1 rounded px-1 py-0.5 text-cyan-700 transition-colors hover:bg-cyan-100/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-cyan-400 ring-1 ring-zinc-900/30" />
                <span className="truncate">{secondaryLabel}</span>
                <Crosshair
                  className="h-3 w-3 shrink-0 opacity-65 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <div className="flex items-center justify-end gap-1 text-cyan-700">
                <span className="h-2 w-2 rounded-full bg-cyan-400 ring-1 ring-zinc-900/30" />
                <span className="truncate">{secondaryLabel}</span>
              </div>
            )}
          </div>
          <div className="divide-y divide-zinc-100 bg-white text-xs">
            {rows.map((r) => {
              const showBar = !('showBar' in r) || r.showBar !== false;
              const total = r.na + r.nb;
              const pctA = total > 0 ? (r.na / total) * 100 : 50;
              return (
                <div key={r.label} className="px-2.5 py-2">
                  <div className="grid grid-cols-3 items-center">
                    <div className="text-[11px] text-zinc-600">{r.label}</div>
                    <div
                      className={`text-right tabular-nums ${
                        !showBar
                          ? r.na >= 0
                            ? 'font-semibold text-emerald-700'
                            : 'font-semibold text-amber-700'
                          : r.winA
                            ? 'font-bold text-amber-700'
                            : 'text-zinc-800'
                      }`}
                    >
                      {r.av}
                    </div>
                    <div
                      className={`text-right tabular-nums ${
                        !showBar
                          ? r.nb >= 0
                            ? 'font-semibold text-emerald-700'
                            : 'font-semibold text-amber-700'
                          : r.winB
                            ? 'font-bold text-cyan-700'
                            : 'text-zinc-800'
                      }`}
                    >
                      {r.bv}
                    </div>
                  </div>
                  {showBar && total > 0 && (
                    <div className="mt-1.5 flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className="h-full bg-amber-400 transition-all duration-300"
                        style={{ width: `${pctA}%` }}
                      />
                      <div
                        className="h-full bg-cyan-500 transition-all duration-300"
                        style={{ width: `${100 - pctA}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4 text-center text-xs text-zinc-600">
          {t.compare.waitingSecondaryNotice}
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
      className={`pointer-events-auto ui-scrollbar w-full shrink-0 gap-0 overflow-x-hidden overflow-y-auto overscroll-y-contain rounded-t-2xl rounded-b-none border border-zinc-200/85 bg-white p-3.5 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none md:max-h-[calc(100vh-3.5rem)] md:w-80 md:rounded-2xl md:p-3 lg:w-[27rem] lg:p-3.5 short:max-h-[calc(100dvh-7.5rem)] short:w-72 short:rounded-2xl short:p-2.5 ${snapHeightClass}`}
    >
      <div
        className="-mx-3.5 -mt-3.5 mb-2 cursor-grab touch-none pt-3 pb-1.5 active:cursor-grabbing md:hidden short:hidden"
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
});

export default CompareDistrictsCard;
