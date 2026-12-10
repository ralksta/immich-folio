'use client';

import { es } from '@/lib/i18n/locales/es';
import { I18nProvider } from '@/components/I18nProvider';

export function EsI18nProvider({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider locale="es" dictionary={es}>
      {children}
    </I18nProvider>
  );
}
