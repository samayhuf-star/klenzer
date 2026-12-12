import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'klenzer.rewarded.convertUntil.v1';
const MS_24H = 24 * 60 * 60 * 1000;

/** Rewarded ads unlock Live Photo convert for 24 hours (opt-in). */
export async function rewardedConvertActive(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const until = Number(raw);
    if (!until || Date.now() > until) return false;
    return true;
  } catch {
    return false;
  }
}

export async function grantRewardedConvert(): Promise<void> {
  const until = Date.now() + MS_24H;
  await AsyncStorage.setItem(KEY, String(until));
}