'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  GitCompareArrows,
  RotateCcw,
  ZoomIn,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatSubdistrictName, toTitleCase, useLocale } from '../i18n';
import type { GeoServerDistrictProps } from '../types/geo';

export interface MapContextMenuState {
  x: number;
  y: number;
  lng: number;
  lat: number;
  district: GeoServerDistrictProps | null;
}

interface MapContextMenuProps {
  menu: MapContextMenuState;
  activeCompareDistrict: GeoServerDistrictProps | null;
  isComparing: boolean;
  onClose: () => void;
  onCompareDistrict: (district: GeoServerDistrictProps) => void;
  onZoomHere: (lng: number, lat: number) => void;
  onResetView: () => void;
}

export default function MapContextMenu({
  menu,
  activeCompareDistrict,
  isComparing,
  onClose,
  onCompareDistrict,
  onZoomHere,
  onResetView,
}: MapContextMenuProps) {
  const { locale, t } = useLocale();
  const [copiedCoords, setCopiedCoords] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const coordsText = `${menu.lat.toFixed(5)}, ${menu.lng.toFixed(5)}`;
  const copied = copiedCoords === coordsText;

  const handleCopyCoords = async () => {
    try {
      await navigator.clipboard.writeText(coordsText);
      setCopiedCoords(coordsText);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => onClose(), 450);
    } catch {
      onClose();
    }
  };

  return (
    <DropdownMenu
      key={`${menu.x}-${menu.y}`}
      open
      modal={false}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          style={{ left: menu.x, top: menu.y }}
          className="pointer-events-none fixed z-40 h-px w-px"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="bottom"
        sideOffset={2}
        collisionPadding={8}
        aria-label={t.contextMenu.ariaLabel}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          const orig = e.detail.originalEvent;
          // Allow right-clicking a new spot on the MapLibre canvas to reposition
          // immediately without requiring a separate dismissal click first.
          if ('button' in orig && orig.button === 2) {
            e.preventDefault();
          }
        }}
        className="w-56 rounded-xl border border-zinc-200 bg-white/95 p-1 text-xs text-zinc-800 shadow-2xl"
      >
        <DropdownMenuLabel className="px-2.5 py-1.5 font-normal">
          {menu.district && (
            <div className="truncate text-xs font-semibold text-zinc-900">
              {formatSubdistrictName(menu.district, locale)} (
              {locale === 'en'
                ? menu.district.pro_en
                  ? toTitleCase(menu.district.pro_en)
                  : menu.district.pro_th
                : menu.district.pro_th}
              )
            </div>
          )}
          <div className="font-mono text-[10px] text-zinc-600">{coordsText}</div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator className="my-1 bg-zinc-100" />

        {menu.district &&
          menu.district.has_data &&
          (!isComparing ||
            activeCompareDistrict?.tam_code !== menu.district.tam_code) && (
            <DropdownMenuItem
              onSelect={() => {
                if (menu.district) onCompareDistrict(menu.district);
                onClose();
              }}
              className="cursor-pointer gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-violet-700 focus:bg-violet-50 focus:text-violet-900"
            >
              <GitCompareArrows className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {activeCompareDistrict &&
                activeCompareDistrict.tam_code !== menu.district.tam_code
                  ? t.contextMenu.compareWith(
                      formatSubdistrictName(activeCompareDistrict, locale),
                    )
                  : t.contextMenu.compareThisDistrict}
              </span>
            </DropdownMenuItem>
          )}

        <DropdownMenuItem
          onSelect={() => {
            onZoomHere(menu.lng, menu.lat);
            onClose();
          }}
          className="cursor-pointer gap-2 rounded-lg px-2.5 py-1.5 text-xs focus:bg-zinc-100"
        >
          <ZoomIn className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
          <span>{t.contextMenu.zoomHere}</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            void handleCopyCoords();
          }}
          className="cursor-pointer gap-2 rounded-lg px-2.5 py-1.5 text-xs focus:bg-zinc-100"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
          ) : (
            <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
          )}
          <span>
            {copied ? t.contextMenu.copiedCoords : t.contextMenu.copyCoords}
          </span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={() => {
            window.open(
              `https://www.google.com/maps?q=${menu.lat},${menu.lng}`,
              '_blank',
              'noopener,noreferrer',
            );
            onClose();
          }}
          className="cursor-pointer justify-between rounded-lg px-2.5 py-1.5 text-xs focus:bg-zinc-100"
        >
          <span className="flex items-center gap-2">
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
            <span>{t.contextMenu.openGoogleMaps}</span>
          </span>
        </DropdownMenuItem>

        <DropdownMenuSeparator className="my-1 bg-zinc-100" />

        <DropdownMenuItem
          onSelect={() => {
            onResetView();
            onClose();
          }}
          className="cursor-pointer gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-600 focus:bg-zinc-100 focus:text-zinc-900"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span>{t.contextMenu.resetView}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
