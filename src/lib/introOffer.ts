/**
 * Free-trial detection from real store data. Pure (no native imports) so it is unit-testable.
 *
 * A plan only shows a trial badge when the store product actually carries a free-trial intro offer
 * AND, on iOS, StoreKit says this Apple ID is still eligible for it (intro offers are once per
 * subscription group, so a returning subscriber must not be promised a trial).
 */

const UNIT_DAYS: Record<string, number> = { day: 1, week: 7, month: 30, year: 365 };

type OfferLike = {
  type?: string | null;
  paymentMode?: string | null;
  period?: { unit?: string | null; value?: number | null } | null;
  periodCount?: number | null;
  numberOfPeriodsIOS?: number | null;
};

export type ProductLike = {
  introductoryPricePaymentModeIOS?: string | null;
  introductoryPriceNumberOfPeriodsIOS?: string | number | null;
  introductoryPriceSubscriptionPeriodIOS?: string | null;
  subscriptionGroupIdIOS?: string | null;
  subscriptionOffers?: OfferLike[] | null;
};

/** Length in days of the product's free-trial intro offer, or null when it has none. Ignores eligibility. */
export function freeTrialDays(product: ProductLike | null | undefined): number | null {
  if (!product) return null;

  if (product.introductoryPricePaymentModeIOS === 'free-trial') {
    const unit = UNIT_DAYS[product.introductoryPriceSubscriptionPeriodIOS ?? ''];
    const n = Number(product.introductoryPriceNumberOfPeriodsIOS ?? 1) || 1;
    if (unit) return unit * n;
  }

  for (const offer of product.subscriptionOffers ?? []) {
    if (offer.paymentMode !== 'free-trial') continue;
    if (offer.type && offer.type !== 'introductory') continue;
    const unit = UNIT_DAYS[offer.period?.unit ?? ''];
    const value = offer.period?.value ?? 1;
    const count = offer.periodCount ?? offer.numberOfPeriodsIOS ?? 1;
    if (unit) return unit * value * (count || 1);
  }
  return null;
}

/** Trial days to advertise: the product's trial length when eligible, otherwise null. */
export function advertisedTrialDays(product: ProductLike | null | undefined, eligible: boolean | undefined): number | null {
  const days = freeTrialDays(product);
  if (days === null) return null;
  // `undefined` means the eligibility check did not run (StoreKit unavailable, or another store): that store
  // already filters offers per user, so a present offer is trustworthy; on iOS the caller always passes a boolean.
  return eligible === false ? null : days;
}
