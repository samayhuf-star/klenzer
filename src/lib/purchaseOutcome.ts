/** What a finished requestPurchase call means. Pure, so it is unit-tested. */
export type BuyResult = 'purchased' | 'cancelled' | 'pending' | 'error';

type PurchaseLike = { productId?: string | null; purchaseState?: string | null } | null | undefined;

/**
 * The store call can return without a completed purchase (Ask to Buy, bank approval). Only a completed purchase of
 * this product, or an entitlement the store now reports, unlocks Pro.
 */
export function purchaseOutcome(returned: PurchaseLike | PurchaseLike[], sku: string, entitled: boolean): BuyResult {
  const mine = (Array.isArray(returned) ? returned : [returned]).find((p) => p?.productId?.split(':')[0] === sku);
  if (mine?.purchaseState === 'pending') return 'pending';
  if (entitled || mine?.purchaseState === 'purchased') return 'purchased';
  return 'pending';
}

export function purchaseFailure(e: unknown): BuyResult {
  const err = e as { code?: unknown; message?: string } | null;
  const code = String(err?.code ?? '').toLowerCase();
  if (/deferred|pending/.test(code)) return 'pending';
  if (code.includes('cancel') || err?.message?.toLowerCase().includes('cancel')) return 'cancelled';
  return 'error';
}
