'use client';

import { useEffect, useState } from 'react';
import {
  computeNextPresenceOnOpenChange,
  derivePresenceSnapshot,
  isReducedMotionPreferred,
  type PresencePhase,
  type PresenceSnapshot,
} from '../utils/animatedPresence';

export interface UseAnimatedPresenceOptions<T = undefined> {
  resetKey?: string | number;
  value?: T;
}

export interface AnimatedPresenceResult<T = undefined>
  extends PresenceSnapshot {
  displayValue: T | undefined;
}

/**
 * Keeps a closing UI surface mounted long enough for its CSS exit transition
 * while returning `dataState: 'closed'` and `isExiting: true` immediately so callers
 * can apply `pointer-events-none`, `aria-hidden`, and `inert`.
 *
 * - Respects `prefers-reduced-motion: reduce` (unmounts in 0ms with no timer).
 * - Preserves an optional snapshot `value` during exit and clears it immediately
 *   when `resetKey` changes (e.g., switching provinces).
 */
export function useAnimatedPresence<T = undefined>(
  open: boolean,
  exitDurationMs = 160,
  options?: UseAnimatedPresenceOptions<T>,
): AnimatedPresenceResult<T> {
  const resetKey = options?.resetKey;
  const value = options?.value;

  const [phase, setPhase] = useState<PresencePhase>(
    open ? 'open' : 'unmounted',
  );
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  const [cachedValue, setCachedValue] = useState<T | undefined>(
    open ? value : undefined,
  );

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setPrevOpen(open);
    const nextPhase: PresencePhase = open ? 'open' : 'unmounted';
    if (phase !== nextPhase) {
      setPhase(nextPhase);
    }
    setCachedValue(open ? value : undefined);
  } else if (open !== prevOpen) {
    setPrevOpen(open);
    const nextPhase = computeNextPresenceOnOpenChange(
      phase,
      open,
      isReducedMotionPreferred(),
      exitDurationMs,
    );
    if (nextPhase !== phase) {
      setPhase(nextPhase);
    }
    if (open) {
      setCachedValue(value);
    } else if (nextPhase === 'unmounted') {
      setCachedValue(undefined);
    }
  } else if (open && value !== undefined && !Object.is(cachedValue, value)) {
    setCachedValue(value);
  }

  useEffect(() => {
    if (phase !== 'exiting') return;
    const timer = setTimeout(() => {
      setPhase('unmounted');
      setCachedValue(undefined);
    }, exitDurationMs);
    return () => clearTimeout(timer);
  }, [phase, exitDurationMs]);

  const snapshot = derivePresenceSnapshot(phase);
  return {
    ...snapshot,
    displayValue: open ? value : cachedValue,
  };
}
