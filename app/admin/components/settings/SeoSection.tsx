'use client';

import * as Icons from '../Icons';
import ToggleCard from '../fields/ToggleCard';
import { FieldError, InfoPopover, SplitSection } from './fields';
import type { SectionProps } from './types';
import { rich, useAdminDictionary } from '../AdminI18n';

export default function SeoSection({
  settings,
  update,
  fieldErrors,
  siteUrlInfo,
}: SectionProps & {
  /** Resolved site URL and its origin, so the panel can name SITE_URL (#472). */
  siteUrlInfo: { effective: string | null; source: 'env' | 'settings' | 'none' } | null;
}) {
  const dict = useAdminDictionary();
  const t = dict.settings.seo;
  const v3 = dict.settings.editor.v3;

  const templateFallback = `%s | ${settings.seo?.title || settings.title || t.titleTemplateFallback}`;
  const previewTitle = settings.seo?.title || settings.title || t.snippetTitle;
  const previewDesc = settings.seo?.description || settings.subtitle || t.snippetDesc;
  const previewUrl = settings.url?.trim() || siteUrlInfo?.effective || 'https://yourportfolio.com';

  return (
    <div className="settings-panel v3-panel">
      <SplitSection
        num={v3.num.seoPreview}
        title={t.snippetPreview}
        description={t.sub}
        keywords={`${t.snippetPreview} google serp snippet`}
      >
        <div className="google-snippet-preview v3-google-preview">
          <div className="google-snippet-card">
            <div className="google-snippet-url">
              {previewUrl} <span className="google-snippet-arrow">▼</span>
            </div>
            <div className="google-snippet-title">{previewTitle}</div>
            <div className="google-snippet-desc">{previewDesc}</div>
          </div>
          <div className="v3-seo-counters">
            <span className="v3-mono-badge">{v3.titleChars(previewTitle.length)}</span>
            <span className="v3-mono-badge">{v3.descChars(previewDesc.length)}</span>
          </div>
        </div>
      </SplitSection>

      <SplitSection
        num={v3.num.seoMeta}
        title={t.title}
        description={t.metaTitlePlaceholder}
        keywords={`${t.siteUrl} ${t.metaTitle} ${t.titleTemplate} ${t.metaDescription} sitemap`}
      >
        <div className="v3-fields-2col">
          <div className="admin-field">
            <div className="v3-label-row">
              <label htmlFor="seo-site-url">{t.siteUrl}</label>
              <InfoPopover id="seo-site-url-hint" label={t.siteUrl}>
                <strong>{t.siteUrl}</strong>
                <span>
                  {rich(t.siteUrlHint, { sitemap: <code>sitemap.xml</code> })}
                  {siteUrlInfo?.source === 'env' && (
                    <>
                      <br />
                      {rich(t.siteUrlFromEnv, {
                        variable: <code>SITE_URL</code>,
                        value: <code>{siteUrlInfo.effective}</code>,
                      })}
                    </>
                  )}
                </span>
              </InfoPopover>
            </div>
            <input
              id="seo-site-url"
              value={settings.url || ''}
              onChange={(e) => update('url', e.target.value)}
              placeholder="https://folio.example"
              aria-invalid={fieldErrors?.url ? true : undefined}
              aria-describedby={fieldErrors?.url ? 'seo-site-url-error' : 'seo-site-url-hint'}
            />
            <FieldError id="seo-site-url-error" message={fieldErrors?.url} />
          </div>

          <div className="admin-field">
            <label htmlFor="seo-meta-title">{t.metaTitle}</label>
            <input
              id="seo-meta-title"
              value={settings.seo?.title || ''}
              onChange={(e) => update('seo.title', e.target.value)}
              placeholder={t.metaTitlePlaceholder}
            />
          </div>
        </div>

        <div className="v3-fields-2col">
          <div className="admin-field">
            <div className="v3-label-row">
              <label htmlFor="seo-subpage-title-template">{t.titleTemplate}</label>
              <InfoPopover id="seo-title-template-hint" label={t.titleTemplate}>
                <strong>{t.titleTemplate}</strong>
                <span>{rich(t.titleTemplateHint, { placeholder: <code>%s</code> })}</span>
              </InfoPopover>
            </div>
            <input
              id="seo-subpage-title-template"
              value={settings.seo?.titleTemplate || ''}
              onChange={(e) => update('seo.titleTemplate', e.target.value)}
              placeholder={templateFallback}
              aria-describedby="seo-title-template-hint"
            />
          </div>

          <div className="admin-field">
            <span className="admin-field-label">{t.previewLabel}</span>
            <div className="v3-surface-box v3-tpl-preview">
              <span>
                {(settings.seo?.titleTemplate || templateFallback).replace('%s', t.previewExample)}
              </span>
            </div>
          </div>
        </div>

        <div className="admin-field">
          <label htmlFor="seo-meta-description">{t.metaDescription}</label>
          <textarea
            id="seo-meta-description"
            value={settings.seo?.description || ''}
            onChange={(e) => update('seo.description', e.target.value)}
            placeholder={t.metaDescriptionPlaceholder}
            rows={3}
          />
        </div>
      </SplitSection>

      <SplitSection
        num={v3.num.seoCrawler}
        title={t.crawlerTitle}
        description={t.crawlerSub}
        keywords={`${t.crawlerTitle} ${t.noIndex} ${t.noFollow} googlebot`}
      >
        <div className="v3-bento-grid">
          <ToggleCard
            icon={<Icons.IconBan size={16} />}
            title={t.noIndex}
            description={t.noIndexDesc}
            checked={settings.seo?.noIndex === true}
            onToggle={() => update('seo.noIndex', !settings.seo?.noIndex)}
          />

          <ToggleCard
            icon={<Icons.IconLink size={16} />}
            title={t.noFollow}
            description={t.noFollowDesc}
            checked={settings.seo?.noFollow === true}
            onToggle={() => update('seo.noFollow', !settings.seo?.noFollow)}
          />
        </div>
      </SplitSection>
    </div>
  );
}
