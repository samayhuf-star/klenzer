import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import {
  finishTransaction,
  fetchProducts,
  getActiveSubscriptions,
  getAvailablePurchases,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
  type Product,
} from 'expo-iap';
import { PRO_ENTITLEMENT_ID } from './config';
import { defaultPlanKind, PRODUCT_CATALOG, productIds, type PlanKind, type ProductDef } from './products';
import { isStoreDemo } from './demo';

/**
 * Native StoreKit 2 (iOS) and Google Play Billing (Android) via expo-iap.
 * No third-party purchase SDK.
 */
const LOG = '[klenzer-purchases]';

export type { PlanKind };
export { defaultPlanKind, PRODUCT_CATALOG };

export type Plan = ProductDef & {
  price: string;
  product: Product | null;
  pkg: null;
  trialDays: number | null;
};

export type BuyResult = 'purchased' | 'cancelled' | 'pending' | 'error';
export type PlansLoad = { plans: Plan[]; error: string | null };
export type RestoreResult = 'restored' | 'none' | 'cancelled' | 'error';

const STORE_NAME = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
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

function trialDaysFromProduct(product: Product | null, def: ProductDef): number | null {
  if (!product || def.type !== 'subs') return null;
  const iosTrial = (product as { introductoryPriceNumberOfPeriodsIOS?: number }).introductoryPriceNumberOfPeriodsIOS;
  if (iosTrial && iosTrial > 0) return 7;
  if (def.kind === 'yearly') return 7;
  return null;
}

export function hasProFromProductIds(ids: readonly string[]): boolean {
  const set = new Set(productIds());
  return ids.some((id) => set.has(id.split(':')[0]));
}

/** Pro when any catalog subscription or lifetime is active. */
export async function refreshEntitlements(): Promise<boolean> {
  if (!connected) return false;
  try {
    const subs = await getActiveSubscriptions(productIds('subs'));
    if (subs?.some((s) => s.isActive)) return true;
    const purchases = await getAvailablePurchases();
    const lifetime = PRODUCT_CATALOG.find((p) => p.kind === 'lifetime');
    if (lifetime && purchases?.some((p) => p.productId === lifetime.id)) return true;
    if (hasProFromProductIds(purchases?.map((p) => p.productId) ?? [])) return true;
    void PRO_ENTITLEMENT_ID;
    return false;
  } catch (e) {
    logErr('refreshEntitlements', e);
    return false;
  }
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
  if (isStoreDemo()) return false;
  if (!(await connect())) return false;
  try {
    if ((await AsyncStorage.getItem(LEGACY_KEY)) !== '1') {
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

export async function loadPlans(): Promise<PlansLoad> {
  if (isStoreDemo()) {
    const priceFor = (kind: PlanKind) => (kind === 'yearly' ? '$29.99' : kind === 'monthly' ? '$5.99' : kind === 'weekly' ? '$2.99' : '$39.99');
    return {
      plans: PRODUCT_CATALOG.map((def) => ({ ...def, price: priceFor(def.kind), product: null, pkg: null, trialDays: def.type === 'subs' ? 7 : null })),
      error: null,
    };
  }
  if (!(await connect())) return { plans: [], error: PLANS_UNAVAILABLE_MESSAGE };

  let products: Product[] = [];
  for (const delay of [0, 1200, 2500]) {
    if (delay) await wait(delay);
    try {
      const subs = await fetchProducts({ skus: productIds('subs'), type: 'subs' });
      const inApp = await fetchProducts({ skus: productIds('in-app'), type: 'in-app' });
      products = [...(subs ?? []), ...(inApp ?? [])] as Product[];
      if (products.length) break;
    } catch (e) {
      logErr('fetchProducts', e);
    }
  }
  if (!products.length) return { plans: [], error: PLANS_UNAVAILABLE_MESSAGE };

  const byId = new Map(products.map((p) => [p.id, p]));
  const plans: Plan[] = [];
  for (const def of PRODUCT_CATALOG) {
    const product = byId.get(def.id);
    if (!product) continue;
    const days = trialDaysFromProduct(product, def);
    plans.push({
      ...def,
      price: product.displayPrice,
      product,
      pkg: null,
      trialDays: days,
    });
  }
  return plans.length ? { plans, error: null } : { plans: [], error: PLANS_UNAVAILABLE_MESSAGE };
}

const isCancel = (e: unknown) => {
  const err = e as { code?: string; message?: string } | null;
  const code = String(err?.code ?? '');
  return code.includes('user-cancelled') || code.includes('cancelled') || err?.message?.toLowerCase().includes('cancel');
};

export async function buy(plan: Plan, _replaceProductId?: string | null): Promise<BuyResult> {
  if (!(await connect()) || !plan.product) return 'error';
  try {
    const sku = plan.id;
    const type = plan.type === 'subs' ? 'subs' : 'in-app';
    await requestPurchase({
      request: {
        apple: { sku },
        google: { skus: [sku] },
      },
      type,
    });
    await refreshEntitlements();
    return 'purchased';
  } catch (e) {
    if (isCancel(e)) return 'cancelled';
    logErr('purchase', e);
    return 'error';
  }
}

export async function restore(): Promise<RestoreResult> {
  if (!(await connect())) return 'error';
  try {
    await restorePurchases();
    const pro = await refreshEntitlements();
    return pro ? 'restored' : 'none';
  } catch (e) {
    if (isCancel(e)) return 'cancelled';
    logErr('restore', e);
    return 'error';
  }
}

export async function manageSubscriptions(): Promise<void> {
  try {
    const url =
      Platform.OS === 'ios'
        ? 'https://apps.apple.com/account/subscriptions'
        : 'https://play.google.com/store/account/subscriptions';
    await Linking.openURL(url);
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
