'use client';

import { en } from '@/lib/i18n/locales/en';
import { I18nProvider } from '@/components/I18nProvider';

export function EnI18nProvider({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider locale="en" dictionary={en}>
      {children}
    </I18nProvider>
  );
}
