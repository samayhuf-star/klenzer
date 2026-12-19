/** Fraction of storage used, 0..1. Unknown totals read as 0 so the ring stays empty instead of lying. */
export function usedRatio(used: number, total: number): number {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(1, Math.max(0, used / total));
}
