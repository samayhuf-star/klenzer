import Constants from 'expo-constants';
import { Platform } from 'react-native';

export type PaywallPlacement = string;

export type PurchaseFailureParams = {
  product_id: string;
  error_code: string;
  error_message: string;
  cancelled: boolean;
};

const firebaseEnabled = () =>
  Platform.OS !== 'web' && Constants.expoConfig?.extra?.firebaseEnabled === true;

let booted = false;

type AnalyticsApi = typeof import('@react-native-firebase/analytics');
type CrashApi = typeof import('@react-native-firebase/crashlytics');

async function loadAnalyticsApi(): Promise<AnalyticsApi | null> {
  if (!firebaseEnabled()) return null;
  try {
    return await import('@react-native-firebase/analytics');
  } catch {
    return null;
  }
}

async function loadCrashApi(): Promise<CrashApi | null> {
  if (!firebaseEnabled()) return null;
  try {
    return await import('@react-native-firebase/crashlytics');
  } catch {
    return null;
  }
}

/** Configure Analytics + Crashlytics once at app start. */
export async function initFirebaseTelemetry(): Promise<void> {
  if (!firebaseEnabled() || booted) return;
  booted = true;
  try {
    const crashApi = await loadCrashApi();
    if (crashApi) {
      await crashApi.setCrashlyticsCollectionEnabled(crashApi.getCrashlytics(), !__DEV__);
    }
    await trackAppOpen();
  } catch {
    // Telemetry must never block the app.
  }
}

export async function trackAppOpen(): Promise<void> {
  const api = await loadAnalyticsApi();
  if (!api) return;
  const analytics = api.getAnalytics();
  try {
    await api.logAppOpen(analytics);
    await api.logEvent(analytics, 'app_open', { platform: Platform.OS });
  } catch {
    // no-op
  }
}

/** Firebase `screen_view` for navigation transitions. */
export async function trackScreenView(screenName: string, screenClass?: string): Promise<void> {
  const api = await loadAnalyticsApi();
  if (!api || !screenName) return;
  const name = screenName.slice(0, 40);
  try {
    const analytics = api.getAnalytics();
    await api.logScreenView(analytics, {
      screen_name: name,
      screen_class: (screenClass ?? name).slice(0, 100),
    });
  } catch {
    // no-op
  }
}

function analyticsOr(api: AnalyticsApi) {
  return api.getAnalytics();
}

export async function trackPaywallView(placement: PaywallPlacement, screenIndex?: string | number): Promise<void> {
  const api = await loadAnalyticsApi();
  if (!api) return;
  try {
    await api.logEvent(analyticsOr(api), 'paywall_view', {
      placement: placement || 'unknown',
      screen_index: screenIndex === undefined || screenIndex === '' ? '-1' : String(screenIndex),
    });
  } catch {
    // no-op
  }
}

export async function trackPurchaseAttempt(productId: string): Promise<void> {
  const api = await loadAnalyticsApi();
  if (!api) return;
  try {
    await api.logEvent(analyticsOr(api), 'purchase_attempt', { product_id: productId });
  } catch {
    // no-op
  }
}

export async function trackOnboardingComplete(): Promise<void> {
  const api = await loadAnalyticsApi();
  if (!api) return;
  try {
    await api.logEvent(analyticsOr(api), 'onboarding_complete', {});
  } catch {
    // no-op
  }
}

export async function trackTrialStart(productId: string): Promise<void> {
  const api = await loadAnalyticsApi();
  if (!api) return;
  try {
    await api.logEvent(analyticsOr(api), 'trial_start', { product_id: productId });
  } catch {
    // no-op
  }
}

export async function trackPurchaseSuccess(productId: string, price?: string, currency?: string): Promise<void> {
  const api = await loadAnalyticsApi();
  if (!api) return;
  try {
    await api.logEvent(analyticsOr(api), 'purchase_success', {
      product_id: productId,
      price: price ?? '',
      currency: currency ?? '',
    });
  } catch {
    // no-op
  }
}

export async function trackPurchaseFail(params: PurchaseFailureParams): Promise<void> {
  const api = await loadAnalyticsApi();
  if (api) {
    try {
      await api.logEvent(analyticsOr(api), 'purchase_fail', params);
    } catch {
      // no-op
    }
  }
  await recordNonFatalError(new Error(`purchase_fail:${params.product_id}:${params.error_code}`), {
    phase: 'purchase',
    product_id: params.product_id,
    error_code: params.error_code,
    cancelled: params.cancelled,
  });
}

export async function trackProductsLoadFailed(message: string): Promise<void> {
  const api = await loadAnalyticsApi();
  if (api) {
    try {
      await api.logEvent(analyticsOr(api), 'products_load_failed', { message: message.slice(0, 100) });
    } catch {
      // no-op
    }
  }
  await recordNonFatalError(new Error(`products_load_failed:${message.slice(0, 80)}`), { phase: 'products' });
}

export async function recordNonFatalError(error: Error, context?: Record<string, string | boolean>): Promise<void> {
  const crashApi = await loadCrashApi();
  if (!crashApi) return;
  const crash = crashApi.getCrashlytics();
  try {
    if (context) {
      for (const [key, value] of Object.entries(context)) {
        await crashApi.setAttribute(crash, key, String(value));
      }
    }
    crashApi.recordError(crash, error);
  } catch {
    // no-op
  }
}

/** Map expo-router paths to stable analytics screen names. */
export function screenNameFromPath(pathname: string): string {
  if (!pathname || pathname === '/') return 'Home';
  if (pathname === '/onboarding') return 'Onboarding';
  if (pathname === '/paywall') return 'Paywall';
  if (pathname === '/settings') return 'Settings';
  if (pathname === '/privacy') return 'Privacy';
  if (pathname === '/cleaning') return 'Cleaning';
  if (pathname === '/done') return 'Done';
  if (pathname === '/swipe') return 'Swipe';
  if (pathname.startsWith('/review/')) {
    const kind = pathname.split('/')[2] ?? 'unknown';
    return `Review_${kind}`;
  }
  return pathname.replace(/^\//, '').replace(/\//g, '_') || 'Unknown';
}