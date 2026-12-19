import AsyncStorage from '@react-native-async-storage/async-storage';

/** Firebase Remote Config win-back offers, with safe defaults when Remote Config is unavailable. */
export type WinbackOffer = {
  enabled: boolean;
  /** Which paywall copy variant to show. */
  headline: string;
  /** Discount label shown as a pill, e.g. "50% off first year". Empty = none. */
  badge: string;
  /** Days of inactivity before the offer is eligible. */
  afterInactiveDays: number;
  /** Offering / promo identifier configured in RevenueCat / the store. */
  offerId: string;
};

export const WINBACK_DEFAULTS: WinbackOffer = {
  enabled: false,
  headline: 'Welcome back',
  badge: '',
  afterInactiveDays: 14,
  offerId: '',
};

export const WINBACK_KEYS = {
  enabled: 'winback_enabled',
  headline: 'winback_headline',
  badge: 'winback_badge',
  afterInactiveDays: 'winback_after_inactive_days',
  offerId: 'winback_offer_id',
} as const;

export function parseWinback(get: (key: string) => string | undefined | null): WinbackOffer {
  const d = WINBACK_DEFAULTS;
  const flag = (get(WINBACK_KEYS.enabled) ?? '').toString().toLowerCase();
  const days = Number(get(WINBACK_KEYS.afterInactiveDays));
  return {
    enabled: flag === 'true' || flag === '1',
    headline: (get(WINBACK_KEYS.headline) || d.headline).slice(0, 60),
    badge: (get(WINBACK_KEYS.badge) || d.badge).slice(0, 40),
    afterInactiveDays: Number.isFinite(days) && days > 0 ? Math.min(365, Math.floor(days)) : d.afterInactiveDays,
    offerId: (get(WINBACK_KEYS.offerId) || d.offerId).slice(0, 80),
  };
}

export function winbackEligible(o: WinbackOffer, daysInactive: number, isPro: boolean): boolean {
  return o.enabled && !isPro && daysInactive >= o.afterInactiveDays;
}

export async function loadWinbackOffer(): Promise<WinbackOffer> {
  try {
    const { ensureFirebaseReady } = await import('./firebaseConfig');
    if (!(await ensureFirebaseReady())) return WINBACK_DEFAULTS;
    const { getApp } = await import('@react-native-firebase/app');
    const rc = await import('@react-native-firebase/remote-config');
    const remote = rc.getRemoteConfig(getApp());
    remote.defaultConfig = {
      [WINBACK_KEYS.enabled]: 'false',
      [WINBACK_KEYS.headline]: WINBACK_DEFAULTS.headline,
      [WINBACK_KEYS.badge]: '',
      [WINBACK_KEYS.afterInactiveDays]: String(WINBACK_DEFAULTS.afterInactiveDays),
      [WINBACK_KEYS.offerId]: '',
    };
    await rc.fetchAndActivate(remote);
    return parseWinback((k) => rc.getString(remote, k));
  } catch {
    return WINBACK_DEFAULTS;
  }
}

// ---- Inactivity tracking (days away at the moment this launch began) ------------------------------

const LAST_ACTIVE_KEY = 'klenzer.lastActive.v1';
const INSTALLED_KEY = 'klenzer.installedAt.v1';
let inactiveDaysAtLaunch = 0;
let installedAtMs = 0;

/** Call once at launch: remembers how long the person was away, then stamps "now". */
export async function markLaunch(now = Date.now()): Promise<number> {
  try {
    const prev = Number(await AsyncStorage.getItem(LAST_ACTIVE_KEY)) || 0;
    inactiveDaysAtLaunch = prev ? Math.max(0, Math.floor((now - prev) / 86400000)) : 0;
    await AsyncStorage.setItem(LAST_ACTIVE_KEY, String(now));
    const inst = Number(await AsyncStorage.getItem(INSTALLED_KEY)) || 0;
    installedAtMs = inst || now;
    if (!inst) await AsyncStorage.setItem(INSTALLED_KEY, String(now));
  } catch {}
  return inactiveDaysAtLaunch;
}

export function getInactiveDaysAtLaunch(): number {
  return inactiveDaysAtLaunch;
}

/** Whole days since the first launch recorded by this build (0 until markLaunch has run). */
export function daysSinceInstall(now = Date.now()): number {
  return installedAtMs ? Math.max(0, (now - installedAtMs) / 86400000) : 0;
}
