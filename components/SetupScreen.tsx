import React from 'react';
import Link from 'next/link';
import styles from './SetupScreen.module.css';

export function SetupScreen() {
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.visual} aria-hidden="true" />
        <div className={styles.body}>
          <span className={styles.kicker}>
            <span className={styles.dot} aria-hidden="true" />
            Immich Folio
          </span>
          <h1 className={styles.title}>Setup Required</h1>
          <p className={styles.lead}>
            Immich Folio is running, but it looks like your configuration files or environment
            variables are missing.
          </p>
          <div className={styles.box}>
            <p>
              The quickest way is the setup wizard at <Link href="/install">/install</Link>. It is
              gated by a one-time token printed to the server log at startup (
              <code>docker logs</code>) — append it as <code>?token=…</code>.
            </p>
            <p>
              Or configure it by hand, in your repository or mounted <code>content/</code> volume:
            </p>
            <ol>
              <li>
                Copy <code>.env.local.example</code> to <code>.env.local</code> and fill in your
                Immich API URL and Key
              </li>
              <li>
                Copy <code>settings.yaml.example</code> to <code>settings.yaml</code>
              </li>
              <li>
                Copy <code>gallery.yaml.example</code> to <code>gallery.yaml</code>
              </li>
              <li>
                Copy <code>about.md.example</code> to <code>about.md</code> (optional)
              </li>
            </ol>
            <p>
              Open <code>gallery.yaml</code> and add the album IDs you want to display, then{' '}
              <strong>restart your server</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
