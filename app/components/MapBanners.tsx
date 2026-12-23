'use client';

import { memo, useEffect, useState } from 'react';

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
  const [showHotspotsLoader, setShowHotspotsLoader] = useState(false);

  useEffect(() => {
    if (!loadingHotspots) {
      const frame = requestAnimationFrame(() => setShowHotspotsLoader(false));
      return () => cancelAnimationFrame(frame);
    }
    const timer = setTimeout(() => setShowHotspotsLoader(true), 180);
    return () => clearTimeout(timer);
  }, [loadingHotspots]);

  return (
    <>
      {geoserverError && (
        <div
          role="alert"
          className="absolute top-[6.75rem] left-1/2 z-30 flex max-w-[94vw] -translate-x-1/2 items-center gap-2 rounded-full border border-rose-300 bg-rose-50/95 px-3.5 py-1.5 text-xs font-medium text-rose-900 shadow-lg md:top-3"
        >
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500" />
          <span className="truncate">{geoserverError}</span>
          <button
            type="button"
            disabled={retryingGeoserver}
            onClick={onRetryGeoserver}
            className="shrink-0 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
          >
            {retryingGeoserver ? 'กำลังลอง...' : 'ลองใหม่'}
          </button>
          <button
            type="button"
            onClick={onDismissGeoserverError}
            className="shrink-0 rounded-full px-1.5 py-0.5 text-rose-700 hover:bg-rose-200/70"
            aria-label="ปิดการแจ้งเตือน GeoServer"
          >
            ✕
          </button>
        </div>
      )}

      {softwareRendererNotice && (
        <div
          className={`absolute left-1/2 z-20 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full border border-amber-300/90 bg-amber-50/95 px-3.5 py-1.5 text-xs font-medium text-amber-900 shadow-md ${geoserverError ? 'top-[9.25rem] md:top-12' : 'top-[6.75rem] md:top-3'}`}
        >
          <span className="truncate">
            เบราว์เซอร์ใช้โหมด Software (CPU) — แนะนำเปิด Hardware Acceleration
            เพื่อให้แผนที่ลื่นขึ้น
          </span>
          <button
            type="button"
            onClick={onDismissSoftwareNotice}
            className="shrink-0 rounded-full px-1.5 py-0.5 text-amber-700 hover:bg-amber-200/70"
            aria-label="ปิดการแจ้งเตือน"
          >
            ✕
          </button>
        </div>
      )}

      {(loadingProvince || showHotspotsLoader) && !geoserverError && (
        <div
          className={`pointer-events-none absolute left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200/80 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-md ${softwareRendererNotice ? 'top-[9.25rem] md:top-12' : 'top-[6.75rem] md:top-3'}`}
        >
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-blue-600" />
          <span>
            {loadingProvince
              ? selectedProvinceCode === 'ALL'
                ? 'กำลังโหลดข้อมูลทั้ง 3 จังหวัด...'
                : 'กำลังโหลดข้อมูลจังหวัด...'
              : 'กำลังโหลดจุดพิกัด...'}
          </span>
        </div>
      )}
    </>
  );
});

export default MapBanners;
