'use client';

import { memo, type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useDebouncedSliderValue } from '../../hooks/useDebouncedSliderValue';
import { formatHourLabel, useLocale } from '../../i18n';
import { TIMELAPSE_SYNC_BADGE_DELAY_MS } from '../../utils/sliderDebounce';

const SLIDER_THUMB_PX = 16;

const HOUR_TICK_MARKS = [
  { hour: 0, label: '00', align: 'left' },
  { hour: 6, label: '06', align: 'center' },
  { hour: 12, label: '12', align: 'center' },
  { hour: 18, label: '18', align: 'center' },
  { hour: 23, label: '23', align: 'right' },
] as const;

export interface TimeLapseControlsProps {
  hour: number;
  isTimelapsePlaying?: boolean;
  timelapseSpeed?: 1 | 2;
  isSyncingFrame?: boolean;
  onHourChange: (hour: number) => void;
  onToggleTimelapse?: () => void;
  onTimelapseSpeedChange?: (speed: 1 | 2) => void;
  onStopTimelapse?: () => void;
  footerSlot?: ReactNode;
}

const TimeLapseControls = memo(function TimeLapseControls({
  hour,
  isTimelapsePlaying = false,
  timelapseSpeed = 1,
  isSyncingFrame = false,
  onHourChange,
  onToggleTimelapse,
  onTimelapseSpeedChange,
  onStopTimelapse,
  footerSlot,
}: TimeLapseControlsProps) {
  const { locale, t } = useLocale();
  const [delayElapsed, setDelayElapsed] = useState(false);

  useEffect(() => {
    if (!isSyncingFrame || !isTimelapsePlaying) {
      const frame = requestAnimationFrame(() => setDelayElapsed(false));
      return () => cancelAnimationFrame(frame);
    }
    const timer = setTimeout(() => {
      setDelayElapsed(true);
    }, TIMELAPSE_SYNC_BADGE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isSyncingFrame, isTimelapsePlaying]);

  const showSyncBadge = delayElapsed && isSyncingFrame && isTimelapsePlaying;
  const {
    displayValue: displayHour,
    handleSliderChange,
    commitImmediateExternal,
    inputInteractionHandlers,
  } = useDebouncedSliderValue({
    value: hour,
    onCommit: onHourChange,
  });
  const hourOptions = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => ({
        value: String(idx),
        label: formatHourLabel(idx, locale),
      })),
    [locale],
  );

  return (
    <>
      <div className="mb-1.5 border-b border-zinc-200/80 pb-1.5 short:mb-1 short:pb-1">
        <div className="flex items-start gap-1.5 short:gap-1">
          {(onToggleTimelapse || onTimelapseSpeedChange) && (
            <div className="flex min-w-[5.75rem] shrink-0 flex-col gap-0.5">
              <div className="flex items-center gap-1.5 short:gap-1">
                {onToggleTimelapse && (
                  <button
                    type="button"
                    onClick={onToggleTimelapse}
                    aria-label={
                      isTimelapsePlaying
                        ? t.legend.pauseTimelapseAriaLabel
                        : t.legend.playTimelapseAriaLabel
                    }
                    className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                      isTimelapsePlaying
                        ? 'bg-zinc-900 text-white hover:bg-zinc-700'
                        : 'bg-zinc-100 text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-200'
                    }`}
                  >
                    <span>
                      {isTimelapsePlaying
                        ? t.legend.pauseTimelapse
                        : t.legend.playTimelapse}
                    </span>
                  </button>
                )}
                {onTimelapseSpeedChange && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() =>
                          onTimelapseSpeedChange(timelapseSpeed === 1 ? 2 : 1)
                        }
                        aria-label={t.legend.toggleSpeedAriaLabel}
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                          isTimelapsePlaying
                            ? 'bg-violet-100 text-violet-800 ring-1 ring-violet-200 hover:bg-violet-200'
                            : 'bg-zinc-100 text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-200'
                        }`}
                      >
                        {timelapseSpeed}x
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6}>
                      {t.legend.toggleSpeedTooltip}
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
              <div
                role="status"
                aria-live="polite"
                data-slot="timelapse-sync-badge"
                data-visible={showSyncBadge ? 'true' : 'false'}
                className={`flex h-4 items-center gap-1 text-[10px] leading-none font-medium whitespace-nowrap text-zinc-600 transition-opacity duration-150 motion-reduce:transition-none ${
                  showSyncBadge ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              >
                {showSyncBadge && (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-600 motion-safe:animate-pulse motion-reduce:animate-none"
                    />
                    <span>{t.legend.syncingFrame}</span>
                  </>
                )}
              </div>
            </div>
          )}
          <div className="min-w-0 flex-1 pt-0.5">
            <input
              id="legend-hour-slider"
              name="legendHour"
              type="range"
              min={0}
              max={23}
              step={1}
              value={displayHour}
              aria-label={t.legend.hourSliderAriaLabel}
              onChange={(e) => {
                onStopTimelapse?.();
                handleSliderChange(Number(e.target.value));
              }}
              {...inputInteractionHandlers}
              className="modern-range block w-full cursor-pointer"
            />
            <div className="relative mt-0.5 h-5 pt-1 text-[10px] leading-none font-medium text-zinc-600 tabular-nums">
              {HOUR_TICK_MARKS.map((tick) => {
                const isActive = displayHour === tick.hour;
                const fullLabel = formatHourLabel(tick.hour, locale);
                const ratio = tick.hour / 23;
                const positionStyle =
                  tick.align === 'left'
                    ? { left: '0px' }
                    : tick.align === 'right'
                      ? { right: '0px' }
                      : {
                          left: `calc(${ratio * 100}% + ${(0.5 - ratio) * SLIDER_THUMB_PX}px)`,
                        };
                return (
                  <button
                    key={tick.label}
                    type="button"
                    onClick={() => {
                      onStopTimelapse?.();
                      commitImmediateExternal(tick.hour);
                    }}
                    title={fullLabel}
                    aria-label={t.legend.jumpToHourAriaLabel(fullLabel)}
                    aria-pressed={isActive}
                    style={positionStyle}
                    className={`absolute top-0.5 -my-1 cursor-pointer border-0 bg-transparent py-1 whitespace-nowrap transition-colors hover:text-zinc-900 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 ${
                      tick.align === 'center'
                        ? '-translate-x-1/2 px-1'
                        : tick.align === 'left'
                          ? 'pr-1.5 pl-0'
                          : 'pr-0 pl-1.5'
                    } ${isActive ? 'font-bold text-zinc-900' : 'text-zinc-600'}`}
                  >
                    {tick.label}
                    <span className="hidden md:inline short:hidden">:00</span>
                  </button>
                );
              })}
            </div>
          </div>
          <Select
            value={String(displayHour)}
            onValueChange={(val) => {
              const parsed = Number(val);
              if (!Number.isInteger(parsed) || parsed < 0 || parsed > 23) {
                return;
              }
              onStopTimelapse?.();
              commitImmediateExternal(parsed);
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label={t.legend.selectHourAriaLabel}
              className="h-6 shrink-0 gap-0.5 rounded-md border-zinc-200 bg-zinc-50 px-1.5 py-0 font-mono text-[11px] font-bold text-zinc-900 tabular-nums shadow-none hover:bg-zinc-100 data-[size=sm]:h-6 [&_svg]:size-3 [&_svg]:text-zinc-600"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              position="popper"
              side="top"
              align="end"
              sideOffset={6}
              className="z-50 max-h-56 min-w-[6.5rem] bg-white short:max-h-44"
            >
              {hourOptions.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                  className="font-mono text-xs tabular-nums"
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {footerSlot}
    </>
  );
});

export default TimeLapseControls;
