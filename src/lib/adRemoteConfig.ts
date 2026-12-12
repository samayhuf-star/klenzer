import { Platform } from 'react-native';
import { ADMOB_CAPS_DEFAULT, ADMOB_UNITS } from '../../admob.config';
import { ensureFirebaseReady } from './firebaseConfig';

export type AdCaps = {
  fullscreenIntervalMs: number;
  fullscreenSessionCap: number;
};

export type AdUnitIds = {
  banner: string;
  interstitial: string;
  rewarded: string;
  native: string;
  appOpen: string;
};

const DEFAULT_UNITS = (): AdUnitIds => {
  const p = Platform.OS === 'ios' ? 'ios' : 'android';
  return {
    banner: ADMOB_UNITS.banner[p],
    interstitial: ADMOB_UNITS.interstitial[p],
    rewarded: ADMOB_UNITS.rewarded[p],
    native: ADMOB_UNITS.native[p],
    appOpen: ADMOB_UNITS.appOpen[p],
  };
};

let cachedUnits: AdUnitIds | null = null;
let cachedCaps: AdCaps | null = null;

function parseIntSafe(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Loads AdMob unit IDs and caps from Firebase Remote Config when available. */
export async function loadAdRemoteConfig(): Promise<{ units: AdUnitIds; caps: AdCaps }> {
  if (cachedUnits && cachedCaps) return { units: cachedUnits, caps: cachedCaps };

  const defaults = { units: DEFAULT_UNITS(), caps: { ...ADMOB_CAPS_DEFAULT } };
  if (!(await ensureFirebaseReady())) {
    cachedUnits = defaults.units;
    cachedCaps = defaults.caps;
    return defaults;
  }

  try {
    const { getApp } = await import('@react-native-firebase/app');
    const { getRemoteConfig, fetchAndActivate, getString } = await import('@react-native-firebase/remote-config');
    const remote = getRemoteConfig(getApp());
    await fetchAndActivate(remote);
    const units: AdUnitIds = {
      banner: getString(remote, 'admob_banner_unit_id') || defaults.units.banner,
      interstitial: getString(remote, 'admob_interstitial_unit_id') || defaults.units.interstitial,
      rewarded: getString(remote, 'admob_rewarded_unit_id') || defaults.units.rewarded,
      native: getString(remote, 'admob_native_unit_id') || defaults.units.native,
      appOpen: getString(remote, 'admob_app_open_unit_id') || defaults.units.appOpen,
    };
    const caps: AdCaps = {
      fullscreenIntervalMs: parseIntSafe(getString(remote, 'admob_fullscreen_interval_ms'), ADMOB_CAPS_DEFAULT.fullscreenIntervalMs),
      fullscreenSessionCap: parseIntSafe(getString(remote, 'admob_fullscreen_session_cap'), ADMOB_CAPS_DEFAULT.fullscreenSessionCap),
    };
    cachedUnits = units;
    cachedCaps = caps;
    return { units, caps };
  } catch (e) {
    console.log('[klenzer-ads] remote config failed', e);
    cachedUnits = defaults.units;
    cachedCaps = defaults.caps;
    return defaults;
  }
}