import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

/**
 * Ai Klenzer palette: cool paper background, ink, and a blue primary.
 * `lime` is the light-blue highlight used on the navy hero so every screen
 * picks up the blue theme from one place. Extra tokens (coral, sky, track)
 * keep category colors distinct.
 *
 * There are two palettes with the same keys. Screens read the active one with
 * useColors() and build styles with makeStyles(), so a switch between light and
 * dark (from Settings, or from the phone when Appearance is "System") restyles
 * every screen at once. `navy` stays a dark surface in both palettes, so white
 * text on it is always readable.
 */
export const lightColors = {
  bg: '#F4F7FF',
  card: '#FFFFFF',
  ink: '#0B1020',
  ink2: '#4A5470',
  ink3: '#8A93AD',
  line: '#E0E7F5',
  mint: '#19E3B1',
  blue: '#2563EB',
  blueSoft: '#DBEAFE',
  mintSoft: '#DDFBF2',
  danger: '#F2455C',
  dangerSoft: '#FFE9EC',
  amber: '#FF9F1C',
  amberSoft: '#FFF1DB',
  violet: '#6366F1',
  violetSoft: '#E0E7FF',
  navy: '#0B1020',
  gold: '#C9A227',
  goldSoft: '#F3E6B0',
  track: '#D7E3F8',
  lime: '#93C5FD',
  limeSoft: '#DBEAFE',
  coral: '#F2664B',
  coralSoft: '#FDE7E1',
  sky: '#2A8BC2',
  skySoft: '#E1F0F8',
  green: '#0BAE86',
  /** Dim layer behind sheets and over photos. */
  scrim: 'rgba(11,16,32,0.45)',
};

export type Palette = typeof lightColors;

export const darkColors: Palette = {
  bg: '#070A14',
  card: '#121A2E',
  ink: '#EEF2FF',
  ink2: '#B3BDD8',
  ink3: '#7F8AA8',
  line: '#24304C',
  mint: '#19E3B1',
  blue: '#4F8BFF',
  blueSoft: '#17284D',
  mintSoft: '#0D3329',
  danger: '#FF5A70',
  dangerSoft: '#3D1520',
  amber: '#FFAA33',
  amberSoft: '#3A2A10',
  violet: '#8B8EFF',
  violetSoft: '#22245A',
  navy: '#17213F',
  gold: '#E0BC45',
  goldSoft: '#3A3214',
  track: '#24304C',
  lime: '#93C5FD',
  limeSoft: '#17284D',
  coral: '#FF7A5E',
  coralSoft: '#3D1C14',
  sky: '#4FB0E6',
  skySoft: '#0F2A3D',
  green: '#22C79C',
  scrim: 'rgba(0,0,0,0.6)',
};

/** Kept for code that runs outside React (notifications, logic). Screens use useColors(). */
export const colors = lightColors;

export const fonts = {
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semi: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'Fraunces_700Bold',
};

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };

export const shadow = {
  shadowColor: '#1E3A8A',
  shadowOpacity: 0.08,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
} as const;

export { parseThemePref, resolveScheme, THEME_PREF_KEY, type Scheme, type ThemePref } from './lib/theme-logic';
import { parseThemePref, resolveScheme, THEME_PREF_KEY, type Scheme, type ThemePref } from './lib/theme-logic';

type ThemeValue = { scheme: Scheme; colors: Palette; pref: ThemePref; setPref: (p: ThemePref) => void };

const ThemeContext = createContext<ThemeValue>({ scheme: 'light', colors: lightColors, pref: 'system', setPref: () => {} });

/**
 * Loads the saved Appearance choice before rendering its children (the native splash stays up
 * for that moment), so the first frame is already in the right colors.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(THEME_PREF_KEY)
      .then((raw) => setPrefState(parseThemePref(raw)))
      .catch(() => setPrefState('system'));
  }, []);
  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    AsyncStorage.setItem(THEME_PREF_KEY, p).catch(() => {});
  }, []);
  const value = useMemo<ThemeValue>(() => {
    const scheme = resolveScheme(pref ?? 'system', system);
    return { scheme, colors: scheme === 'dark' ? darkColors : lightColors, pref: pref ?? 'system', setPref };
  }, [pref, system, setPref]);
  if (pref === null) return null;
  return createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}

export function useColors(): Palette {
  return useContext(ThemeContext).colors;
}

/**
 * Build a screen's styles from the active palette. Both versions are made once and cached,
 * so switching themes costs nothing after the first time.
 */
export function makeStyles<T>(build: (c: Palette, scheme: Scheme) => T): () => T {
  const cache: Partial<Record<Scheme, T>> = {};
  return function useStyles(): T {
    const { scheme, colors: c } = useContext(ThemeContext);
    return (cache[scheme] ??= build(c, scheme));
  };
}
