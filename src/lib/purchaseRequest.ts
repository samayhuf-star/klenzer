import type { Product } from 'expo-iap';

/** Arguments for requestPurchase on this platform. */
export const purchaseRequest = (sku: string, _product: Product | null, _type: 'subs' | 'in-app') => ({ apple: { sku } });
