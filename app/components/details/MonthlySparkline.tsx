'use client';

import { memo, useId, useMemo, useState } from 'react';
import type { MonthlyTrendBar } from '../../hooks/useMonthlyTrend';
import {
  formatMobilityMonth,
  formatMobilityMonthCompact,
  useLocale,
} from '../../i18n';

interface MonthlySparklineProps {
  bars: MonthlyTrendBar[];
  currentMonth: string;
  peakMonth: string;
  peakValue: number;
  maxValue: number;
  loading?: boolean;
  onSelectMonth?: (month: string) => void;
}

const MonthlySparkline = memo(function MonthlySparkline({
  bars,
  currentMonth,
  peakMonth,
  peakValue,
  maxValue,
  loading = false,
  onSelectMonth,
}: MonthlySparklineProps) {
  const { locale, t } = useLocale();
  const gradId = useId();
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const inspected =
    hoveredMonth !== null
      ? bars.find((b) => b.month === hoveredMonth) ?? null
      : null;

  const W = 240;
  const H = 36;
  const PAD_X = 6;
  const PAD_Y = 5;

  const { points, linePath, areaPath } = useMemo(() => {
    let minPositive = Infinity;
    for (const b of bars) {
      if (b.count > 0 && b.count < minPositive) {
        minPositive = b.count;
      }
    }
    const min = minPositive === Infinity ? 0 : minPositive;
    const max = Math.max(maxValue, min);
    const span = Math.max(1, max - min);

    const plotW = W - PAD_X * 2;
    const plotH = H - PAD_Y * 2;

    const pts = bars.map((bar, idx) => {
      const x =
        bars.length > 1
          ? PAD_X + (idx / (bars.length - 1)) * plotW
          : PAD_X + plotW / 2;
      const norm =
        bar.count <= 0 ? 0 : max === min ? 0.65 : (bar.count - min) / span;
      const y = PAD_Y + (1 - norm) * plotH;
      return { ...bar, x, y };
    });

    const line = pts
      .map(
        (p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`,
      )
      .join(' ');
    const area =
      pts.length > 1
        ? `${line} L${pts[pts.length - 1].x.toFixed(1)},${H} L${pts[0].x.toFixed(1)},${H} Z`
        : '';

    return { points: pts, linePath: line, areaPath: area };
  }, [bars, maxValue]);

  return (
    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5">
      <div className="mb-1 flex items-center justify-between gap-2 text-[10px] leading-tight">
        <span
          title={t.details.monthlyTrendTooltip}
          className="truncate font-semibold text-zinc-700"
        >
          {t.details.monthlyTrendTitle}
        </span>
        {loading ? (
          <span className="shrink-0 whitespace-nowrap text-zinc-600">
            {t.details.hourlyLoading}
          </span>
        ) : inspected ? (
          <span className="shrink-0 whitespace-nowrap font-semibold text-zinc-900 tabular-nums">
            {formatMobilityMonthCompact(inspected.month, locale)} ·{' '}
            {inspected.count.toLocaleString()} {t.common.peopleUnit}
          </span>
        ) : peakValue > 0 ? (
          <span className="shrink-0 whitespace-nowrap font-medium text-violet-700 tabular-nums">
            {t.details.monthlyPeakLabel(
              formatMobilityMonthCompact(peakMonth, locale),
              peakValue.toLocaleString(),
            )}
          </span>
        ) : (
          <span className="shrink-0 whitespace-nowrap text-zinc-600">
            {t.details.monthlyNoData}
          </span>
        )}
      </div>

      {loading ? (
        <div className="h-9 w-full motion-safe:animate-pulse rounded bg-zinc-200/80" />
      ) : (
        <div
          className="relative h-9 w-full cursor-pointer"
          onMouseLeave={() => setHoveredMonth(null)}
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#7c3aed"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </svg>

          <div className="absolute inset-0">
            {points.map((pt) => {
              const isCurrent = pt.month === currentMonth;
              const isPeak = pt.month === peakMonth && peakValue > 0;
              const isHovered = pt.month === hoveredMonth;
              const leftPct = (pt.x / W) * 100;
              const topPct = (pt.y / H) * 100;

              const monthLabel = formatMobilityMonth(pt.month, locale);
              return (
                <button
                  key={pt.month}
                  type="button"
                  onClick={() => onSelectMonth?.(pt.month)}
                  onMouseEnter={() => setHoveredMonth(pt.month)}
                  onFocus={() => setHoveredMonth(pt.month)}
                  aria-label={`${monthLabel} ${pt.count.toLocaleString()} ${t.common.peopleUnit}`}
                  title={`${monthLabel} : ${pt.count.toLocaleString()} ${t.common.peopleUnit}`}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full p-1.5 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-zinc-900"
                >
                  <span
                    className={`block rounded-full transition-[transform,background-color,opacity] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${
                      isCurrent
                        ? 'h-2.5 w-2.5 bg-zinc-900 ring-2 ring-violet-500/45 ring-offset-1 ring-offset-white'
                        : isPeak
                          ? 'h-2 w-2 bg-violet-600 ring-1 ring-white'
                          : 'h-1.5 w-1.5 bg-violet-400'
                    } ${isHovered ? 'scale-125' : ''}`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-0.5 flex justify-between text-[9px] font-medium text-zinc-600 tabular-nums">
        <span>{formatMobilityMonthCompact('Nov-24', locale)}</span>
        <span>{formatMobilityMonthCompact('Mar-25', locale)}</span>
        <span>{formatMobilityMonthCompact('Jul-25', locale)}</span>
        <span>{formatMobilityMonthCompact('Oct-25', locale)}</span>
      </div>
    </div>
  );
});

export default MonthlySparkline;
