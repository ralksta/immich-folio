/**
 * Visitor-facing internationalisation.
 *
 * Deliberately not a framework: `settings.yaml: lang` picks one of the
 * dictionaries in `lib/i18n/locales/`, and every visitor-facing string is read
 * off that object. Server components read the language from the config via
 * `lib/i18n/server.ts`; client components receive only the active locale's
 * dictionary via `components/i18n/LocaleI18nProvider.tsx`.
 */

import { en } from './locales/en';
import { de } from './locales/de';
import { fr } from './locales/fr';
import { es } from './locales/es';
import { it } from './locales/it';
import { nl } from './locales/nl';
import {
  DEFAULT_LOCALE,
  resolveLocale,
  type Dictionary,
  type Locale,
} from './locales';

export {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  GALLERY_FALLBACK_TITLES,
  resolveLocale,
  loadDictionary,
  type Locale,
  type Dictionary,
} from './locales';

const DICTIONARIES: Record<Locale, Dictionary> = { en, de, fr, es, it, nl };

/** Dictionary for a locale (already resolved). */
export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale] ?? DICTIONARIES[DEFAULT_LOCALE];
}

/** Convenience: resolve a raw `lang` string and return its dictionary. */
export function dictionaryFor(lang?: string | null): Dictionary {
  return getDictionary(resolveLocale(lang));
}
