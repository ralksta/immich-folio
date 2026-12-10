/**
 * Client-safe locale metadata and dynamic dictionary loader.
 *
 * Keeping this module free of static locale imports prevents client components
 * that only need `Locale`, `resolveLocale`, or `loadDictionary()` from pulling
 * all six visitor dictionaries into the root client bundle.
 */

import type { en } from './locales/en';

/** Locales with a dictionary. Anything else falls back to English. */
export const SUPPORTED_LOCALES = ['en', 'de', 'fr', 'es', 'it', 'nl'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** The shape every dictionary must implement — English is the reference. */
export type Dictionary = typeof en;

/** Localized fallback word for "Gallery" (`common.gallery`), without importing full dictionaries. */
export const GALLERY_FALLBACK_TITLES: Record<Locale, string> = {
  en: 'Gallery',
  de: 'Galerie',
  fr: 'Galerie',
  es: 'Galería',
  it: 'Galleria',
  nl: 'Galerie',
};

/**
 * Map a `settings.yaml: lang` value onto a locale we have strings for.
 *
 * Region subtags are accepted (`de-AT` → `de`), unknown languages fall back to
 * English. The raw value still reaches `<html lang>` — a Japanese deployment gets
 * `lang="ja"` for screen readers and an English UI, which beats claiming to be
 * English.
 */
export function resolveLocale(lang?: string | null): Locale {
  if (!lang) return DEFAULT_LOCALE;
  const base = lang.trim().toLowerCase().split(/[-_]/)[0];
  return (SUPPORTED_LOCALES as readonly string[]).includes(base)
    ? (base as Locale)
    : DEFAULT_LOCALE;
}

/** Dynamically load a single locale dictionary on demand. */
export async function loadDictionary(locale: Locale): Promise<Dictionary> {
  switch (locale) {
    case 'de':
      return (await import('./locales/de')).de;
    case 'fr':
      return (await import('./locales/fr')).fr;
    case 'es':
      return (await import('./locales/es')).es;
    case 'it':
      return (await import('./locales/it')).it;
    case 'nl':
      return (await import('./locales/nl')).nl;
    default:
      return (await import('./locales/en')).en;
  }
}
