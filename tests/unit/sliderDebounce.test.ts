import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSliderDebounceController,
  DEFAULT_SLIDER_DEBOUNCE_MS,
  HOTSPOT_LOADING_WATCHDOG_MS,
  resolveTimelapseFrameWaitCapMs,
  resolveWmsSyncSchedule,
  shouldFlushSliderValue,
  SLIDER_STEP_KEYS,
  TIMELAPSE_SYNC_BADGE_DELAY_MS,
} from '../../app/utils/sliderDebounce';

afterEach(() => {
  vi.useRealTimers();
});

describe('sliderDebounce helpers', () => {
  it('uses a default debounce window within 150-200ms and recognizes standard range step keys', () => {
    expect(DEFAULT_SLIDER_DEBOUNCE_MS).toBeGreaterThanOrEqual(150);
    expect(DEFAULT_SLIDER_DEBOUNCE_MS).toBeLessThanOrEqual(200);
    expect(SLIDER_STEP_KEYS.has('ArrowLeft')).toBe(true);
    expect(SLIDER_STEP_KEYS.has('ArrowRight')).toBe(true);
    expect(SLIDER_STEP_KEYS.has('Home')).toBe(true);
    expect(SLIDER_STEP_KEYS.has('End')).toBe(true);
    expect(SLIDER_STEP_KEYS.has('Enter')).toBe(false);
  });

  it('flushes only when draft value is finite and differs from committed value', () => {
    expect(shouldFlushSliderValue(500, 0)).toBe(true);
    expect(shouldFlushSliderValue(0, 500)).toBe(true);
    expect(shouldFlushSliderValue(500, 500)).toBe(false);
    expect(shouldFlushSliderValue(Number.NaN, 0)).toBe(false);
  });

  it('schedules context switches on raf even when timelapse is playing', () => {
    expect(
      resolveWmsSyncSchedule({
        isContextSwitch: true,
        isTimelapsePlaying: true,
        isImmediateCommit: true,
      }),
    ).toBe('raf');
  });

  it('schedules immediate WMS sync during Time-Lapse playback or explicit slider/tick commits', () => {
    expect(
      resolveWmsSyncSchedule({
        isContextSwitch: false,
        isTimelapsePlaying: true,
        isImmediateCommit: false,
      }),
    ).toBe('immediate');

    expect(
      resolveWmsSyncSchedule({
        isContextSwitch: false,
        isTimelapsePlaying: false,
        isImmediateCommit: true,
      }),
    ).toBe('immediate');
  });

  it('debounces rapid demographic or zoom-threshold updates using defaultDebounceMs', () => {
    expect(
      resolveWmsSyncSchedule({
        isContextSwitch: false,
        isTimelapsePlaying: false,
        isImmediateCommit: false,
        defaultDebounceMs: 250,
      }),
    ).toBe(250);
  });

  it('debounces zoom-threshold crossings even during Time-Lapse playback unless an hour tick commits, and bounds the hotspot watchdog', () => {
    expect(
      resolveWmsSyncSchedule({
        isContextSwitch: false,
        isTimelapsePlaying: true,
        isImmediateCommit: false,
        isZoomThresholdChange: true,
        defaultDebounceMs: 250,
      }),
    ).toBe(250);

    expect(
      resolveWmsSyncSchedule({
        isContextSwitch: false,
        isTimelapsePlaying: true,
        isImmediateCommit: true,
        isZoomThresholdChange: true,
        defaultDebounceMs: 250,
      }),
    ).toBe('immediate');

    expect(HOTSPOT_LOADING_WATCHDOG_MS).toBeGreaterThanOrEqual(3000);
    expect(HOTSPOT_LOADING_WATCHDOG_MS).toBeLessThanOrEqual(4000);
  });

  it('resolves camera-aware Time-Lapse frame wait caps (moving vs stationary, 1x vs 2x) and sync badge anti-flicker delay', () => {
    expect(resolveTimelapseFrameWaitCapMs(1, true)).toBe(1000);
    expect(resolveTimelapseFrameWaitCapMs(2, true)).toBe(600);
    expect(resolveTimelapseFrameWaitCapMs(1, false)).toBe(2400);
    expect(resolveTimelapseFrameWaitCapMs(2, false)).toBe(1500);
    expect(resolveTimelapseFrameWaitCapMs(1)).toBe(2400);
    expect(resolveTimelapseFrameWaitCapMs(2)).toBe(1500);

    expect(TIMELAPSE_SYNC_BADGE_DELAY_MS).toBe(250);
    expect(TIMELAPSE_SYNC_BADGE_DELAY_MS).toBeGreaterThanOrEqual(200);
    expect(TIMELAPSE_SYNC_BADGE_DELAY_MS).toBeLessThanOrEqual(400);
  });
});

describe('createSliderDebounceController focus, blur, and timelapse edge cases', () => {
  it('(A & B) never calls onCommit and keeps displayValue synced across rapid focus/blur/pointerdown-up during external timelapse ticks', () => {
    vi.useFakeTimers();
    const onCommit = vi.fn();
    const observedDisplays: number[] = [];
    const controller = createSliderDebounceController({
      initialValue: 8,
      delayMs: 180,
      onCommit,
      onDisplayChange: (next) => observedDisplays.push(next),
    });

    // Simulate rapid focus/blur & pointerdown/pointerup without changing slider while hour ticks 8 -> 13
    for (let nextHour = 9; nextHour <= 13; nextHour += 1) {
      controller.handlePointerDown();
      controller.handlePointerEnd();
      controller.handleBlur();

      // Also simulate holding pointer down across an external timelapse tick, then releasing/blurring
      controller.handlePointerDown();
      controller.syncExternalValue(nextHour);
      expect(controller.getDisplayValue()).toBe(nextHour);
      controller.handlePointerEnd();
      controller.handleBlur();
      controller.handleWindowBlur();

      vi.advanceTimersByTime(250);
      expect(controller.getDisplayValue()).toBe(nextHour);
    }

    expect(onCommit).not.toHaveBeenCalled();
    expect(observedDisplays).toEqual([9, 10, 11, 12, 13]);
    expect(controller.isInteracting()).toBe(false);
    controller.dispose();
  });

  it('(C) clears pointer and key flags on window blur so subsequent edits are never stuck in debounced mode', () => {
    vi.useFakeTimers();
    const onCommit = vi.fn();
    const controller = createSliderDebounceController({
      initialValue: 10,
      delayMs: 180,
      onCommit,
    });

    // Pointer down followed by window blur (no pointerup)
    controller.handlePointerDown();
    expect(controller.isInteracting()).toBe(true);
    controller.handleWindowBlur();
    expect(controller.isInteracting()).toBe(false);
    expect(onCommit).not.toHaveBeenCalled();

    // Held ArrowRight followed by window blur (no keyup)
    controller.handleKeyDown('ArrowRight');
    expect(controller.isInteracting()).toBe(true);
    controller.handleWindowBlur();
    expect(controller.isInteracting()).toBe(false);
    expect(onCommit).not.toHaveBeenCalled();

    // Direct non-dragging change commits immediately without waiting for debounce
    controller.handleSliderChange(14);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(14);
    controller.dispose();
  });

  it('debounces continuous drag updates, flushes immediately on release, and avoids double-committing', () => {
    vi.useFakeTimers();
    const onCommit = vi.fn();
    const controller = createSliderDebounceController({
      initialValue: 0,
      delayMs: 180,
      onCommit,
    });

    controller.handlePointerDown();
    controller.handleSliderChange(100);
    controller.handleSliderChange(250);
    controller.handleSliderChange(400);
    expect(controller.getDisplayValue()).toBe(400);
    expect(onCommit).not.toHaveBeenCalled();

    // Release early -> flush immediately
    vi.advanceTimersByTime(60);
    controller.handlePointerEnd();
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(400);

    // Advancing past debounce window or blurring afterward does not re-commit
    vi.advanceTimersByTime(300);
    controller.handleBlur();
    expect(onCommit).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('cancels pending drag timer when external value changes (e.g. Reset or external tick)', () => {
    vi.useFakeTimers();
    const onCommit = vi.fn();
    const controller = createSliderDebounceController({
      initialValue: 5,
      delayMs: 180,
      onCommit,
    });

    controller.handlePointerDown();
    controller.handleSliderChange(15);
    expect(controller.getDisplayValue()).toBe(15);
    expect(onCommit).not.toHaveBeenCalled();

    // External value arrives before 180ms timer fires
    vi.advanceTimersByTime(90);
    controller.syncExternalValue(6);
    expect(controller.getDisplayValue()).toBe(6);

    vi.advanceTimersByTime(300);
    controller.handlePointerEnd();
    expect(onCommit).not.toHaveBeenCalled();
    expect(controller.getDisplayValue()).toBe(6);
    controller.dispose();
  });

  it('preserves active drag draft when parent echoes back an earlier debounced commit', () => {
    vi.useFakeTimers();
    const onCommit = vi.fn();
    const controller = createSliderDebounceController({
      initialValue: 10,
      delayMs: 180,
      onCommit,
    });

    controller.handlePointerDown();
    controller.handleSliderChange(12);
    vi.advanceTimersByTime(180);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(12);

    // User keeps dragging to 14 before parent finishes echoing 12 back down
    controller.handleSliderChange(14);
    controller.syncExternalValue(12);
    expect(controller.getDisplayValue()).toBe(14);

    controller.handlePointerEnd();
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCommit).toHaveBeenLastCalledWith(14);
    controller.dispose();
  });
});
