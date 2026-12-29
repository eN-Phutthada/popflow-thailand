import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type SheetSnap = 'peek' | 'half' | 'expanded';

interface UseBottomSheetDragOptions {
  onClose: () => void;
  initialSnap?: SheetSnap;
  enabled?: boolean;
  resetKey?: string | null;
}

const SNAP_HEIGHT_CLASS: Record<SheetSnap, string> = {
  peek: 'max-h-[30dvh]',
  half: 'max-h-[50dvh]',
  expanded: 'max-h-[76dvh]',
};

export function useBottomSheetDrag({
  onClose,
  initialSnap = 'half',
  enabled = true,
  resetKey,
}: UseBottomSheetDragOptions) {
  const [snap, setSnap] = useState<SheetSnap>(initialSnap);
  const [prevResetKey, setPrevResetKey] = useState<string | null | undefined>(
    resetKey,
  );
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    if (snap !== initialSnap) {
      setSnap(initialSnap);
    }
  }
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const currentDeltaRef = useRef(0);
  const startTimeRef = useRef(0);
  const draggingFromTopRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useIsomorphicLayoutEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    startYRef.current = null;
    currentDeltaRef.current = 0;
    draggingFromTopRef.current = false;
    const el = sheetRef.current;
    if (el) {
      el.style.transform = '';
      el.style.transition = '';
      el.style.opacity = '';
      el.style.animation = '';
      el.style.height = '';
      el.style.maxHeight = '';
    }
  }, [resetKey, enabled]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const applyTransform = (y: number, animate: boolean) => {
    const el = sheetRef.current;
    if (!el) return;
    el.style.animation = 'none';
    el.style.transition =
      animate && !prefersReducedMotion()
        ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
        : 'none';
    el.style.transform = y === 0 ? '' : `translate3d(0, ${y}px, 0)`;
  };

  const beginDrag = (clientY: number, fromHandle: boolean) => {
    if (!enabled) return;
    if (
      typeof window !== 'undefined' &&
      (window.innerWidth >= 768 || window.innerHeight <= 520)
    ) {
      return;
    }
    const el = sheetRef.current;
    if (!el) return;
    if (!fromHandle && el.scrollTop > 2) return;
    startYRef.current = clientY;
    currentDeltaRef.current = 0;
    startTimeRef.current = Date.now();
    draggingFromTopRef.current = fromHandle;
  };

  const moveDrag = (
    clientY: number,
    e?: { cancelable?: boolean; preventDefault?: () => void },
  ) => {
    if (startYRef.current === null) return;
    const el = sheetRef.current;
    const deltaY = clientY - startYRef.current;

    if (!draggingFromTopRef.current && el && el.scrollTop > 2) {
      startYRef.current = null;
      applyTransform(0, true);
      return;
    }

    if (deltaY > 0) {
      if (e?.cancelable) e.preventDefault?.();
      currentDeltaRef.current = deltaY;
      applyTransform(deltaY, false);
    } else if (deltaY < 0) {
      currentDeltaRef.current = deltaY;
      if (draggingFromTopRef.current) {
        if (e?.cancelable) e.preventDefault?.();
        applyTransform(Math.max(-36, deltaY * 0.35), false);
      }
    } else {
      currentDeltaRef.current = 0;
      applyTransform(0, false);
    }
  };

  const endDrag = () => {
    if (startYRef.current === null) return;
    const deltaY = currentDeltaRef.current;
    const elapsed = Math.max(1, Date.now() - startTimeRef.current);
    const velocity = deltaY / elapsed;

    startYRef.current = null;
    currentDeltaRef.current = 0;
    const wasFromHandle = draggingFromTopRef.current;
    draggingFromTopRef.current = false;

    // Swiping UP -> step up snap point
    if (deltaY < -35 && (wasFromHandle || snap === 'peek')) {
      setSnap((prev) => (prev === 'peek' ? 'half' : 'expanded'));
      applyTransform(0, true);
      return;
    }

    // Swiping DOWN -> step down snap point or close
    const isFastFlick = deltaY > 30 && velocity > 0.55;
    if (snap === 'expanded') {
      if (deltaY > 140 || isFastFlick) {
        setSnap('peek');
      } else if (deltaY > 45) {
        setSnap('half');
      }
      applyTransform(0, true);
      return;
    }

    if (snap === 'half') {
      if (deltaY > 140 || (deltaY > 50 && velocity > 0.85)) {
        if (prefersReducedMotion()) {
          onClose();
          return;
        }
        const el = sheetRef.current;
        if (el) {
          el.style.transition =
            'transform 160ms ease-in, opacity 160ms ease-in';
          el.style.transform = 'translate3d(0, 100%, 0)';
          el.style.opacity = '0';
        }
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(onClose, 140);
        return;
      }
      if (deltaY > 40) {
        setSnap('peek');
      }
      applyTransform(0, true);
      return;
    }

    // snap === 'peek'
    if (deltaY > 55 || isFastFlick) {
      if (prefersReducedMotion()) {
        onClose();
        return;
      }
      const el = sheetRef.current;
      if (el) {
        el.style.transition = 'transform 160ms ease-in, opacity 160ms ease-in';
        el.style.transform = 'translate3d(0, 100%, 0)';
        el.style.opacity = '0';
      }
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(onClose, 140);
      return;
    }

    applyTransform(0, true);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    beginDrag(e.clientY, true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    moveDrag(e.clientY, e);
  };

  const handlePointerUp = () => {
    endDrag();
  };

  const cycleSnap = () => {
    setSnap((prev) =>
      prev === 'half' ? 'expanded' : prev === 'expanded' ? 'peek' : 'half',
    );
  };

  return {
    snap,
    setSnap,
    snapHeightClass: SNAP_HEIGHT_CLASS[snap],
    cycleSnap,
    sheetRef,
    sheetTouchHandlers: enabled
      ? {
          onTouchStart: (e: React.TouchEvent) => {
            const touch = e.touches[0];
            if (touch) beginDrag(touch.clientY, false);
          },
          onTouchMove: (e: React.TouchEvent) => {
            const touch = e.touches[0];
            if (touch) moveDrag(touch.clientY, e);
          },
          onTouchEnd: endDrag,
          onTouchCancel: endDrag,
        }
      : {},
    handlePointerHandlers: enabled
      ? {
          onPointerDown: handlePointerDown,
          onPointerMove: handlePointerMove,
          onPointerUp: handlePointerUp,
          onPointerCancel: handlePointerUp,
        }
      : {},
  };
}
