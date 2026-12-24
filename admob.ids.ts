// This platform's ad units only. The sibling file holds the other platform's, so its ids never ship here.
export const ADMOB_PUBLISHER_PREFIX = 'ca-app-pub-1744216572388334';

/** Google sample ad units, used only when `__DEV__` is true. */
export const ADMOB_TEST_UNITS = {
  banner: 'ca-app-pub-3940256099942544/2934735716',
  interstitial: 'ca-app-pub-3940256099942544/4411468910',
  rewarded: 'ca-app-pub-3940256099942544/1712485313',
  native: 'ca-app-pub-3940256099942544/3986624511',
  appOpen: 'ca-app-pub-3940256099942544/5575463023',
};

/** Production ad units. */
export const ADMOB_UNITS = {
  banner: `${ADMOB_PUBLISHER_PREFIX}/4415757578`,
  interstitial: `${ADMOB_PUBLISHER_PREFIX}/9870943432`,
  rewarded: `${ADMOB_PUBLISHER_PREFIX}/8557861760`,
  native: `${ADMOB_PUBLISHER_PREFIX}/1505368258`,
  appOpen: `${ADMOB_PUBLISHER_PREFIX}/9192286580`,
};
