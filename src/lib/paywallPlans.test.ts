import {
  __resetPlanCacheForTests,
  applyPlansSnapshot,
  fallbackPlansLoad,
  getPlansSnapshotSync,
  PAYWALL_FALLBACK_USD,
  plansLoadFromProducts,
  subscribePlans,
} from './paywallPlans';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('paywall plan cache', () => {
  beforeEach(() => {
    __resetPlanCacheForTests();
  });

  it('renders synchronously from USD fallback when memory is empty', () => {
    const snap = getPlansSnapshotSync();
    expect(snap.plans.length).toBe(4);
    expect(snap.error).toBeNull();
    const yearly = snap.plans.find((p) => p.kind === 'yearly');
    expect(yearly?.price).toBe(PAYWALL_FALLBACK_USD.yearly);
    expect(yearly?.trialDays).toBeNull();
    expect(snap.plans.find((p) => p.kind === 'weekly')?.price).toBe('$2.99');
  });

  it('updates subscribers when live store products resolve', () => {
    const seen: string[] = [];
    subscribePlans((load) => {
      seen.push(load.plans.find((p) => p.kind === 'yearly')?.price ?? '');
    });

    getPlansSnapshotSync();
    expect(seen).toEqual([]);

    plansLoadFromProducts([
      {
        id: 'com.krosz.klenzer.yearly',
        displayPrice: '€24.99',
      } as import('expo-iap').Product,
    ]);

    expect(seen).toContain('€24.99');
    expect(getPlansSnapshotSync().plans.find((p) => p.kind === 'yearly')?.price).toBe('€24.99');
  });

  it('keeps fallback until applyPlansSnapshot is called', () => {
    applyPlansSnapshot(fallbackPlansLoad());
    expect(getPlansSnapshotSync().plans[0].product).toBeNull();
  });
});