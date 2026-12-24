import type { Product } from 'expo-iap';
import { pickAndroidSubscriptionOfferToken } from './androidOffers';

/** Subscriptions need the Play offer token (Billing Library v5+). */
export const purchaseRequest = (sku: string, product: Product | null, type: 'subs' | 'in-app') => {
  const offerToken = type === 'subs' ? pickAndroidSubscriptionOfferToken(product as never) : null;
  return { google: offerToken ? { skus: [sku], subscriptionOffers: [{ sku, offerToken }] } : { skus: [sku] } };
};
