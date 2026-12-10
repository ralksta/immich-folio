'use client';

import { nl } from '@/lib/i18n/locales/nl';
import { I18nProvider } from '@/components/I18nProvider';

export function NlI18nProvider({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider locale="nl" dictionary={nl}>
      {children}
    </I18nProvider>
  );
}
