import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { formatBytes } from './format';
import { track } from './analytics';
import { disablePush, enablePush, syncPush } from './push';
import { recentlyDeletedGuide } from './photosGuide';
import { planReminders, ReminderSpec } from './reminderPlan';

/**
 * Local, on-device reminders. These are scheduled by the phone itself and need no server.
 * Remote push (OneSignal) is separate and lives in ./push; it is switched by the same opt-in.
 * Reminders are opt-in. The plan is rolling and repeating (see ./reminderPlan): a daily + weekly trigger never
 * expire, and Day 1 / 3 / 7 / >80%-storage nudges are re-planned on every app open, so there is no 3-day cliff.
 * OneSignal handles additional remote tips — cap journeys in the dashboard to 2–3 helpful messages per day.
 */
const KEY = 'klenzer.reminders.v1';
const CHANNEL = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function remindersPref(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === 'on';
  } catch {
    return false;
  }
}

async function savePref(on: boolean) {
  try {
    await AsyncStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {}
}

export async function permissionState(): Promise<'granted' | 'denied' | 'undetermined'> {
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'denied';
  }
}

function toTrigger(spec: ReminderSpec, channelId?: string): Notifications.NotificationTriggerInput {
  const T = Notifications.SchedulableTriggerInputTypes;
  if (spec.trigger === 'daily') return { type: T.DAILY, hour: spec.hour, minute: spec.minute, channelId };
  if (spec.trigger === 'weekly') return { type: T.WEEKLY, weekday: spec.weekday, hour: spec.hour, minute: spec.minute, channelId };
  return { type: T.DATE, date: new Date(spec.at), channelId };
}

export type ReminderContext = { pendingBytes?: number; usedRatio?: number; newClutterCount?: number; streak?: number };

/** Clears and re-plans every reminder (call on each app open). Repeating triggers survive between opens. */
export async function scheduleReminders(opts: ReminderContext = {}): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const on = (await remindersPref()) && (await permissionState()) === 'granted';
    await syncPush(on);
    if (!on) return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Reminders', importance: Notifications.AndroidImportance.DEFAULT });
    }
    const channelId = Platform.OS === 'android' ? CHANNEL : undefined;
    const specs = planReminders({ now: new Date(), fmtBytes: formatBytes, ...opts });
    for (const spec of specs) {
      await Notifications.scheduleNotificationAsync({
        content: { title: spec.title, body: spec.body, data: { kind: spec.kind, source: 'klenzer_local' } },
        trigger: toTrigger(spec, channelId),
      });
    }
  } catch {}
}

/** A banner that slides in over Photos a moment after Klenzer opens it. Only if notifications are already allowed; never asks. */
export async function showPhotosHint(): Promise<void> {
  try {
    if ((await permissionState()) !== 'granted') return;
    const { hint } = recentlyDeletedGuide(Platform.Version);
    await Notifications.scheduleNotificationAsync({
      content: { title: hint.title, body: hint.body, data: { kind: 'photos_hint', source: 'klenzer_local' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2 },
    });
  } catch {}
}

/** Logs `notification_opened` when someone taps a local reminder. Returns an unsubscribe. */
export function listenForNotificationOpens(): () => void {
  try {
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const data = resp.notification.request.content.data as { kind?: string } | undefined;
      void track.notificationOpened(data?.kind ?? 'unknown', 'local');
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

/** Asks the OS for permission (first call shows the system prompt). Returns whether reminders are now on. */
export async function enableReminders(ctx: ReminderContext = {}): Promise<boolean> {
  try {
    let state = await permissionState();
    if (state === 'undetermined') {
      const r = await Notifications.requestPermissionsAsync();
      state = r.granted ? 'granted' : 'denied';
    }
    if (state !== 'granted') return false;
    await savePref(true);
    await enablePush();
    await scheduleReminders(ctx);
    return true;
  } catch {
    return false;
  }
}

export async function disableReminders(): Promise<void> {
  await savePref(false);
  await disablePush();
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {}
}
