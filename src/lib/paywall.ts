import { PRODUCT_CATALOG, type PlanKind } from './products';

/** Shown when the store has not returned a localized price yet, or the string is blank. */
export const PRICE_FALLBACK = 'Price in the store';

/** Generic label used before the store reports an intro offer. Never claims a trial. */
export const CONTINUE_CTA = 'Continue';
export const MAYBE_LATER = 'Maybe later';
export const DAILY_LIMIT_TITLE = 'Keep cleaning with Pro';
export const GO_UNLIMITED = 'Go Unlimited';

/** Onboarding paywall can be declined; free users then see ads under the session caps. */
export function paywallCanDismiss(placement: string): boolean {
  void placement;
  return true;
}

export const PAYWALL_PLACEMENTS = [
  { id: 'onboarding', kind: 'hard', secondary: MAYBE_LATER },
  { id: 'daily-limit', kind: 'hard', headline: DAILY_LIMIT_TITLE },
  { id: 'post-scan', kind: 'soft' },
  { id: 'settings', kind: 'entry', label: GO_UNLIMITED },
] as const;

export type PlacementId = (typeof PAYWALL_PLACEMENTS)[number]['id'];

const ORDER: PlanKind[] = ['yearly', 'monthly', 'weekly', 'lifetime', 'extra'];

export function displayPrice(price: string | null | undefined): string {
  const trimmed = (price ?? '').trim();
  return trimmed.length ? trimmed : PRICE_FALLBACK;
}

/** How often a plan is charged. Shown beside the price: Apple wants price and period together (Guideline 3.1.2). */
export function pricePeriod(kind: string): string {
  return ({ yearly: 'per year', monthly: 'per month', weekly: 'per week', lifetime: 'one time' } as Record<string, string>)[kind] ?? '';
}

export function planTitle(kind: string, fallback: string): string {
  if (kind === 'yearly') return 'Yearly';
  return fallback;
}

/** Yearly first, then the rest of the catalog order. Lifetime and any extra offering packages stay visible. */
export function plansForPaywall<T extends { kind: string }>(plans: T[]): T[] {
  return [...plans].sort((a, b) => {
    const ai = ORDER.indexOf(a.kind as PlanKind);
    const bi = ORDER.indexOf(b.kind as PlanKind);
    return (ai < 0 ? ORDER.length : ai) - (bi < 0 ? ORDER.length : bi);
  });
}

/** CTA text follows the real intro offer: a trial label only when the store says this person gets one. */
export function purchaseCta(plan: { kind: string; trialDays: number | null; title?: string } | null): string {
  if (!plan) return CONTINUE_CTA;
  if (plan.trialDays && plan.trialDays > 0) return `Start ${plan.trialDays}-day free trial`;
  if (plan.kind === 'lifetime') return 'Get Lifetime';
  if (plan.kind === 'yearly') return 'Continue with Yearly';
  return `Continue with ${plan.title || 'Pro'}`;
}

/** Badge shown on a plan card, or null. Driven by StoreKit intro-offer eligibility, never hardcoded. */
export function trialBadge(plan: { trialDays: number | null }): string | null {
  return plan.trialDays && plan.trialDays > 0 ? `${plan.trialDays}-day free trial` : null;
}

export function trialHint(plan: { trialDays: number | null; hint: string }): string {
  return plan.trialDays && plan.trialDays > 0 ? `${plan.trialDays} days free, then the price shown. Cancel any time.` : plan.hint;
}

export function postScanHeadline(bytesLabel: string): string {
  return `${bytesLabel} ready to free`;
}

export type PaywallCopy = { title: string; body: string };

export function paywallCopy(placement: string, reclaimLabel: string | null): PaywallCopy {
  switch (placement) {
    case 'daily-limit':
      return {
        title: DAILY_LIMIT_TITLE,
        body: 'Pro cleans everything in one go. You still review every item, and nothing is deleted until you confirm.',
      };
    case 'post-scan':
      return {
        title: reclaimLabel ? postScanHeadline(reclaimLabel) : 'Ready to free some space',
        body: 'Unlock Pro to clear it all. You still review every item, and nothing is deleted until you confirm.',
      };
    case 'settings':
      return {
        title: GO_UNLIMITED,
        body: 'Unlimited cleanups and Live Photo convert. Scanning and reviewing always stay free.',
      };
    case 'pro':
      return {
        title: 'Clean the rest with Pro',
        body: 'Pro clears this whole batch at once, and nothing is deleted until you confirm.',
      };
    case 'convert':
      return {
        title: 'Convert Live Photos with Pro',
        body: 'Pro keeps the still and removes the motion clip, after you confirm.',
      };
    case 'onboarding':
    default:
      return {
        title: reclaimLabel ? postScanHeadline(reclaimLabel) : 'Reclaim more with Pro',
        body: 'Unlimited cleanups, Live Photo convert and no ads. Scanning and reviewing stay free.',
      };
  }
}

/** Product ids the paywall is allowed to sell. Tests lock this list. */
export const PRESERVED_PRODUCT_IDS = PRODUCT_CATALOG.map((p) => p.id);
