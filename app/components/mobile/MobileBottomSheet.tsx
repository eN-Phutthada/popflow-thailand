'use client';

import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import {
  type SheetSnap,
  useBottomSheetDrag,
} from '../../hooks/useBottomSheetDrag';
import { useLocale } from '../../i18n';
import type { MobileSheetKind, ViewportHudMode } from '../../utils/viewportHud';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface MobileBottomSheetProps {
  hudMode: Extract<ViewportHudMode, 'mobile-portrait' | 'mobile-landscape'>;
  sheetKind: MobileSheetKind;
  contentKey?: string;
  resetKey: string;
  collapseToPeekToken?: number;
  onClose: () => void;
  onSnapChange?: (snap: SheetSnap) => void;
  children: ReactNode;
}

export default function MobileBottomSheet({
  hudMode,
  sheetKind,
  contentKey,
  resetKey,
  collapseToPeekToken = 0,
  onClose,
  onSnapChange,
  children,
}: MobileBottomSheetProps) {
  const { t } = useLocale();
  const isLandscape = hudMode === 'mobile-landscape';
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const [showBottomFade, setShowBottomFade] = useState(false);

  const presence = useAnimatedPresence(sheetKind !== null, 160, {
    resetKey,
    value: sheetKind ?? undefined,
  });

  const activeKind = presence.displayValue ?? null;
  const resolvedContentKey = contentKey ?? activeKind ?? 'none';

  const {
    sheetRef,
    snap,
    setSnap,
    snapHeightClass,
    cycleSnap,
    sheetTouchHandlers,
    handlePointerHandlers,
  } = useBottomSheetDrag({
    onClose,
    initialSnap: 'half',
    enabled: !isLandscape && sheetKind !== null,
    resetKey: sheetKind ? resolvedContentKey : null,
  });

  const [prevPeekToken, setPrevPeekToken] = useState(collapseToPeekToken);
  if (collapseToPeekToken !== prevPeekToken) {
    setPrevPeekToken(collapseToPeekToken);
    if (!isLandscape && sheetKind !== null && snap !== 'peek') {
      setSnap('peek');
    }
  }

  useEffect(() => {
    onSnapChange?.(snap);
  }, [snap, onSnapChange]);

  const [prevKind, setPrevKind] = useState<MobileSheetKind>(sheetKind);
  const [didSwapKind, setDidSwapKind] = useState(false);
  if (sheetKind !== prevKind) {
    setDidSwapKind(prevKind !== null && sheetKind !== null);
    setPrevKind(sheetKind);
  }

  const updateScrollFade = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setShowBottomFade(false);
      return;
    }
    const next = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setShowBottomFade((prev) => (prev === next ? prev : next));
  }, []);

  const scheduleScrollFadeUpdate = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      updateScrollFade();
    });
  }, [updateScrollFade]);

  useIsomorphicLayoutEffect(() => {
    if (!presence.shouldRender) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = 0;
    }
    updateScrollFade();
  }, [
    presence.shouldRender,
    hudMode,
    activeKind,
    resolvedContentKey,
    updateScrollFade,
  ]);

  useEffect(() => {
    if (!presence.shouldRender) return;
    const el = scrollRef.current;
    const contentEl = contentRef.current;
    scheduleScrollFadeUpdate();
    window.addEventListener('resize', scheduleScrollFadeUpdate);
    const observer =
      el && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(scheduleScrollFadeUpdate)
        : null;
    if (observer && el) {
      observer.observe(el);
      if (contentEl) {
        observer.observe(contentEl);
      } else if (el.firstElementChild) {
        observer.observe(el.firstElementChild);
      }
    }
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      window.removeEventListener('resize', scheduleScrollFadeUpdate);
      observer?.disconnect();
    };
  }, [
    presence.shouldRender,
    hudMode,
    activeKind,
    resolvedContentKey,
    snap,
    scheduleScrollFadeUpdate,
  ]);

  if (!presence.shouldRender || !activeKind) {
    return null;
  }

  if (isLandscape) {
    return (
      <div
        data-slot="mobile-bottom-sheet"
        data-sheet-kind={activeKind}
        data-state={presence.dataState}
        aria-hidden={presence.isExiting || undefined}
        inert={presence.isExiting || undefined}
        className={`ui-presence-panel fixed top-[3.125rem] left-2 z-30 flex max-h-[calc(100dvh-3.625rem)] w-72 max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-2xl border border-zinc-200/85 bg-white shadow-[0_8px_28px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.03] ${
          presence.isExiting
            ? 'pointer-events-none [&_*]:pointer-events-none'
            : 'pointer-events-auto'
        }`}
      >
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={scrollRef}
            data-slot="secondary-scroll-container"
            onScroll={scheduleScrollFadeUpdate}
            className="ui-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain p-2.5"
          >
            <div
              ref={contentRef}
              key={resolvedContentKey}
              className={
                didSwapKind && !presence.isExiting ? 'animate-swap-in' : ''
              }
            >
              {children}
            </div>
          </div>
          <div
            aria-hidden="true"
            data-slot="secondary-scroll-fade"
            data-visible={showBottomFade ? 'true' : 'false'}
            className={`pointer-events-none absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-white/95 via-white/55 to-transparent transition-opacity duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${
              showBottomFade ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      data-slot="mobile-bottom-sheet"
      data-sheet-kind={activeKind}
      data-snap={snap}
      data-state={presence.dataState}
      aria-hidden={presence.isExiting || undefined}
      inert={presence.isExiting || undefined}
      className={`ui-presence-sheet pointer-events-none fixed inset-x-0 bottom-[calc(3.625rem+env(safe-area-inset-bottom))] z-30 flex flex-col ${
        presence.isExiting ? '[&_*]:pointer-events-none' : ''
      }`}
    >
      <div
        ref={sheetRef}
        {...sheetTouchHandlers}
        className={`pointer-events-auto flex w-full flex-col overflow-hidden rounded-t-2xl border-x border-t border-zinc-200/85 bg-white shadow-[0_-8px_28px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.03] transition-[max-height] duration-200 ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${snapHeightClass}`}
      >
        <div
          className="shrink-0 cursor-grab touch-none pt-2.5 pb-1.5 active:cursor-grabbing"
          {...handlePointerHandlers}
        >
          <button
            type="button"
            onClick={cycleSnap}
            aria-label={
              snap === 'expanded'
                ? t.sheet.collapse
                : snap === 'peek'
                  ? t.sheet.medium
                  : t.sheet.expand
            }
            className="mx-auto block h-1.5 w-11 rounded-full bg-zinc-300 transition-colors hover:bg-zinc-400"
          />
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={scrollRef}
            data-slot="secondary-scroll-container"
            onScroll={scheduleScrollFadeUpdate}
            className="ui-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3.5 pb-3.5"
          >
            <div
              ref={contentRef}
              key={resolvedContentKey}
              className={
                didSwapKind && !presence.isExiting ? 'animate-swap-in' : ''
              }
            >
              {children}
            </div>
          </div>
          <div
            aria-hidden="true"
            data-slot="secondary-scroll-fade"
            data-visible={showBottomFade ? 'true' : 'false'}
            className={`pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-white via-white/80 to-transparent transition-opacity duration-[var(--duration-ui-micro)] ease-[var(--ease-ui-smooth)] motion-reduce:transition-none ${
              showBottomFade ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>
      </div>
    </div>
  );
}
