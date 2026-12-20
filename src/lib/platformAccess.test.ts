import { adsSuppressed, hasProFeatures, isFreeWithAdsPlatform, purchaseUiEnabled } from './platformAccess';

describe('Android free + AdMob', () => {
  it('unlocks all Pro features on Android regardless of entitlement', () => {
    expect(hasProFeatures(false, 'android')).toBe(true);
    expect(hasProFeatures(true, 'android')).toBe(true);
  });
  it('keeps ads active on Android even if the device has a purchase', () => {
    expect(adsSuppressed(false, 'android')).toBe(false);
    expect(adsSuppressed(true, 'android')).toBe(false);
  });
  it('hides purchase UI on Android', () => {
    expect(purchaseUiEnabled('android')).toBe(false);
    expect(isFreeWithAdsPlatform('android')).toBe(true);
  });
});

describe('iOS stays paywalled', () => {
  it('Pro features follow the entitlement', () => {
    expect(hasProFeatures(false, 'ios')).toBe(false);
    expect(hasProFeatures(true, 'ios')).toBe(true);
  });
  it('ads are suppressed only for Pro', () => {
    expect(adsSuppressed(false, 'ios')).toBe(false);
    expect(adsSuppressed(true, 'ios')).toBe(true);
  });
  it('keeps purchase UI', () => {
    expect(purchaseUiEnabled('ios')).toBe(true);
  });
});

describe('web behaves like the paywalled default', () => {
  it('follows entitlement', () => {
    expect(hasProFeatures(false, 'web')).toBe(false);
    expect(adsSuppressed(true, 'web')).toBe(true);
    expect(purchaseUiEnabled('web')).toBe(true);
  });
});
