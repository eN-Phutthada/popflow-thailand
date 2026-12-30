'use client';

import { memo, useState } from 'react';
import type { HourlyTrendBar } from '../../hooks/useHourlyTrend';
import { formatHourLabel, useLocale } from '../../i18n';
import {
  formatSuppressedCount,
  PRIVACY_SUPPRESSED_LABEL,
} from '../../utils/privacy';

interface HourlySparklineProps {
  bars: HourlyTrendBar[];
  currentHour: number;
  peakHour: number;
  peakValue: number;
  maxValue: number;
  unit: string;
  subtitle?: string;
  loading?: boolean;
  onSelectHour?: (hour: number) => void;
}

const HourlySparkline = memo(function HourlySparkline({
  bars,
  currentHour,
  peakHour,
  peakValue,
  maxValue,
  unit,
  subtitle,
  loading = false,
  onSelectHour,
}: HourlySparklineProps) {
  const { locale, t } = useLocale();
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const inspectedBar =
    hoveredHour !== null
      ? bars.find((b) => b.hour === hoveredHour) ?? null
      : null;

  const formatBarValue = (bar: HourlyTrendBar) =>
    bar.suppressed
      ? `${PRIVACY_SUPPRESSED_LABEL} ${unit}`
      : `${formatSuppressedCount(bar.count, locale)} ${unit}`;

  return (
    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1">
      <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
        <span
          title={t.details.hourlyTrendTooltip}
          className="truncate font-semibold text-zinc-700"
        >
          {t.details.hourlyTrendTitle}
        </span>
        {loading ? (
          <span className="shrink-0 whitespace-nowrap text-zinc-600">
            {t.details.hourlyLoading}
          </span>
        ) : inspectedBar ? (
          <span className="shrink-0 whitespace-nowrap font-semibold text-zinc-900 tabular-nums">
            {formatHourLabel(inspectedBar.hour, locale)} ·{' '}
            {formatBarValue(inspectedBar)}
          </span>
        ) : peakValue > 0 ? (
          <span className="shrink-0 whitespace-nowrap font-semibold text-violet-700 tabular-nums">
            {t.details.hourlyPeakLabel(
              formatHourLabel(peakHour, locale),
              peakValue.toLocaleString(),
            )}
          </span>
        ) : (
          <span className="shrink-0 whitespace-nowrap text-zinc-600">
            {t.details.hourlyNoData}
          </span>
        )}
      </div>
      {subtitle && (
        <p className="mb-1 text-[10px] font-medium text-zinc-600">
          {subtitle}
        </p>
      )}

      {loading ? (
        <div className="flex h-9 items-end gap-[2px]">
          {Array.from({ length: 24 }, (_, h) => (
            <div
              key={h}
              className="flex-1 motion-safe:animate-pulse rounded-t bg-zinc-200"
              style={{ height: `${25 + ((h * 17) % 65)}%` }}
            />
          ))}
        </div>
      ) : (
        <div
          className="flex h-9 cursor-pointer items-end gap-[2px]"
          onMouseLeave={() => setHoveredHour(null)}
        >
          {bars.map((bar) => {
            const pct =
              bar.count > 0
                ? Math.max(8, (bar.count / maxValue) * 100)
                : bar.suppressed
                  ? 10
                  : 4;
            const isCurrent = bar.hour === currentHour;
            const isPeak = bar.hour === peakHour && peakValue > 0;
            const barClass = isCurrent
              ? 'bg-zinc-900 ring-1 ring-violet-500/50 ring-offset-1 ring-offset-zinc-50'
              : isPeak
                ? 'bg-violet-600'
                : bar.count > 0
                  ? 'bg-violet-300/90 hover:bg-violet-500'
                  : bar.suppressed
                    ? 'bg-sky-200/90 hover:bg-sky-400'
                    : 'bg-zinc-200/80';

            const labelVal = formatBarValue(bar);
            const hourText = formatHourLabel(bar.hour, locale);
            return (
              <button
                key={bar.hour}
                type="button"
                onClick={() => onSelectHour?.(bar.hour)}
                onMouseEnter={() => setHoveredHour(bar.hour)}
                onFocus={() => setHoveredHour(bar.hour)}
                aria-label={`${hourText} ${labelVal}`}
                title={`${hourText} : ${labelVal}`}
                className="group flex h-full flex-1 cursor-pointer items-end focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-zinc-900"
              >
                <span
                  className={`w-full rounded-t-[2px] transition-[height,background-color,opacity] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${barClass}`}
                  style={{ height: `${pct}%` }}
                />
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-1 flex gap-[2px] text-[9px] font-medium text-zinc-600 tabular-nums">
        {Array.from({ length: 24 }, (_, h) => {
          const label =
            h === 0
              ? '00'
              : h === 6
                ? '06'
                : h === 12
                  ? '12'
                  : h === 18
                    ? '18'
                    : h === 23
                      ? '23'
                      : '';
          return (
            <span
              key={h}
              className="flex-1 text-center whitespace-nowrap"
            >
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
});

export default HourlySparkline;
