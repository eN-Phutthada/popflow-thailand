export const DEFAULT_SLIDER_DEBOUNCE_MS = 180;
export const HOTSPOT_LOADING_WATCHDOG_MS = 3500;
export const TIMELAPSE_FRAME_WAIT_CAP_MOVING_1X_MS = 1000;
export const TIMELAPSE_FRAME_WAIT_CAP_MOVING_2X_MS = 600;
export const TIMELAPSE_FRAME_WAIT_CAP_STATIONARY_1X_MS = 2400;
export const TIMELAPSE_FRAME_WAIT_CAP_STATIONARY_2X_MS = 1500;
export const TIMELAPSE_SYNC_BADGE_DELAY_MS = 250;

/**
 * Maximum time Time-Lapse waits for an hour-change WMS tile batch before
 * releasing the frame gate:
 * - Camera moving (`isCameraMoving === true`): short cap (1000ms at 1x, 600ms at 2x)
 *   so rapid Focus / pan / zoom never freezes playback.
 * - Camera stationary (`isCameraMoving === false`): wider bounded cap
 *   (2400ms at 1x, 1500ms at 2x) so cold GeoServer MISS frames finish before advancing.
 */
export function resolveTimelapseFrameWaitCapMs(
  speed: 1 | 2,
  isCameraMoving = false,
): number {
  if (isCameraMoving) {
    return speed === 2
      ? TIMELAPSE_FRAME_WAIT_CAP_MOVING_2X_MS
      : TIMELAPSE_FRAME_WAIT_CAP_MOVING_1X_MS;
  }
  return speed === 2
    ? TIMELAPSE_FRAME_WAIT_CAP_STATIONARY_2X_MS
    : TIMELAPSE_FRAME_WAIT_CAP_STATIONARY_1X_MS;
}

export const SLIDER_STEP_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
]);

/**
 * Returns true when a pending draft slider value differs from the last committed
 * value and should be flushed to parent state / map queries.
 */
export function shouldFlushSliderValue(
  draftValue: number,
  committedValue: number,
): boolean {
  return Number.isFinite(draftValue) && draftValue !== committedValue;
}

export interface SliderDebounceControllerOptions {
  initialValue: number;
  delayMs?: number;
  onCommit: (nextValue: number) => void;
  onDisplayChange?: (nextValue: number) => void;
}

export interface SliderDebounceController {
  getDisplayValue: () => number;
  isInteracting: () => boolean;
  setDelayMs: (nextDelayMs: number) => void;
  syncExternalValue: (nextValue: number) => void;
  handleSliderChange: (nextValue: number) => void;
  handlePointerDown: () => void;
  handlePointerEnd: () => void;
  handleKeyDown: (key: string) => void;
  handleKeyUp: (key: string) => void;
  handleBlur: () => void;
  handleWindowBlur: () => void;
  commitImmediateExternal: (nextValue: number) => void;
  dispose: () => void;
}

/**
 * Pure stateful controller for range sliders that keeps UI display at 60fps,
 * debounces continuous pointer-drag / held-key stepping, flushes only when the
 * user actually changed the slider value (`hasPendingDraft`), and safely resets
 * pointer/key flags on blur, pointercancel, or window/tab focus loss.
 */
export function createSliderDebounceController({
  initialValue,
  delayMs: initialDelayMs = DEFAULT_SLIDER_DEBOUNCE_MS,
  onCommit,
  onDisplayChange,
}: SliderDebounceControllerOptions): SliderDebounceController {
  let delayMs = initialDelayMs;
  let displayValue = initialValue;
  let committedValue = initialValue;
  let latestDraft = initialValue;
  let hasPendingDraft = false;
  let isPointerDragging = false;
  let isKeyStepping = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const setDisplay = (nextValue: number) => {
    if (displayValue === nextValue) return;
    displayValue = nextValue;
    onDisplayChange?.(nextValue);
  };

  const commitNow = (nextValue: number) => {
    clearTimer();
    latestDraft = nextValue;
    hasPendingDraft = false;
    if (!shouldFlushSliderValue(nextValue, committedValue)) {
      return;
    }
    committedValue = nextValue;
    onCommit(nextValue);
  };

  const flush = () => {
    if (!hasPendingDraft) {
      clearTimer();
      return;
    }
    commitNow(latestDraft);
  };

  const resetInteractionAndFlush = () => {
    isPointerDragging = false;
    isKeyStepping = false;
    flush();
  };

  return {
    getDisplayValue: () => displayValue,
    isInteracting: () => isPointerDragging || isKeyStepping,
    setDelayMs: (nextDelayMs: number) => {
      delayMs = nextDelayMs;
    },
    syncExternalValue: (nextValue: number) => {
      // Ignore parent echo of our own previous commit if the user is still
      // actively dragging/stepping ahead with a newer pending draft.
      if (
        nextValue === committedValue &&
        hasPendingDraft &&
        (isPointerDragging || isKeyStepping)
      ) {
        onDisplayChange?.(latestDraft);
        return;
      }
      clearTimer();
      hasPendingDraft = false;
      committedValue = nextValue;
      latestDraft = nextValue;
      setDisplay(nextValue);
    },
    handleSliderChange: (nextValue: number) => {
      setDisplay(nextValue);
      latestDraft = nextValue;

      if (!shouldFlushSliderValue(nextValue, committedValue)) {
        clearTimer();
        hasPendingDraft = false;
        return;
      }

      hasPendingDraft = true;

      if ((!isPointerDragging && !isKeyStepping) || delayMs <= 0) {
        commitNow(nextValue);
        return;
      }

      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        if (!hasPendingDraft) return;
        commitNow(latestDraft);
      }, delayMs);
    },
    handlePointerDown: () => {
      isPointerDragging = true;
    },
    handlePointerEnd: () => {
      if (!isPointerDragging) return;
      isPointerDragging = false;
      flush();
    },
    handleKeyDown: (key: string) => {
      if (SLIDER_STEP_KEYS.has(key)) {
        isKeyStepping = true;
      }
    },
    handleKeyUp: (key: string) => {
      if (!isKeyStepping) return;
      if (SLIDER_STEP_KEYS.has(key)) {
        isKeyStepping = false;
        flush();
      }
    },
    handleBlur: resetInteractionAndFlush,
    handleWindowBlur: resetInteractionAndFlush,
    commitImmediateExternal: (nextValue: number) => {
      isPointerDragging = false;
      isKeyStepping = false;
      setDisplay(nextValue);
      commitNow(nextValue);
    },
    dispose: () => {
      clearTimer();
      isPointerDragging = false;
      isKeyStepping = false;
      hasPendingDraft = false;
    },
  };
}

export interface WmsSyncDelayInput {
  isContextSwitch: boolean;
  isTimelapsePlaying: boolean;
  isImmediateCommit: boolean;
  isZoomThresholdChange?: boolean;
  defaultDebounceMs?: number;
}

export type WmsSyncSchedule = 'raf' | 'immediate' | number;

/**
 * Determines how a WMS `setTiles` update should be scheduled:
 * - `'raf'`: 1 animation frame deferral on province/tab/mode context switch (keeps UI tab slide smooth)
 * - `'immediate'`: 0ms for Play Time-Lapse hour ticks and already-debounced/flushed slider commits
 * - number (ms): debounce window for rapid demographic checkbox toggles or zoom-threshold crossings
 */
export function resolveWmsSyncSchedule({
  isContextSwitch,
  isTimelapsePlaying,
  isImmediateCommit,
  isZoomThresholdChange = false,
  defaultDebounceMs = 250,
}: WmsSyncDelayInput): WmsSyncSchedule {
  if (isContextSwitch) return 'raf';
  if (isImmediateCommit) return 'immediate';
  if (isTimelapsePlaying && !isZoomThresholdChange) return 'immediate';
  return Math.max(0, defaultDebounceMs);
}
