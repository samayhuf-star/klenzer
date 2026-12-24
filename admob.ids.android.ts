export const ADMOB_PUBLISHER_PREFIX = 'ca-app-pub-1744216572388334';

/** Google sample ad units, used only when `__DEV__` is true. */
export const ADMOB_TEST_UNITS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
  native: 'ca-app-pub-3940256099942544/2247696110',
  appOpen: 'ca-app-pub-3940256099942544/9257395921',
};

/** Production ad units. */
export const ADMOB_UNITS = {
  banner: `${ADMOB_PUBLISHER_PREFIX}/9129028208`,
  interstitial: `${ADMOB_PUBLISHER_PREFIX}/9737860307`,
  rewarded: `${ADMOB_PUBLISHER_PREFIX}/1434371017`,
  native: `${ADMOB_PUBLISHER_PREFIX}/8536459273`,
  appOpen: `${ADMOB_PUBLISHER_PREFIX}/9121289341`,
};
