'use client';

import { createContext, useContext, useId, type ReactNode } from 'react';
import * as Icons from '../Icons';
// Direct import from the theme module, not from '@/lib/config': the config
// index pulls in `fs` and cannot be bundled into a client component.
import { resolveTheme } from '@/lib/config/theme';
import type { SettingsYaml } from '@/lib/config/schema';
import type { Settings } from './types';
import { useAdminDictionary } from '../AdminI18n';

/** Live filter string from the SettingsEditor topbar; empty outside it (e.g. unit tests). */
export const SettingsFilterContext = createContext('');

export function useSettingsFilter() {
  return useContext(SettingsFilterContext);
}

/**
 * The message under an input whose value the site would ignore (`fieldErrors`).
 * Not a live region: it changes as you type, and announcing every keystroke
 * would drown the field itself. The input points at it with aria-describedby.
 */
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="admin-field-hint admin-field-hint--error">
      {message}
    </p>
  );
}

/**
 * Editorial Split-Row section (#v3): a 240px left column holding the Leica
 * mono index (`01 — IDENTITY`), title, and concise rationale, paired with a
 * right column containing bounded cards and fields.
 */
export function SplitSection({
  num,
  title,
  description,
  badge,
  keywords = '',
  children,
}: {
  num: string;
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  keywords?: string;
  children: ReactNode;
}) {
  const filter = useSettingsFilter().trim().toLowerCase();
  if (filter) {
    const haystack = `${num} ${typeof title === 'string' ? title : ''} ${
      typeof description === 'string' ? description : ''
    } ${keywords}`.toLowerCase();
    if (!haystack.includes(filter)) return null;
  }

  return (
    <section className="settings-split-row">
      <div className="settings-split-left">
        <span className="settings-split-num">{num}</span>
        <div className="settings-split-title-row">
          <h2 className="settings-split-title">{title}</h2>
          {badge}
        </div>
        {description && <p className="settings-split-desc">{description}</p>}
      </div>
      <div className="settings-split-right">{children}</div>
    </section>
  );
}

/**
 * Native popover (`popover="auto"`) for verbose contextual notes that would
 * otherwise clutter permanent form copy.
 */
export function InfoPopover({
  label,
  children,
  id,
}: {
  label: string;
  children: ReactNode;
  id?: string;
}) {
  const generatedId = useId();
  const popoverId = id ?? generatedId;
  const v3 = useAdminDictionary().settings.editor.v3;
  return (
    <span className="settings-info-wrap">
      <button
        type="button"
        className="settings-info-btn"
        popoverTarget={popoverId}
        aria-label={v3.moreInfo(label)}
      >
        ?
      </button>
      <div id={popoverId} popover="auto" className="settings-info-popover">
        {children}
      </div>
    </span>
  );
}

/**
 * One bento module tile in Settings → General: a toggleable top button (so
 * screen readers and tests query `role="button"` with `aria-pressed`) paired
 * with a non-nested `.v3-bento-foot` slot for module-owned sub-settings.
 */
export function ModuleCard({
  icon,
  title,
  routeTag,
  description,
  checked,
  onToggle,
  footer,
  dimFooterWhenOff = false,
}: {
  icon: ReactNode;
  title: string;
  routeTag?: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  footer?: ReactNode;
  dimFooterWhenOff?: boolean;
}) {
  return (
    <div className={`v3-bento-card${checked ? ' is-on' : ' is-off'}`}>
      <button type="button" className="v3-bento-toggle" onClick={onToggle} aria-pressed={checked}>
        <span className="v3-bento-head">
          <span className="v3-bento-title-row">
            <span className="v3-bento-icon">{icon}</span>
            <span className="v3-bento-title">{title}</span>
            {routeTag && <span className="v3-route-tag">{routeTag}</span>}
          </span>
          <span className="v3-bento-desc">{description}</span>
        </span>
        <span className={`switch-toggle switch-toggle--sm ${checked ? 'on' : ''}`}>
          <span className="switch-slider" />
        </span>
      </button>
      {footer && (
        <div className={`v3-bento-foot${!checked && dimFooterWhenOff ? ' is-dimmed' : ''}`}>
          {footer}
        </div>
      )}
    </div>
  );
}

/**
 * A switch inside a group panel. Deliberately lighter than a toggle card: these
 * are settings *of* the panel they sit in, and rendering them as peers of the
 * top-level cards is what hid the structure in the first place.
 */
export function SettingRow({
  title,
  description,
  checked,
  onToggle,
  disabled,
  hint,
  indented,
}: {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  /** A row whose parent switch is off — shown, but inert and explained. */
  disabled?: boolean;
  hint?: string;
  indented?: boolean;
}) {
  return (
    <button
      type="button"
      className={`setting-row${indented ? ' setting-row--indented' : ''}${
        disabled ? ' setting-row--disabled' : ''
      }`}
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={checked}
    >
      <span className="setting-row-info">
        <span className="setting-row-title">{title}</span>
        <span className="setting-row-desc">{description}</span>
        {hint && (
          <span className="setting-row-hint">
            <Icons.IconBan size={11} /> {hint}
          </span>
        )}
      </span>
      <span className={`switch-toggle switch-toggle--sm ${checked && !disabled ? 'on' : ''}`}>
        <span className="switch-slider" />
      </span>
    </button>
  );
}

/**
 * The theme as the site resolves it. A preset name the form does not know (a
 * hand-edited typo) falls back to the default instead of taking the panel down.
 */
export function effectiveTheme(raw: Settings['theme']) {
  try {
    return resolveTheme(raw as SettingsYaml['theme']);
  } catch {
    return resolveTheme(undefined);
  }
}
