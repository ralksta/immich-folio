import { describe, it, expect } from 'vitest';
import {
  resolveTheme,
  VALID_ALBUM_CARD_STYLES,
  VALID_SLIDE_LABEL_MODES,
  SLIDE_LABEL_MAX_LENGTH,
} from '@/lib/config/theme';

describe('albumCardStyle & photographer presets', () => {
  it('defaults existing presets to flat album cards and technical slide labels', () => {
    const theme = resolveTheme('studio-modern');
    expect(theme.albumCardStyle).toBe('default');
    expect(theme.slideLabelMode).toBe('technical');
    expect(theme.slideLabelText).toBeUndefined();
  });

  it('resolves atelier and darkroom presets with their signature card styles', () => {
    const atelier = resolveTheme('atelier');
    expect(atelier.preset).toBe('atelier');
    expect(atelier.albumCardStyle).toBe('acrylic-stack');

    const darkroom = resolveTheme('darkroom');
    expect(darkroom.preset).toBe('darkroom');
    expect(darkroom.albumCardStyle).toBe('slides');
    expect(darkroom.grain).toBe(true);
  });

  it('accepts every valid albumCardStyle and falls back on invalid values', () => {
    for (const style of VALID_ALBUM_CARD_STYLES) {
      expect(resolveTheme({ preset: 'studio-modern', albumCardStyle: style }).albumCardStyle).toBe(
        style,
      );
    }
    expect(resolveTheme({ preset: 'atelier', albumCardStyle: 'not-a-style' }).albumCardStyle).toBe(
      'acrylic-stack',
    );
  });

  it('accepts every valid slideLabelMode and trims/clamps slideLabelText', () => {
    for (const mode of VALID_SLIDE_LABEL_MODES) {
      expect(resolveTheme({ slideLabelMode: mode }).slideLabelMode).toBe(mode);
    }
    expect(resolveTheme({ slideLabelMode: 'invalid' }).slideLabelMode).toBe('technical');

    const longText = '  ' + 'A'.repeat(SLIDE_LABEL_MAX_LENGTH + 15) + '  ';
    expect(
      resolveTheme({ slideLabelMode: 'custom', slideLabelText: longText }).slideLabelText,
    ).toBe('A'.repeat(SLIDE_LABEL_MAX_LENGTH));
    expect(resolveTheme({ slideLabelText: '   ' }).slideLabelText).toBeUndefined();
  });
});
