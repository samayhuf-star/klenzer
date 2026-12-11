/** Store product catalog for the paywall. Data-driven so a new product ID can be added without layout changes. */

export type PlanKind = 'yearly' | 'monthly' | 'weekly' | 'lifetime';
export type StoreProductType = 'in-app' | 'subs';

export type ProductDef = {
  id: string;
  kind: PlanKind;
  type: StoreProductType;
  title: string;
  hint: string;
  /** Shown on the plan card, e.g. Best value. */
  badge?: string;
};

/** USA fallback labels when StoreKit has not returned a localized price yet. */
export const LIFETIME_PRODUCT_ID = 'com.krosz.klenzer.lifetime';

export const FALLBACK_DISPLAY_PRICES: Record<PlanKind, string> = {
  weekly: '$2.99',
  monthly: '$5.99',
  yearly: '$29.99',
  lifetime: '$39.99',
};

export const PRODUCT_CATALOG: ProductDef[] = [
  {
    id: 'com.krosz.klenzer.yearly',
    kind: 'yearly',
    type: 'subs',
    title: 'Annual',
    hint: '7-day free trial, then billed yearly. Cancel any time.',
    badge: 'Best value',
  },
  {
    id: 'com.krosz.klenzer.monthly',
    kind: 'monthly',
    type: 'subs',
    title: 'Monthly',
    hint: 'Cancel any time.',
  },
  {
    id: 'com.krosz.klenzer.weekly',
    kind: 'weekly',
    type: 'subs',
    title: 'Weekly',
    hint: 'Cancel any time.',
  },
  {
    id: LIFETIME_PRODUCT_ID,
    kind: 'lifetime',
    type: 'in-app',
    title: 'Lifetime',
    hint: '7 days free, then $39.99 one-time.',
  },
];

export const productIds = (type?: StoreProductType) =>
  PRODUCT_CATALOG.filter((p) => (type ? p.type === type : true)).map((p) => p.id);

export const defForId = (id: string) => PRODUCT_CATALOG.find((p) => p.id === id) ?? null;

export const isKnownProduct = (id: string) => PRODUCT_CATALOG.some((p) => p.id === id);

/** Yearly is the default when it loaded; otherwise the first plan that the store returned. */
export function defaultPlanKind(kinds: PlanKind[]): PlanKind | null {
  if (!kinds.length) return null;
  return kinds.includes('yearly') ? 'yearly' : kinds[0];
}