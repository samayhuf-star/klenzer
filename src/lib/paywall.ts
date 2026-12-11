import type { MascotMood } from './mascot';
import { FALLBACK_DISPLAY_PRICES, PRODUCT_CATALOG, type PlanKind } from './products';

/** Shown when the store has not returned a localized price yet, or the string is blank. */
export const PRICE_FALLBACK = 'Price in the store';

export const TRIAL_CTA = 'Start 7-day free trial';
export const MAYBE_LATER = 'Maybe later';
export const HOME_BANNER_TITLE = 'Unlock Pro to lighten the load';
export const DAILY_LIMIT_TITLE = 'Your storage buddy needs a break';
export const GO_UNLIMITED = 'Go Unlimited';

/** Onboarding step paywalls and in-app offers are dismissible. */
export function paywallCanDismiss(_placement: string): boolean {
  return true;
}

export const PAYWALL_PLACEMENTS = [
  { id: 'onboarding', kind: 'hard', cta: TRIAL_CTA, secondary: MAYBE_LATER },
  { id: 'daily-limit', kind: 'hard', cta: TRIAL_CTA, headline: DAILY_LIMIT_TITLE },
  { id: 'post-scan', kind: 'soft', cta: TRIAL_CTA },
  { id: 'home-banner', kind: 'soft', headline: HOME_BANNER_TITLE },
  { id: 'speech-bubble', kind: 'soft', dismissible: true },
  { id: 'settings', kind: 'entry', label: GO_UNLIMITED },
] as const;

export type PlacementId = (typeof PAYWALL_PLACEMENTS)[number]['id'];

const ORDER: PlanKind[] = ['yearly', 'monthly', 'weekly', 'lifetime'];

export function displayPrice(price: string | null | undefined, kind?: PlanKind | string): string {
  const trimmed = (price ?? '').trim();
  if (trimmed.length) return trimmed;
  if (kind && kind in FALLBACK_DISPLAY_PRICES) {
    return FALLBACK_DISPLAY_PRICES[kind as PlanKind];
  }
  return PRICE_FALLBACK;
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

export function purchaseCta(
  plan: { kind: string; trialDays: number | null; appTrialDays?: number | null; title?: string } | null,
): string {
  if (!plan) return TRIAL_CTA;
  const trial = plan.trialDays ?? plan.appTrialDays;
  if (trial === 7) return TRIAL_CTA;
  if (trial && trial > 0) return `Start ${trial}-day free trial`;
  if (plan.kind === 'lifetime') return 'Get Lifetime';
  if (plan.kind === 'yearly') return 'Continue with Yearly';
  return `Continue with ${plan.title || 'Pro'}`;
}

export function postScanHeadline(bytesLabel: string): string {
  return `${bytesLabel} ready to free`;
}

export function showStorageBanner(usedRatio: number, isPro: boolean): boolean {
  return !isPro && Number.isFinite(usedRatio) && usedRatio >= 0.8;
}

export type PaywallCopy = { title: string; body: string; mood: MascotMood };

export function paywallCopy(placement: string, reclaimLabel: string | null): PaywallCopy {
  switch (placement) {
    case 'daily-limit':
      return {
        title: DAILY_LIMIT_TITLE,
        body: 'The 10 free cleanups for today are used. A 7-day trial keeps the tidying going. Nothing is deleted until you confirm.',
        mood: 'heavy',
      };
    case 'post-scan':
      return {
        title: reclaimLabel ? postScanHeadline(reclaimLabel) : 'Ready to free some space',
        body: 'Unlock Pro to clear it all. You still review every item, and nothing is deleted until you confirm.',
        mood: 'calm',
      };
    case 'home-banner':
      return {
        title: HOME_BANNER_TITLE,
        body: 'This phone is filling up. Pro removes the daily limit so your buddy can help without stopping.',
        mood: 'heavy',
      };
    case 'speech-bubble':
      return {
        title: 'Go unlimited together',
        body: 'Unlimited cleanups, plus converting Live Photos to stills. Scanning and reviewing stay free.',
        mood: 'calm',
      };
    case 'daily':
      return {
        title: 'Your buddy misses Pro',
        body: 'Come back when you are ready. Weekly, Monthly, Yearly, and Lifetime are here. Yearly uses a store trial; Lifetime can start with 7 days free in the app.',
        mood: 'calm',
      };
    case 'usage':
      return {
        title: 'Keep cleaning together',
        body: 'You have been tidying with the free limit. Pro removes the daily cap. Nothing is deleted until you confirm.',
        mood: 'calm',
      };
    case 'settings':
      return {
        title: GO_UNLIMITED,
        body: 'Unlimited cleanups and Live Photo convert. Yearly includes a StoreKit 7-day trial; Lifetime can start with a 7-day app trial, then $39.99 one-time.',
        mood: 'light',
      };
    case 'pro':
      return {
        title: 'Clean the rest with Pro',
        body: 'The free cleanups left today are not enough for this batch. Pro clears all of it, and nothing is deleted until you confirm.',
        mood: 'calm',
      };
    case 'convert':
      return {
        title: 'Convert Live Photos with Pro',
        body: 'Pro keeps the still and removes the motion clip, after you confirm. Yearly includes a 7-day free trial when the store offers it.',
        mood: 'calm',
      };
    case 'post_onboarding':
    default:
      return {
        title: 'Unlock Klenzer Pro',
        body: 'Weekly, Monthly, Yearly, and Lifetime. Yearly includes a StoreKit 7-day trial when eligible. Lifetime can start with 7 days free in the app, then $39.99 one-time.',
        mood: 'light',
      };
  }
}

export type SpeechLine = { id: string; text: string };

/** One warm, dismissible line. Highest priority first. Pro hides it. */
export function speechLine(input: {
  isPro: boolean;
  mood: MascotMood;
  limitReached: boolean;
  hasScan: boolean;
  showingPostScan: boolean;
  dismissed: readonly string[];
}): SpeechLine | null {
  if (input.isPro) return null;
  const candidates: { id: string; text: string; when: boolean }[] = [
    { id: 'limit', text: 'I could use a little rest. Unlimited means we can keep going today.', when: input.limitReached },
    { id: 'heavy', text: 'I am feeling a little full. We can lighten this phone together.', when: input.mood === 'heavy' },
    {
      id: 'scan',
      text: 'I found some clutter. Review it for free, and clear only what you choose.',
      when: input.hasScan && !input.showingPostScan,
    },
    { id: 'cozy', text: 'I am right here when you want to tidy. Scanning stays free.', when: true },
  ];
  const skipped = new Set(input.dismissed);
  const hit = candidates.find((c) => c.when && !skipped.has(c.id));
  return hit ? { id: hit.id, text: hit.text } : null;
}

/** Product ids the paywall is allowed to sell. Tests lock this list. */
export const PRESERVED_PRODUCT_IDS = PRODUCT_CATALOG.map((p) => p.id);
