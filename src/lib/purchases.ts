import type { Product, ProductSubscription, ProductSubscriptionIOS } from 'expo-iap';
import {
  ErrorCode,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  hasActiveSubscriptions,
  initConnection,
  isEligibleForIntroOfferIOS,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
} from 'expo-iap';
import { Linking, Platform } from 'react-native';
import {
  trackProductsLoadFailed,
  trackPurchaseAttempt,
  trackPurchaseFail,
  trackPurchaseSuccess,
  trackTrialStart,
} from './analytics';
import { DEMO } from './demo';
import {
  isLifetimeAppTrialActive,
  LIFETIME_APP_TRIAL_DAYS,
  lifetimeAppTrialWasStarted,
  startLifetimeAppTrial,
} from './lifetime-trial';
import { defaultPlanKind, FALLBACK_DISPLAY_PRICES, LIFETIME_PRODUCT_ID, PRODUCT_CATALOG, productIds, type PlanKind, type ProductDef } from './products';

/**
 * Native StoreKit 2 / Play Billing via expo-iap (OpenIAP).
 * Prices and trials always come from the store — never hardcoded in production UI.
 */
const LOG = '[klenzer-purchases]';
const SUB_IDS = productIds('subs');
const INAPP_IDS = productIds('in-app');

export type { PlanKind };
export { defaultPlanKind, PRODUCT_CATALOG };

export type StoreProduct = Product | ProductSubscription;

export type Plan = ProductDef & {
  /** Localized price from the store; null until the store responds. */
  price: string | null;
  storeProduct: StoreProduct | null;
  /** Yearly only: StoreKit intro free trial when eligible. */
  trialDays: number | null;
  /** Lifetime only: app-side trial before the one-time purchase (Secure Store). */
  appTrialDays: number | null;
  currencyCode: string | null;
};

export type BuyResult = 'purchased' | 'cancelled' | 'pending' | 'error';
export type PlansLoad = { plans: Plan[]; error: string | null };
export type RestoreResult = 'restored' | 'none' | 'cancelled' | 'error';

const STORE_NAME = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
export const PLANS_UNAVAILABLE_MESSAGE = `We couldn’t reach the ${STORE_NAME} just now. Check your connection, then tap Retry.`;

const entitlementListeners = new Set<(isPro: boolean) => void>();
let connected = false;
let listenersBound = false;

export type StoreDebug = { platform: string; configured: boolean; lastError: string | null };
const debug: StoreDebug = { platform: Platform.OS, configured: false, lastError: null };
const debugListeners = new Set<(d: StoreDebug) => void>();
export const getStoreDebug = (): StoreDebug => ({ ...debug });
export function onStoreDebugChange(cb: (d: StoreDebug) => void): () => void {
  debugListeners.add(cb);
  return () => {
    debugListeners.delete(cb);
  };
}
export const storeDebugLine = (d: StoreDebug = getStoreDebug()) =>
  `${d.platform} | storekit ${d.configured ? 'yes' : 'no'} | last error ${d.lastError ?? 'none'}`;

const logErr = (where: string, e: unknown) => {
  const err = e as { code?: unknown; message?: string };
  console.log(LOG, `${where} failed`, { code: err?.code, message: err?.message });
  debug.lastError = `${where} ${String(err?.code ?? '')} ${err?.message ?? ''}`.trim();
  debugListeners.forEach((cb) => cb(getStoreDebug()));
};

export function shellPlans(): Plan[] {
  return PRODUCT_CATALOG.map((def) => ({
    ...def,
    price: null,
    storeProduct: null,
    trialDays: null,
    appTrialDays: null,
    currencyCode: null,
  }));
}

function isSubProduct(p: StoreProduct): p is ProductSubscription {
  return p.type === 'subs';
}

function isIosSub(p: ProductSubscription): p is ProductSubscriptionIOS {
  return p.platform === 'ios';
}

const PERIOD_DAYS_IOS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

function trialDaysFromProduct(product: StoreProduct | null, eligible: boolean, kind: PlanKind): number | null {
  if (kind !== 'yearly') return null;
  if (!product || !eligible || !isSubProduct(product)) return null;
  if (Platform.OS === 'ios' && isIosSub(product)) {
    if (product.introductoryPricePaymentModeIOS !== 'free-trial') return null;
    const unit = product.introductoryPriceSubscriptionPeriodIOS;
    const n = Number(product.introductoryPriceNumberOfPeriodsIOS ?? '1');
    if (!unit || !Number.isFinite(n)) return null;
    const per = PERIOD_DAYS_IOS[String(unit).toUpperCase()] ?? null;
    if (!per) return null;
    const days = per * n;
    return days > 0 ? days : null;
  }
  const offer = product.subscriptionOffers?.find((o) => o.paymentMode === 'free-trial' || o.type === 'introductory');
  if (!offer) return null;
  const days =
    offer.period?.unit && offer.period?.value
      ? parseAndroidPeriodDays(offer.period.unit, offer.period.value * (offer.periodCount ?? 1))
      : null;
  return days && days > 0 ? days : null;
}

function parseAndroidPeriodDays(unit: string, value: number): number | null {
  const u = unit.toUpperCase();
  if (u.includes('DAY')) return value;
  if (u.includes('WEEK')) return value * 7;
  if (u.includes('MONTH')) return value * 30;
  if (u.includes('YEAR')) return value * 365;
  return null;
}

async function introEligible(product: ProductSubscription): Promise<boolean> {
  if (Platform.OS === 'ios' && isIosSub(product)) {
    const group = product.subscriptionGroupIdIOS;
    if (!group) return false;
    try {
      return await isEligibleForIntroOfferIOS(group);
    } catch (e) {
      logErr('introEligibility', e);
      return false;
    }
  }
  return true;
}

async function connect(): Promise<boolean> {
  if (connected) return true;
  if (Platform.OS === 'web') return false;
  try {
    await initConnection();
    connected = true;
    debug.configured = true;
  } catch (e) {
    logErr('initConnection', e);
    return false;
  }
  if (!listenersBound) {
    listenersBound = true;
    purchaseUpdatedListener(async (purchase) => {
      try {
        await finishTransaction({ purchase, isConsumable: false });
      } catch (e) {
        logErr('finishTransaction', e);
      }
      const pro = await refreshEntitlements();
      entitlementListeners.forEach((cb) => cb(pro));
      if (pendingBuy && purchase.productId === pendingBuy.productId) {
        pendingBuy.resolve(pro ? 'purchased' : 'error');
        pendingBuy = null;
      }
    });
    purchaseErrorListener((error) => {
      if (!pendingBuy) return;
      if (error.code === ErrorCode.UserCancelled) {
        pendingBuy.resolve('cancelled');
      } else {
        pendingBuy.resolve('error');
      }
      pendingBuy = null;
    });
  }
  return true;
}

let pendingBuy: {
  productId: string;
  trialDays: number | null;
  resolve: (r: BuyResult) => void;
} | null = null;

async function reconcileOpenTransactions(): Promise<void> {
  try {
    const purchases = await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
    for (const purchase of purchases) {
      try {
        await finishTransaction({ purchase, isConsumable: false });
      } catch (e) {
        logErr('reconcileFinish', e);
      }
    }
  } catch (e) {
    logErr('getAvailablePurchases', e);
  }
}

async function hasStoreProEntitlement(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (!(await connect())) return false;
  try {
    const purchases = await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
    if (purchases.some((p) => INAPP_IDS.includes(p.productId))) return true;
    if (await hasActiveSubscriptions(SUB_IDS)) return true;
    return false;
  } catch (e) {
    logErr('entitlements', e);
    return false;
  }
}

/** Store purchase, active sub, or the app-side Lifetime 7-day trial. */
export async function hasProEntitlement(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (await hasStoreProEntitlement()) return true;
  if (await isLifetimeAppTrialActive()) return true;
  return false;
}

export async function initIAP(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (!(await connect())) return false;
  await reconcileOpenTransactions();
  return true;
}

export async function refreshEntitlements(): Promise<boolean> {
  const pro = await hasProEntitlement();
  entitlementListeners.forEach((cb) => cb(pro));
  return pro;
}

export function onEntitlementChange(cb: (isPro: boolean) => void): () => void {
  entitlementListeners.add(cb);
  return () => {
    entitlementListeners.delete(cb);
  };
}

const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function storeProductsById(): Promise<Map<string, StoreProduct>> {
  const map = new Map<string, StoreProduct>();
  if (!(await connect())) return map;
  for (const delay of [0, 800, 1600]) {
    if (delay) await wait(delay);
    try {
      const subs = (await fetchProducts({ skus: SUB_IDS, type: 'subs' })) as ProductSubscription[];
      for (const p of subs ?? []) map.set(p.id, p);
    } catch (e) {
      logErr('fetchProductsSubs', e);
    }
    try {
      const inApp = (await fetchProducts({ skus: INAPP_IDS, type: 'in-app' })) as Product[];
      for (const p of inApp ?? []) map.set(p.id, p);
    } catch (e) {
      logErr('fetchProductsInApp', e);
    }
    if (map.size >= PRODUCT_CATALOG.length) break;
  }
  return map;
}

function mergePlans(fromStore: Map<string, StoreProduct>): { plans: Plan[]; storeOk: boolean } {
  let storeOk = fromStore.size > 0;
  const plans: Plan[] = [];
  for (const def of PRODUCT_CATALOG) {
    const product = fromStore.get(def.id) ?? null;
    plans.push({
      ...def,
      price: product?.displayPrice ?? null,
      storeProduct: product,
      trialDays: null,
      appTrialDays: null,
      currencyCode: product && 'currency' in product ? (product.currency ?? null) : null,
    });
  }
  return { plans, storeOk };
}

async function attachLifetimeAppTrial(plans: Plan[]): Promise<void> {
  const started = await lifetimeAppTrialWasStarted();
  let ownsLifetime = false;
  if (Platform.OS !== 'web' && (await connect())) {
    try {
      const purchases = await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
      ownsLifetime = purchases.some((p) => p.productId === LIFETIME_PRODUCT_ID);
    } catch (e) {
      logErr('lifetimeOwnership', e);
    }
  }
  for (const plan of plans) {
    if (plan.kind !== 'lifetime') continue;
    plan.appTrialDays = !ownsLifetime && !started ? LIFETIME_APP_TRIAL_DAYS : null;
  }
}

export async function loadPlans(): Promise<PlansLoad> {
  const shells = shellPlans();
  if (DEMO) {
    const plans = shells.map((p) => ({
      ...p,
      price: FALLBACK_DISPLAY_PRICES[p.kind],
      trialDays: p.kind === 'yearly' ? 7 : null,
      appTrialDays: p.kind === 'lifetime' ? 7 : null,
    }));
    return { plans, error: null };
  }
  if (Platform.OS === 'web') {
    return { plans: shells, error: PLANS_UNAVAILABLE_MESSAGE };
  }
  const byId = await storeProductsById();
  let { plans, storeOk } = mergePlans(byId);

  for (const plan of plans) {
    if (plan.kind !== 'yearly' || !plan.storeProduct || !isSubProduct(plan.storeProduct)) {
      plan.trialDays = null;
      continue;
    }
    const ok = await introEligible(plan.storeProduct);
    plan.trialDays = trialDaysFromProduct(plan.storeProduct, ok, plan.kind);
  }
  await attachLifetimeAppTrial(plans);

  if (!storeOk) {
    trackProductsLoadFailed(PLANS_UNAVAILABLE_MESSAGE).catch(() => {});
    await attachLifetimeAppTrial(shells);
    return { plans: shells, error: PLANS_UNAVAILABLE_MESSAGE };
  }
  return { plans, error: null };
}

function androidOfferToken(product: ProductSubscription): string | undefined {
  const token = product.subscriptionOffers?.[0]?.offerTokenAndroid;
  return token ?? undefined;
}

export async function buy(plan: Plan): Promise<BuyResult> {
  if (pendingBuy) return 'error';

  if (plan.kind === 'lifetime' && plan.appTrialDays && plan.appTrialDays > 0) {
    trackPurchaseAttempt(plan.id).catch(() => {});
    const ok = await startLifetimeAppTrial();
    if (!ok) {
      trackPurchaseFail({ product_id: plan.id, error_code: 'trial_unavailable', error_message: 'trial already used', cancelled: false }).catch(() => {});
      return 'error';
    }
    trackTrialStart(plan.id).catch(() => {});
    await refreshEntitlements();
    return 'purchased';
  }

  const storeProduct = plan.storeProduct;
  if (!(await connect()) || !storeProduct) return 'error';

  trackPurchaseAttempt(plan.id).catch(() => {});

  const result = await new Promise<BuyResult>((resolve) => {
    pendingBuy = { productId: plan.id, trialDays: plan.trialDays, resolve };
    const type = plan.type === 'subs' ? 'subs' : 'in-app';
    const google =
      type === 'subs' && isSubProduct(storeProduct)
        ? {
            skus: [plan.id],
            subscriptionOffers: androidOfferToken(storeProduct)
              ? [{ sku: plan.id, offerToken: androidOfferToken(storeProduct)! }]
              : [{ sku: plan.id, offerToken: '' }],
          }
        : { skus: [plan.id] };

    requestPurchase({
      type,
      request: {
        apple: { sku: plan.id },
        google,
      },
    }).catch((e) => {
      logErr('requestPurchase', e);
      pendingBuy = null;
      resolve('error');
    });
  });

  if (result === 'purchased') {
    trackPurchaseSuccess(plan.id, plan.price ?? undefined, plan.currencyCode ?? undefined).catch(() => {});
    if (plan.trialDays && plan.trialDays > 0) {
      trackTrialStart(plan.id).catch(() => {});
    }
    await refreshEntitlements();
  } else if (result === 'cancelled') {
    trackPurchaseFail({ product_id: plan.id, error_code: ErrorCode.UserCancelled, error_message: 'cancelled', cancelled: true }).catch(() => {});
  } else if (result === 'error') {
    trackPurchaseFail({ product_id: plan.id, error_code: 'purchase_error', error_message: 'failed', cancelled: false }).catch(() => {});
  }

  return result;
}

export async function restore(): Promise<RestoreResult> {
  if (!(await connect())) return 'error';
  try {
    await restorePurchases();
    await reconcileOpenTransactions();
    const pro = await refreshEntitlements();
    return pro ? 'restored' : 'none';
  } catch (e) {
    logErr('restore', e);
    return 'error';
  }
}

export async function manageSubscriptions(): Promise<void> {
  try {
    const { deepLinkToSubscriptions } = await import('expo-iap');
    await deepLinkToSubscriptions({
      skuAndroid: SUB_IDS[0],
      packageNameAndroid: 'com.krosz.klenzer',
    });
  } catch (e) {
    logErr('manageSubscriptions', e);
    await Linking.openURL(Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions');
  }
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
    const purchases = await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
    const lifetime = purchases.some((p) => p.productId === INAPP_IDS[0]);
    for (const id of SUB_IDS) {
      if (await hasActiveSubscriptions([id])) {
        const def = PRODUCT_CATALOG.find((p) => p.id === id && p.type === 'subs');
        if (def) return { subscription: def.kind, subscriptionProductId: id, lifetime };
      }
    }
    return { ...none, lifetime };
  } catch (e) {
    logErr('currentPlanState', e);
    return none;
  }
}