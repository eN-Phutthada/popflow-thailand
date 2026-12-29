'use client';

import { memo, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import {
  formatAmphoeName,
  formatDistrictContext,
  formatHourRangeLabel,
  formatSubdistrictName,
  getEntryExitModeLabel,
  resolveSubdistrictNameByRaw,
  toTitleCase,
  useLocale,
} from '../i18n';
import type {
  DemographicFilter,
  EntryExitViewMode,
  GeoServerDistrictProps,
  MenuTab,
  TravelRouteStats,
} from '../types/geo';
import type { HotspotProps } from '../utils/geoserver';
import {
  computeEntryExitByGender,
  computeFilteredPopulation,
} from '../utils/population';

interface RankingPanelProps {
  activeTab: MenuTab;
  densityViewMode?: 'polygon' | 'circles';
  entryExitMode?: EntryExitViewMode;
  districts: GeoServerDistrictProps[];
  filter: DemographicFilter;
  travelRoutes: TravelRouteStats[];
  topHotspots?: HotspotProps[];
  loadingHotspotsRanking?: boolean;
  selectedProvinceCode?: string;
  selectedProvinceLabel: string;
  selectedDistrictCode?: string | null;
  activeSliceLabel?: string;
  onSelectDistrict: (district: GeoServerDistrictProps) => void;
  onSelectRoute: (route: TravelRouteStats) => void;
  onSelectHotspot?: (hotspot: HotspotProps) => void;
  onClose: () => void;
  embedded?: boolean;
}

const RankingPanel = memo(function RankingPanel({
  activeTab,
  densityViewMode = 'polygon',
  entryExitMode = 'net',
  districts,
  filter,
  travelRoutes,
  topHotspots = [],
  loadingHotspotsRanking = false,
  selectedProvinceCode = '50',
  selectedProvinceLabel,
  selectedDistrictCode = null,
  activeSliceLabel,
  onSelectDistrict,
  onSelectRoute,
  onSelectHotspot,
  onClose,
  embedded = false,
}: RankingPanelProps) {
  const { locale, t } = useLocale();
  const isCirclesMode = activeTab === 'density' && densityViewMode === 'circles';
  const isTimeMode = activeTab === 'travel' || isCirclesMode;
  const isNetFlow = activeTab === 'entry-exit' && entryExitMode === 'net';
  const [flowMode, setFlowMode] = useState<'inflow' | 'outflow'>('inflow');
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose, enabled: !embedded });

  const topDistricts = useMemo(() => {
    if (activeTab === 'travel') return [];
    const metricFilter: DemographicFilter = {
      ...filter,
      search: '',
    };
    const active = districts.filter((d) => d.has_data);

    if (!isNetFlow) {
      return active
        .map((d) => ({
          district: d,
          value: computeFilteredPopulation(d, metricFilter),
        }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10);
    }

    return active
      .map((d) => ({
        district: d,
        value: computeEntryExitByGender(d, metricFilter).netFlow,
      }))
      .filter((item) =>
        flowMode === 'inflow' ? item.value >= 0 : item.value < 0,
      )
      .sort((a, b) =>
        flowMode === 'inflow' ? b.value - a.value : a.value - b.value,
      )
      .slice(0, 10);
  }, [activeTab, isNetFlow, districts, filter, flowMode]);

  const topRoutes = useMemo(() => {
    if (activeTab !== 'travel') return [];
    return [...travelRoutes]
      .sort((a, b) => b.filteredCommuters - a.filteredCommuters)
      .slice(0, 10);
  }, [activeTab, travelRoutes]);

  const maxRouteCommuters = Math.max(
    1,
    topRoutes[0]?.filteredCommuters ?? 1,
  );
  const maxDistrictAbsValue = useMemo(() => {
    let maxVal = 1;
    for (const item of topDistricts) {
      const abs = Math.abs(item.value);
      if (abs > maxVal) maxVal = abs;
    }
    return maxVal;
  }, [topDistricts]);
  const maxHotspotDensity = useMemo(() => {
    let maxVal = 1;
    for (const h of topHotspots) {
      const d = Number(h.density ?? 0);
      if (d > maxVal) maxVal = d;
    }
    return maxVal;
  }, [topHotspots]);

  const unitLabel =
    activeTab === 'travel'
      ? t.common.tripsPerHourUnit
      : t.common.peopleUnit;
  const headerSubtitle = [selectedProvinceLabel, activeSliceLabel, unitLabel]
    .filter(Boolean)
    .join(' · ');

  const content = (
    <>
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold text-zinc-900 md:text-base">
            {activeTab === 'travel'
              ? t.ranking.travelTitle
              : activeTab === 'entry-exit'
                ? isNetFlow
                  ? t.ranking.netFlowTitle
                  : t.ranking.entryExitTitle(
                      getEntryExitModeLabel(entryExitMode, locale),
                    )
                : isCirclesMode
                  ? t.ranking.hotspotsTitle
                  : t.ranking.districtsTitle}
          </h2>
          <p className="text-xs text-zinc-600">{headerSubtitle}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label={t.ranking.closeAriaLabel}
          className="flex h-8 w-8 shrink-0 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {isNetFlow && (
        <Tabs
          value={flowMode}
          onValueChange={(v) => setFlowMode(v as 'inflow' | 'outflow')}
          className="mt-2.5"
        >
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-full bg-zinc-100 p-0.5 ring-1 ring-zinc-200/90">
            <TabsTrigger
              value="inflow"
              className="rounded-full py-1 text-xs font-semibold text-zinc-600 transition-[background-color,color,box-shadow] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none data-active:bg-emerald-600 data-active:text-white data-active:shadow-xs"
            >
              {t.ranking.inflowTab}
            </TabsTrigger>
            <TabsTrigger
              value="outflow"
              className="rounded-full py-1 text-xs font-semibold text-zinc-600 transition-[background-color,color,box-shadow] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none data-active:bg-amber-600 data-active:text-white data-active:shadow-xs"
            >
              {t.ranking.outflowTab}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      <div className="mt-2.5 space-y-1 transition-opacity duration-150">
        {isCirclesMode ? (
          loadingHotspotsRanking ? (
            <div className="space-y-1.5 py-1">
              <div className="sr-only">{t.ranking.loadingHotspots}</div>
              {Array.from({ length: 5 }, (_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="rounded-lg bg-zinc-50 px-2 py-2 motion-safe:animate-pulse"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <div className="h-4 w-6 rounded bg-zinc-200" />
                      <div className="h-3.5 w-24 rounded bg-zinc-200" />
                    </div>
                    <div className="h-3.5 w-10 rounded bg-zinc-200" />
                  </div>
                  <div className="mt-1.5 ml-6 h-1 rounded-full bg-zinc-200/80" />
                </div>
              ))}
            </div>
          ) : topHotspots.length > 0 ? (
            topHotspots.map((h, idx) => {
              const val = Number(h.density ?? 0);
              const widthPct = Math.max(
                4,
                Math.round((val / maxHotspotDensity) * 100),
              );
              const matchedDist = h.tam_code
                ? districts.find((d) => d.tam_code === h.tam_code)
                : undefined;
              const hotspotName =
                (locale === 'en' && matchedDist?.amp_en
                  ? toTitleCase(matchedDist.amp_en)
                  : h.amp_th) ??
                h.amp_th ??
                t.ranking.hotspotFallbackLabel(
                  idx + 1,
                  h.lat.toFixed(4),
                  h.lng.toFixed(4),
                );
              return (
                <button
                  key={`${idx}-${h.lat}-${h.lng}`}
                  type="button"
                  onClick={() => onSelectHotspot?.(h)}
                  className="group w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-semibold text-zinc-900">
                      <span
                        className={`inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-md font-mono text-[10.5px] tabular-nums ${
                          idx < 3
                            ? 'bg-violet-100 px-1 font-bold text-violet-900'
                            : 'font-semibold text-zinc-600'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <span className="truncate">{hotspotName}</span>
                    </span>
                    <span className="shrink-0 font-bold text-violet-700 tabular-nums">
                      {val.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 pl-6">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className="h-full w-full origin-left rounded-full bg-violet-600 transition-transform duration-200 ease-out motion-reduce:transition-none"
                        style={{
                          transform: `scaleX(${Math.min(100, Math.max(0, widthPct)) / 100})`,
                        }}
                      />
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-600">
                      {h.lat.toFixed(4)}, {h.lng.toFixed(4)}
                    </span>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="rounded-lg bg-zinc-50 p-3 text-center text-xs text-zinc-600">
              {t.ranking.noHotspots}
            </div>
          )
        ) : activeTab === 'travel' ? (
          topRoutes.length > 0 ? (
            topRoutes.map((route, idx) => (
              <button
                key={route.id}
                type="button"
                onClick={() => onSelectRoute(route)}
                className="relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 w-full origin-left bg-rose-500/10 transition-transform duration-200 ease-out motion-reduce:transition-none"
                  style={{
                    transform: `scaleX(${Math.min(100, Math.max(0, (route.filteredCommuters / maxRouteCommuters) * 100)) / 100})`,
                  }}
                />
                <div className="relative flex min-w-0 items-center gap-2">
                  <span
                    className={`inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-md font-mono text-[10.5px] tabular-nums ${
                      idx < 3
                        ? 'bg-rose-100 px-1 font-bold text-rose-900'
                        : 'font-semibold text-zinc-600'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-zinc-900">
                      {resolveSubdistrictNameByRaw(
                        route.fromName,
                        districts,
                        locale,
                      )}{' '}
                      →{' '}
                      {resolveSubdistrictNameByRaw(
                        route.toName,
                        districts,
                        locale,
                      )}
                    </div>
                    <div className="truncate text-[10px] text-zinc-600">
                      {route.hour !== undefined
                        ? formatHourRangeLabel(route.hour, locale)
                        : route.peakHour}
                    </div>
                  </div>
                </div>
                <span className="relative shrink-0 font-bold text-rose-600 tabular-nums">
                  {route.filteredCommuters.toLocaleString()}
                </span>
              </button>
            ))
          ) : (
            <p className="py-4 text-center text-xs text-zinc-600">
              {t.ranking.noRoutes}
            </p>
          )
        ) : topDistricts.length > 0 ? (
          topDistricts.map(({ district, value }, idx) => {
            const isSelectedRow =
              Boolean(selectedDistrictCode) &&
              district.tam_code === selectedDistrictCode;
            const rankBadgeCls =
              idx < 3
                ? isNetFlow
                  ? value >= 0
                    ? 'bg-emerald-100 px-1 font-bold text-emerald-900'
                    : 'bg-amber-100 px-1 font-bold text-amber-900'
                  : 'bg-violet-100 px-1 font-bold text-violet-900'
                : 'font-semibold text-zinc-600';
            const secondaryLine =
              selectedProvinceCode === 'ALL'
                ? formatDistrictContext(district, locale)
                : formatAmphoeName(district, locale);
            return (
              <button
                key={district.tam_code}
                type="button"
                aria-current={isSelectedRow ? 'true' : undefined}
                onClick={() => onSelectDistrict(district)}
                className={`relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-lg px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                  isSelectedRow
                    ? 'bg-violet-50/70 ring-1 ring-violet-400 hover:bg-violet-50'
                    : 'hover:bg-zinc-100'
                }`}
              >
                <div
                  className={`pointer-events-none absolute inset-y-0 left-0 w-full origin-left transition-transform duration-200 ease-out motion-reduce:transition-none ${
                    isNetFlow
                      ? value >= 0
                        ? 'bg-emerald-500/12'
                        : 'bg-amber-500/12'
                      : 'bg-violet-500/10'
                  }`}
                  style={{
                    transform: `scaleX(${Math.min(100, Math.max(0, (Math.abs(value) / maxDistrictAbsValue) * 100)) / 100})`,
                  }}
                />
                <div className="relative flex min-w-0 items-center gap-2">
                  <span
                    className={`inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-md font-mono text-[10.5px] tabular-nums ${rankBadgeCls}`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-zinc-900">
                      {formatSubdistrictName(district, locale)}
                    </div>
                    <div className="truncate text-[10px] text-zinc-600">
                      {secondaryLine}
                    </div>
                  </div>
                </div>
                <span
                  className={`relative shrink-0 font-bold tabular-nums ${
                    isNetFlow
                      ? value >= 0
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                      : 'text-violet-700'
                  }`}
                >
                  {isNetFlow && value > 0 ? '+' : ''}
                  {value.toLocaleString()}
                </span>
              </button>
            );
          })
        ) : (
          <p className="py-4 text-center text-xs text-zinc-600">
            {isNetFlow && flowMode === 'outflow'
              ? t.ranking.noNetOutflow
              : t.ranking.noDistricts}
          </p>
        )}
      </div>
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
      className={`pointer-events-auto ui-scrollbar w-full shrink-0 gap-0 overflow-x-hidden overflow-y-auto overscroll-y-contain rounded-t-2xl rounded-b-none border border-zinc-200/85 bg-white p-3.5 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none md:max-h-[calc(100vh-3.5rem)] md:w-72 md:rounded-2xl md:p-3 lg:w-96 lg:p-3.5 short:w-72 short:rounded-2xl short:p-2.5 ${
        isTimeMode
          ? 'short:max-h-[calc(100dvh-9.25rem)]'
          : 'short:max-h-[calc(100dvh-7.5rem)]'
      } ${snapHeightClass}`}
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

export default RankingPanel;
