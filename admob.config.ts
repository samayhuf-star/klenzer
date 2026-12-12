/**
 * Google AdMob unit IDs. Defaults are official Google test units — replace with production IDs before release.
 * Remote Config keys (see `src/lib/adRemoteConfig.ts`) can override these at runtime.
 */
export const ADMOB_APP_IDS = {
  /** TEST — replace with real */
  ios: 'ca-app-pub-3940256099942544~1458002511',
  /** TEST — replace with real */
  android: 'ca-app-pub-3940256099942544~3347511713',
} as const;

export const ADMOB_UNITS = {
  banner: {
    /** TEST — replace with real */
    ios: 'ca-app-pub-3940256099942544/2934735716',
    /** TEST — replace with real */
    android: 'ca-app-pub-3940256099942544/6300978111',
  },
  interstitial: {
    /** TEST — replace with real */
    ios: 'ca-app-pub-3940256099942544/4411468910',
    /** TEST — replace with real */
    android: 'ca-app-pub-3940256099942544/1033173712',
  },
  rewarded: {
    /** TEST — replace with real */
    ios: 'ca-app-pub-3940256099942544/1712485313',
    /** TEST — replace with real */
    android: 'ca-app-pub-3940256099942544/5224354917',
  },
  native: {
    /** TEST — replace with real */
    ios: 'ca-app-pub-3940256099942544/3986624511',
    /** TEST — replace with real */
    android: 'ca-app-pub-3940256099942544/2247696110',
  },
  appOpen: {
    /** TEST — replace with real */
    ios: 'ca-app-pub-3940256099942544/5575463023',
    /** TEST — replace with real */
    android: 'ca-app-pub-3940256099942544/9257395921',
  },
} as const;

/** Full-screen ad caps (ms / count per session) — Remote Config may override. */
export const ADMOB_CAPS_DEFAULT = {
  fullscreenIntervalMs: 3 * 60 * 1000,
  fullscreenSessionCap: 3,
} as const;