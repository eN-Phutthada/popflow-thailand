'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { isReducedMotionPreferred } from '../../utils/animatedPresence';

interface CollapsibleRegionProps {
  open: boolean;
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  /**
   * When true (default), switches inner wrapper to `overflow-visible` once expanded
   * and settled so focus rings, tooltips, and dropdowns are never clipped.
   */
  allowOverflowWhenOpen?: boolean;
}

export function CollapsibleRegion({
  open,
  children,
  className = '',
  innerClassName = '',
  allowOverflowWhenOpen = true,
}: CollapsibleRegionProps) {
  const [prevOpen, setPrevOpen] = useState(open);
  const [isAnimating, setIsAnimating] = useState(false);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!isReducedMotionPreferred()) {
      setIsAnimating(true);
    }
  }

  useEffect(() => {
    if (!isAnimating) return;
    const fallback = setTimeout(() => setIsAnimating(false), 240);
    return () => clearTimeout(fallback);
  }, [isAnimating]);

  const shouldClip = !open || isAnimating || !allowOverflowWhenOpen;

  return (
    <div
      data-collapsible-state={open ? 'open' : 'closed'}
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
      className={`grid transition-[grid-template-rows,opacity,transform] duration-[var(--duration-ui-slide)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${
        open
          ? 'translate-y-0 grid-rows-[1fr] opacity-100'
          : 'pointer-events-none -translate-y-1 grid-rows-[0fr] opacity-0'
      } ${className}`}
    >
      <div
        className={`min-h-0 ${shouldClip ? 'overflow-hidden' : 'overflow-visible'} ${innerClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
