'use client';

import { de } from '@/lib/i18n/locales/de';
import { I18nProvider } from '@/components/I18nProvider';

export function DeI18nProvider({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider locale="de" dictionary={de}>
      {children}
    </I18nProvider>
  );
}
