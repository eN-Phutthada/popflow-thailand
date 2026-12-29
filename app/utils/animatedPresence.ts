export type PresencePhase = 'unmounted' | 'open' | 'exiting';

export interface PresenceSnapshot {
  phase: PresencePhase;
  shouldRender: boolean;
  dataState: 'open' | 'closed';
  isExiting: boolean;
}

export function derivePresenceSnapshot(phase: PresencePhase): PresenceSnapshot {
  return {
    phase,
    shouldRender: phase !== 'unmounted',
    dataState: phase === 'open' ? 'open' : 'closed',
    isExiting: phase === 'exiting',
  };
}

export function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function computeNextPresenceOnOpenChange(
  currentPhase: PresencePhase,
  nextOpen: boolean,
  reducedMotion: boolean,
  exitDurationMs: number,
): PresencePhase {
  if (nextOpen) {
    return 'open';
  }
  if (currentPhase === 'unmounted') {
    return 'unmounted';
  }
  if (reducedMotion || exitDurationMs <= 0) {
    return 'unmounted';
  }
  return 'exiting';
}

export interface PresenceControllerOptions {
  initialOpen: boolean;
  exitDurationMs?: number;
  getReducedMotion?: () => boolean;
  onChange?: (snapshot: PresenceSnapshot) => void;
}

export interface PresenceController {
  getSnapshot: () => PresenceSnapshot;
  setOpen: (nextOpen: boolean) => PresenceSnapshot;
  reset: (nextOpen: boolean) => PresenceSnapshot;
  dispose: () => void;
}

/**
 * Pure presence-transition controller used by unit tests and imperative flows.
 * Handles exit delay, rapid toggling cancellation, reduced-motion immediate unmount,
 * and context resets without leaking timers.
 */
export function createPresenceController({
  initialOpen,
  exitDurationMs = 160,
  getReducedMotion = isReducedMotionPreferred,
  onChange,
}: PresenceControllerOptions): PresenceController {
  let phase: PresencePhase = initialOpen ? 'open' : 'unmounted';
  let exitTimer: ReturnType<typeof setTimeout> | null = null;

  const clearExitTimer = () => {
    if (exitTimer !== null) {
      clearTimeout(exitTimer);
      exitTimer = null;
    }
  };

  const emit = () => {
    const snap = derivePresenceSnapshot(phase);
    onChange?.(snap);
    return snap;
  };

  const setOpen = (nextOpen: boolean): PresenceSnapshot => {
    const nextPhase = computeNextPresenceOnOpenChange(
      phase,
      nextOpen,
      getReducedMotion(),
      exitDurationMs,
    );
    if (nextPhase === phase) {
      return derivePresenceSnapshot(phase);
    }
    clearExitTimer();
    phase = nextPhase;
    if (phase === 'exiting') {
      exitTimer = setTimeout(() => {
        exitTimer = null;
        phase = 'unmounted';
        emit();
      }, exitDurationMs);
    }
    return emit();
  };

  const reset = (nextOpen: boolean): PresenceSnapshot => {
    clearExitTimer();
    const nextPhase: PresencePhase = nextOpen ? 'open' : 'unmounted';
    if (nextPhase === phase) {
      return derivePresenceSnapshot(phase);
    }
    phase = nextPhase;
    return emit();
  };

  const dispose = () => {
    clearExitTimer();
  };

  return {
    getSnapshot: () => derivePresenceSnapshot(phase),
    setOpen,
    reset,
    dispose,
  };
}

export interface CollapsibleOverflowOptions {
  open: boolean;
  isAnimating: boolean;
  allowOverflowWhenOpen: boolean;
  openOverflowClassName?: string;
}

export function shouldStartCollapsibleAnimation(
  prevOpen: boolean,
  nextOpen: boolean,
  reducedMotion: boolean,
): boolean {
  return prevOpen !== nextOpen && !reducedMotion;
}

export function resolveCollapsibleInnerOverflowClass({
  open,
  isAnimating,
  allowOverflowWhenOpen,
  openOverflowClassName = 'overflow-visible',
}: CollapsibleOverflowOptions): string {
  if (!open || isAnimating || !allowOverflowWhenOpen) {
    return 'overflow-hidden';
  }
  return openOverflowClassName;
}
