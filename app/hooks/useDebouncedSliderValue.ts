'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createSliderDebounceController,
  DEFAULT_SLIDER_DEBOUNCE_MS,
  type SliderDebounceController,
} from '../utils/sliderDebounce';

interface UseDebouncedSliderValueOptions {
  value: number;
  onCommit: (nextValue: number) => void;
  delayMs?: number;
}

/**
 * Keeps range-slider UI feedback (thumb + numeric label) at 60fps while
 * debouncing upstream commits during continuous pointer drag or held-key
 * stepping, and flushes immediately on pointer release, keyup, blur, or
 * window focus loss — strictly when the user has a pending draft edit.
 */
export function useDebouncedSliderValue({
  value,
  onCommit,
  delayMs = DEFAULT_SLIDER_DEBOUNCE_MS,
}: UseDebouncedSliderValueOptions) {
  const [draftValue, setDraftValue] = useState(value);
  const [prevPropValue, setPrevPropValue] = useState(value);

  if (value !== prevPropValue) {
    setPrevPropValue(value);
    setDraftValue(value);
  }

  const latestPropValueRef = useRef(value);
  const delayMsRef = useRef(delayMs);
  const onCommitRef = useRef(onCommit);
  const controllerRef = useRef<SliderDebounceController | null>(null);

  const getController = useCallback(() => {
    if (!controllerRef.current) {
      controllerRef.current = createSliderDebounceController({
        initialValue: latestPropValueRef.current,
        delayMs: delayMsRef.current,
        onCommit: (nextValue) => onCommitRef.current(nextValue),
        onDisplayChange: setDraftValue,
      });
    }
    return controllerRef.current;
  }, []);

  useEffect(() => {
    onCommitRef.current = onCommit;
  }, [onCommit]);

  useEffect(() => {
    delayMsRef.current = delayMs;
    getController().setDelayMs(delayMs);
  }, [delayMs, getController]);

  useEffect(() => {
    latestPropValueRef.current = value;
    getController().syncExternalValue(value);
  }, [value, getController]);

  const handleSliderChange = useCallback(
    (nextValue: number) => {
      getController().handleSliderChange(nextValue);
    },
    [getController],
  );

  const handlePointerDown = useCallback(() => {
    getController().handlePointerDown();
  }, [getController]);

  const handlePointerEnd = useCallback(() => {
    getController().handlePointerEnd();
  }, [getController]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      getController().handleKeyDown(e.key);
    },
    [getController],
  );

  const handleKeyUp = useCallback(
    (e: React.KeyboardEvent) => {
      getController().handleKeyUp(e.key);
    },
    [getController],
  );

  const handleBlur = useCallback(() => {
    getController().handleBlur();
  }, [getController]);

  const commitImmediateExternal = useCallback(
    (nextValue: number) => {
      getController().commitImmediateExternal(nextValue);
    },
    [getController],
  );

  useEffect(() => {
    const controller = getController();
    const onGlobalPointerEnd = () => {
      controller.handlePointerEnd();
    };
    const onWindowBlur = () => {
      controller.handleWindowBlur();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        controller.handleWindowBlur();
      }
    };
    window.addEventListener('pointerup', onGlobalPointerEnd);
    window.addEventListener('pointercancel', onGlobalPointerEnd);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pointerup', onGlobalPointerEnd);
      window.removeEventListener('pointercancel', onGlobalPointerEnd);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      controller.dispose();
    };
  }, [getController]);

  return {
    displayValue: draftValue,
    handleSliderChange,
    commitImmediateExternal,
    inputInteractionHandlers: {
      onPointerDown: handlePointerDown,
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
      onKeyDown: handleKeyDown,
      onKeyUp: handleKeyUp,
      onBlur: handleBlur,
    },
  };
}
