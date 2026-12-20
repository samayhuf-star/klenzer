import { adsSuppressed, hasProFeatures, purchaseUiEnabled } from './platformAccess';
import { pickAndroidSubscriptionOfferToken } from './androidOffers';
import { PRODUCT_CATALOG } from './products';


// Mirror of hasProFromProductIds in purchases.ts (that module imports react-native, which Jest cannot load here).
const known = new Set(PRODUCT_CATALOG.map((p) => p.id));
const hasProFromProductIds = (ids: readonly string[]) => ids.some((id) => known.has(id.split(':')[0]));

describe('Android: free with ads + optional Pro', () => {
  it('isPro=false: all features unlocked, ads shown, purchase UI available', () => {
    expect(hasProFeatures(false, 'android')).toBe(true);
    expect(adsSuppressed(false, 'android')).toBe(false);
    expect(purchaseUiEnabled('android')).toBe(true);
  });
  it('isPro=true: all features unlocked, ads stopped, purchase UI available', () => {
    expect(hasProFeatures(true, 'android')).toBe(true);
    expect(adsSuppressed(true, 'android')).toBe(true);
    expect(purchaseUiEnabled('android')).toBe(true);
  });
  it('buying ANY of the 4 plans unlocks Pro (which stops ads on Android)', () => {
    expect(PRODUCT_CATALOG.map((p) => p.id).sort()).toEqual(
      [
        'com.krosz.klenzer.lifetime',
        'com.krosz.klenzer.monthly',
        'com.krosz.klenzer.weekly',
        'com.krosz.klenzer.yearly',
      ].sort(),
    );
    for (const p of PRODUCT_CATALOG) {
      expect(hasProFromProductIds([p.id])).toBe(true);
      // Google Play may report "productId:basePlanId".
      expect(hasProFromProductIds([`${p.id}:base`])).toBe(true);
      expect(adsSuppressed(hasProFromProductIds([p.id]), 'android')).toBe(true);
    }
    expect(hasProFromProductIds(['com.other.product'])).toBe(false);
  });
});

describe('iOS stays paywalled (unchanged)', () => {
  it('isPro=false: paywalled, ads shown', () => {
    expect(hasProFeatures(false, 'ios')).toBe(false);
    expect(adsSuppressed(false, 'ios')).toBe(false);
    expect(purchaseUiEnabled('ios')).toBe(true);
  });
  it('isPro=true: unlocked, ads stopped', () => {
    expect(hasProFeatures(true, 'ios')).toBe(true);
    expect(adsSuppressed(true, 'ios')).toBe(true);
    expect(purchaseUiEnabled('ios')).toBe(true);
  });
});

describe('Android subscription offer token selection', () => {
  const product = {
    subscriptionOffers: [
      { id: 'trial', offerTokenAndroid: 'tok-trial', paymentMode: 'free-trial', basePlanIdAndroid: 'weekly' },
      { id: '', offerTokenAndroid: 'tok-base', paymentMode: null, basePlanIdAndroid: 'weekly' },
    ],
  };
  it('prefers the base plan offer (no offer id)', () => {
    expect(pickAndroidSubscriptionOfferToken(product)).toBe('tok-base');
  });
  it('falls back to the first offer with a token', () => {
    expect(pickAndroidSubscriptionOfferToken({ subscriptionOffers: [{ id: 'trial', offerTokenAndroid: 'tok-trial' }] })).toBe('tok-trial');
  });
  it('returns null when there is no offer token', () => {
    expect(pickAndroidSubscriptionOfferToken(null)).toBeNull();
    expect(pickAndroidSubscriptionOfferToken({})).toBeNull();
    expect(pickAndroidSubscriptionOfferToken({ subscriptionOffers: [{ id: 'x' }] })).toBeNull();
  });
});
