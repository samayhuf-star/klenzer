/**
 * Storage-reactive mood for the living sheep.
 * Light at about 40% used or less, calm through the middle, heavy from 80% used.
 * A used-up daily allowance feels heavy even when the phone still has room.
 */

export type MascotMood = 'light' | 'calm' | 'heavy';

/** Used ratio at or below this feels light. */
export const STORAGE_LIGHT_MAX = 0.4;
/** Used ratio at or above this feels heavy. */
export const STORAGE_HEAVY_MIN = 0.8;

export function usedRatio(used: number, total: number): number {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return 0.5;
  return Math.min(1, Math.max(0, used / total));
}

export function mascotMood(used: number, limitReached: boolean): MascotMood {
  if (limitReached) return 'heavy';
  if (!Number.isFinite(used)) return 'calm';
  if (used <= STORAGE_LIGHT_MAX) return 'light';
  if (used >= STORAGE_HEAVY_MIN) return 'heavy';
  return 'calm';
}

export function mascotHook(mood: MascotMood): string {
  if (mood === 'light') return 'Feeling light & cozy!';
  if (mood === 'heavy') return 'Your buddy is feeling heavy';
  return 'Cozy and calm';
}

/** Moods the illustrated sheep accepts, including the original light / calm / heavy names. */
export type SheepMood = MascotMood | 'happy' | 'celebrating' | 'normal' | 'scanning' | 'stressed' | 'cluttered';

export type SheepAsset = 'happy' | 'calm' | 'heavy';

/** Which illustrated PNG a mood should show. */
export function sheepAssetKey(mood: SheepMood): SheepAsset {
  if (mood === 'light' || mood === 'happy' || mood === 'celebrating') return 'happy';
  if (mood === 'heavy' || mood === 'stressed' || mood === 'cluttered') return 'heavy';
  return 'calm';
}
