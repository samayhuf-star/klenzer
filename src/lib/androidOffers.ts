/**
 * Google Play Billing (v5+) requires an offer token to buy a subscription on Android.
 * expo-iap exposes the offers as `subscriptionOffers[].offerTokenAndroid`.
 * Prefer the base-plan offer (no offer id) so the normal price applies; otherwise take the first
 * offer that has a token. Pure so it can be unit-tested.
 */
export type AndroidOfferLike = {
  id?: string | null;
  offerTokenAndroid?: string | null;
};

export function pickAndroidSubscriptionOfferToken(
  product: { subscriptionOffers?: readonly AndroidOfferLike[] | null } | null | undefined,
): string | null {
  const offers = (product?.subscriptionOffers ?? []).filter(
    (o): o is AndroidOfferLike & { offerTokenAndroid: string } =>
      typeof o?.offerTokenAndroid === 'string' && o.offerTokenAndroid.length > 0,
  );
  if (!offers.length) return null;
  const base = offers.find((o) => !o.id);
  return (base ?? offers[0]).offerTokenAndroid;
}
