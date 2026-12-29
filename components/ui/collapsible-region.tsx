'use client';

import { type ReactNode, useEffect, useState } from 'react';
import {
  isReducedMotionPreferred,
  resolveCollapsibleInnerOverflowClass,
  shouldStartCollapsibleAnimation,
} from '@/app/utils/animatedPresence';

interface CollapsibleRegionProps {
  open: boolean;
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  dataSlot?: string;
  /**
   * When true (default), switches inner wrapper to `openOverflowClassName` once
   * expanded and settled so focus rings, tooltips, and dropdowns are never clipped.
   */
  allowOverflowWhenOpen?: boolean;
  openOverflowClassName?: string;
  /**
   * When true (default), applies a subtle `-translate-y-1` offset while collapsed.
   * Set to false for card body / legend regions flush against headers or borders.
   */
  slideOffset?: boolean;
}

export function CollapsibleRegion({
  open,
  children,
  className = '',
  innerClassName = '',
  dataSlot,
  allowOverflowWhenOpen = true,
  openOverflowClassName = 'overflow-visible',
  slideOffset = true,
}: CollapsibleRegionProps) {
  const [prevOpen, setPrevOpen] = useState(open);
  const [isAnimating, setIsAnimating] = useState(false);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (
      shouldStartCollapsibleAnimation(
        prevOpen,
        open,
        isReducedMotionPreferred(),
      )
    ) {
      setIsAnimating(true);
    }
  }

  useEffect(() => {
    if (!isAnimating) return;
    const fallback = setTimeout(() => setIsAnimating(false), 240);
    return () => clearTimeout(fallback);
  }, [isAnimating, open]);

  const innerOverflowClass = resolveCollapsibleInnerOverflowClass({
    open,
    isAnimating,
    allowOverflowWhenOpen,
    openOverflowClassName,
  });

  const transitionClass = slideOffset
    ? 'transition-[grid-template-rows,opacity,visibility,transform]'
    : 'transition-[grid-template-rows,opacity,visibility]';

  const stateClass = open
    ? slideOffset
      ? 'visible translate-y-0 grid-rows-[1fr] opacity-100'
      : 'visible grid-rows-[1fr] opacity-100'
    : slideOffset
      ? 'invisible pointer-events-none -translate-y-1 grid-rows-[0fr] opacity-0 [contain:layout_paint]'
      : 'invisible pointer-events-none grid-rows-[0fr] opacity-0 [contain:layout_paint]';

  return (
    <div
      data-slot={dataSlot}
      data-collapsible-state={open ? 'open' : 'closed'}
      data-collapsible-animating={isAnimating ? '' : undefined}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
      onTransitionEnd={(e) => {
        if (
          e.target === e.currentTarget &&
          e.propertyName === 'grid-template-rows'
        ) {
          setIsAnimating(false);
        }
      }}
      className={`grid ${transitionClass} duration-[var(--duration-ui-slide)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${stateClass} ${className}`}
    >
      <div className={`min-h-0 ${innerOverflowClass} ${innerClassName}`}>
        {children}
      </div>
    </div>
  );
}
