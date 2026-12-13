/**
 * Google AdMob IDs for Klenzer.
 * Runtime unit selection: production defaults in release; official Google test units in `__DEV__`.
 * Firebase Remote Config may override unit IDs (see `src/lib/adRemoteConfig.ts`).
 */
export const ADMOB_PUBLISHER_PREFIX = 'ca-app-pub-1744216572388334';

/** App IDs for the config plugin / consent — replace `~…` when you have AdMob app IDs from the console. */
export const ADMOB_APP_IDS = {
  /** TEST placeholder — update `app.json` react-native-google-mobile-ads plugin to match */
  ios: 'ca-app-pub-3940256099942544~1458002511',
  /** TEST placeholder — update `app.json` react-native-google-mobile-ads plugin to match */
  android: 'ca-app-pub-3940256099942544~3347511713',
} as const;

/** Official Google sample ad units — used only when `__DEV__` is true. */
export const ADMOB_TEST_UNITS = {
  banner: {
    ios: 'ca-app-pub-3940256099942544/2934735716',
    android: 'ca-app-pub-3940256099942544/6300978111',
  },
  interstitial: {
    ios: 'ca-app-pub-3940256099942544/4411468910',
    android: 'ca-app-pub-3940256099942544/1033173712',
  },
  rewarded: {
    ios: 'ca-app-pub-3940256099942544/1712485313',
    android: 'ca-app-pub-3940256099942544/5224354917',
  },
  native: {
    ios: 'ca-app-pub-3940256099942544/3986624511',
    android: 'ca-app-pub-3940256099942544/2247696110',
  },
  appOpen: {
    ios: 'ca-app-pub-3940256099942544/5575463023',
    android: 'ca-app-pub-3940256099942544/9257395921',
  },
} as const;

/** Production ad units (release builds default to these unless Remote Config overrides). */
export const ADMOB_UNITS = {
  banner: {
    ios: `${ADMOB_PUBLISHER_PREFIX}/4415757578`,
    android: `${ADMOB_PUBLISHER_PREFIX}/9129028208`,
  },
  interstitial: {
    ios: `${ADMOB_PUBLISHER_PREFIX}/9870943432`,
    android: `${ADMOB_PUBLISHER_PREFIX}/9737860307`,
  },
  rewarded: {
    ios: `${ADMOB_PUBLISHER_PREFIX}/8557861760`,
    android: `${ADMOB_PUBLISHER_PREFIX}/1434371017`,
  },
  native: {
    ios: `${ADMOB_PUBLISHER_PREFIX}/1505368258`,
    android: `${ADMOB_PUBLISHER_PREFIX}/8536459273`,
  },
  appOpen: {
    ios: `${ADMOB_PUBLISHER_PREFIX}/9192286580`,
    android: `${ADMOB_PUBLISHER_PREFIX}/9121289341`,
  },
} as const;

/** Full-screen ad caps (ms / count per session) — Remote Config may override. */
export const ADMOB_CAPS_DEFAULT = {
  fullscreenIntervalMs: 3 * 60 * 1000,
  fullscreenSessionCap: 3,
} as const;