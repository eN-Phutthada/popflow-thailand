'use client';

import { useSyncExternalStore } from 'react';
import {
  isMobileHudMode,
  MOBILE_LANDSCAPE_MEDIA_QUERY,
  MOBILE_PORTRAIT_MEDIA_QUERY,
  resolveViewportHudModeFromMatches,
  type ViewportHudMode,
} from '../utils/viewportHud';

function getServerSnapshot(): ViewportHudMode {
  return 'desktop';
}

function getClientSnapshot(): ViewportHudMode {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return 'desktop';
  }
  const narrow = window.matchMedia(MOBILE_PORTRAIT_MEDIA_QUERY).matches;
  const short = window.matchMedia(MOBILE_LANDSCAPE_MEDIA_QUERY).matches;
  return resolveViewportHudModeFromMatches(narrow, short);
}

function subscribeViewportHudMode(onStoreChange: () => void): () => void {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return () => {};
  }

  const narrowMql = window.matchMedia(MOBILE_PORTRAIT_MEDIA_QUERY);
  const shortMql = window.matchMedia(MOBILE_LANDSCAPE_MEDIA_QUERY);

  const handleChange = () => {
    onStoreChange();
  };

  if (typeof narrowMql.addEventListener === 'function') {
    narrowMql.addEventListener('change', handleChange);
    shortMql.addEventListener('change', handleChange);
    return () => {
      narrowMql.removeEventListener('change', handleChange);
      shortMql.removeEventListener('change', handleChange);
    };
  }

  narrowMql.addListener(handleChange);
  shortMql.addListener(handleChange);
  return () => {
    narrowMql.removeListener(handleChange);
    shortMql.removeListener(handleChange);
  };
}

/**
 * SSR-safe hook returning the active HUD viewport mode without remounting
 * sibling WebGL canvases or re-rendering on pixel-by-pixel resizes.
 */
export function useViewportHudMode(): ViewportHudMode {
  return useSyncExternalStore(
    subscribeViewportHudMode,
    getClientSnapshot,
    getServerSnapshot,
  );
}

export { isMobileHudMode, type ViewportHudMode };
