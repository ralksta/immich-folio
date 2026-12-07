'use client';

import * as Icons from '../Icons';
import ToggleCard from '../fields/ToggleCard';
import PrivacyEditor from '../PrivacyEditor';
import EnvLockNote from '../fields/EnvLockNote';
import { CONTACT_RETENTION_DEFAULT, CONTACT_RETENTION_MAX, isHttpUrl } from '@/lib/config/schema';
import { FieldError, InfoPopover, SplitSection } from './fields';
import type { SectionProps } from './types';
import { useAdminDictionary } from '../AdminI18n';

export default function LegalSection({ settings, update, envLocks, fieldErrors }: SectionProps) {
  const dict = useAdminDictionary();
  const t = dict.settings.legal;
  const v3 = dict.settings.editor.v3;
  const notifyLock = envLocks?.['contact.notifyUrl'];
  const contactUrl = settings.legal?.contactUrl?.trim();
  const contactUrlInvalid = !!contactUrl && !isHttpUrl(contactUrl);
  const notifyUrl = settings.contact?.notifyUrl?.trim();
  const notifyUrlInvalid = !!notifyUrl && !isHttpUrl(notifyUrl);

  return (
    <div className="settings-panel v3-panel">
      <SplitSection
        num={v3.num.legalNotice}
        title={t.title}
        description={t.sub}
        badge={
          <span className="v3-mono-badge" aria-hidden="true">
            <Icons.IconScale size={11} /> DDG
          </span>
        }
        keywords={`${t.title} ${t.enable} ${t.heading} ${t.name} ${t.address} ${t.vatId} ${t.taxId} impressum`}
      >
        <div className="v3-toggle-with-link">
          <ToggleCard
            icon={<Icons.IconFileText size={16} />}
            title={t.enable}
            description={t.enableDesc}
            checked={settings.legal?.enabled === true}
            onToggle={() => update('legal.enabled', !settings.legal?.enabled)}
          />
          {settings.legal?.enabled && (
            <a
              href="/impressum"
              target="_blank"
              rel="noopener noreferrer"
              className="admin-btn admin-btn-sm admin-btn-ghost"
            >
              {t.view}
            </a>
          )}
        </div>

        {settings.legal?.enabled && (
          <>
            <div className="admin-field">
              <div className="v3-label-row">
                <label htmlFor="legal-heading">{t.heading}</label>
                <InfoPopover id="legal-heading-hint" label={t.heading}>
                  <strong>{t.heading}</strong>
                  <span>{t.headingHint}</span>
                </InfoPopover>
              </div>
              <input
                id="legal-heading"
                value={settings.legal?.heading || ''}
                onChange={(e) => update('legal.heading', e.target.value)}
                placeholder="Angaben gemäß § 5 DDG"
                aria-describedby="legal-heading-hint"
              />
            </div>

            <div className="v3-fields-2col">
              <div className="admin-field">
                <label htmlFor="legal-full-name-business-name">{t.name}</label>
                <input
                  id="legal-full-name-business-name"
                  value={settings.legal?.name || ''}
                  onChange={(e) => update('legal.name', e.target.value)}
                  placeholder="Max Mustermann"
                />
              </div>
              <div className="admin-field">
                <label htmlFor="legal-street-address">{t.address}</label>
                <input
                  id="legal-street-address"
                  value={settings.legal?.address || ''}
                  onChange={(e) => update('legal.address', e.target.value)}
                  placeholder="Musterstraße 1"
                />
              </div>
              <div className="admin-field">
                <label htmlFor="legal-zip-city">{t.zipCity}</label>
                <input
                  id="legal-zip-city"
                  value={settings.legal?.zipCity || ''}
                  onChange={(e) => update('legal.zipCity', e.target.value)}
                  placeholder="12345 Berlin"
                />
              </div>
              <div className="admin-field">
                <label htmlFor="legal-country">{t.country}</label>
                <input
                  id="legal-country"
                  value={settings.legal?.country || ''}
                  onChange={(e) => update('legal.country', e.target.value)}
                  placeholder={t.countryPlaceholder}
                />
              </div>
              <div className="admin-field">
                <label htmlFor="legal-email">{t.email}</label>
                <input
                  id="legal-email"
                  value={settings.legal?.email || ''}
                  onChange={(e) => update('legal.email', e.target.value)}
                  placeholder="legal@example.com"
                />
              </div>
              <div className="admin-field">
                <label htmlFor="legal-phone-number">{t.phone}</label>
                <input
                  id="legal-phone-number"
                  value={settings.legal?.phone || ''}
                  onChange={(e) => update('legal.phone', e.target.value)}
                  placeholder="+49 123 456789"
                />
              </div>
              <div className="admin-field">
                <label htmlFor="legal-contact-url">{t.contactUrl}</label>
                <input
                  id="legal-contact-url"
                  type="url"
                  value={settings.legal?.contactUrl || ''}
                  onChange={(e) => update('legal.contactUrl', e.target.value)}
                  placeholder="https://example.com/contact"
                  aria-invalid={contactUrlInvalid || undefined}
                  aria-describedby={contactUrlInvalid ? 'legal-contact-url-error' : undefined}
                />
                {contactUrlInvalid && (
                  <p
                    id="legal-contact-url-error"
                    className="admin-field-hint admin-field-hint--error"
                  >
                    {t.contactUrlInvalid}
                  </p>
                )}
              </div>
              <div className="admin-field">
                <label htmlFor="legal-contact-link-text">{t.contactLabel}</label>
                <input
                  id="legal-contact-link-text"
                  value={settings.legal?.contactLabel || ''}
                  onChange={(e) => update('legal.contactLabel', e.target.value)}
                  placeholder={t.contactLabelPlaceholder}
                />
              </div>
              <div className="admin-field">
                <label htmlFor="legal-vat-id">{t.vatId}</label>
                <input
                  id="legal-vat-id"
                  value={settings.legal?.vatId || ''}
                  onChange={(e) => update('legal.vatId', e.target.value)}
                  placeholder="DE123456789"
                />
              </div>
              <div className="admin-field">
                <label htmlFor="legal-tax-number">{t.taxId}</label>
                <input
                  id="legal-tax-number"
                  value={settings.legal?.taxId || ''}
                  onChange={(e) => update('legal.taxId', e.target.value)}
                  placeholder="12/345/67890"
                />
              </div>
            </div>

            <div className="admin-field">
              <label htmlFor="legal-additional-disclosures">{t.extraInfo}</label>
              <textarea
                id="legal-additional-disclosures"
                value={settings.legal?.extraInfo || ''}
                onChange={(e) => update('legal.extraInfo', e.target.value)}
                placeholder="Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV..."
                rows={3}
              />
            </div>
          </>
        )}
      </SplitSection>

      <SplitSection
        num={v3.num.contact}
        title={t.contactForm}
        description={t.contactFormDesc}
        keywords={`${t.contactForm} ${t.notifyUrl} ${t.retention} ntfy webhook`}
      >
        <ToggleCard
          icon={<Icons.IconFileText size={16} />}
          title={t.contactForm}
          description={t.contactFormDesc}
          checked={settings.contact?.enabled === true}
          onToggle={() => update('contact.enabled', !settings.contact?.enabled)}
        />

        {settings.contact?.enabled && (
          <div className="v3-fields-2col">
            <div className="admin-field">
              <label htmlFor="contact-notify-url">{t.notifyUrl}</label>
              <input
                id="contact-notify-url"
                type="url"
                value={settings.contact?.notifyUrl || ''}
                onChange={(e) => update('contact.notifyUrl', e.target.value)}
                placeholder="https://ntfy.sh/your-secret-topic"
                aria-invalid={(!notifyLock && notifyUrlInvalid) || undefined}
                aria-describedby={
                  notifyLock ? 'contact-notify-url-lock' : 'contact-notify-url-hint'
                }
                disabled={!!notifyLock}
              />
              {notifyLock && <EnvLockNote id="contact-notify-url-lock" variable={notifyLock} />}
              <p
                id="contact-notify-url-hint"
                className={`admin-field-hint${notifyUrlInvalid ? ' admin-field-hint--error' : ''}`}
              >
                {notifyUrlInvalid
                  ? t.notifyUrlInvalid
                  : t.notifyUrlHint +
                    (notifyLock ? '' : ` ${t.notifyUrlEnvOverride('CONTACT_NOTIFY_URL')}`)}
              </p>
            </div>
            <div className="admin-field">
              <label htmlFor="contact-retention">{t.retention}</label>
              <input
                id="contact-retention"
                type="number"
                min={1}
                max={CONTACT_RETENTION_MAX}
                value={settings.contact?.retentionDays ?? CONTACT_RETENTION_DEFAULT}
                onChange={(e) =>
                  update(
                    'contact.retentionDays',
                    parseInt(e.target.value, 10) || CONTACT_RETENTION_DEFAULT,
                  )
                }
                aria-invalid={fieldErrors?.['contact.retentionDays'] ? true : undefined}
                aria-describedby={
                  fieldErrors?.['contact.retentionDays'] ? 'contact-retention-error' : undefined
                }
              />
              <FieldError
                id="contact-retention-error"
                message={fieldErrors?.['contact.retentionDays']}
              />
            </div>
          </div>
        )}
      </SplitSection>

      <SplitSection
        num={v3.num.privacyPolicy}
        title={t.privacy}
        description={t.privacyDesc}
        keywords={`${t.privacy} ${dict.settings.privacy.factsTitle} markdown`}
      >
        <ToggleCard
          icon={<Icons.IconShieldCheck size={16} />}
          title={t.privacy}
          description={t.privacyDesc}
          checked={settings.privacy?.enabled !== false}
          onToggle={() => update('privacy.enabled', settings.privacy?.enabled === false)}
        />
        <PrivacyEditor />
      </SplitSection>
    </div>
  );
}
