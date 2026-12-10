'use client';

import { fr } from '@/lib/i18n/locales/fr';
import { I18nProvider } from '@/components/I18nProvider';

export function FrI18nProvider({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider locale="fr" dictionary={fr}>
      {children}
    </I18nProvider>
  );
}
