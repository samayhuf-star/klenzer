import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Product } from 'expo-iap';
import { advertisedTrialDays } from './introOffer';
import { PRODUCT_CATALOG, type PlanKind, type ProductDef } from './products';

export type Plan = ProductDef & {
  price: string;
  product: Product | null;
  pkg: null;
  trialDays: number | null;
};

export type PlansLoad = { plans: Plan[]; error: string | null };

const STORAGE_KEY = 'klenzer.plans.cache.v3';

/** USD placeholders when the store has not returned prices yet (first launch). */
export const PAYWALL_FALLBACK_USD: Record<Exclude<PlanKind, 'extra'>, string> = {
  weekly: '$2.99',
  monthly: '$5.99',
  yearly: '$29.99',
  lifetime: '$39.99',
};

export type StoredPlanRow = {
  id: string;
  price: string;
  currencyCode: string | null;
  trialDays: number | null;
};

type StoredCache = { version: 1; savedAt: number; rows: StoredPlanRow[] };

type Listener = (load: PlansLoad) => void;

let memoryLoad: PlansLoad | null = null;
let hydrateStarted = false;
const listeners = new Set<Listener>();

/** Eligibility per subscription group id, filled by purchases.ts from StoreKit on iOS. */
export type IntroEligibility = Record<string, boolean>;

function trialDaysFor(def: ProductDef, product: Product | null, eligibility?: IntroEligibility): number | null {
  if (!product || def.type !== 'subs') return null;
  const group = (product as { subscriptionGroupIdIOS?: string | null }).subscriptionGroupIdIOS;
  const eligible = group && eligibility ? eligibility[group] : undefined;
  return advertisedTrialDays(product as never, eligible);
}

export function fallbackPlansLoad(): PlansLoad {
  const plans: Plan[] = PRODUCT_CATALOG.map((def) => ({
    ...def,
    price: PAYWALL_FALLBACK_USD[def.kind as Exclude<PlanKind, 'extra'>],
    product: null,
    pkg: null,
    // No store data yet, so no trial is promised.
    trialDays: null,
  }));
  return { plans, error: null };
}

function rowsToLoad(rows: StoredPlanRow[], productsById: Map<string, Product>): PlansLoad {
  const plans: Plan[] = [];
  for (const row of rows) {
    const def = PRODUCT_CATALOG.find((p) => p.id === row.id);
    if (!def) continue;
    const product = productsById.get(row.id) ?? null;
    plans.push({
      ...def,
      price: row.price,
      product,
      pkg: null,
      trialDays: row.trialDays ?? null,
    });
  }
  return plans.length ? { plans, error: null } : fallbackPlansLoad();
}

function publish(load: PlansLoad) {
  memoryLoad = load;
  listeners.forEach((cb) => cb(load));
}

/** Synchronous plans for the first paywall frame (memory cache, else USD fallback). */
export function getPlansSnapshotSync(): PlansLoad {
  return memoryLoad ?? fallbackPlansLoad();
}

export function applyPlansSnapshot(load: PlansLoad): void {
  publish(load);
}

/** @internal test helper */
export function __resetPlanCacheForTests(): void {
  memoryLoad = null;
  hydrateStarted = false;
  listeners.clear();
}

export function subscribePlans(cb: Listener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function hydratePlansCacheFromStorage(): Promise<void> {
  if (hydrateStarted) return;
  hydrateStarted = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as StoredCache;
    if (parsed?.version !== 1 || !Array.isArray(parsed.rows) || !parsed.rows.length) return;
    publish(rowsToLoad(parsed.rows, new Map()));
  } catch {
    /* keep fallback */
  }
}

export function plansLoadFromProducts(products: Product[], eligibility?: IntroEligibility): PlansLoad {
  const byId = new Map(products.map((p) => [p.id, p]));
  const plans: Plan[] = [];
  const rows: StoredPlanRow[] = [];
  for (const def of PRODUCT_CATALOG) {
    const product = byId.get(def.id);
    if (!product) continue;
    const trialDays = trialDaysFor(def, product, eligibility);
    const currencyCode =
      (product as { currencyCode?: string; currency?: string }).currencyCode ??
      (product as { currency?: string }).currency ??
      null;
    rows.push({
      id: def.id,
      price: product.displayPrice,
      currencyCode,
      trialDays,
    });
    plans.push({
      ...def,
      price: product.displayPrice,
      product,
      pkg: null,
      trialDays,
    });
  }
  if (!plans.length) return { plans: [], error: 'empty' };
  const load = { plans, error: null as string | null };
  publish(load);
  const payload: StoredCache = { version: 1, savedAt: Date.now(), rows };
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
  return load;
}