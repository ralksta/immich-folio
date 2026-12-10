'use client';

import { useState } from 'react';
import Link from 'next/link';
import * as Icons from '../Icons';
import type { SaveStatus } from '../SaveBar';
import { resolveExifDisplay } from '@/lib/config/schema';
import { MAP_TILE_PROVIDERS, MAP_TILE_PROVIDER_IDS, isMapTileProvider } from '@/lib/mapTiles';
import {
  GALLERY_FALLBACK_TITLES,
  SUPPORTED_LOCALES,
  resolveLocale,
  type Locale,
} from '@/lib/i18n/locales';
import { InfoPopover, ModuleCard, SettingRow, SplitSection } from './fields';
import EnvLockNote from '../fields/EnvLockNote';
import type { SectionProps } from './types';
import { useConfirm } from '../ConfirmDialog';
import { rich, useAdminDictionary } from '../AdminI18n';

/** Each language in its own name, so it can be found whatever the panel's language. */
const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English (US)',
  de: 'Deutsch (DE)',
  fr: 'Français (FR)',
  es: 'Español (ES)',
  it: 'Italiano (IT)',
  nl: 'Nederlands (NL)',
};

export default function GeneralSection({
  settings,
  update,
  updateMany,
  envLocks,
  siteTitleEnv,
}: SectionProps & { siteTitleEnv?: string | null }) {
  const confirm = useConfirm();
  const dict = useAdminDictionary();
  const t = dict.settings.general;
  const v3 = dict.settings.editor.v3;
  const mapApiKeyLock = envLocks?.['mapTiles.apiKey'];
  const selectedMapProvider =
    settings.mapTiles?.provider && isMapTileProvider(settings.mapTiles.provider)
      ? settings.mapTiles.provider
      : 'osm';
  const selectedMapProviderDef = MAP_TILE_PROVIDERS[selectedMapProvider];
  const fallbackTitle =
    siteTitleEnv || GALLERY_FALLBACK_TITLES[resolveLocale(settings.lang)];

  const [metadataOpen, setMetadataOpen] = useState(false);
  const [faviconUploading, setFaviconUploading] = useState(false);
  const [faviconStatus, setFaviconStatus] = useState<SaveStatus>(null);
  const [faviconVersion, setFaviconVersion] = useState(0);

  const exif = resolveExifDisplay(settings.exif, settings.exifOnHover);
  const anyMetadata = exif.camera || exif.settings || exif.location || exif.caption;
  const activeExifCount = [exif.camera, exif.settings, exif.location, exif.caption].filter(
    Boolean,
  ).length;
  const metadataSummary =
    [
      exif.camera && t.metadataSummary.camera,
      exif.settings && t.metadataSummary.exposure,
      exif.location && t.metadataSummary.location,
      exif.caption && t.metadataSummary.description,
    ]
      .filter(Boolean)
      .join(' · ') || t.metadataSummary.none;

  const toggleMetadata = () =>
    updateMany({
      'exif.camera': !anyMetadata,
      'exif.settings': !anyMetadata,
      'exif.location': !anyMetadata,
      'exif.caption': !anyMetadata,
    });

  const liveTitle = settings.title?.trim() || fallbackTitle;
  const liveSubtitle = settings.subtitle?.trim();
  const proofingDisabledGlobally = settings.proofing?.enabled === false;
  const zoomEnabled = settings.zoom === true;

  return (
    <div className="settings-panel v3-panel">
      <SplitSection
        num={v3.num.identity}
        title={t.siteTitle}
        description={t.sub}
        keywords={`${t.siteTitle} ${t.subtitle} ${t.favicon} browser icon title`}
      >
        <div className="v3-fields-2col">
          <div className="admin-field">
            <div className="v3-label-row">
              <label htmlFor="general-site-title">{t.siteTitle}</label>
              <InfoPopover id="general-site-title-hint" label={t.siteTitle}>
                <strong>{t.siteTitle}</strong>
                <span>
                  {settings.title
                    ? t.siteTitleHint
                    : t.siteTitleEmpty(fallbackTitle, !!siteTitleEnv)}
                </span>
              </InfoPopover>
            </div>
            <input
              id="general-site-title"
              value={settings.title || ''}
              onChange={(e) => update('title', e.target.value)}
              placeholder={fallbackTitle}
              aria-describedby="general-site-title-hint"
            />
          </div>

          <div className="admin-field">
            <label htmlFor="general-subtitle">{t.subtitle}</label>
            <input
              id="general-subtitle"
              value={settings.subtitle || ''}
              onChange={(e) => update('subtitle', e.target.value)}
              placeholder={t.subtitlePlaceholder}
            />
          </div>
        </div>

        <div className="v3-identity-strip">
          <div className="v3-surface-box">
            <div className="v3-fav-left">
              {/* eslint-disable-next-line @next/next/no-img-element -- the site's own icon route, a 32px preview */}
              <img
                className="favicon-preview"
                src={`/api/favicon?v=${faviconVersion}`}
                alt={t.faviconAlt}
                width={32}
                height={32}
              />
              <div className="v3-fav-meta">
                <span className="v3-fav-title" id="favicon-label">
                  {t.favicon}
                </span>
                <span id="favicon-hint" className="v3-fav-hint">
                  SVG, PNG, ICO · ≤ 512 kB
                </span>
              </div>
            </div>
            <div className="v3-fav-actions">
              <input
                id="favicon-file"
                className="favicon-file-input"
                type="file"
                accept=".svg,.png,.ico,.jpg,.jpeg"
                disabled={faviconUploading}
                aria-labelledby="favicon-label favicon-file-button"
                aria-describedby="favicon-hint"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setFaviconStatus(null);
                  setFaviconUploading(true);
                  const form = new FormData();
                  form.append('file', file);
                  try {
                    const res = await fetch('/api/admin/favicon', {
                      method: 'PUT',
                      body: form,
                    });
                    const data = await res.json();
                    setFaviconStatus(
                      res.ok
                        ? { kind: 'success', message: t.faviconUploaded }
                        : { kind: 'error', message: dict.common.errorWith(data.error) },
                    );
                    if (res.ok) setFaviconVersion((v) => v + 1);
                  } catch {
                    setFaviconStatus({
                      kind: 'error',
                      message: dict.common.errorWith(t.faviconUploadFailed),
                    });
                  } finally {
                    setFaviconUploading(false);
                    e.target.value = '';
                  }
                }}
              />
              <label
                htmlFor="favicon-file"
                id="favicon-file-button"
                className="admin-btn admin-btn-sm admin-btn-secondary favicon-upload-btn"
              >
                <Icons.IconImage size={13} /> {t.faviconUpload}
              </label>
              <button
                type="button"
                className="admin-btn admin-btn-sm admin-btn-ghost"
                disabled={faviconUploading}
                onClick={async () => {
                  const ok = await confirm({
                    title: t.faviconResetTitle,
                    message: t.faviconResetMessage,
                    confirmLabel: dict.common.reset,
                    danger: true,
                  });
                  if (!ok) return;
                  setFaviconStatus(null);
                  setFaviconUploading(true);
                  try {
                    const res = await fetch('/api/admin/favicon', { method: 'DELETE' });
                    const data = await res.json();
                    setFaviconStatus(
                      res.ok
                        ? { kind: 'success', message: t.faviconReset }
                        : { kind: 'error', message: dict.common.errorWith(data.error) },
                    );
                    if (res.ok) setFaviconVersion((v) => v + 1);
                  } catch {
                    setFaviconStatus({
                      kind: 'error',
                      message: dict.common.errorWith(t.faviconResetFailed),
                    });
                  } finally {
                    setFaviconUploading(false);
                  }
                }}
              >
                {dict.common.reset}
              </button>
              {faviconUploading && <div className="admin-spinner" />}
            </div>
          </div>

          <div className="v3-tab-preview" aria-label={v3.browserTabPreview}>
            <div className="v3-tab-preview-meta">
              <span>{v3.browserTabPreview}</span>
              <span className="v3-live-tag">{v3.activePreview}</span>
            </div>
            <div className="v3-chrome-bar">
              <div className="v3-chrome-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className="v3-mini-tab">
                {/* eslint-disable-next-line @next/next/no-img-element -- live favicon preview */}
                <img src={`/api/favicon?v=${faviconVersion}`} alt="" width={12} height={12} />
                <span>{liveSubtitle ? `${liveTitle} — ${liveSubtitle}` : liveTitle}</span>
              </div>
            </div>
          </div>
        </div>
        {faviconStatus && (
          <p className={`save-message ${faviconStatus.kind}`}>{faviconStatus.message}</p>
        )}
      </SplitSection>

      <SplitSection
        num={v3.num.locale}
        title={t.language}
        description={t.adminLanguage}
        keywords={`${t.language} ${t.adminLanguage} locale deutsch english`}
      >
        <div className="v3-fields-2col">
          <div className="admin-field">
            <div className="v3-label-row">
              <label htmlFor="general-language">{t.language}</label>
              <InfoPopover id="general-language-hint" label={t.language}>
                <strong>{t.language}</strong>
                <span>
                  {rich(t.languageHint, {
                    locales: SUPPORTED_LOCALES.join(', '),
                    htmlLang: <code>&lt;html lang&gt;</code>,
                  })}
                </span>
              </InfoPopover>
            </div>
            <select
              id="general-language"
              aria-label={t.language}
              aria-describedby="general-language-hint"
              value={settings.lang || 'en'}
              onChange={(e) => update('lang', e.target.value)}
            >
              {SUPPORTED_LOCALES.map((locale) => (
                <option key={locale} value={locale}>
                  {LOCALE_NAMES[locale]}
                </option>
              ))}
              <option value="ja">日本語 (JA)</option>
            </select>
          </div>

          <div className="admin-field">
            <div className="v3-label-row">
              <label htmlFor="general-admin-language">{t.adminLanguage}</label>
              <InfoPopover id="general-admin-language-hint" label={t.adminLanguage}>
                <strong>{t.adminLanguage}</strong>
                <span>{t.adminLanguageHint}</span>
              </InfoPopover>
            </div>
            <select
              id="general-admin-language"
              value={settings.adminLang || ''}
              onChange={(e) => update('adminLang', e.target.value)}
              aria-describedby="general-admin-language-hint"
            >
              <option value="">{t.adminLanguageSame}</option>
              {SUPPORTED_LOCALES.map((locale) => (
                <option key={locale} value={locale}>
                  {LOCALE_NAMES[locale]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </SplitSection>

      <SplitSection
        num={v3.num.modules}
        title={t.modules}
        description={t.modulesDesc}
        keywords={`${t.modules} ${t.aboutPage} ${t.map} ${t.mapTileProvider} ${t.proofing} ${t.proofingEmail} ${t.zoom} carto openstreetmap`}
      >
        <div className="v3-bento-grid">
          <ModuleCard
            icon={<Icons.IconCamera size={14} />}
            title={t.aboutPage}
            routeTag="/about"
            description={t.aboutPageDesc}
            checked={settings.about?.enabled !== false}
            onToggle={() => update('about.enabled', settings.about?.enabled === false)}
            footer={
              <div className="v3-bento-foot-inline">
                <span>{dict.settings.about.title}</span>
                <Link href="/admin/settings/about" className="v3-link-cfg">
                  {dict.settings.fields.configure}
                </Link>
              </div>
            }
          />

          <ModuleCard
            icon={<Icons.IconMap size={14} />}
            title={t.map}
            routeTag="/map"
            description={t.mapDesc}
            checked={settings.map === true}
            onToggle={() => update('map', !settings.map)}
            footer={
              <div className="v3-bento-field-stack">
                <div className="admin-field v3-compact-field">
                  <div className="v3-label-row">
                    <label htmlFor="general-map-provider">{t.mapTileProvider}</label>
                    <InfoPopover id="general-map-provider-hint" label={t.mapTileProvider}>
                      <strong>{t.mapTileProvider}</strong>
                      <span>
                        {rich(t.mapTileProviderHint, { variable: <code>CARTO_API_KEY</code> })}
                      </span>
                    </InfoPopover>
                  </div>
                  <select
                    id="general-map-provider"
                    value={selectedMapProvider}
                    onChange={(e) => update('mapTiles.provider', e.target.value)}
                    aria-describedby="general-map-provider-hint"
                  >
                    {MAP_TILE_PROVIDER_IDS.map((id) => (
                      <option key={id} value={id}>
                        {MAP_TILE_PROVIDERS[id].label}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedMapProviderDef.requiresApiKey && (
                  <div className="admin-field v3-compact-field">
                    <div className="v3-label-row">
                      <label htmlFor="general-map-api-key">{t.mapTileApiKey}</label>
                      <InfoPopover id="general-map-api-key-hint" label={t.mapTileApiKey}>
                        <strong>{t.mapTileApiKey}</strong>
                        <span>
                          {rich(t.mapTileApiKeyHint, { variable: <code>CARTO_API_KEY</code> })}
                        </span>
                      </InfoPopover>
                    </div>
                    <input
                      id="general-map-api-key"
                      type="password"
                      autoComplete="new-password"
                      value={settings.mapTiles?.apiKey || ''}
                      onChange={(e) => update('mapTiles.apiKey', e.target.value)}
                      placeholder={t.mapTileApiKeyPlaceholder}
                      disabled={!!mapApiKeyLock}
                      aria-describedby={
                        mapApiKeyLock ? 'general-map-api-key-lock' : 'general-map-api-key-hint'
                      }
                    />
                    {mapApiKeyLock && (
                      <EnvLockNote id="general-map-api-key-lock" variable={mapApiKeyLock} />
                    )}
                  </div>
                )}
              </div>
            }
          />

          <ModuleCard
            icon={<Icons.IconHeart size={14} />}
            title={t.proofing}
            description={t.proofingDesc}
            checked={!proofingDisabledGlobally}
            onToggle={() => update('proofing.enabled', proofingDisabledGlobally)}
            footer={
              <div className="admin-field v3-compact-field">
                <div className="v3-label-row">
                  <label htmlFor="proofing-email">{t.proofingEmail}</label>
                  <div className="v3-label-tools">
                    {proofingDisabledGlobally && (
                      <span className="v3-mono-badge">{v3.subpageOverrides}</span>
                    )}
                    <InfoPopover id="proofing-email-hint" label={t.proofingEmail}>
                      <strong>{t.proofingEmail}</strong>
                      <span>{t.proofingEmailHint}</span>
                    </InfoPopover>
                  </div>
                </div>
                <input
                  id="proofing-email"
                  type="email"
                  value={settings.proofing?.email || ''}
                  onChange={(e) => update('proofing.email', e.target.value)}
                  placeholder={t.proofingEmailPlaceholder}
                  aria-describedby="proofing-email-hint"
                />
              </div>
            }
          />

          <ModuleCard
            icon={<Icons.IconSearch size={14} />}
            title={t.zoom}
            routeTag="1:1"
            description={t.zoomDesc}
            checked={zoomEnabled}
            onToggle={() => update('zoom', !settings.zoom)}
            footer={
              <div className="v3-bento-foot-inline">
                <span>{zoomEnabled ? v3.zoomOnState : v3.zoomOffState}</span>
                <span>{v3.globalOverrideNote}</span>
              </div>
            }
          />
        </div>
      </SplitSection>

      <SplitSection
        num={v3.num.privacy}
        title={t.privacyGroup}
        description={t.privacyGroupDesc}
        keywords={`${t.privacyGroup} ${t.photoMetadata} ${t.exifCamera} ${t.exifSettings} ${t.exifLocation} ${t.exifCaption} ${t.gridHover} ${t.analytics} exif`}
      >
        <div className="v3-privacy-stack">
          <div className={`v3-privacy-head${anyMetadata ? ' is-on' : ''}`}>
            <button
              type="button"
              className="metadata-card-main"
              onClick={toggleMetadata}
              aria-pressed={anyMetadata}
            >
              <span className="toggle-card-info">
                <span className="toggle-card-title">
                  <Icons.IconCamera size={15} /> {t.photoMetadata}
                  <span className="v3-mono-badge">
                    {t.privacyGroupChip} · {activeExifCount}/4
                  </span>
                </span>
                <span className="toggle-card-desc">{metadataSummary}</span>
              </span>
              <span className={`switch-toggle switch-toggle--sm ${anyMetadata ? 'on' : ''}`}>
                <span className="switch-slider" />
              </span>
            </button>
          </div>

          <div className="v3-metadata-drawer">
            <button
              type="button"
              className="v3-details-summary"
              onClick={() => setMetadataOpen((open) => !open)}
              aria-expanded={metadataOpen}
            >
              <Icons.IconChevronDown
                size={13}
                className={`v3-details-chevron${metadataOpen ? ' open' : ''}`}
              />
              <span>{v3.metadataDetailsSummary}</span>
            </button>

            {metadataOpen && (
              <div className="v3-exif-grid">
                <SettingRow
                  title={t.exifCamera}
                  description={t.exifCameraDesc}
                  checked={exif.camera}
                  onToggle={() => update('exif.camera', !exif.camera)}
                />
                <SettingRow
                  indented
                  title={t.gridHover}
                  description={t.gridHoverDesc}
                  checked={settings.exifOnHover !== false}
                  disabled={!exif.camera}
                  hint={exif.camera ? undefined : t.gridHoverNeedsCamera}
                  onToggle={() => update('exifOnHover', settings.exifOnHover === false)}
                />
                <SettingRow
                  title={t.exifSettings}
                  description={t.exifSettingsDesc}
                  checked={exif.settings}
                  onToggle={() => update('exif.settings', !exif.settings)}
                />
                <SettingRow
                  title={t.exifLocation}
                  description={t.exifLocationDesc}
                  checked={exif.location}
                  onToggle={() => update('exif.location', !exif.location)}
                />
                <SettingRow
                  title={t.exifCaption}
                  description={t.exifCaptionDesc}
                  checked={exif.caption}
                  onToggle={() => update('exif.caption', !exif.caption)}
                />
              </div>
            )}
          </div>

          <div className="v3-privacy-row">
            <button
              type="button"
              className="v3-privacy-row-main"
              onClick={() => update('analytics', settings.analytics === false)}
              aria-pressed={settings.analytics !== false}
            >
              <span className="v3-privacy-row-icon">
                <Icons.IconBarChart size={15} />
              </span>
              <span className="toggle-card-info">
                <span className="toggle-card-title">{t.analytics}</span>
                <span className="toggle-card-desc">{t.analyticsDesc}</span>
              </span>
              <span
                className={`switch-toggle switch-toggle--sm ${
                  settings.analytics !== false ? 'on' : ''
                }`}
              >
                <span className="switch-slider" />
              </span>
            </button>
            <Link href="/admin/analytics" className="v3-link-cfg">
              {dict.settings.fields.configure}
            </Link>
          </div>
        </div>
      </SplitSection>
    </div>
  );
}
