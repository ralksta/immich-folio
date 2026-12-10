'use client';

import { it } from '@/lib/i18n/locales/it';
import { I18nProvider } from '@/components/I18nProvider';

export function ItI18nProvider({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider locale="it" dictionary={it}>
      {children}
    </I18nProvider>
  );
}
