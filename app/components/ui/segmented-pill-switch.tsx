'use client';

import { type ReactNode, useEffect, useState } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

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
  const hasSelection = activeIndex >= 0;
  const safeIndex = hasSelection ? activeIndex : 0;
  const palette = TONE_CLASSES[tone];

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
            width: `${100 / count}%`,
            transform: `translateX(${safeIndex * 100}%)`,
          }}
          className={cn(
            'pointer-events-none absolute inset-y-0 left-0 rounded-full',
            palette.thumb,
            hasSelection ? 'opacity-100' : 'opacity-0',
            count > 1 && animateReady
              ? 'transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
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
                'relative z-10 inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-full text-center font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50',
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
