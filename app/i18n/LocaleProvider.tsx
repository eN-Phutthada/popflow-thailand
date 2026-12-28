'use client';

import {
  createContext,
  type MutableRefObject,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { en } from './dictionaries/en';
import { th } from './dictionaries/th';
import {
  DEFAULT_LOCALE,
  type Dictionary,
  type Locale,
  LOCALE_STORAGE_KEY,
} from './types';

export const DICTIONARIES: Record<Locale, Dictionary> = {
  th,
  en,
};

interface LocaleContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: Dictionary;
  localeRef: MutableRefObject<Locale>;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function isSupportedLocale(value: string | null | undefined): value is Locale {
  return value === 'th' || value === 'en';
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  // Always start with DEFAULT_LOCALE ('th') so SSR and initial hydration match 100%.
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  const localeRef = useRef<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    let initial: Locale | null = null;
    try {
      const urlParam = new URLSearchParams(window.location.search).get('lang');
      if (isSupportedLocale(urlParam)) {
        initial = urlParam;
      } else {
        const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
        if (isSupportedLocale(stored)) {
          initial = stored;
        }
      }
    } catch {
      // Ignore storage / URL read failures in restricted environments
    }

    if (initial && initial !== DEFAULT_LOCALE) {
      localeRef.current = initial;
      const frame = requestAnimationFrame(() => setLocaleState(initial));
      return () => cancelAnimationFrame(frame);
    }
  }, []);

  useEffect(() => {
    localeRef.current = locale;
    document.documentElement.lang = locale;
    document.title = DICTIONARIES[locale].meta.title;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage write failures (e.g. private browsing quota)
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    localeRef.current = next;
    setLocaleState(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === 'th' ? 'en' : 'th';
      localeRef.current = next;
      return next;
    });
  }, []);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      t: DICTIONARIES[locale],
      localeRef,
    }),
    [locale, setLocale, toggleLocale],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error('useLocale must be used within a LocaleProvider');
  }
  return ctx;
}
