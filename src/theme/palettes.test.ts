import { contrastRatio, DEFAULT_THEME_ID, nextThemeId, parseThemeId, THEME_ORDER, THEMES, themeMeta } from './palettes';

describe('theme tokens', () => {
  it('defaults to Midnight Pulse and cycles through all three themes', () => {
    expect(DEFAULT_THEME_ID).toBe('midnight');
    expect(THEME_ORDER).toEqual(['midnight', 'azure', 'emerald']);
    expect(nextThemeId('midnight')).toBe('azure');
    expect(nextThemeId('azure')).toBe('emerald');
    expect(nextThemeId('emerald')).toBe('midnight');
  });

  it('falls back to the default for unknown stored values', () => {
    expect(parseThemeId(null)).toBe('midnight');
    expect(parseThemeId('nope')).toBe('midnight');
    expect(parseThemeId('emerald')).toBe('emerald');
  });

  it('matches the approved canvas, surface and brand colours', () => {
    expect(THEMES.midnight.palette.bg).toBe('#070A16');
    expect(THEMES.midnight.palette.hero).toBe('#11172D');
    expect(THEMES.midnight.palette.card).toBe('#131A33');
    expect(THEMES.midnight.palette.ring[0]).toBe('#7C3AED');
    expect(THEMES.midnight.palette.ring[2]).toBe('#06B6D4');
    expect(THEMES.azure.palette.bg).toBe('#EEF3FB');
    expect(THEMES.azure.palette.ring[0]).toBe('#00A8FF');
    expect(THEMES.azure.palette.ring[2]).toBe('#0057FF');
    expect(THEMES.emerald.palette.bg).toBe('#EDF6F3');
    expect(THEMES.emerald.palette.ring[0]).toBe('#00C48C');
    expect(THEMES.emerald.palette.ring[2]).toBe('#0D9488');
    expect(THEMES.azure.palette.card).toBe('#FFFFFF');
  });

  it('exposes metadata', () => {
    expect(themeMeta('midnight')).toMatchObject({ isDark: true, statusBar: 'light' });
    expect(themeMeta('azure')).toMatchObject({ isDark: false, statusBar: 'dark' });
  });
});

describe('WCAG contrast', () => {
  for (const id of THEME_ORDER) {
    const { palette: p } = THEMES[id];
    it(`${id}: text is AA on canvas, card and hero`, () => {
      for (const surface of [p.bg, p.card, p.hero]) {
        expect(contrastRatio(p.text, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.text2, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.text3, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.accent, surface)).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${id}: semantic colours are AA on the card`, () => {
      for (const c of [p.success, p.warning, p.danger, p.violet, p.info]) {
        expect(contrastRatio(c, p.card)).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${id}: button label is AA on both CTA stops`, () => {
      for (const stop of p.cta) expect(contrastRatio(p.onCta, stop)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
