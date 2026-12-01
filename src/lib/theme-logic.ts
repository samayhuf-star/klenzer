/** Pure Appearance logic (no React Native imports) so tests run in Node. */

/** What the user picked in Settings. "system" follows the phone's light or dark setting. */
export type ThemePref = 'system' | 'light' | 'dark';
export type Scheme = 'light' | 'dark';

export const THEME_PREF_KEY = 'klenzer.theme.v1';

/** Pure: which palette to show for a preference and the phone's current setting. */
export function resolveScheme(pref: ThemePref, system: string | null | undefined): Scheme {
  if (pref === 'light' || pref === 'dark') return pref;
  return system === 'dark' ? 'dark' : 'light';
}

export function parseThemePref(raw: string | null | undefined): ThemePref {
  return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
}
