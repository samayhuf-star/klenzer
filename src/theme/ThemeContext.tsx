import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, ViewStyle } from 'react-native';
import { track } from '../lib/analytics';
import { cue } from '../lib/feedback';
import { AppTheme, DEFAULT_THEME_ID, nextThemeId, parseThemeId, THEME_ORDER, THEME_STORAGE_KEY, ThemeId, ThemePalette, THEMES } from './palettes';

type ThemeContextValue = {
  theme: AppTheme;
  /** Shortcut for theme.palette. */
  colors: ThemePalette;
  isDark: boolean;
  themeId: ThemeId;
  /** All themes in cycle order, for pickers. */
  themes: readonly AppTheme[];
  setTheme: (id: ThemeId) => void;
  /** One-tap helper: advance to the next theme (persisted) with a selection haptic. */
  cycleTheme: () => ThemeId;
  /** True once the saved choice has been read, so first paint does not flash the wrong theme. */
  hydrated: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((raw) => {
        if (alive && raw) setThemeId(parseThemeId(raw));
      })
      .catch(() => {})
      .finally(() => alive && setHydrated(true));
    return () => {
      alive = false;
    };
  }, []);

  const setTheme = useCallback((id: ThemeId) => {
    if (id !== themeId) {
      // Theme switch moment: soft haptic + tick sound, and the funnel event.
      cue('theme_switch');
      void track.themeChanged(id);
    }
    setThemeId(id);
    AsyncStorage.setItem(THEME_STORAGE_KEY, id).catch(() => {});
  }, [themeId]);

  const cycleTheme = useCallback(() => {
    const next = nextThemeId(themeId);
    setTheme(next);
    return next;
  }, [themeId, setTheme]);

  const value = useMemo<ThemeContextValue>(() => {
    const theme = THEMES[themeId];
    return {
      theme,
      colors: theme.palette,
      isDark: theme.isDark,
      themeId,
      themes: THEME_ORDER.map((id) => THEMES[id]),
      setTheme,
      cycleTheme,
      hydrated,
    };
  }, [themeId, setTheme, cycleTheme, hydrated]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

/** Palette only. Most components need nothing else. */
export function useColors(): ThemePalette {
  return useTheme().colors;
}

/** Soft elevation that adapts: dark themes use a tinted glow, light themes a cool drop shadow. */
export function useElevation(level: 'card' | 'raised' = 'card'): ViewStyle {
  const { isDark, colors } = useTheme();
  if (isDark) {
    return { shadowColor: '#000', shadowOpacity: level === 'raised' ? 0.5 : 0.35, shadowRadius: level === 'raised' ? 24 : 14, shadowOffset: { width: 0, height: level === 'raised' ? 12 : 6 }, elevation: level === 'raised' ? 8 : 4, borderColor: colors.cardBorder };
  }
  return { shadowColor: '#0B1220', shadowOpacity: level === 'raised' ? 0.14 : 0.07, shadowRadius: level === 'raised' ? 26 : 16, shadowOffset: { width: 0, height: level === 'raised' ? 12 : 6 }, elevation: level === 'raised' ? 6 : 2, borderColor: colors.cardBorder };
}

// ---- Accessibility: Reduce Motion ------------------------------------------------------------

const ReduceMotionContext = createContext(false);

/** Tracks the system Reduce Motion setting and keeps it live. */
export function ReduceMotionProvider({ children }: { children: ReactNode }) {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduce(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return <ReduceMotionContext.Provider value={reduce}>{children}</ReduceMotionContext.Provider>;
}

/** True when animations should become cross-fades or be skipped. */
export function useReduceMotion(): boolean {
  return useContext(ReduceMotionContext);
}

/** Announce a message to VoiceOver / TalkBack (e.g. theme changed). */
export function announce(message: string) {
  if (Platform.OS === 'web') return;
  AccessibilityInfo.announceForAccessibility(message);
}
