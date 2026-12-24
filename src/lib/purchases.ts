import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import {
  finishTransaction,
  fetchProducts,
  getActiveSubscriptions,
  getAvailablePurchases,
  initConnection,
  isEligibleForIntroOfferIOS,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
  type Product,
} from 'expo-iap';
import { PRO_ENTITLEMENT_ID } from './config';
import { isStoreDemo } from './demo';
import {
  applyPlansSnapshot,
  fallbackPlansLoad,
  getPlansSnapshotSync,
  hydratePlansCacheFromStorage,
  plansLoadFromProducts,
  subscribePlans,
  type IntroEligibility,
  type Plan,
  type PlansLoad,
} from './paywallPlans';
import { defaultPlanKind, PRODUCT_CATALOG, productIds, type PlanKind } from './products';
import { purchaseFailure, purchaseOutcome, type BuyResult } from './purchaseOutcome';
import { purchaseRequest } from './purchaseRequest';
import { MANAGE_SUBSCRIPTIONS_URL, STORE_NAME } from './storeText';

/**
 * The platform's own store billing via expo-iap.
 * No third-party purchase SDK.
 */
const LOG = '[klenzer-purchases]';

export type { PlanKind };
export { defaultPlanKind, PRODUCT_CATALOG };

export type { Plan, PlansLoad } from './paywallPlans';
export { getPlansSnapshotSync, subscribePlans };

export type { BuyResult };
export type RestoreResult = 'restored' | 'none' | 'cancelled' | 'error';

export const PLANS_UNAVAILABLE_MESSAGE = `We couldn't reach the ${STORE_NAME} just now. Check your connection, then tap Retry.`;

const entitlementListeners = new Set<(isPro: boolean) => void>();
let connected = false;
let purchaseSub: { remove: () => void } | null = null;
let errorSub: { remove: () => void } | null = null;

export type StoreDebug = { platform: string; configured: boolean; lastError: string | null };
const debug: StoreDebug = { platform: Platform.OS, configured: false, lastError: null };
const debugListeners = new Set<(d: StoreDebug) => void>();
export const getStoreDebug = (): StoreDebug => ({ ...debug });
export function onStoreDebugChange(cb: (d: StoreDebug) => void): () => void {
  debugListeners.add(cb);
  return () => debugListeners.delete(cb);
}
export const storeDebugLine = (d: StoreDebug = getStoreDebug()) =>
  `${d.platform} | store ${d.configured ? 'yes' : 'no'} | last error ${d.lastError ?? 'none'}`;

const logErr = (where: string, e: unknown) => {
  const err = e as { code?: unknown; message?: string };
  console.log(LOG, `${where} failed`, { code: err?.code, message: err?.message });
  debug.lastError = `${where} ${String(err?.code ?? '')} ${err?.message ?? ''}`.trim();
  debugListeners.forEach((cb) => cb(getStoreDebug()));
};

export function hasProFromProductIds(ids: readonly string[]): boolean {
  const set = new Set(productIds());
  return ids.some((id) => set.has(id.split(':')[0]));
}

let lastKnownPro = false;

/** Pro when any catalog subscription or lifetime is active. A failed check keeps the last answer, so a payer is never locked out by a glitch. */
export async function refreshEntitlements(): Promise<boolean> {
  if (!connected) return lastKnownPro;
  try {
    lastKnownPro = await readEntitlements();
  } catch (e) {
    logErr('refreshEntitlements', e);
  }
  return lastKnownPro;
}

async function readEntitlements(): Promise<boolean> {
  const subs = await getActiveSubscriptions(productIds('subs'));
  if (subs?.some((s) => s.isActive)) return true;
  // Active items only: an expired or refunded plan must not keep Pro on. A payment awaiting approval does not count either.
  const purchases = (await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true }))?.filter((p) => p.purchaseState !== 'pending');
  const lifetime = PRODUCT_CATALOG.find((p) => p.kind === 'lifetime');
  if (lifetime && purchases?.some((p) => p.productId === lifetime.id)) return true;
  if (hasProFromProductIds(purchases?.map((p) => p.productId) ?? [])) return true;
  void PRO_ENTITLEMENT_ID;
  return false;
}

const emitPro = async () => {
  const pro = await refreshEntitlements();
  entitlementListeners.forEach((cb) => cb(pro));
};

async function connect(): Promise<boolean> {
  if (connected) return true;
  try {
    await initConnection();
    connected = true;
    debug.configured = true;
    if (!purchaseSub) {
      purchaseSub = purchaseUpdatedListener(async (purchase) => {
        // A payment still waiting for approval must not be finished or unlock anything yet.
        if (purchase.purchaseState === 'pending') return;
        try {
          await finishTransaction({ purchase, isConsumable: false });
        } catch (e) {
          logErr('finishTransaction', e);
        }
        await emitPro();
      });
    }
    if (!errorSub) {
      errorSub = purchaseErrorListener((e) => logErr('purchaseError', e));
    }
    return true;
  } catch (e) {
    logErr('initConnection', e);
    return false;
  }
}

const LEGACY_KEY = 'klenzer.iap.legacySynced.v1';

export async function initIAP(): Promise<boolean> {
  void hydratePlansCacheFromStorage();
  prefetchPlansAtLaunch();
  if (isStoreDemo()) return false;
  if (!(await connect())) return false;
  try {
    // Never on iOS: a store sync there opens the Apple ID sign-in sheet at first launch. StoreKit 2 already knows past
    // purchases, and Restore Purchases stays available for the rare case it does not.
    if (Platform.OS !== 'ios' && (await AsyncStorage.getItem(LEGACY_KEY)) !== '1') {
      await restorePurchases();
      await AsyncStorage.setItem(LEGACY_KEY, '1');
    }
  } catch (e) {
    logErr('restorePurchases', e);
  }
  await emitPro();
  return true;
}

export function onEntitlementChange(cb: (isPro: boolean) => void): () => void {
  entitlementListeners.add(cb);
  return () => entitlementListeners.delete(cb);
}

const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));

let prefetchInFlight: Promise<PlansLoad> | null = null;

async function fetchStoreProducts(): Promise<Product[]> {
  const subs = await fetchProducts({ skus: productIds('subs'), type: 'subs' });
  const inApp = await fetchProducts({ skus: productIds('in-app'), type: 'in-app' });
  return [...(subs ?? []), ...(inApp ?? [])] as Product[];
}

/**
 * StoreKit intro-offer eligibility per subscription group (iOS). Intro offers are once per group, so a
 * returning subscriber is not eligible and the paywall must not promise a trial.
 * A failed check counts as not eligible: better to under-promise than to show a trial that will not apply.
 */
async function introEligibility(products: Product[]): Promise<IntroEligibility | undefined> {
  if (Platform.OS !== 'ios') return undefined;
  const groups = new Set<string>();
  for (const p of products) {
    const g = (p as { subscriptionGroupIdIOS?: string | null }).subscriptionGroupIdIOS;
    if (g) groups.add(g);
  }
  const out: IntroEligibility = {};
  await Promise.all(
    [...groups].map(async (g) => {
      try {
        out[g] = !!(await isEligibleForIntroOfferIOS(g));
      } catch (e) {
        logErr('isEligibleForIntroOfferIOS', e);
        out[g] = false;
      }
    }),
  );
  return out;
}

async function refreshPlansFromStore(): Promise<PlansLoad> {
  if (isStoreDemo()) {
    const load = fallbackPlansLoad();
    applyPlansSnapshot(load);
    return load;
  }
  if (!(await connect())) return getPlansSnapshotSync();

  let products: Product[] = [];
  for (const delay of [0, 1200, 2500]) {
    if (delay) await wait(delay);
    try {
      products = await fetchStoreProducts();
      if (products.length) break;
    } catch (e) {
      logErr('fetchProducts', e);
    }
  }
  if (!products.length) return getPlansSnapshotSync();
  return plansLoadFromProducts(products, await introEligibility(products));
}

/** Background prefetch: connect + fetch products; updates cache and AsyncStorage. */
export function prefetchPlansAtLaunch(): void {
  void hydratePlansCacheFromStorage();
  if (prefetchInFlight) return;
  if (isStoreDemo()) {
    applyPlansSnapshot(fallbackPlansLoad());
    return;
  }
  prefetchInFlight = refreshPlansFromStore().finally(() => {
    prefetchInFlight = null;
  });
}

export async function loadPlans(): Promise<PlansLoad> {
  if (prefetchInFlight) return prefetchInFlight;
  return refreshPlansFromStore();
}

async function resolvePlanForPurchase(plan: Plan): Promise<Plan | null> {
  if (plan.product) return plan;
  const refreshed = await refreshPlansFromStore();
  return refreshed.plans.find((p) => p.id === plan.id) ?? null;
}

const isCancel = (e: unknown) => purchaseFailure(e) === 'cancelled';

export async function buy(plan: Plan, _replaceProductId?: string | null): Promise<BuyResult> {
  if (!(await connect())) return 'error';
  const resolved = await resolvePlanForPurchase(plan);
  if (!resolved?.product) return 'error';
  try {
    const sku = resolved.id;
    const type = resolved.type === 'subs' ? 'subs' : 'in-app';
    const returned = await requestPurchase({ request: purchaseRequest(sku, resolved.product, type), type } as Parameters<typeof requestPurchase>[0]);
    const outcome = purchaseOutcome(returned as never, sku, await refreshEntitlements());
    if (outcome === 'purchased') {
      // Unlock and stop ads right away instead of waiting for the store's own update event.
      lastKnownPro = true;
      entitlementListeners.forEach((cb) => cb(true));
    }
    return outcome;
  } catch (e) {
    const failure = purchaseFailure(e);
    if (failure === 'error') logErr('purchase', e);
    return failure;
  }
}

export async function restore(): Promise<RestoreResult> {
  if (!(await connect())) return 'error';
  try {
    await restorePurchases();
    const pro = await refreshEntitlements();
    entitlementListeners.forEach((cb) => cb(pro));
    return pro ? 'restored' : 'none';
  } catch (e) {
    if (isCancel(e)) return 'cancelled';
    logErr('restore', e);
    return 'error';
  }
}

export async function manageSubscriptions(): Promise<void> {
  try {
    await Linking.openURL(MANAGE_SUBSCRIPTIONS_URL);
  } catch (e) {
    logErr('manageSubscriptions', e);
  }
}

export async function openCustomerCenter(): Promise<void> {
  await manageSubscriptions();
}

export type PlanState = {
  subscription: PlanKind | null;
  subscriptionProductId: string | null;
  lifetime: boolean;
};

export async function currentPlanState(): Promise<PlanState> {
  const none: PlanState = { subscription: null, subscriptionProductId: null, lifetime: false };
  if (!(await connect())) return none;
  try {
    const lifetimeDef = PRODUCT_CATALOG.find((p) => p.kind === 'lifetime');
    const purchases = await getAvailablePurchases();
    const lifetime = !!lifetimeDef && purchases?.some((p) => p.productId === lifetimeDef.id);
    const subs = await getActiveSubscriptions(productIds('subs'));
    for (const sub of subs ?? []) {
      if (!sub.isActive) continue;
      const def = PRODUCT_CATALOG.find((p) => p.id === sub.productId && p.type === 'subs');
      if (def) return { subscription: def.kind, subscriptionProductId: sub.productId, lifetime };
    }
    return { ...none, lifetime };
  } catch (e) {
    logErr('currentPlanState', e);
    return none;
  }
}
