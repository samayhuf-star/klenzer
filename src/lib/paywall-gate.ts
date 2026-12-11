import AsyncStorage from '@react-native-async-storage/async-storage';

/** Key actions (e.g. free cleanups that consume daily allowance) before an auto paywall. */
export const PAYWALL_KEY_ACTIONS_BEFORE_PROMPT = 5;

export type AutoPaywallPlacement = 'post_onboarding' | 'daily' | 'usage';

const KEYS = {
  postOnboarding: 'klenzer.paywall.post_onboarding.v1',
  lastDaily: 'klenzer.paywall.last_daily.v1',
  usageActions: 'klenzer.paywall.usage_actions.v1',
};

let sessionAutoPaywallShown = false;

export function localDayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function resetSessionPaywallGate(): void {
  sessionAutoPaywallShown = false;
}

export function sessionPaywallAlreadyShown(): boolean {
  return sessionAutoPaywallShown;
}

export async function queuePostOnboardingPaywall(): Promise<void> {
  await AsyncStorage.setItem(KEYS.postOnboarding, '1');
}

export async function markPaywallPresented(placement: AutoPaywallPlacement): Promise<void> {
  sessionAutoPaywallShown = true;
  if (placement === 'post_onboarding') {
    await AsyncStorage.removeItem(KEYS.postOnboarding);
  }
  if (placement === 'daily') {
    await AsyncStorage.setItem(KEYS.lastDaily, localDayKey());
  }
  if (placement === 'usage') {
    await AsyncStorage.setItem(KEYS.usageActions, '0');
  }
}

/** Marks session + daily/usage bookkeeping when any non-settings paywall is shown. */
export async function notePaywallOpened(placement: string): Promise<void> {
  if (placement === 'settings') return;
  sessionAutoPaywallShown = true;
  if (placement === 'post_onboarding') {
    await AsyncStorage.removeItem(KEYS.postOnboarding);
    return;
  }
  if (placement === 'daily') {
    await AsyncStorage.setItem(KEYS.lastDaily, localDayKey());
    return;
  }
  if (placement === 'usage') {
    await AsyncStorage.setItem(KEYS.usageActions, '0');
  }
}

export async function recordPaywallKeyAction(): Promise<void> {
  const raw = await AsyncStorage.getItem(KEYS.usageActions);
  const count = Number(raw) || 0;
  await AsyncStorage.setItem(KEYS.usageActions, String(count + 1));
}

export async function pickAutoPaywallPlacement(input: {
  isPro: boolean;
  onboarded: boolean;
}): Promise<AutoPaywallPlacement | null> {
  if (input.isPro || !input.onboarded || sessionAutoPaywallShown) return null;

  const [post, lastDaily, usageRaw] = await Promise.all([
    AsyncStorage.getItem(KEYS.postOnboarding),
    AsyncStorage.getItem(KEYS.lastDaily),
    AsyncStorage.getItem(KEYS.usageActions),
  ]);

  if (post === '1') return 'post_onboarding';

  const today = localDayKey();
  if (lastDaily !== today) return 'daily';

  const usage = Number(usageRaw) || 0;
  if (usage >= PAYWALL_KEY_ACTIONS_BEFORE_PROMPT) return 'usage';

  return null;
}

/** Firebase `paywall_view.placement` values. */
export function analyticsPaywallPlacement(placement: string): string {
  if (placement === 'post_onboarding' || placement === 'daily' || placement === 'usage' || placement === 'settings') {
    return placement;
  }
  return 'usage';
}