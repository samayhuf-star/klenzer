import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { lastFullscreenAdAt } from './adSession';
import { track } from './analytics';
import { recordNonFatal } from './crashlytics';
import { parseHistory, reviewDecision } from './storeReviewPolicy';

const KEY = 'klenzer.review.history.v1';

/**
 * Asks for a rating only after a clean cleanup win, with ad / frequency throttling.
 * Guarded for iPad, Apple Silicon Mac and simulators where the sheet may be unavailable.
 */
export async function maybeRequestReview(win: { freedBytes: number; itemsRemoved: number; adShownThisVisit?: boolean }, trigger = 'cleanup_win'): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const history = parseHistory(await AsyncStorage.getItem(KEY));
    const d = reviewDecision({ now: Date.now(), history, lastFullscreenAdAt: lastFullscreenAdAt(), ...win });
    if (!d.ok) return false;
    const StoreReview = await import('expo-store-review');
    if (!(await StoreReview.hasAction())) return false;
    await AsyncStorage.setItem(KEY, JSON.stringify([...history, Date.now()].slice(-10)));
    void track.reviewPrompted(trigger);
    await StoreReview.requestReview();
    return true;
  } catch (e) {
    recordNonFatal(e, 'store_review');
    return false;
  }
}

/** Manual "Rate Klenzer" row in Settings: explicit user intent, so no throttle, but still guarded. */
export async function requestReviewFromSettings(): Promise<void> {
  try {
    const StoreReview = await import('expo-store-review');
    if (await StoreReview.hasAction()) {
      void track.reviewPrompted('settings');
      await StoreReview.requestReview();
    }
  } catch {}
}
