import { displayPrice, pricePeriod } from './paywall';
import { purchaseFailure, purchaseOutcome } from './purchaseOutcome';

const sku = 'com.krosz.klenzer.yearly';

describe('purchase outcome', () => {
  it('unlocks only for a completed purchase or a reported entitlement', () => {
    expect(purchaseOutcome({ productId: sku, purchaseState: 'purchased' }, sku, false)).toBe('purchased');
    expect(purchaseOutcome([], sku, true)).toBe('purchased');
  });
  it('never unlocks while the payment is still waiting', () => {
    expect(purchaseOutcome([{ productId: sku, purchaseState: 'pending' }], sku, true)).toBe('pending');
    expect(purchaseOutcome([], sku, false)).toBe('pending');
    expect(purchaseOutcome(null, sku, false)).toBe('pending');
    expect(purchaseOutcome({ productId: 'other', purchaseState: 'purchased' }, sku, false)).toBe('pending');
  });
  it('tells cancel, waiting and failure apart', () => {
    expect(purchaseFailure({ code: 'user-cancelled' })).toBe('cancelled');
    expect(purchaseFailure({ code: 'deferred-payment' })).toBe('pending');
    expect(purchaseFailure({ code: 'network-error', message: 'offline' })).toBe('error');
  });
  it('states how often each plan is charged', () => {
    expect(pricePeriod('yearly')).toBe('per year');
    expect(pricePeriod('weekly')).toBe('per week');
    expect(pricePeriod('lifetime')).toBe('one time');
    expect(displayPrice(' $29.99 ')).toBe('$29.99');
  });
});
