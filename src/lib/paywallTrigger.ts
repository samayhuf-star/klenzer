/** Contextual paywall triggers (pure). Midnight Pulse paywall opens at moments of intent, not at random. */
export type SmartCleanGate = { action: 'run' } | { action: 'paywall'; placement: 'daily-limit'; blocked: number };

/**
 * Smart Clean All: Pro always runs. A free user with no cleanups left goes straight to the paywall
 * instead of confirming a clean that cannot happen. A plan that only partly fits still runs: the
 * store gate then offers the free slice or Pro, so free users are never blocked from their allowance.
 */
export function smartCleanGate(input: { isPro: boolean; planItems: number; remaining: number }): SmartCleanGate {
  if (input.isPro || input.planItems <= 0) return { action: 'run' };
  if (input.remaining <= 0) return { action: 'paywall', placement: 'daily-limit', blocked: input.planItems };
  return { action: 'run' };
}
