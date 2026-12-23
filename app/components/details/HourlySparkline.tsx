'use client';

import { memo, useState } from 'react';
import type { HourlyTrendBar } from '../../hooks/useHourlyTrend';

interface HourlySparklineProps {
  bars: HourlyTrendBar[];
  currentHour: number;
  peakHour: number;
  peakValue: number;
  maxValue: number;
  unit: string;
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
  loading = false,
  onSelectHour,
}: HourlySparklineProps) {
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const inspectedBar =
    hoveredHour !== null
      ? bars.find((b) => b.hour === hoveredHour) ?? null
      : null;

  const formatBarValue = (bar: HourlyTrendBar) =>
    bar.suppressed
      ? `< 30 ${unit}`
      : `${bar.count.toLocaleString()} ${unit}`;

  return (
    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5">
      <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
        <span className="font-semibold text-zinc-700">
          แนวโน้ม 24 ชม. (คลิกสลับเวลา)
        </span>
        {loading ? (
          <span className="text-zinc-400">กำลังโหลด...</span>
        ) : inspectedBar ? (
          <span className="font-semibold text-zinc-900 tabular-nums">
            {String(inspectedBar.hour).padStart(2, '0')}:00 น. •{' '}
            {formatBarValue(inspectedBar)}
          </span>
        ) : peakValue > 0 ? (
          <span className="font-medium text-violet-700 tabular-nums">
            พีค {String(peakHour).padStart(2, '0')}:00 น. (
            {peakValue.toLocaleString()})
          </span>
        ) : (
          <span className="text-zinc-400">ไม่มีข้อมูลรายชั่วโมง</span>
        )}
      </div>

      {loading ? (
        <div className="flex h-8 items-end gap-[2px]">
          {Array.from({ length: 24 }, (_, h) => (
            <div
              key={h}
              className="flex-1 animate-pulse rounded-t bg-zinc-200"
              style={{ height: `${25 + ((h * 17) % 65)}%` }}
            />
          ))}
        </div>
      ) : (
        <div
          className="flex h-8 items-end gap-[2px]"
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
              ? 'bg-zinc-900'
              : isPeak
                ? 'bg-violet-600'
                : bar.count > 0
                  ? 'bg-violet-300/90 hover:bg-violet-500'
                  : bar.suppressed
                    ? 'bg-sky-200/90 hover:bg-sky-400'
                    : 'bg-zinc-200/80';

            const labelVal = formatBarValue(bar);
            return (
              <button
                key={bar.hour}
                type="button"
                onClick={() => onSelectHour?.(bar.hour)}
                onMouseEnter={() => setHoveredHour(bar.hour)}
                onFocus={() => setHoveredHour(bar.hour)}
                aria-label={`${String(bar.hour).padStart(2, '0')}:00 น. ${labelVal}`}
                title={`${String(bar.hour).padStart(2, '0')}:00 น. : ${labelVal}`}
                className="group flex h-full flex-1 cursor-pointer items-end focus:outline-none"
              >
                <span
                  className={`w-full rounded-t-[2px] transition-all duration-150 ${barClass}`}
                  style={{ height: `${pct}%` }}
                />
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-0.5 flex justify-between text-[9px] font-medium text-zinc-400 tabular-nums">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23 น.</span>
      </div>
    </div>
  );
});

export default HourlySparkline;
