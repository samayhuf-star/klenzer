import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { ONESIGNAL_APP_ID } from './config';
import { resolveOneSignalAppId, startOneSignalSdk } from './oneSignalAppId';

/**
 * Remote push through OneSignal.
 *
 * The SDK is initialized at startup with consent required, so it does not send
 * anything until the user turns notifications on in this version or later.
 * People who only enabled local reminders in an older build are not enrolled
 * until they toggle notifications again.
 */
const KEY = 'klenzer.push.v1';

const extraAppId = Constants.expoConfig?.extra?.oneSignalAppId;
export const ONESIGNAL_RESOLVED_APP_ID = resolveOneSignalAppId({
  env: process.env.EXPO_PUBLIC_ONESIGNAL_APP_ID,
  extra: typeof extraAppId === 'string' ? extraAppId : undefined,
  fallback: ONESIGNAL_APP_ID,
});

const SUPPORTED = Platform.OS === 'ios' || Platform.OS === 'android';

type OneSignalModule = typeof import('react-native-onesignal');
let sdk: OneSignalModule['OneSignal'] | null = null;
let started = false;
let unavailable = false;

/**
 * Initialize OneSignal once, during startup. Safe to call again.
 * Missing native module (Expo Go, web) or a blank App ID leaves the app running.
 */
export function initOneSignal(): boolean {
  if (!SUPPORTED || unavailable) return false;
  if (started) return true;
  try {
    const mod = require('react-native-onesignal') as OneSignalModule;
    if (!startOneSignalSdk(mod.OneSignal, ONESIGNAL_RESOLVED_APP_ID)) {
      unavailable = true;
      return false;
    }
    sdk = mod.OneSignal;
    started = true;
    return true;
  } catch {
    unavailable = true;
    return false;
  }
}

export const pushConfigured = SUPPORTED && !!ONESIGNAL_RESOLVED_APP_ID;

async function pushPref(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === 'on';
  } catch {
    return false;
  }
}

/** The user just turned notifications on: record consent for remote push and subscribe. */
export async function enablePush(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, 'on');
  } catch {}
  await syncPush(true);
}

/** The user turned notifications off: unsubscribe and withdraw consent. */
export async function disablePush(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, 'off');
  } catch {}
  await syncPush(false);
}

/**
 * Brings OneSignal in line with the user's choice. Call on app open with whether notifications
 * are currently on and allowed by the OS.
 */
export async function syncPush(notificationsOn: boolean): Promise<void> {
  try {
    if (!initOneSignal() || !sdk) return;
    const consented = notificationsOn && (await pushPref());
    if (consented) {
      sdk.setConsentGiven(true);
      sdk.User.pushSubscription.optIn();
      sdk.User.addTags({ klenzer_remote_daily_cap: '3', klenzer_remote_daily_min: '2' });
    } else {
      sdk.User.pushSubscription.optOut();
      sdk.setConsentGiven(false);
    }
  } catch {}
}

/** Sets OneSignal user tags (no PII) so Day 1 / 3 / 7 and storage-alert journeys can target the right people. */
export async function setRetentionTags(tags: Record<string, string>): Promise<void> {
  try {
    if (!(await pushPref())) return;
    if (!initOneSignal() || !sdk) return;
    sdk.User.addTags(tags);
  } catch {}
}

/** Logs `notification_opened` for OneSignal pushes. Safe no-op when the SDK is unavailable. */
export function listenForPushOpens(onOpen: (kind: string) => void): () => void {
  try {
    if (!initOneSignal() || !sdk) return () => {};
    const handler = (event: { notification?: { additionalData?: Record<string, unknown> } }) => {
      const kind = event?.notification?.additionalData?.kind;
      onOpen(typeof kind === 'string' ? kind : 'remote');
    };
    sdk.Notifications.addEventListener('click', handler as never);
    return () => {
      try {
        sdk?.Notifications.removeEventListener('click', handler as never);
      } catch {}
    };
  } catch {
    return () => {};
  }
}
