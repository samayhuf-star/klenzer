import * as SecureStore from 'expo-secure-store';
import {
  isTrialActiveAt,
  isTrialExpiredAt,
  LIFETIME_APP_TRIAL_DAYS,
  trialEndMs,
} from './lifetime-trial-core';

export { isTrialActiveAt, isTrialExpiredAt, LIFETIME_APP_TRIAL_DAYS, trialEndMs };

const SECURE_KEY = 'klenzer.lifetime_trial_start_ms';

export async function readLifetimeTrialStartMs(): Promise<number | null> {
  try {
    const raw = await SecureStore.getItemAsync(SECURE_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export async function isLifetimeAppTrialActive(): Promise<boolean> {
  const start = await readLifetimeTrialStartMs();
  return isTrialActiveAt(start);
}

export async function lifetimeAppTrialWasStarted(): Promise<boolean> {
  return (await readLifetimeTrialStartMs()) != null;
}

export async function lifetimeAppTrialExpired(): Promise<boolean> {
  const start = await readLifetimeTrialStartMs();
  return isTrialExpiredAt(start);
}

/** Returns false if a trial was already started (Keychain may retain across reinstall). */
export async function startLifetimeAppTrial(nowMs = Date.now()): Promise<boolean> {
  const existing = await readLifetimeTrialStartMs();
  if (existing != null) return false;
  try {
    await SecureStore.setItemAsync(SECURE_KEY, String(nowMs));
    return true;
  } catch {
    return false;
  }
}