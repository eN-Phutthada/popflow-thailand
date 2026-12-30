'use client';

import { memo, type ReactNode, useEffect, useState } from 'react';
import { Crosshair, X } from 'lucide-react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { resolveGeoserverErrorMessage, useLocale } from '../i18n';
import type { PresenceSnapshot } from '../utils/animatedPresence';
import type { ViewportHudMode } from '../utils/viewportHud';

const PILL_EXIT_MS = 200;

interface PillSlotProps {
  open: boolean;
  children: ReactNode;
}

/**
 * Smooth grid-row collapsible wrapper so sibling pills glide smoothly when
 * a banner enters or exits, with inner padding preserving drop shadows.
 */
function PillSlot({ open, children }: PillSlotProps) {
  return (
    <div
      data-slot="map-overlay-pill-slot"
      data-pill-open={open ? 'true' : 'false'}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
      className={`pointer-events-none grid w-full min-w-0 max-w-full justify-items-center transition-[grid-template-rows,opacity] duration-[var(--duration-ui-slide)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
      }`}
    >
      <div className="min-h-0 min-w-0 max-w-full overflow-hidden px-1">
        <div className="min-w-0 max-w-full pt-1 pb-2.5">{children}</div>
      </div>
    </div>
  );
}

interface MapBannersProps {
  hudMode: ViewportHudMode;
  geoserverError: string | null;
  retryingGeoserver: boolean;
  onRetryGeoserver: () => void;
  onDismissGeoserverError: () => void;
  softwareRendererNotice: boolean;
  onDismissSoftwareNotice: () => void;
  loadingProvince: boolean;
  loadingHotspots?: boolean;
  noSubdistrictData?: boolean;
  noGridData?: boolean;
  selectedProvinceCode: string;
  pickSecondPresence: PresenceSnapshot;
  backToPresence: PresenceSnapshot & { displayValue: string | undefined };
  backToTargetKind?: 'district' | 'compare' | 'months' | 'route' | 'hotspot' | null;
  onCloseCompareDistricts: () => void;
  onFocusSelectedTarget: () => void;
}

const MapBanners = memo(function MapBanners({
  hudMode,
  geoserverError,
  retryingGeoserver,
  onRetryGeoserver,
  onDismissGeoserverError,
  softwareRendererNotice,
  onDismissSoftwareNotice,
  loadingProvince,
  loadingHotspots = false,
  noSubdistrictData = false,
  noGridData = false,
  selectedProvinceCode,
  pickSecondPresence,
  backToPresence,
  backToTargetKind = null,
  onCloseCompareDistricts,
  onFocusSelectedTarget,
}: MapBannersProps) {
  const { t } = useLocale();
  const [showHotspotsLoader, setShowHotspotsLoader] = useState(false);

  useEffect(() => {
    if (!loadingHotspots) {
      const frame = requestAnimationFrame(() => setShowHotspotsLoader(false));
      return () => cancelAnimationFrame(frame);
    }
    const timer = setTimeout(() => setShowHotspotsLoader(true), 180);
    return () => clearTimeout(timer);
  }, [loadingHotspots]);

  const isDesktop = hudMode === 'desktop';
  const isLandscape = hudMode === 'mobile-landscape';

  const resolvedError = resolveGeoserverErrorMessage(geoserverError, t);
  const displayError =
    resolvedError && !isDesktop
      ? t.banners.geoserverUnreachableMobile
      : resolvedError;
  const errorPresence = useAnimatedPresence(
    Boolean(resolvedError),
    PILL_EXIT_MS,
    { value: displayError ?? undefined },
  );
  const softwarePresence = useAnimatedPresence(
    softwareRendererNotice,
    PILL_EXIT_MS,
  );
  const fullLoaderLabel = loadingProvince
    ? selectedProvinceCode === 'ALL'
      ? t.banners.loadingAllProvinces
      : t.banners.loadingProvince
    : t.banners.loadingHotspots;
  const loaderLabel = isDesktop
    ? fullLoaderLabel
    : loadingProvince
      ? selectedProvinceCode === 'ALL'
        ? t.banners.loadingAllProvincesMobile
        : t.banners.loadingProvinceMobile
      : t.banners.loadingHotspotsMobile;
  const loaderOpen = (loadingProvince || showHotspotsLoader) && !resolvedError;
  const loaderPresence = useAnimatedPresence(loaderOpen, PILL_EXIT_MS, {
    value: loaderLabel,
  });

  const noSubdistrictOpen =
    !isDesktop && noSubdistrictData && !loadingProvince && !resolvedError;
  const noSubdistrictPresence = useAnimatedPresence(
    noSubdistrictOpen,
    PILL_EXIT_MS,
  );
  const noGridOpen =
    !isDesktop && noGridData && !loadingProvince && !resolvedError;
  const noGridPresence = useAnimatedPresence(noGridOpen, PILL_EXIT_MS);

  // Compensate for the 4px (0.25rem) shadow-safe top padding inside each PillSlot.
  const stackPositionClass = isDesktop
    ? 'inset-x-0 top-2 px-3'
    : isLandscape
      ? 'inset-x-0 top-[3rem] px-3'
      : 'inset-x-0 top-[4rem] px-3';

  const compactPillMaxW = isDesktop
    ? 'max-w-[min(26rem,calc(100vw-40rem))]'
    : isLandscape
      ? 'max-w-[calc(100vw-8rem)]'
      : 'max-w-[calc(100vw-12.25rem)]';

  const noticePillMaxW = isDesktop
    ? 'max-w-[min(36rem,calc(100vw-2rem))]'
    : isLandscape
      ? 'max-w-[92vw]'
      : 'max-w-[94vw]';

  const errorOpen =
    errorPresence.dataState === 'open' && Boolean(errorPresence.displayValue);
  const softwareOpen = softwarePresence.dataState === 'open';
  const pickSecondOpen = pickSecondPresence.dataState === 'open';
  const backToOpen =
    backToPresence.dataState === 'open' && Boolean(backToPresence.displayValue);
  const loaderSlotOpen = loaderPresence.dataState === 'open';
  const noSubdistrictSlotOpen = noSubdistrictPresence.dataState === 'open';
  const noGridSlotOpen = noGridPresence.dataState === 'open';

  return (
    <div
      data-slot="map-overlay-pill-stack"
      className={`pointer-events-none fixed z-20 flex flex-col items-center ${stackPositionClass}`}
    >
      {/* 1. Critical GeoServer error alert */}
      <PillSlot open={errorOpen}>
        {errorPresence.shouldRender && errorPresence.displayValue && (
          <div
            role="alert"
            title={resolvedError ?? undefined}
            data-state={errorPresence.dataState}
            aria-hidden={errorPresence.isExiting || undefined}
            inert={errorPresence.isExiting || undefined}
            className={`flex items-center gap-2 rounded-full border border-rose-300 bg-rose-50/95 px-3.5 py-1.5 text-xs font-medium text-rose-900 shadow-lg ${noticePillMaxW} ${
              errorPresence.isExiting
                ? 'pointer-events-none'
                : 'pointer-events-auto'
            }`}
          >
            <span className="h-2 w-2 shrink-0 motion-safe:animate-pulse rounded-full bg-rose-500" />
            <span className="truncate">{errorPresence.displayValue}</span>
            <button
              type="button"
              disabled={retryingGeoserver}
              onClick={onRetryGeoserver}
              className="shrink-0 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-rose-700 active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-60"
            >
              {retryingGeoserver ? t.banners.retrying : t.banners.retry}
            </button>
            <button
              type="button"
              onClick={onDismissGeoserverError}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-rose-700 transition-colors hover:bg-rose-200/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
              aria-label={t.banners.dismissGeoserverErrorAriaLabel}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </PillSlot>

      {/* 2. Persistent software renderer notice */}
      <PillSlot open={softwareOpen}>
        {softwarePresence.shouldRender && (
          <div
            title={t.banners.softwareRendererNotice}
            data-state={softwarePresence.dataState}
            aria-hidden={softwarePresence.isExiting || undefined}
            inert={softwarePresence.isExiting || undefined}
            className={`flex items-center gap-2 rounded-full border border-amber-300/90 bg-amber-50/95 px-3.5 py-1.5 text-xs font-medium text-amber-900 shadow-md ${noticePillMaxW} ${
              softwarePresence.isExiting
                ? 'pointer-events-none'
                : 'pointer-events-auto'
            }`}
          >
            <span className="truncate">
              {isDesktop
                ? t.banners.softwareRendererNotice
                : t.banners.softwareRendererNoticeMobile}
            </span>
            <button
              type="button"
              onClick={onDismissSoftwareNotice}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-amber-700 transition-colors hover:bg-amber-200/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
              aria-label={t.banners.dismissNoticeAriaLabel}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </PillSlot>

      {/* 3. Interactive action: pick 2nd subdistrict to compare */}
      <PillSlot open={pickSecondOpen}>
        {pickSecondPresence.shouldRender && (
          <div
            role="status"
            title={t.compare.pickSecondMapHint}
            aria-label={t.compare.pickSecondMapHint}
            data-state={pickSecondPresence.dataState}
            aria-hidden={pickSecondPresence.isExiting || undefined}
            inert={pickSecondPresence.isExiting || undefined}
            className={`flex items-center gap-2 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-md ${compactPillMaxW} ${
              pickSecondPresence.isExiting
                ? 'pointer-events-none'
                : 'pointer-events-auto'
            }`}
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full bg-cyan-500"
            />
            <span className="truncate">
              {isDesktop
                ? t.compare.pickSecondMapHint
                : t.compare.pickSecondMapHintMobile}
            </span>
            <button
              type="button"
              onClick={onCloseCompareDistricts}
              aria-label={t.compare.cancelCompareAriaLabel}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </PillSlot>

      {/* 4. Interactive action: Back to selected target (above transient loaders to prevent moving-target jumps) */}
      <PillSlot open={backToOpen}>
        {backToPresence.shouldRender && backToPresence.displayValue && (() => {
          const fullBackToText = t.map.backToTarget(backToPresence.displayValue);
          const displayBackToText = isDesktop
            ? fullBackToText
            : backToTargetKind === 'hotspot'
              ? t.map.backToHotspotMobile
              : backToTargetKind === 'route'
                ? t.map.backToRouteMobile
                : t.map.backToTargetMobile(backToPresence.displayValue);
          return (
            <button
              type="button"
              data-slot="map-back-to-pill"
              data-state={backToPresence.dataState}
              aria-label={fullBackToText}
              title={fullBackToText}
              aria-hidden={backToPresence.isExiting || undefined}
              inert={backToPresence.isExiting || undefined}
              onClick={onFocusSelectedTarget}
              className={`flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-md transition-[background-color,border-color,color,transform] duration-150 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-900 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${compactPillMaxW} ${
                backToPresence.isExiting
                  ? 'pointer-events-none'
                  : 'pointer-events-auto'
              }`}
            >
              <Crosshair
                className="h-3.5 w-3.5 shrink-0 text-violet-700"
                aria-hidden="true"
              />
              <span className="truncate">{displayBackToText}</span>
            </button>
          );
        })()}
      </PillSlot>

      {/* 5. Transient loading indicator (bottom of stack so its disappearance never shifts interactive buttons) */}
      <PillSlot open={loaderSlotOpen}>
        {loaderPresence.shouldRender && (
          <div
            role="status"
            title={fullLoaderLabel}
            aria-label={fullLoaderLabel}
            data-slot="map-loading-pill"
            data-state={loaderPresence.dataState}
            aria-hidden={loaderPresence.isExiting || undefined}
            className={`pointer-events-none flex min-w-0 items-center gap-2 rounded-full border border-zinc-200/90 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-md ${compactPillMaxW}`}
          >
            <span className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin rounded-full border-2 border-zinc-300 border-t-violet-600" />
            <span className="truncate">
              {loaderPresence.displayValue ?? loaderLabel}
            </span>
          </div>
        )}
      </PillSlot>

      {/* 6. Mobile-only no-subdistrict-data status notice (Desktop already shows this in Sidebar/Filters) */}
      <PillSlot open={noSubdistrictSlotOpen}>
        {noSubdistrictPresence.shouldRender && (
          <div
            role="status"
            title={t.filters.summaryNoSubdistrictData}
            aria-label={t.filters.summaryNoSubdistrictData}
            data-slot="map-no-subdistrict-pill"
            data-state={noSubdistrictPresence.dataState}
            aria-hidden={noSubdistrictPresence.isExiting || undefined}
            className={`pointer-events-none flex min-w-0 items-center gap-2 rounded-full border border-amber-300/90 bg-amber-50/95 px-3 py-1.5 text-xs font-medium text-amber-950 shadow-md ${compactPillMaxW}`}
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
            />
            <span className="truncate">
              {t.filters.summaryNoSubdistrictDataMobile}
            </span>
          </div>
        )}
      </PillSlot>

      {/* 7. Mobile-only 100m Grid Lamphun-only notice (Desktop already shows this in Sidebar/Filters) */}
      <PillSlot open={noGridSlotOpen}>
        {noGridPresence.shouldRender && (
          <div
            role="status"
            title={`${t.filters.summaryGridOnlyLamphunPrefix} ${t.filters.summaryGridOnlyLamphunProvince}`}
            aria-label={`${t.filters.summaryGridOnlyLamphunPrefix} ${t.filters.summaryGridOnlyLamphunProvince}`}
            data-slot="map-no-grid-pill"
            data-state={noGridPresence.dataState}
            aria-hidden={noGridPresence.isExiting || undefined}
            className={`pointer-events-none flex min-w-0 items-center gap-2 rounded-full border border-amber-300/90 bg-amber-50/95 px-3 py-1.5 text-xs font-medium text-amber-950 shadow-md ${compactPillMaxW}`}
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
            />
            <span className="truncate">
              {t.filters.summaryGridOnlyLamphunMobile}
            </span>
          </div>
        )}
      </PillSlot>
    </div>
  );
});

export default MapBanners;
