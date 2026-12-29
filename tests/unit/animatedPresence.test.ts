import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeNextPresenceOnOpenChange,
  createPresenceController,
  derivePresenceSnapshot,
  resolveCollapsibleInnerOverflowClass,
  shouldStartCollapsibleAnimation,
} from '../../app/utils/animatedPresence';

describe('animatedPresence helpers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('derives snapshot flags for unmounted, open, and exiting phases', () => {
    expect(derivePresenceSnapshot('unmounted')).toEqual({
      phase: 'unmounted',
      shouldRender: false,
      dataState: 'closed',
      isExiting: false,
    });
    expect(derivePresenceSnapshot('open')).toEqual({
      phase: 'open',
      shouldRender: true,
      dataState: 'open',
      isExiting: false,
    });
    expect(derivePresenceSnapshot('exiting')).toEqual({
      phase: 'exiting',
      shouldRender: true,
      dataState: 'closed',
      isExiting: true,
    });
  });

  it('transitions open -> exiting -> unmounted after exitDurationMs in normal motion', () => {
    const events: string[] = [];
    const ctrl = createPresenceController({
      initialOpen: false,
      exitDurationMs: 160,
      getReducedMotion: () => false,
      onChange: (snap) => events.push(`${snap.phase}:${snap.dataState}`),
    });

    expect(ctrl.getSnapshot().shouldRender).toBe(false);

    const opened = ctrl.setOpen(true);
    expect(opened).toMatchObject({
      shouldRender: true,
      dataState: 'open',
      isExiting: false,
    });

    const closing = ctrl.setOpen(false);
    expect(closing).toMatchObject({
      shouldRender: true,
      dataState: 'closed',
      isExiting: true,
    });

    vi.advanceTimersByTime(159);
    expect(ctrl.getSnapshot().shouldRender).toBe(true);
    expect(ctrl.getSnapshot().isExiting).toBe(true);

    vi.advanceTimersByTime(1);
    expect(ctrl.getSnapshot()).toMatchObject({
      phase: 'unmounted',
      shouldRender: false,
      dataState: 'closed',
      isExiting: false,
    });
    expect(events).toEqual([
      'open:open',
      'exiting:closed',
      'unmounted:closed',
    ]);
  });

  it('cancels pending exit timer on rapid reopen so DOM never unmounts unexpectedly', () => {
    const ctrl = createPresenceController({
      initialOpen: true,
      exitDurationMs: 160,
      getReducedMotion: () => false,
    });

    ctrl.setOpen(false);
    expect(ctrl.getSnapshot().isExiting).toBe(true);

    vi.advanceTimersByTime(80);
    const reopened = ctrl.setOpen(true);
    expect(reopened).toMatchObject({
      phase: 'open',
      shouldRender: true,
      dataState: 'open',
      isExiting: false,
    });

    // Advancing well past original 160ms must NOT unmount the reopened surface
    vi.advanceTimersByTime(500);
    expect(ctrl.getSnapshot()).toMatchObject({
      phase: 'open',
      shouldRender: true,
      dataState: 'open',
      isExiting: false,
    });
    ctrl.dispose();
  });

  it('unmounts immediately (0ms) when prefers-reduced-motion is active', () => {
    const ctrl = createPresenceController({
      initialOpen: true,
      exitDurationMs: 160,
      getReducedMotion: () => true,
    });

    const closed = ctrl.setOpen(false);
    expect(closed).toMatchObject({
      phase: 'unmounted',
      shouldRender: false,
      dataState: 'closed',
      isExiting: false,
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears exiting state immediately on reset (e.g. province change) and cleans up on dispose', () => {
    expect(computeNextPresenceOnOpenChange('open', false, false, 0)).toBe(
      'unmounted',
    );

    const ctrl = createPresenceController({
      initialOpen: true,
      exitDurationMs: 160,
      getReducedMotion: () => false,
    });
    ctrl.setOpen(false);
    expect(ctrl.getSnapshot().isExiting).toBe(true);
    expect(vi.getTimerCount()).toBe(1);

    const resetSnap = ctrl.reset(false);
    expect(resetSnap.shouldRender).toBe(false);
    expect(vi.getTimerCount()).toBe(0);

    ctrl.setOpen(true);
    ctrl.setOpen(false);
    expect(vi.getTimerCount()).toBe(1);
    ctrl.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('resolves CollapsibleRegion animation trigger and overflow class cleanly', () => {
    expect(shouldStartCollapsibleAnimation(false, true, false)).toBe(true);
    expect(shouldStartCollapsibleAnimation(true, false, false)).toBe(true);
    expect(shouldStartCollapsibleAnimation(true, true, false)).toBe(false);
    expect(shouldStartCollapsibleAnimation(false, true, true)).toBe(false);

    expect(
      resolveCollapsibleInnerOverflowClass({
        open: false,
        isAnimating: false,
        allowOverflowWhenOpen: true,
      }),
    ).toBe('overflow-hidden');
    expect(
      resolveCollapsibleInnerOverflowClass({
        open: true,
        isAnimating: true,
        allowOverflowWhenOpen: true,
      }),
    ).toBe('overflow-hidden');
    expect(
      resolveCollapsibleInnerOverflowClass({
        open: true,
        isAnimating: false,
        allowOverflowWhenOpen: false,
      }),
    ).toBe('overflow-hidden');
    expect(
      resolveCollapsibleInnerOverflowClass({
        open: true,
        isAnimating: false,
        allowOverflowWhenOpen: true,
      }),
    ).toBe('overflow-visible');
    expect(
      resolveCollapsibleInnerOverflowClass({
        open: true,
        isAnimating: false,
        allowOverflowWhenOpen: true,
        openOverflowClassName:
          'overflow-y-auto md:overflow-visible short:overflow-y-auto',
      }),
    ).toBe('overflow-y-auto md:overflow-visible short:overflow-y-auto');
  });
});
