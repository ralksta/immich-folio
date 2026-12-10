import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import {
  isInstalled,
  getInstallCredentials,
  getSetupToken,
  validateSetupToken,
} from '@/lib/install';
import { InstallWizard } from './InstallWizard';
import '../admin/admin.css';
import './install.css';

export const metadata: Metadata = {
  title: 'Install Immich Folio',
  robots: { index: false, follow: false },
};

/**
 * Rendered per request so the CSP nonce issued by proxy.ts lands on the script
 * tags — same reason /admin is force-dynamic. Also what lets the redirect once
 * setup is complete take effect on the next navigation, not a future build.
 */
export const dynamic = 'force-dynamic';

export default async function InstallPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  if (isInstalled()) {
    redirect('/');
  }

  const { token } = await searchParams;
  if (!validateSetupToken(token ?? null)) {
    // Force evaluation of the token so it is logged.
    getSetupToken();
    return (
      <div className="admin-layout">
        <main id="install-main" tabIndex={-1} className="install-page">
          <div className="install-card">
            <div className="install-card__visual" aria-hidden="true" />
            <div className="install-card__header">
              <span className="install-card__kicker">Immich Folio</span>
              <h1>Setup Token Required</h1>
              <p>
                Check your server logs for the one-time setup token and append <code>?token=</code>{' '}
                to this URL.
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const creds = getInstallCredentials();

  return (
    <InstallWizard
      initialApiUrl={creds.apiUrl}
      hasConfiguredCredentials={Boolean(creds.apiUrl && creds.apiKey)}
      setupToken={token!}
    />
  );
}
