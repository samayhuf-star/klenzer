import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { screenNameFromPath, trackScreenView } from '../lib/analytics';

/** Logs Firebase screen_view when the active route changes. */
export function AnalyticsNavigation() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname === last.current) return;
    last.current = pathname;
    const screen = screenNameFromPath(pathname);
    trackScreenView(screen).catch(() => {});
  }, [pathname]);

  return null;
}