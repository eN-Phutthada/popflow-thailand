'use client';

import { useEffect, useRef, useState } from 'react';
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
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const left = Math.min(menu.x, Math.max(8, vw - 240));
  const top = Math.min(menu.y, Math.max(8, vh - 250));

  const coordsText = `${menu.lat.toFixed(5)}, ${menu.lng.toFixed(5)}`;

  const handleCopyCoords = async () => {
    try {
      await navigator.clipboard.writeText(coordsText);
      setCopied(true);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => onClose(), 450);
    } catch {
      onClose();
    }
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="เมนูคลิกขวาบนแผนที่"
      style={{ left, top }}
      className="fixed z-40 w-56 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 text-xs text-zinc-800 shadow-2xl"
    >
      <div className="border-b border-zinc-100 px-3 py-1.5">
        {menu.district && (
          <div className="truncate font-semibold text-zinc-900">
            ต.{menu.district.tam_th} ({menu.district.pro_th})
          </div>
        )}
        <div className="font-mono text-[10px] text-zinc-500">{coordsText}</div>
      </div>

      {menu.district &&
        menu.district.has_data &&
        (!isComparing ||
          activeCompareDistrict?.tam_code !== menu.district.tam_code) && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              if (menu.district) onCompareDistrict(menu.district);
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium text-blue-700 transition-colors hover:bg-blue-50"
          >
            <span>
              {activeCompareDistrict &&
              activeCompareDistrict.tam_code !== menu.district.tam_code
                ? `เทียบกับ ต.${activeCompareDistrict.tam_th}`
                : 'เปรียบเทียบตำบลนี้'}
            </span>
          </button>
        )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onZoomHere(menu.lng, menu.lat);
          onClose();
        }}
        className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-zinc-100"
      >
        <span>ซูมเข้าบริเวณนี้</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => void handleCopyCoords()}
        className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-zinc-100"
      >
        <span>{copied ? 'คัดลอกพิกัดแล้ว ✓' : 'คัดลอกพิกัด (Lat, Lng)'}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          window.open(
            `https://www.google.com/maps?q=${menu.lat},${menu.lng}`,
            '_blank',
            'noopener,noreferrer',
          );
          onClose();
        }}
        className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-zinc-100"
      >
        <span>เปิดใน Google Maps</span>
        <span className="text-[10px] text-zinc-600">↗</span>
      </button>

      <div className="my-1 border-t border-zinc-100" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onResetView();
          onClose();
        }}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
      >
        <span>ล้างการเลือก / รีเซ็ตมุมมอง</span>
      </button>
    </div>
  );
}
