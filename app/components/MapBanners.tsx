'use client';

import { memo, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { resolveGeoserverErrorMessage, useLocale } from '../i18n';

interface MapBannersProps {
  geoserverError: string | null;
  retryingGeoserver: boolean;
  onRetryGeoserver: () => void;
  onDismissGeoserverError: () => void;
  softwareRendererNotice: boolean;
  onDismissSoftwareNotice: () => void;
  loadingProvince: boolean;
  loadingHotspots?: boolean;
  selectedProvinceCode: string;
}

const MapBanners = memo(function MapBanners({
  geoserverError,
  retryingGeoserver,
  onRetryGeoserver,
  onDismissGeoserverError,
  softwareRendererNotice,
  onDismissSoftwareNotice,
  loadingProvince,
  loadingHotspots = false,
  selectedProvinceCode,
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

  const resolvedError = resolveGeoserverErrorMessage(geoserverError, t);
  const errorPresence = useAnimatedPresence(Boolean(resolvedError), 150, {
    value: resolvedError ?? undefined,
  });
  const softwarePresence = useAnimatedPresence(softwareRendererNotice, 150);
  const loaderLabel = loadingProvince
    ? selectedProvinceCode === 'ALL'
      ? t.banners.loadingAllProvinces
      : t.banners.loadingProvince
    : t.banners.loadingHotspots;
  const loaderOpen = (loadingProvince || showHotspotsLoader) && !resolvedError;
  const loaderPresence = useAnimatedPresence(loaderOpen, 150, {
    value: loaderLabel,
  });

  return (
    <>
      {errorPresence.shouldRender && errorPresence.displayValue && (
        <div
          role="alert"
          data-state={errorPresence.dataState}
          aria-hidden={errorPresence.isExiting || undefined}
          inert={errorPresence.isExiting || undefined}
          className={`ui-presence-pill absolute top-[4.25rem] left-1/2 z-30 flex max-w-[94vw] -translate-x-1/2 items-center gap-2 rounded-full border border-rose-300 bg-rose-50/95 px-3.5 py-1.5 text-xs font-medium text-rose-900 shadow-lg md:top-3 short:top-[3.25rem] ${
            errorPresence.isExiting ? 'pointer-events-none' : ''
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

      {softwarePresence.shouldRender && (
        <div
          data-state={softwarePresence.dataState}
          aria-hidden={softwarePresence.isExiting || undefined}
          inert={softwarePresence.isExiting || undefined}
          className={`ui-presence-pill absolute left-1/2 z-20 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full border border-amber-300/90 bg-amber-50/95 px-3.5 py-1.5 text-xs font-medium text-amber-900 shadow-md ${
            resolvedError
              ? 'top-[6.75rem] md:top-12 short:top-[5.5rem]'
              : 'top-[4.25rem] md:top-3 short:top-[3.25rem]'
          } ${softwarePresence.isExiting ? 'pointer-events-none' : ''}`}
        >
          <span className="truncate">{t.banners.softwareRendererNotice}</span>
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

      {loaderPresence.shouldRender && (
        <div
          data-state={loaderPresence.dataState}
          aria-hidden={loaderPresence.isExiting || undefined}
          className={`ui-presence-pill pointer-events-none absolute left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200/80 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-md ${
            softwareRendererNotice
              ? 'top-[6.75rem] md:top-12 short:top-[5.5rem]'
              : 'top-[4.25rem] md:top-3 short:top-[3.25rem]'
          }`}
        >
          <span className="h-3.5 w-3.5 motion-safe:animate-spin rounded-full border-2 border-zinc-300 border-t-violet-600" />
          <span>{loaderPresence.displayValue ?? loaderLabel}</span>
        </div>
      )}
    </>
  );
});

export default MapBanners;
