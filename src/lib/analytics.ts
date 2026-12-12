import { ensureFirebaseReady, firebaseReadySync } from './firebaseConfig';

export type AnalyticsEvent =
  | 'onboarding_complete'
  | 'paywall_shown'
  | 'purchase_started'
  | 'purchase_completed';

let ready = false;
let missingLogged = false;

async function analytics() {
  if (!(await ensureFirebaseReady())) {
    if (!missingLogged) {
      missingLogged = true;
      console.log('[klenzer-analytics] Firebase native config missing; events are no-ops. See MISSING_CONFIG.md');
    }
    return null;
  }
  try {
    const { getApp } = await import('@react-native-firebase/app');
    const { getAnalytics } = await import('@react-native-firebase/analytics');
    return getAnalytics(getApp());
  } catch (e) {
    console.log('[klenzer-analytics] module unavailable', e);
    return null;
  }
}

export async function initAnalytics(): Promise<boolean> {
  if (ready) return firebaseReadySync();
  const a = await analytics();
  ready = !!a;
  return ready;
}

export function onboardingStepEvent(step: number): string {
  return `onboarding_step_${step}`;
}

export async function logAnalyticsEvent(
  event: AnalyticsEvent | ReturnType<typeof onboardingStepEvent>,
  params?: Record<string, string | number>,
): Promise<void> {
  try {
    const a = await analytics();
    if (!a) return;
    const { logEvent } = await import('@react-native-firebase/analytics');
    await logEvent(a, event, params);
  } catch (e) {
    console.log('[klenzer-analytics] log failed', event, e);
  }
}