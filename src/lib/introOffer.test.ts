import { advertisedTrialDays, freeTrialDays } from './introOffer';
import { plansLoadFromProducts, __resetPlanCacheForTests, fallbackPlansLoad } from './paywallPlans';
import { purchaseCta, trialBadge } from './paywall';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const iosTrial = { introductoryPricePaymentModeIOS: 'free-trial', introductoryPriceNumberOfPeriodsIOS: '1', introductoryPriceSubscriptionPeriodIOS: 'week', subscriptionGroupIdIOS: 'g1' };

describe('intro offer detection', () => {
  beforeEach(() => __resetPlanCacheForTests());

  it('reads the real trial length from StoreKit fields', () => {
    expect(freeTrialDays(iosTrial)).toBe(7);
    expect(freeTrialDays({ ...iosTrial, introductoryPriceSubscriptionPeriodIOS: 'day', introductoryPriceNumberOfPeriodsIOS: '3' })).toBe(3);
    expect(freeTrialDays({ introductoryPricePaymentModeIOS: 'pay-as-you-go' })).toBeNull();
    expect(freeTrialDays({ introductoryPricePaymentModeIOS: 'empty' })).toBeNull();
    expect(freeTrialDays(null)).toBeNull();
  });

  it('reads Play offers', () => {
    expect(freeTrialDays({ subscriptionOffers: [{ type: 'introductory', paymentMode: 'free-trial', period: { unit: 'day', value: 14 }, periodCount: 1 }] })).toBe(14);
  });

  it('hides the trial when StoreKit says the person is not eligible', () => {
    expect(advertisedTrialDays(iosTrial, true)).toBe(7);
    expect(advertisedTrialDays(iosTrial, false)).toBeNull();
  });

  it('never promises a trial before the store answers', () => {
    const yearly = fallbackPlansLoad().plans.find((p) => p.kind === 'yearly');
    expect(yearly?.trialDays).toBeNull();
    expect(trialBadge({ trialDays: null })).toBeNull();
    expect(purchaseCta({ kind: 'yearly', trialDays: null })).toBe('Continue with Yearly');
  });

  it('wires eligibility through plansLoadFromProducts', () => {
    const product = { id: 'com.krosz.klenzer.yearly', displayPrice: '$29.99', ...iosTrial } as unknown as import('expo-iap').Product;
    const eligible = plansLoadFromProducts([product], { g1: true }).plans[0];
    expect(eligible.trialDays).toBe(7);
    expect(trialBadge(eligible)).toBe('7-day free trial');
    const notEligible = plansLoadFromProducts([product], { g1: false }).plans[0];
    expect(notEligible.trialDays).toBeNull();
  });
});
