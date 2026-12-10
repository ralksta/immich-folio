'use client';

import { useState } from 'react';
import { useAdminDictionary } from './AdminI18n';

interface Props {
  onSuccess: () => void;
  /** Shown above the form, e.g. "Your session expired. Sign in again." (#596) */
  notice?: string;
  /** Optional opaque URL of a random public portfolio photo rendered in monochrome. */
  photoUrl?: string | null;
}

export default function AdminLogin({ onSuccess, notice, photoUrl }: Props) {
  const t = useAdminDictionary().shell.login;
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      if (res.ok) {
        onSuccess();
      } else {
        const data = await res.json();
        setError(data.error || t.failed);
      }
    } catch {
      setError(t.connectionError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-login">
      <div className="admin-login-card">
        <div
          className={`admin-login-visual${!photoUrl || photoFailed ? ' admin-login-visual--fallback' : ''}`}
          aria-hidden="true"
        >
          {photoUrl && !photoFailed && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt=""
              className={`admin-login-photo${photoLoaded ? ' is-loaded' : ''}`}
              onLoad={() => setPhotoLoaded(true)}
              onError={() => setPhotoFailed(true)}
            />
          )}
        </div>
        <form className="admin-login-form" onSubmit={handleSubmit}>
          <div className="admin-login-header">
            <div className="admin-login-brand">
              <span className="admin-login-dot" aria-hidden="true" />
              <h1>Immich Folio</h1>
            </div>
            <p>{t.subtitle}</p>
          </div>

          {notice && <div className="admin-notice">{notice}</div>}

          <div className="admin-field">
            <label htmlFor="admin-password">{t.password}</label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.passwordPlaceholder}
              autoFocus
              disabled={loading}
            />
          </div>

          {error && <div className="admin-error">{error}</div>}

          <button type="submit" className="admin-btn admin-btn-primary" disabled={loading}>
            {loading ? t.signingIn : t.signIn}
          </button>
        </form>
      </div>
    </div>
  );
}
