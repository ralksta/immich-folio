'use client';

import { useState, type CSSProperties } from 'react';
import * as Icons from '../Icons';
import OptionGrid, { toOptions } from '../fields/OptionGrid';
import ToggleCard from '../fields/ToggleCard';
import {
  DEFAULT_PRESET,
  SLIDE_LABEL_MAX_LENGTH,
  VALID_ALBUM_CARD_STYLES,
  VALID_SLIDE_LABEL_MODES,
} from '@/lib/config/theme';
import { PRESET_IDS, PRESET_REGISTRY } from '@/lib/config/presets';
import { effectiveTheme, FieldError, InfoPopover, SplitSection } from './fields';
import type { SectionProps } from './types';
import { rich, useAdminDictionary } from '../AdminI18n';

const PHOTO_FRAMES = ['none', 'passepartout', 'shadow'];
const HERO_STYLES = ['split', 'fullbleed', 'minimal', 'stacked', 'typographic', 'mosaic', 'cover'];
const ALBUM_CARD_STYLES = [...VALID_ALBUM_CARD_STYLES];
const SLIDE_LABEL_MODES = [...VALID_SLIDE_LABEL_MODES];

/** The accent swatches; their names come from `settings.theme.swatches`. */
const SWATCHES = [
  { hex: '#e60012', name: 'studioRed' },
  { hex: '#b89053', name: 'editorialGold' },
  { hex: '#10b981', name: 'emerald' },
  { hex: '#3b82f6', name: 'sapphire' },
  { hex: '#8b5cf6', name: 'violet' },
  { hex: '#ffffff', name: 'white' },
  { hex: '#000000', name: 'black' },
] as const;

function PhotoFramePreview({ value }: { value: string }) {
  return (
    <div className="frame-card-preview">
      <div className={`mini-frame-demo frame-${value}`}>
        <div className="mini-frame-photo" />
      </div>
    </div>
  );
}

function AlbumCardStylePreview({ value }: { value: string }) {
  return (
    <div className="frame-card-preview">
      <div className={`mini-album-card-demo style-${value}`}>
        {(value === 'acrylic-stack' ||
          value === 'acrylic-scrub' ||
          value === 'slipcase' ||
          value === 'baryt-fan' ||
          value === 'slides') && <div className="mini-card-back back-2" />}
        {(value === 'acrylic-stack' ||
          value === 'acrylic-scrub' ||
          value === 'slipcase' ||
          value === 'baryt-fan' ||
          value === 'slides') && <div className="mini-card-back back-1" />}
        {value === 'slipcase' && <div className="mini-card-spine" />}
        <div className="mini-card-front">
          {value === 'acrylic-scrub' && (
            <div className="mini-card-scrub">
              <span className="is-on" />
              <span />
              <span />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function HeroStylePreview({ value }: { value: string }) {
  return (
    <div className="hero-card-preview">
      <div className={`mini-hero-demo hero-demo-${value}`}>
        {value === 'split' && (
          <>
            <div className="hero-demo-text">
              <div className="demo-line title" />
              <div className="demo-line sub" />
            </div>
            <div className="hero-demo-photo" />
          </>
        )}
        {value === 'fullbleed' && (
          <div className="hero-demo-full">
            <div className="demo-line title light" />
          </div>
        )}
        {value === 'minimal' && (
          <>
            <div className="hero-demo-center-text">
              <div className="demo-line title short" />
            </div>
            <div className="hero-demo-photo small" />
          </>
        )}
        {value === 'stacked' && (
          <>
            <div className="hero-demo-text">
              <div className="demo-line title" />
            </div>
            <div className="hero-demo-photo banner" />
          </>
        )}
        {value === 'typographic' && (
          <>
            <div className="demo-line title giant" />
            <div className="demo-line sub" />
            <div className="hero-demo-divider" />
            <div className="hero-demo-nav">
              <div className="demo-line" />
              <div className="demo-line" />
              <div className="demo-line" />
            </div>
          </>
        )}
        {value === 'cover' && (
          <div className="hero-demo-full hero-demo-cover-splash">
            <div className="demo-line title light" />
            <div className="hero-demo-enter" />
          </div>
        )}
        {value === 'mosaic' && (
          <div className="hero-demo-mosaic">
            <div className="hero-demo-photo big" />
            <div className="hero-demo-photo-col">
              <div className="hero-demo-photo" />
              <div className="hero-demo-photo" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Card metadata for the theme picker, from the preset registry
 * (lib/config/presets.ts).
 */
const THEME_INFO: Record<
  string,
  {
    desc: string;
    label: string;
    accent: string;
    bg: string;
    tile: string;
    font: string;
    type: 'serif' | 'sans' | 'mono';
    radius: number;
    frame: 'none' | 'passepartout' | 'shadow';
    gap: number;
  }
> = Object.fromEntries(
  PRESET_REGISTRY.map((p) => [
    p.id,
    {
      label: p.label,
      desc: p.description,
      ...p.card,
      font: p.theme.fonts.heading,
      radius: p.theme.radius,
      frame: p.theme.photoFrame,
    },
  ]),
);

/* Keep below THEME_INFO to avoid module-eval TDZ (#542). */
function themeInfo(value: string) {
  return (
    THEME_INFO[value] || {
      label: value,
      desc: '',
      bg: '#fff',
      tile: '#eee',
      accent: '#333',
      font: 'System',
      type: 'sans' as const,
      radius: 0,
      frame: 'none' as const,
      gap: 4,
    }
  );
}

const PRESET_OPTIONS = PRESET_IDS.map((value) => ({
  value,
  label: themeInfo(value).label,
  desc: themeInfo(value).desc,
}));

function PresetPreview({ value }: { value: string }) {
  const i = themeInfo(value);
  return (
    <div className="preset-card-preview" data-frame={i.frame}>
      <div className="mini-header">
        <span className={`mini-specimen type-${i.type}`}>Aa</span>
        <span className="mini-line" />
      </div>
      <div className="mini-grid">
        <div className="mini-tile" />
        <div className="mini-tile" />
        <div className="mini-tile" />
      </div>
    </div>
  );
}

function PresetSpecs({ value }: { value: string }) {
  const i = themeInfo(value);
  const t = useAdminDictionary().settings.theme;
  return <span className="preset-card-specs">{t.presetSpecs(i.font, i.radius, i.frame)}</span>;
}

export default function ThemeSection({ settings, update, fieldErrors }: SectionProps) {
  const dict = useAdminDictionary();
  const t = dict.settings.theme;
  const v3 = dict.settings.editor.v3;

  const [currentMode, setCurrentMode] = useState<'dark' | 'light'>(() =>
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'light'
      ? 'light'
      : 'dark',
  );

  const toggleMode = (mode: 'dark' | 'light') => {
    setCurrentMode(mode);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', mode);
      localStorage.setItem('theme', mode);
    }
  };

  const theme = effectiveTheme(settings.theme);

  return (
    <div className="settings-panel theme-settings-panel v3-panel">
      <SplitSection
        num={v3.num.preset}
        title={t.preset}
        description={t.sub}
        keywords={`${t.preset} ${t.visitorMode} ${t.colorMode} studio minimal editorial classic noir monograph`}
      >
        <div className="v3-fields-2col">
          <div className="admin-field">
            <div className="v3-label-row">
              <label htmlFor="theme-visitor-default-mode">{t.visitorMode}</label>
              <InfoPopover id="theme-visitor-mode-hint" label={t.visitorMode}>
                <strong>{t.visitorMode}</strong>
                <span>{t.visitorModeHint}</span>
              </InfoPopover>
            </div>
            <select
              id="theme-visitor-default-mode"
              aria-label={t.visitorModeAria}
              aria-describedby="theme-visitor-mode-hint"
              value={settings.mode || 'dark'}
              onChange={(e) => update('mode', e.target.value)}
            >
              <option value="dark">{t.modeDark}</option>
              <option value="light">{t.modeLight}</option>
              <option value="auto">{t.modeAuto}</option>
            </select>
          </div>

          <div className="admin-field">
            <div className="v3-label-row">
              <span className="admin-field-label" style={{ marginBottom: 0 }}>
                {t.colorMode}
              </span>
              <InfoPopover id="theme-color-mode-hint" label={t.colorMode}>
                <strong>{t.colorMode}</strong>
                <span>
                  {rich(t.colorModeHint, {
                    editorial: <strong>Editorial</strong>,
                    minimal: <strong>Minimal</strong>,
                    classic: <strong>Classic</strong>,
                  })}
                </span>
              </InfoPopover>
            </div>
            <div className="segmented-control v3-seg-full">
              <button
                type="button"
                className={`segment-btn ${currentMode === 'light' ? 'active' : ''}`}
                onClick={() => toggleMode('light')}
              >
                <Icons.IconSun size={13} /> {t.lightMode}
              </button>
              <button
                type="button"
                className={`segment-btn ${currentMode === 'dark' ? 'active' : ''}`}
                onClick={() => toggleMode('dark')}
              >
                <Icons.IconMoon size={13} /> {t.darkMode}
              </button>
            </div>
          </div>
        </div>

        <OptionGrid
          label={t.preset}
          options={PRESET_OPTIONS}
          value={settings.theme?.preset || DEFAULT_PRESET}
          onSelect={(v) => update('theme.preset', v)}
          cardClassName="theme-preset-card"
          renderPreview={(o) => <PresetPreview value={o.value} />}
          renderSpecs={(o) => <PresetSpecs value={o.value} />}
          cardStyle={(o) => {
            const i = themeInfo(o.value);
            return {
              '--preset-accent': i.accent,
              '--preset-bg': i.bg,
              '--preset-tile': i.tile,
              '--preset-radius': `${i.radius}px`,
              '--preset-gap': `${i.gap}px`,
            } as CSSProperties;
          }}
        />
      </SplitSection>

      <SplitSection
        num={v3.num.accent}
        title={t.accentTitle}
        description={t.accentSub}
        keywords={`${t.accentTitle} hex color swatch studio red gold`}
      >
        <div className="v3-surface-box v3-accent-row">
          <div className="color-swatches-row">
            {SWATCHES.map((swatch) => {
              const isSelected = theme.accent.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  className={`color-swatch-btn ${isSelected ? 'active' : ''}`}
                  style={{ backgroundColor: swatch.hex }}
                  onClick={() => update('theme.accent', swatch.hex)}
                  title={t.swatches[swatch.name]}
                />
              );
            })}
          </div>
          <div className="v3-accent-controls">
            <div className="color-field">
              <input
                type="color"
                aria-label={t.accentAria}
                value={theme.accent}
                onChange={(e) => update('theme.accent', e.target.value)}
              />
              <input
                aria-label={t.accentHexAria}
                type="text"
                value={settings.theme?.accent || ''}
                onChange={(e) => update('theme.accent', e.target.value)}
                placeholder={theme.accent}
                aria-invalid={fieldErrors?.['theme.accent'] ? true : undefined}
                aria-describedby={fieldErrors?.['theme.accent'] ? 'theme-accent-error' : undefined}
              />
            </div>
            <span className="v3-mono-badge">
              <span
                className="v3-signal-dot"
                style={{ backgroundColor: theme.accent }}
                aria-hidden="true"
              />
              {v3.accentSignal}
            </span>
          </div>
        </div>
        <FieldError id="theme-accent-error" message={fieldErrors?.['theme.accent']} />
      </SplitSection>

      <SplitSection
        num={v3.num.framing}
        title={t.frameTitle}
        description={t.frameSub}
        keywords={`${t.frameTitle} ${t.photoFrame} ${t.heroStyle} ${t.albumCardStyle} ${t.slideLabelMode} passepartout shadow split fullbleed minimal stacked typographic mosaic cover acrylic slipcase slides`}
      >
        <OptionGrid
          label={t.photoFrame}
          options={toOptions(PHOTO_FRAMES, t.photoFrames)}
          value={theme.photoFrame}
          onSelect={(v) => update('theme.photoFrame', v)}
          cardClassName="frame-card"
          renderPreview={(o) => <PhotoFramePreview value={o.value} />}
        />

        <OptionGrid
          label={t.albumCardStyle}
          options={toOptions(ALBUM_CARD_STYLES, t.albumCardStyles)}
          value={theme.albumCardStyle ?? 'default'}
          onSelect={(v) => update('theme.albumCardStyle', v)}
          cardClassName="frame-card"
          renderPreview={(o) => <AlbumCardStylePreview value={o.value} />}
        />

        <div className="v3-surface-box" style={{ marginTop: '0.75rem' }}>
          <div className="v3-fields-2col">
            <div className="admin-field">
              <label htmlFor="theme-slide-label-mode">{t.slideLabelMode}</label>
              <select
                id="theme-slide-label-mode"
                value={theme.slideLabelMode ?? 'technical'}
                onChange={(e) => update('theme.slideLabelMode', e.target.value)}
              >
                {SLIDE_LABEL_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {t.slideLabelModes[mode].label}
                  </option>
                ))}
              </select>
              <p className="admin-field-hint">
                {t.slideLabelModes[theme.slideLabelMode ?? 'technical']?.desc}
              </p>
            </div>

            {(theme.slideLabelMode ?? 'technical') === 'custom' && (
              <div className="admin-field">
                <label htmlFor="theme-slide-label-text">{t.slideLabelText}</label>
                <input
                  id="theme-slide-label-text"
                  type="text"
                  maxLength={SLIDE_LABEL_MAX_LENGTH}
                  value={settings.theme?.slideLabelText ?? theme.slideLabelText ?? ''}
                  onChange={(e) => update('theme.slideLabelText', e.target.value)}
                  placeholder={t.slideLabelTextPlaceholder}
                />
                <p className="admin-field-hint">{t.slideLabelHint}</p>
              </div>
            )}
          </div>
        </div>

        <OptionGrid
          label={t.heroStyle}
          options={toOptions(HERO_STYLES, t.heroStyles)}
          value={theme.heroStyle}
          onSelect={(v) => update('theme.heroStyle', v)}
          cardClassName="hero-card"
          renderPreview={(o) => <HeroStylePreview value={o.value} />}
        />
      </SplitSection>

      <SplitSection
        num={v3.num.touches}
        title={t.lookTitle}
        description={t.lookSub}
        keywords={`${t.lookTitle} ${t.transitions} ${t.scrollToTop} ${t.grain} ${t.headerDot}`}
      >
        <div className="v3-bento-grid">
          <ToggleCard
            icon={<Icons.IconSparkles size={15} />}
            title={t.transitions}
            description={t.transitionsDesc}
            checked={settings.transitions !== false}
            onToggle={() => update('transitions', settings.transitions === false)}
          />
          <ToggleCard
            icon={<Icons.IconArrowUp size={15} />}
            title={t.scrollToTop}
            description={t.scrollToTopDesc}
            checked={settings.scrollToTop !== false}
            onToggle={() => update('scrollToTop', settings.scrollToTop === false)}
          />
          <ToggleCard
            icon={<Icons.IconFilm size={15} />}
            title={t.grain}
            description={t.grainDesc}
            checked={theme.grain}
            onToggle={() => update('theme.grain', !theme.grain)}
          />
          <ToggleCard
            icon={<Icons.IconTarget size={15} />}
            title={t.headerDot}
            description={t.headerDotDesc}
            checked={theme.headerDot}
            onToggle={() => update('theme.headerDot', !theme.headerDot)}
          />
        </div>
      </SplitSection>
    </div>
  );
}
