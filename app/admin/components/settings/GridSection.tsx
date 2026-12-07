'use client';

import OptionGrid, { toOptions } from '../fields/OptionGrid';
import {
  PHOTO_GRID_COLUMNS_MAX,
  PHOTO_GRID_COLUMNS_MIN,
  PHOTO_GRID_GAP_MAX,
} from '@/lib/config/schema';
import { FieldError, SplitSection } from './fields';
import type { SectionProps } from './types';
import { useAdminDictionary } from '../AdminI18n';
import { PHOTO_LAYOUTS } from '@/lib/admin/layouts';

const ASPECT_RATIOS = ['1', '3/2', '2/3', '16/9', 'auto'];

function LayoutPreview({ value }: { value: string }) {
  return (
    <div className="grid-card-preview">
      <div className={`mini-layout-demo layout-demo-${value}`}>
        {value === 'masonry' && (
          <div className="demo-masonry-col-group">
            <div className="demo-col">
              <div className="demo-tile h-high" />
              <div className="demo-tile h-low" />
            </div>
            <div className="demo-col">
              <div className="demo-tile h-low" />
              <div className="demo-tile h-high" />
            </div>
            <div className="demo-col">
              <div className="demo-tile h-med" />
              <div className="demo-tile h-med" />
            </div>
          </div>
        )}
        {value === 'uniform' && (
          <div className="demo-uniform-grid">
            <div className="demo-tile" />
            <div className="demo-tile" />
            <div className="demo-tile" />
            <div className="demo-tile" />
            <div className="demo-tile" />
            <div className="demo-tile" />
          </div>
        )}
        {value === 'showcase' && (
          <div className="demo-showcase-grid">
            <div className="demo-tile demo-hero" />
            <div className="demo-col">
              <div className="demo-tile" />
              <div className="demo-tile" />
            </div>
          </div>
        )}
        {value === 'filmstrip' && (
          <div className="demo-filmstrip-row">
            <div className="demo-tile strip" />
            <div className="demo-tile strip" />
            <div className="demo-tile strip" />
          </div>
        )}
        {value === 'editorial-flow' && (
          <div className="demo-editorial-flow">
            <div className="demo-tile wide" />
            <div className="demo-row">
              <div className="demo-tile" />
              <div className="demo-tile" />
            </div>
          </div>
        )}
        {value === 'justified' && (
          <div className="demo-editorial-flow">
            <div className="demo-row">
              <div className="demo-tile wide" />
              <div className="demo-tile" />
            </div>
            <div className="demo-row">
              <div className="demo-tile" />
              <div className="demo-tile wide" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function AspectRatioPreview({ value }: { value: string }) {
  return (
    <div className="ratio-card-preview">
      <div className={`mini-aspect-box ratio-${value.replace('/', '-')}`}>
        <div className="mini-aspect-inner" />
      </div>
    </div>
  );
}

export default function GridSection({ settings, update, fieldErrors }: SectionProps) {
  const dict = useAdminDictionary();
  const t = dict.settings.grid;
  const v3 = dict.settings.editor.v3;

  const cols = settings.grid?.columns ?? 3;
  const gap = settings.grid?.gap ?? 12;
  const previewCols = Math.min(PHOTO_GRID_COLUMNS_MAX, Math.max(PHOTO_GRID_COLUMNS_MIN, cols));
  const previewGap = Math.max(2, Math.min(24, Math.round(gap / 2)));

  return (
    <div className="settings-panel v3-panel">
      <SplitSection
        num={v3.num.layout}
        title={t.layout}
        description={t.sub}
        keywords={`${t.layout} masonry uniform showcase filmstrip editorial-flow justified`}
      >
        <OptionGrid
          label={t.layout}
          options={toOptions(PHOTO_LAYOUTS, dict.common.layouts)}
          value={settings.grid?.layout || 'masonry'}
          onSelect={(v) => update('grid.layout', v)}
          cardClassName="grid-layout-card"
          renderPreview={(o) => <LayoutPreview value={o.value} />}
        />
      </SplitSection>

      <SplitSection
        num={v3.num.proportion}
        title={t.aspectRatio}
        description={t.aspectRatios.auto.desc}
        keywords={`${t.aspectRatio} 1:1 3:2 2:3 16:9 auto square landscape portrait`}
      >
        <OptionGrid
          label={t.aspectRatio}
          options={toOptions(ASPECT_RATIOS, t.aspectRatios)}
          value={settings.grid?.aspectRatio || '1'}
          onSelect={(v) => update('grid.aspectRatio', v)}
          cardClassName="ratio-card"
          renderPreview={(o) => <AspectRatioPreview value={o.value} />}
        />
      </SplitSection>

      <SplitSection
        num={v3.num.density}
        title={t.spacingTitle}
        description={t.spacingSub}
        keywords={`${t.spacingTitle} ${t.gap} columns spacing`}
      >
        <div className="v3-fields-2col">
          <div className="v3-surface-box v3-density-controls">
            <div className="admin-field v3-compact-field">
              <label htmlFor="grid-columns">
                {t.columns(PHOTO_GRID_COLUMNS_MIN, PHOTO_GRID_COLUMNS_MAX)}
              </label>
              <div className="v3-slider-input-row">
                <input
                  type="range"
                  aria-hidden="true"
                  tabIndex={-1}
                  min={PHOTO_GRID_COLUMNS_MIN}
                  max={PHOTO_GRID_COLUMNS_MAX}
                  value={previewCols}
                  onChange={(e) => update('grid.columns', parseInt(e.target.value, 10))}
                />
                <input
                  id="grid-columns"
                  type="number"
                  min={PHOTO_GRID_COLUMNS_MIN}
                  max={PHOTO_GRID_COLUMNS_MAX}
                  value={cols}
                  onChange={(e) => update('grid.columns', parseInt(e.target.value, 10) || 3)}
                  aria-invalid={fieldErrors?.['grid.columns'] ? true : undefined}
                  aria-describedby={
                    fieldErrors?.['grid.columns'] ? 'grid-columns-error' : undefined
                  }
                />
              </div>
              <FieldError id="grid-columns-error" message={fieldErrors?.['grid.columns']} />
            </div>

            <div className="admin-field v3-compact-field">
              <label htmlFor="grid-gap-spacing">{t.gap}</label>
              <div className="v3-slider-input-row">
                <input
                  type="range"
                  aria-hidden="true"
                  tabIndex={-1}
                  min={0}
                  max={PHOTO_GRID_GAP_MAX}
                  step={2}
                  value={Math.min(PHOTO_GRID_GAP_MAX, Math.max(0, gap))}
                  onChange={(e) => update('grid.gap', parseInt(e.target.value, 10))}
                />
                <input
                  id="grid-gap-spacing"
                  type="number"
                  min={0}
                  max={PHOTO_GRID_GAP_MAX}
                  value={gap}
                  onChange={(e) => update('grid.gap', parseInt(e.target.value, 10) || 0)}
                  aria-invalid={fieldErrors?.['grid.gap'] ? true : undefined}
                  aria-describedby={fieldErrors?.['grid.gap'] ? 'grid-gap-error' : undefined}
                />
              </div>
              <FieldError id="grid-gap-error" message={fieldErrors?.['grid.gap']} />
            </div>
          </div>

          <div className="v3-grid-live-wrap">
            <span className="v3-grid-live-label">{v3.liveGridPreview}</span>
            <div
              className="v3-grid-live-stage"
              style={{
                gridTemplateColumns: `repeat(${previewCols}, minmax(0, 1fr))`,
                gap: `${previewGap}px`,
              }}
              aria-hidden="true"
            >
              {Array.from({ length: Math.max(previewCols * 2, 4) }).map((_, idx) => (
                <div key={idx} className="v3-grid-live-tile" />
              ))}
            </div>
          </div>
        </div>
      </SplitSection>
    </div>
  );
}
