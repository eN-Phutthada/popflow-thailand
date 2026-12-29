'use client';

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useBottomSheetDrag } from '../../hooks/useBottomSheetDrag';
import { useHourlyTrend } from '../../hooks/useHourlyTrend';
import { DEFAULT_PROVINCE_CODE } from '../../config/map.config';
import {
  formatHourRangeLabel,
  formatProvinceByCode,
  resolveSubdistrictNameByRaw,
  useLocale,
} from '../../i18n';
import type {
  DemographicFilter,
  GeoServerDistrictProps,
  TravelRouteStats,
} from '../../types/geo';
import { DEFAULT_MOBILITY_SLICE } from '../../utils/dataSources';
import { isFullDemographicFilter } from '../../utils/population';
import HourlySparkline from './HourlySparkline';

interface RouteDetailCardProps {
  route: TravelRouteStats & { filteredCommuters: number };
  districts?: GeoServerDistrictProps[];
  overlappingRoutes?: Array<TravelRouteStats & { filteredCommuters: number }>;
  onSelectOverlappingRoute?: (
    route: TravelRouteStats & { filteredCommuters: number },
  ) => void;
  onHoverOverlappingRoute?: (
    route: (TravelRouteStats & { filteredCommuters: number }) | null,
  ) => void;
  minCommutersThreshold?: number;
  tripDate?: string;
  filter?: DemographicFilter;
  onSelectHour?: (hour: number) => void;
  onFocusOnMap?: () => void;
  onClose: () => void;
  onFocusSubdistrict?: (subdistrictName: string) => void;
  embedded?: boolean;
}

const EMPTY_OVERLAPPING_ROUTES: Array<
  TravelRouteStats & { filteredCommuters: number }
> = [];
const EMPTY_DISTRICTS: GeoServerDistrictProps[] = [];

const RouteDetailCard = memo(function RouteDetailCard({
  route,
  districts = EMPTY_DISTRICTS,
  overlappingRoutes = EMPTY_OVERLAPPING_ROUTES,
  onSelectOverlappingRoute,
  onHoverOverlappingRoute,
  minCommutersThreshold = 0,
  tripDate = DEFAULT_MOBILITY_SLICE.tripDate,
  filter,
  onSelectHour,
  onFocusOnMap,
  onClose,
  onFocusSubdistrict,
  embedded = false,
}: RouteDetailCardProps) {
  const { locale, t } = useLocale();
  const {
    sheetRef,
    snap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({ onClose, enabled: !embedded });

  const listRef = useRef<HTMLDivElement | null>(null);
  const [showBottomFade, setShowBottomFade] = useState(false);
  const hourlyTrend = useHourlyTrend({
    kind: 'route',
    proCode: route.proCode || DEFAULT_PROVINCE_CODE,
    targetId: route.id,
    sliceKey: tripDate,
    filter,
  });

  const updateScrollFade = useCallback(() => {
    const el = listRef.current;
    if (!el) {
      setShowBottomFade(false);
      return;
    }
    setShowBottomFade(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(updateScrollFade);
    return () => cancelAnimationFrame(frame);
  }, [overlappingRoutes, updateScrollFade]);

  const isDemographicFiltered = Boolean(
    filter && !isFullDemographicFilter(filter),
  );
  const fromLabel = resolveSubdistrictNameByRaw(route.fromName, districts, locale);
  const toLabel = resolveSubdistrictNameByRaw(route.toName, districts, locale);
  const cityLabel = route.proCode
    ? formatProvinceByCode(route.proCode, locale)
    : route.city || t.details.routeFallbackCity;
  const timeWindowLabel =
    route.hour !== undefined
      ? formatHourRangeLabel(route.hour, locale)
      : route.peakHour;

  const content = (
    <>
      <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-2.5">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-1.5 text-base font-bold text-zinc-900">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-200" />
              <span>{fromLabel}</span>
            </span>
            <span className="text-zinc-600">→</span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-rose-600 ring-2 ring-rose-200" />
              <span>{toLabel}</span>
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-zinc-600">
            {t.details.routeSubtitlePrefix} • {cityLabel}
          </p>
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
            aria-label={t.details.closeRouteAriaLabel}
            className="flex h-8 w-8 shrink-0 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="mt-3 space-y-2 text-sm">
        {overlappingRoutes.length > 1 && onSelectOverlappingRoute && (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-2">
            <div className="mb-1.5 text-[11px] font-medium text-zinc-600">
              {t.details.overlappingRoutesHeader(overlappingRoutes.length)}
            </div>
            <div
              className="relative"
              onMouseLeave={() => onHoverOverlappingRoute?.(null)}
            >
              <div
                ref={listRef}
                onScroll={updateScrollFade}
                className="ui-scrollbar flex max-h-[118px] flex-col gap-1 overflow-y-auto pr-1 pb-2"
              >
                {overlappingRoutes.map((item, idx) => {
                  const active = item.id === route.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectOverlappingRoute(item)}
                      onMouseEnter={() =>
                        onHoverOverlappingRoute?.(active ? null : item)
                      }
                      onFocus={() =>
                        onHoverOverlappingRoute?.(active ? null : item)
                      }
                      className={`flex items-center justify-between gap-2 rounded-md border px-2 py-1 text-left text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                        active
                          ? 'border-zinc-900 bg-zinc-900 font-semibold text-white'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <span className="truncate">
                        {idx + 1}.{' '}
                        {resolveSubdistrictNameByRaw(
                          item.fromName,
                          districts,
                          locale,
                        )}{' '}
                        →{' '}
                        {resolveSubdistrictNameByRaw(
                          item.toName,
                          districts,
                          locale,
                        )}
                      </span>
                      <span
                        className={`shrink-0 tabular-nums ${
                          active ? 'text-zinc-200' : 'text-zinc-600'
                        }`}
                      >
                        {item.filteredCommuters.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div
                className={`pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-zinc-50 via-zinc-50/80 to-transparent transition-opacity duration-150 ${
                  showBottomFade ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>
          </div>
        )}
        <div className="rounded-lg bg-zinc-50 p-3">
          <div className="text-xs text-zinc-600">
            {isDemographicFiltered
              ? t.details.routeVolumeFiltered
              : t.details.routeVolumeCurrentHour}
          </div>
          <div className="text-xl font-bold text-zinc-900 tabular-nums">
            {Number(route.filteredCommuters).toLocaleString()}{' '}
            {t.details.routeTripsPerHourFullUnit}
          </div>
          {route.filteredCommuters !== route.commuters && (
            <div className="mt-0.5 text-[11px] text-zinc-600 tabular-nums">
              {t.details.routeFullTotal(
                Number(route.commuters).toLocaleString(),
              )}
            </div>
          )}
          {minCommutersThreshold > 0 &&
            route.filteredCommuters < minCommutersThreshold && (
              <div className="mt-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                {t.details.routeHiddenBelowMin(
                  minCommutersThreshold.toLocaleString(),
                )}
              </div>
            )}
        </div>
        <div className="flex justify-between text-xs text-zinc-600">
          <span>{t.details.routeDistanceDurationLabel}</span>
          <span className="font-semibold text-zinc-900 tabular-nums">
            {route.distanceKm > 0
              ? t.details.routeDistanceDurationValue(
                  route.distanceKm,
                  route.durationMin,
                )
              : '-'}
          </span>
        </div>
        <div className="flex justify-between text-xs text-zinc-600">
          <span>{t.details.routeTimeWindowLabel}</span>
          <span className="font-semibold text-zinc-900">{timeWindowLabel}</span>
        </div>
        <HourlySparkline
          bars={hourlyTrend.bars}
          currentHour={route.hour ?? 8}
          peakHour={hourlyTrend.peakHour}
          peakValue={hourlyTrend.peakValue}
          maxValue={hourlyTrend.maxValue}
          unit={t.common.tripsPerHourUnit}
          loading={hourlyTrend.loading}
          onSelectHour={onSelectHour}
        />
        {onFocusSubdistrict && (
          <div className="flex flex-col gap-1.5 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onFocusSubdistrict(route.fromName)}
              className="h-8 w-full justify-center gap-1.5 border-emerald-200 bg-emerald-50/70 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 hover:text-emerald-900"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
              {t.details.routeFocusSubdistrictBtn(fromLabel)}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onFocusSubdistrict(route.toName)}
              className="h-8 w-full justify-center gap-1.5 border-rose-200 bg-rose-50/70 px-2.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 hover:text-rose-900"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-rose-600" />
              {t.details.routeFocusSubdistrictBtn(toLabel)}
            </Button>
          </div>
        )}
        <p className="border-t border-zinc-200 pt-2 text-[11px] text-zinc-600">
          {t.details.routeSource}
        </p>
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
      className={`pointer-events-auto ui-scrollbar w-full shrink-0 gap-0 overflow-x-hidden overflow-y-auto overscroll-y-contain rounded-t-2xl rounded-b-none border border-zinc-200/85 bg-white p-3.5 text-sm text-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.1)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none md:max-h-[calc(100vh-3.5rem)] md:w-72 md:rounded-2xl md:p-3 lg:w-96 lg:p-3.5 short:max-h-[calc(100dvh-9.25rem)] short:w-72 short:rounded-2xl short:p-2.5 ${snapHeightClass}`}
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
});

export default RouteDetailCard;
