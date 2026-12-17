'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProvinceOption } from '../../types/geo';

interface ProvinceSelectorProps {
  provinces: ProvinceOption[];
  selectedProvinceCode: string;
  loadingProvince: boolean;
  onSelectProvince: (proCode: string) => void;
  onOpenMenu?: () => void;
}

export default function ProvinceSelector({
  provinces,
  selectedProvinceCode,
  loadingProvince,
  onSelectProvince,
  onOpenMenu,
}: ProvinceSelectorProps) {
  const [showProvinceMenu, setShowProvinceMenu] = useState(false);
  const [provinceActiveIndex, setProvinceActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setShowProvinceMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedProvinceLabel = useMemo(() => {
    if (selectedProvinceCode === 'ALL') return 'ทุกจังหวัด (ทั่วประเทศ)';
    return (
      provinces.find((p) => p.pro_code === selectedProvinceCode)?.pro_th ??
      'เลือกจังหวัด'
    );
  }, [provinces, selectedProvinceCode]);

  const provinceMenuOptions = useMemo(
    () => [
      ...provinces.map((p) => ({ code: p.pro_code, label: p.pro_th })),
      { code: 'ALL', label: 'ทุกจังหวัด (ทั่วประเทศ)' },
    ],
    [provinces],
  );

  useEffect(() => {
    if (
      showProvinceMenu &&
      provinceActiveIndex >= 0 &&
      optionRefs.current[provinceActiveIndex]
    ) {
      optionRefs.current[provinceActiveIndex]?.scrollIntoView({
        block: 'nearest',
      });
    }
  }, [showProvinceMenu, provinceActiveIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const count = provinceMenuOptions.length;
    if (count === 0) return;

    if (e.key === 'Escape') {
      setShowProvinceMenu(false);
      setProvinceActiveIndex(-1);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!showProvinceMenu) {
        const currentIdx = provinceMenuOptions.findIndex(
          (o) => o.code === selectedProvinceCode,
        );
        setShowProvinceMenu(true);
        onOpenMenu?.();
        setProvinceActiveIndex(currentIdx >= 0 ? currentIdx : 0);
        return;
      }
      setProvinceActiveIndex((prev) => (prev + 1) % count);
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!showProvinceMenu) {
        const currentIdx = provinceMenuOptions.findIndex(
          (o) => o.code === selectedProvinceCode,
        );
        setShowProvinceMenu(true);
        onOpenMenu?.();
        setProvinceActiveIndex(currentIdx >= 0 ? currentIdx : count - 1);
        return;
      }
      setProvinceActiveIndex((prev) => (prev <= 0 ? count - 1 : prev - 1));
      return;
    }

    if (e.key === 'Home' && showProvinceMenu) {
      e.preventDefault();
      setProvinceActiveIndex(0);
      return;
    }

    if (e.key === 'End' && showProvinceMenu) {
      e.preventDefault();
      setProvinceActiveIndex(count - 1);
      return;
    }

    if ((e.key === 'Enter' || e.key === ' ') && showProvinceMenu) {
      if (provinceActiveIndex >= 0 && provinceActiveIndex < count) {
        e.preventDefault();
        const target = provinceMenuOptions[provinceActiveIndex];
        setShowProvinceMenu(false);
        setProvinceActiveIndex(-1);
        onSelectProvince(target.code);
      }
    }
  };

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-1 text-xs font-medium text-zinc-600">
        <span>เลือกจังหวัด</span>
        <div className="flex items-center gap-1">
          {loadingProvince && (
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-blue-600">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
              โหลดข้อมูล
            </span>
          )}
          {[
            ['ALL', 'ทุกจังหวัด'],
            ['10', 'กทม.'],
            ['50', 'เชียงใหม่'],
          ].map(([code, label]) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setShowProvinceMenu(false);
                onSelectProvince(code);
              }}
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                selectedProvinceCode === code
                  ? 'bg-zinc-900 text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div ref={wrapperRef} className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={showProvinceMenu}
          aria-activedescendant={
            showProvinceMenu &&
            provinceActiveIndex >= 0 &&
            provinceMenuOptions[provinceActiveIndex]
              ? `prov-opt-${provinceMenuOptions[provinceActiveIndex].code}`
              : undefined
          }
          onClick={() => {
            setShowProvinceMenu((prev) => {
              const next = !prev;
              if (next) {
                const currentIdx = provinceMenuOptions.findIndex(
                  (o) => o.code === selectedProvinceCode,
                );
                setProvinceActiveIndex(currentIdx >= 0 ? currentIdx : 0);
                onOpenMenu?.();
              }
              return next;
            });
          }}
          onKeyDown={handleKeyDown}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-left text-sm text-zinc-900 transition-colors hover:border-zinc-400 focus:border-blue-500 focus:outline-none"
        >
          <span className="truncate">{selectedProvinceLabel}</span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${
              showProvinceMenu ? 'rotate-180' : ''
            }`}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m6 9 6 6 6-6"
            />
          </svg>
        </button>

        {showProvinceMenu && (
          <div
            role="listbox"
            className="thin-scrollbar absolute right-0 left-0 z-50 mt-1 max-h-52 overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-xl"
          >
            {provinceMenuOptions.map((opt, idx) => {
              const isSelected = opt.code === selectedProvinceCode;
              const isHighlighted = idx === provinceActiveIndex;
              return (
                <button
                  key={opt.code}
                  id={`prov-opt-${opt.code}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setProvinceActiveIndex(idx)}
                  onClick={() => {
                    setShowProvinceMenu(false);
                    setProvinceActiveIndex(-1);
                    onSelectProvince(opt.code);
                  }}
                  className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-sm transition-colors ${
                    opt.code === 'ALL' ? 'border-t border-zinc-100' : ''
                  } ${
                    isSelected
                      ? 'bg-zinc-900 font-semibold text-white'
                      : isHighlighted
                        ? 'bg-zinc-100 text-zinc-900'
                        : 'text-zinc-800 hover:bg-zinc-100'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
