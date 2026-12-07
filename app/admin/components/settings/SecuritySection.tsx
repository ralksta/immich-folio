'use client';

import * as Icons from '../Icons';
import ToggleCard from '../fields/ToggleCard';
import PasswordField from '../fields/PasswordField';
import EnvLockNote from '../fields/EnvLockNote';
import { resolveWatermarkOpacity } from '@/lib/config/schema';
import { InfoPopover, SplitSection } from './fields';
import type { SectionProps } from './types';
import { rich, useAdminDictionary } from '../AdminI18n';

export default function SecuritySection({ settings, update, envLocks }: SectionProps) {
  const dict = useAdminDictionary();
  const t = dict.settings.security;
  const v3 = dict.settings.editor.v3;
  const passwordLock = envLocks?.sitePassword;

  const wmPosition = settings.watermark?.position || 'bottom-right';
  const wmOpacity = resolveWatermarkOpacity(settings.watermark?.opacity);
  const wmText = settings.watermark?.text?.trim() || '© Ralfo Photography';

  return (
    <div className="settings-panel v3-panel">
      <SplitSection
        num={v3.num.access}
        title={t.title}
        description={t.sub}
        keywords={`${t.title} ${t.sitePassword} password scrypt`}
      >
        <div className="admin-field">
          <div className="v3-label-row">
            <label htmlFor="security-site-password">{t.sitePassword}</label>
            <InfoPopover id="security-password-hint" label={t.sitePassword}>
              <strong>{t.sitePassword}</strong>
              <span>
                {rich(t.storedHashed, {
                  hash: <code>scrypt:…</code>,
                  file: <code>settings.yaml</code>,
                })}
                {!passwordLock && (
                  <> {rich(t.envOverride, { variable: <code>SITE_PASSWORD</code> })}</>
                )}{' '}
                {t.adminSeparate}
              </span>
            </InfoPopover>
          </div>
          <PasswordField
            id="security-site-password"
            value={settings.sitePassword}
            onChange={(password) => update('sitePassword', password ?? '')}
            placeholder={t.sitePasswordPlaceholder}
            label={t.sitePasswordAria}
            disabled={!!passwordLock}
          />
          {passwordLock && <EnvLockNote variable={passwordLock} />}
        </div>
      </SplitSection>

      <SplitSection
        num={v3.num.deterrents}
        title={t.protectionTitle}
        description={t.protectionSub}
        keywords={`${t.protectionTitle} ${t.rightClick} ${t.imageDrag}`}
      >
        <div className="v3-bento-grid">
          <ToggleCard
            icon={<Icons.IconLock size={16} />}
            title={t.rightClick}
            description={t.rightClickDesc}
            checked={settings.protection?.disableRightClick === true}
            onToggle={() =>
              update('protection.disableRightClick', !settings.protection?.disableRightClick)
            }
          />

          <ToggleCard
            icon={<Icons.IconBan size={16} />}
            title={t.imageDrag}
            description={t.imageDragDesc}
            checked={settings.protection?.disableImageDrag === true}
            onToggle={() =>
              update('protection.disableImageDrag', !settings.protection?.disableImageDrag)
            }
          />
        </div>
      </SplitSection>

      <SplitSection
        num={v3.num.watermark}
        title={t.watermarkTitle}
        description={t.watermarkSub}
        keywords={`${t.watermarkTitle} ${t.watermarkEnable} ${t.watermarkText} ${t.position} opacity`}
      >
        <ToggleCard
          icon={<Icons.IconFrame size={16} />}
          title={t.watermarkEnable}
          description={t.watermarkEnableDesc}
          checked={settings.watermark?.enabled === true}
          onToggle={() => update('watermark.enabled', !settings.watermark?.enabled)}
        />

        {settings.watermark?.enabled && (
          <div className="v3-fields-2col v3-wm-workspace">
            <div className="v3-wm-controls">
              <div className="admin-field">
                <label htmlFor="security-watermark-text">{t.watermarkText}</label>
                <input
                  id="security-watermark-text"
                  value={settings.watermark?.text || ''}
                  onChange={(e) => update('watermark.text', e.target.value)}
                  placeholder="© Ralfo Photography"
                />
              </div>

              <div className="admin-field">
                <label htmlFor="security-position">{t.position}</label>
                <select
                  id="security-position"
                  aria-label={t.positionAria}
                  value={wmPosition}
                  onChange={(e) => update('watermark.position', e.target.value)}
                >
                  <option value="bottom-right">{t.positionBottomRight}</option>
                  <option value="bottom-left">{t.positionBottomLeft}</option>
                  <option value="center">{t.positionCenter}</option>
                </select>
              </div>

              <div className="admin-field">
                <label htmlFor="security-opacity-100">
                  {t.opacity(Math.round(wmOpacity * 100))}
                </label>
                <input
                  id="security-opacity-100"
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  value={wmOpacity}
                  onChange={(e) => update('watermark.opacity', parseFloat(e.target.value))}
                />
              </div>
            </div>

            <div className="v3-wm-stage" aria-label={v3.watermarkPreview}>
              <div className="v3-wm-frame">
                <span className={`v3-wm-live pos-${wmPosition}`} style={{ opacity: wmOpacity }}>
                  {wmText}
                </span>
              </div>
            </div>
          </div>
        )}
      </SplitSection>
    </div>
  );
}
