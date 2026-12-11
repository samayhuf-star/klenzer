/** Pure Lifetime app-trial timing (no native imports — safe for Jest). */
export const LIFETIME_APP_TRIAL_DAYS = 7;

const MS_PER_DAY = 86_400_000;

export function trialEndMs(startMs: number): number {
  return startMs + LIFETIME_APP_TRIAL_DAYS * MS_PER_DAY;
}

export function isTrialActiveAt(startMs: number | null, nowMs = Date.now()): boolean {
  if (startMs == null || !Number.isFinite(startMs)) return false;
  return nowMs < trialEndMs(startMs);
}

export function isTrialExpiredAt(startMs: number | null, nowMs = Date.now()): boolean {
  if (startMs == null || !Number.isFinite(startMs)) return false;
  return nowMs >= trialEndMs(startMs);
}