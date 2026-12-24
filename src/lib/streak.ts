import AsyncStorage from '@react-native-async-storage/async-storage';
import { localDayKey } from './gating';
import { sumFull } from './itemBytes';
import type { ScanResult } from './scanner';

/** Daily Cleanup Streak. Pure functions + a thin AsyncStorage layer. */
export const STREAK_KEY = 'klenzer.streak.v1';

export type StreakState = { current: number; best: number; lastDay: string | null };
export const emptyStreak = (): StreakState => ({ current: 0, best: 0, lastDay: null });

const dayNumber = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

/** Streak value to display now: a streak that missed yesterday is already broken. */
export function visibleStreak(s: StreakState, now: Date): number {
  if (!s.lastDay) return 0;
  const gap = dayNumber(localDayKey(now)) - dayNumber(s.lastDay);
  return gap <= 1 ? s.current : 0;
}

export function doneToday(s: StreakState, now: Date): boolean {
  return s.lastDay === localDayKey(now);
}

/** Records a cleanup win for today. Returns the new state and whether today's streak day is new. */
export function recordCleanupDay(s: StreakState, now: Date): { state: StreakState; incremented: boolean } {
  const today = localDayKey(now);
  if (s.lastDay === today) return { state: s, incremented: false };
  const gap = s.lastDay ? dayNumber(today) - dayNumber(s.lastDay) : Infinity;
  const current = gap === 1 ? s.current + 1 : 1;
  return { state: { current, best: Math.max(s.best, current), lastDay: today }, incremented: true };
}

export function parseStreak(raw: string | null | undefined): StreakState {
  if (!raw) return emptyStreak();
  try {
    const v = JSON.parse(raw) as Partial<StreakState>;
    if (typeof v.current === 'number' && typeof v.best === 'number') {
      return { current: Math.max(0, v.current), best: Math.max(0, v.best), lastDay: typeof v.lastDay === 'string' ? v.lastDay : null };
    }
  } catch {}
  return emptyStreak();
}

export async function loadStreak(): Promise<StreakState> {
  try {
    return parseStreak(await AsyncStorage.getItem(STREAK_KEY));
  } catch {
    return emptyStreak();
  }
}

export async function saveStreak(s: StreakState): Promise<void> {
  try {
    await AsyncStorage.setItem(STREAK_KEY, JSON.stringify(s));
  } catch {}
}

export type NewClutter = { screenshots: number; duplicates: number; videos: number; total: number; bytes: number };

/** "Today's New Clutter": scan items created since local midnight. */
export function todaysNewClutter(result: ScanResult | null, now: Date): NewClutter {
  const empty = { screenshots: 0, duplicates: 0, videos: 0, total: 0, bytes: 0 };
  if (!result) return empty;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  // creationTime is ms on iOS; tolerate seconds just in case.
  const isToday = (t: number) => (t < 1e11 ? t * 1000 : t) >= start;
  const shots = result.screenshots.filter((i) => isToday(i.creationTime));
  const vids = result.largeVideos.filter((i) => isToday(i.creationTime));
  const dupExtras = result.duplicates.flatMap((g) => g.items.slice(1)).filter((i) => isToday(i.creationTime));
  const all = [...shots, ...vids, ...dupExtras];
  return { screenshots: shots.length, duplicates: dupExtras.length, videos: vids.length, total: all.length, bytes: sumFull(all) };
}

const some = (n: number, one: string) => (n > 0 ? [`${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`] : []);

/** "23 screenshots · 2 videos": only the kinds that have something new. */
export function clutterBreakdown(c: NewClutter): string {
  return [...some(c.screenshots, 'screenshot'), ...some(c.duplicates, 'duplicate'), ...some(c.videos, 'video')].join(' · ');
}

/** The review list that holds most of today's clutter. */
export function clutterKind(c: NewClutter): 'screenshots' | 'duplicates' | 'videos' {
  if (c.screenshots >= c.duplicates && c.screenshots >= c.videos) return 'screenshots';
  return c.duplicates >= c.videos ? 'duplicates' : 'videos';
}
