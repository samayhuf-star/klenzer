/**
 * Klenzer v2 design tokens. Pure data (no React Native imports) so tests can import it in Node.
 * Mirrors the three approved themes: Midnight Pulse Dark (default), Electric Azure Light, Emerald Mint Light.
 */

export type ThemeId = 'midnight' | 'azure' | 'emerald';

export type Gradient2 = readonly [string, string];
export type Gradient3 = readonly [string, string, string];

export type ThemePalette = {
  /** App canvas. */
  bg: string;
  /** Curved top hero card on Home. */
  hero: string;
  heroBorder: string;
  /** Standard card / glass card. */
  card: string;
  cardBorder: string;
  /** Slightly raised row inside a card or hero. */
  row: string;
  /** Floating dock and sheet surfaces. */
  dock: string;
  /** Text. text/text2/text3 all meet WCAG AA (4.5:1) on bg, card and hero. */
  text: string;
  text2: string;
  text3: string;
  /** Hairlines and unfilled progress tracks. */
  line: string;
  track: string;
  /** Solid accent used for links, selected state, small icons. AA on bg and card. */
  accent: string;
  accentSoft: string;
  /** Brand ring gradient (decorative glow, not text background). */
  ring: Gradient3;
  /** Text-safe fill gradient for primary buttons. White text is AA on both stops. */
  cta: Gradient2;
  onCta: string;
  /** Glow colour for the Smart Cleaning pill and the ring. */
  glow: string;
  /** Semantic tints. Each `*` is AA as text/icon on card, `*Soft` is its badge background. */
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  violet: string;
  violetSoft: string;
  info: string;
  infoSoft: string;
  /** Scrim used over photos so white caption text stays readable. */
  scrim: string;
};

export type AppTheme = {
  id: ThemeId;
  name: string;
  isDark: boolean;
  /** expo-status-bar style: light icons on dark themes. */
  statusBar: 'light' | 'dark';
  /** Three swatches for the picker (canvas, surface, accent). */
  swatches: readonly [string, string, string];
  palette: ThemePalette;
};

const midnight: AppTheme = {
  id: 'midnight',
  name: 'Midnight Pulse',
  isDark: true,
  statusBar: 'light',
  swatches: ['#070A16', '#11172D', '#7C3AED'],
  palette: {
    bg: '#070A16',
    hero: '#11172D',
    heroBorder: 'rgba(255,255,255,0.08)',
    card: '#131A33',
    cardBorder: 'rgba(255,255,255,0.08)',
    row: 'rgba(255,255,255,0.05)',
    dock: 'rgba(19,26,51,0.94)',
    text: '#F4F6FF',
    text2: '#B6BFDA',
    text3: '#8E98B8',
    line: 'rgba(255,255,255,0.10)',
    track: 'rgba(255,255,255,0.10)',
    accent: '#22D3EE',
    accentSoft: 'rgba(34,211,238,0.14)',
    ring: ['#7C3AED', '#3B82F6', '#06B6D4'],
    cta: ['#6D28D9', '#0E7490'],
    onCta: '#FFFFFF',
    glow: '#06B6D4',
    success: '#34D399',
    successSoft: 'rgba(52,211,153,0.14)',
    warning: '#FBBF24',
    warningSoft: 'rgba(251,191,36,0.14)',
    danger: '#F87171',
    dangerSoft: 'rgba(248,113,113,0.16)',
    violet: '#A78BFA',
    violetSoft: 'rgba(167,139,250,0.16)',
    info: '#60A5FA',
    infoSoft: 'rgba(96,165,250,0.16)',
    scrim: 'rgba(7,10,22,0.78)',
  },
};

const azure: AppTheme = {
  id: 'azure',
  name: 'Electric Azure',
  isDark: false,
  statusBar: 'dark',
  swatches: ['#EEF3FB', '#FFFFFF', '#00A8FF'],
  palette: {
    bg: '#EEF3FB',
    hero: '#FFFFFF',
    heroBorder: 'rgba(11,18,32,0.06)',
    card: '#FFFFFF',
    cardBorder: 'rgba(11,18,32,0.06)',
    row: '#F1F5FC',
    dock: 'rgba(255,255,255,0.94)',
    text: '#0B1220',
    text2: '#3B4558',
    text3: '#5B6577',
    line: 'rgba(11,18,32,0.10)',
    track: '#DDE5F2',
    accent: '#0057FF',
    accentSoft: '#E5EEFF',
    ring: ['#00A8FF', '#0072FF', '#0057FF'],
    cta: ['#0070E0', '#0057FF'],
    onCta: '#FFFFFF',
    glow: '#0072FF',
    success: '#007A5A',
    successSoft: '#E3F6EE',
    warning: '#B45309',
    warningSoft: '#FFF1DB',
    danger: '#B91C1C',
    dangerSoft: '#FDE8E8',
    violet: '#6D28D9',
    violetSoft: '#EFE9FD',
    info: '#0057FF',
    infoSoft: '#E5EEFF',
    scrim: 'rgba(11,18,32,0.72)',
  },
};

const emerald: AppTheme = {
  id: 'emerald',
  name: 'Emerald Mint',
  isDark: false,
  statusBar: 'dark',
  swatches: ['#EDF6F3', '#FFFFFF', '#00C48C'],
  palette: {
    bg: '#EDF6F3',
    hero: '#FFFFFF',
    heroBorder: 'rgba(11,18,32,0.06)',
    card: '#FFFFFF',
    cardBorder: 'rgba(11,18,32,0.06)',
    row: '#F1F8F5',
    dock: 'rgba(255,255,255,0.94)',
    text: '#0B1220',
    text2: '#3B4558',
    text3: '#4B5565',
    line: 'rgba(11,18,32,0.10)',
    track: '#D5E7E1',
    accent: '#007A5A',
    accentSoft: '#DDF3EB',
    ring: ['#00C48C', '#14B8A6', '#0D9488'],
    cta: ['#007F63', '#0D7A70'],
    onCta: '#FFFFFF',
    glow: '#00C48C',
    success: '#007A5A',
    successSoft: '#DDF3EB',
    warning: '#B45309',
    warningSoft: '#FFF1DB',
    danger: '#B91C1C',
    dangerSoft: '#FDE8E8',
    violet: '#6D28D9',
    violetSoft: '#EFE9FD',
    info: '#0369A1',
    infoSoft: '#E0F2FE',
    scrim: 'rgba(11,18,32,0.72)',
  },
};

/** Cycle order for the 1-tap palette button. */
export const THEME_ORDER: readonly ThemeId[] = ['midnight', 'azure', 'emerald'];
export const DEFAULT_THEME_ID: ThemeId = 'midnight';
export const THEME_STORAGE_KEY = 'klenzer.theme.v2';

export const THEMES: Record<ThemeId, AppTheme> = { midnight, azure, emerald };

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && (THEME_ORDER as readonly string[]).includes(v);
}

export function parseThemeId(raw: string | null | undefined): ThemeId {
  return isThemeId(raw) ? raw : DEFAULT_THEME_ID;
}

export function nextThemeId(current: ThemeId): ThemeId {
  const i = THEME_ORDER.indexOf(current);
  return THEME_ORDER[(i + 1) % THEME_ORDER.length];
}

/** Metadata for pickers and analytics, without palette internals. */
export function themeMeta(id: ThemeId) {
  const t = THEMES[id];
  return { id: t.id, name: t.name, isDark: t.isDark, statusBar: t.statusBar, swatches: t.swatches };
}

/** WCAG relative luminance contrast for two #RRGGBB colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
