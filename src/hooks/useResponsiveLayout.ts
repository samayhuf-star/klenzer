import { useEffect, useRef } from 'react';
import { BackHandler, Platform, useWindowDimensions } from 'react-native';
import { computeLayout, ResponsiveLayout } from '../lib/responsiveLayout';

export type { ResponsiveLayout };

export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  return computeLayout(width, height);
}

/**
 * Hardware-keyboard Escape (iPad Magic Keyboard, Mac "Designed for iPad", web) calls `onEscape`.
 * Android's back key is handled too. React Native has no cross-platform key API on iOS, so the native
 * path is feature-detected and silently does nothing where unsupported.
 */
export function useEscapeKey(onEscape: (() => void) | null | undefined, enabled = true): void {
  const ref = useRef(onEscape);
  useEffect(() => {
    ref.current = onEscape;
  });
  const active = !!onEscape && enabled;
  useEffect(() => {
    if (!active) return;
    const fire = () => ref.current?.();
    const cleanups: (() => void)[] = [];
    try {
      const g = globalThis as unknown as { addEventListener?: (t: string, f: (e: { key?: string }) => void) => void; removeEventListener?: (t: string, f: (e: { key?: string }) => void) => void };
      if (typeof g.addEventListener === 'function' && typeof g.removeEventListener === 'function') {
        const handler = (e: { key?: string }) => {
          if (e?.key === 'Escape') fire();
        };
        g.addEventListener('keydown', handler);
        cleanups.push(() => g.removeEventListener?.('keydown', handler));
      }
    } catch {}
    if (Platform.OS === 'android') {
      try {
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
          fire();
          return true;
        });
        cleanups.push(() => sub.remove());
      } catch {}
    }
    return () => cleanups.forEach((c) => c());
  }, [active]);
}

/** True when a pointer (mouse/trackpad) is plausible: web, iPad and Mac windows. Used only to decide hover affordances. */
export const supportsPointer = Platform.OS === 'web' || (Platform.OS === 'ios' && Platform.isPad === true);
