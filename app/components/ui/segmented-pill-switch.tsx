'use client';

import { type ReactNode, useEffect, useState } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { getSegmentedThumbMetrics } from '../../utils/segmentedPill';

export interface SegmentedPillSwitchOption<T extends string | number> {
  value: T;
  label: string;
  leading?: ReactNode;
  tooltip?: ReactNode;
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export interface SegmentedPillSwitchProps<T extends string | number> {
  options: ReadonlyArray<SegmentedPillSwitchOption<T>>;
  value: T;
  onChange: (next: T) => void;
  size?: 'xs' | 'sm';
  tone?: 'neutral' | 'amber';
  ariaLabel?: string;
  className?: string;
  itemClassName?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm', string> = {
  xs: 'px-2 py-0.5 text-[10px]',
  sm: 'px-2.5 py-1 text-[11px]',
};

const TONE_CLASSES: Record<
  'neutral' | 'amber',
  {
    track: string;
    thumb: string;
    activeText: string;
    inactiveText: string;
  }
> = {
  neutral: {
    track: 'bg-zinc-100 ring-1 ring-zinc-200/90',
    thumb: 'bg-white shadow-xs ring-1 ring-zinc-200',
    activeText: 'text-zinc-900',
    inactiveText: 'text-zinc-600 hover:text-zinc-900',
  },
  amber: {
    track: 'bg-amber-100/90 ring-1 ring-amber-200/80',
    thumb: 'bg-amber-800 shadow-xs',
    activeText: 'text-white',
    inactiveText: 'text-amber-950 hover:text-amber-950',
  },
};

export function SegmentedPillSwitch<T extends string | number>({
  options,
  value,
  onChange,
  size = 'sm',
  tone = 'neutral',
  ariaLabel,
  className,
  itemClassName,
}: SegmentedPillSwitchProps<T>) {
  // Enable slide transition only after initial mount settles (avoids flash-slide on /?lang=en hydration)
  const [animateReady, setAnimateReady] = useState(false);

  useEffect(() => {
    let innerFrame = 0;
    const outerFrame = requestAnimationFrame(() => {
      innerFrame = requestAnimationFrame(() => {
        setAnimateReady(true);
      });
    });
    return () => {
      cancelAnimationFrame(outerFrame);
      if (innerFrame) cancelAnimationFrame(innerFrame);
    };
  }, []);

  const count = options.length;
  if (count === 0) return null;

  const activeIndex = options.findIndex((opt) => opt.value === value);
  const metrics = getSegmentedThumbMetrics(count, activeIndex);
  const palette = TONE_CLASSES[tone];

  // Single-option edge case: render calm static pill without an empty sliding track
  if (metrics.isStatic) {
    const single = options[0];
    const isActive = single.value === value;
    const singleBtn = (
      <button
        type="button"
        disabled={single.disabled}
        aria-pressed={isActive}
        aria-label={single.ariaLabel}
        onClick={() => {
          if (!single.disabled) onChange(single.value);
        }}
        className={cn(
          'inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-full text-center font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50',
          !single.disabled && 'cursor-pointer',
          SIZE_CLASSES[size],
          palette.thumb,
          palette.activeText,
          itemClassName,
          single.className,
        )}
      >
        {single.leading}
        <span className="truncate">{single.label}</span>
      </button>
    );

    return (
      <div
        role="group"
        aria-label={ariaLabel}
        className={cn('inline-flex items-center', className)}
      >
        {single.tooltip ? (
          <Tooltip>
            <TooltipTrigger asChild>{singleBtn}</TooltipTrigger>
            <TooltipContent side={single.tooltipSide ?? 'top'} sideOffset={6}>
              {single.tooltip}
            </TooltipContent>
          </Tooltip>
        ) : (
          singleBtn
        )}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('rounded-full p-0.5', palette.track, className)}
    >
      <div
        className="relative grid items-center"
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      >
        <span
          aria-hidden="true"
          style={{
            width: `${metrics.widthPercent}%`,
            transform: `translateX(${metrics.translatePercent}%)`,
          }}
          className={cn(
            'pointer-events-none absolute inset-y-0 left-0 rounded-full',
            palette.thumb,
            metrics.hasSelection ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
            animateReady
              ? 'transition-[transform,opacity] duration-[var(--duration-ui-slide)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none'
              : 'transition-none',
          )}
        />
        {options.map((opt) => {
          const isActive = opt.value === value;
          const btn = (
            <button
              key={String(opt.value)}
              type="button"
              disabled={opt.disabled}
              aria-pressed={isActive}
              aria-label={opt.ariaLabel}
              onClick={() => {
                if (!opt.disabled) onChange(opt.value);
              }}
              className={cn(
                'relative z-10 inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-full text-center font-semibold transition-colors duration-[var(--duration-ui-slide)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50',
                !opt.disabled && 'cursor-pointer',
                SIZE_CLASSES[size],
                isActive ? palette.activeText : palette.inactiveText,
                itemClassName,
                opt.className,
              )}
            >
              {opt.leading}
              <span className="truncate">{opt.label}</span>
            </button>
          );

          if (!opt.tooltip) return btn;

          return (
            <Tooltip key={String(opt.value)}>
              <TooltipTrigger asChild>{btn}</TooltipTrigger>
              <TooltipContent side={opt.tooltipSide ?? 'top'} sideOffset={6}>
                {opt.tooltip}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
}
