'use client';

/**
 * Carries the resolved locale and its single active dictionary to client components.
 *
 * `LocaleI18nProvider` (server component) chooses the per-locale client wrapper so
 * only the configured locale's dictionary lands in the page's client bundle. When
 * mounted directly without a preloaded `dictionary` prop, non-English locales are
 * loaded dynamically via `loadDictionary(locale)`.
 */

import { createContext, useContext, useEffect, useState } from 'react';
import { en } from '@/lib/i18n/locales/en';
import { DEFAULT_LOCALE, loadDictionary, type Dictionary, type Locale } from '@/lib/i18n/locales';

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);
const DictionaryContext = createContext<Dictionary>(en);

const dictionaryCache = new Map<Locale, Dictionary>([['en', en]]);

/** Load a single dictionary dynamically if it was not supplied upfront. */
export function useLoadedDictionary(locale: Locale, initialDictionary?: Dictionary): Dictionary {
  const cached = initialDictionary ?? dictionaryCache.get(locale);
  const [loaded, setLoaded] = useState<{ locale: Locale; dict: Dictionary } | null>(null);

  useEffect(() => {
    if (initialDictionary) {
      dictionaryCache.set(locale, initialDictionary);
      return;
    }
    if (dictionaryCache.has(locale)) return;
    let active = true;
    void loadDictionary(locale).then((dict) => {
      dictionaryCache.set(locale, dict);
      if (active) setLoaded({ locale, dict });
    });
    return () => {
      active = false;
    };
  }, [locale, initialDictionary]);

  if (cached) return cached;
  if (loaded && loaded.locale === locale) return loaded.dict;
  return en;
}

export function I18nProvider({
  locale,
  dictionary,
  children,
}: {
  locale: Locale;
  dictionary?: Dictionary;
  children: React.ReactNode;
}) {
  const activeDictionary = useLoadedDictionary(locale, dictionary);

  return (
    <LocaleContext.Provider value={locale}>
      <DictionaryContext.Provider value={activeDictionary}>{children}</DictionaryContext.Provider>
    </LocaleContext.Provider>
  );
}

/** Resolved locale — `DEFAULT_LOCALE` outside a provider. */
export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** Dictionary for the current locale. */
export function useDictionary(): Dictionary {
  return useContext(DictionaryContext);
}
