import AsyncStorage from '@react-native-async-storage/async-storage';

export const SFX_KEY = 'klenzer.sfx.enabled.v1';

let enabled = true;
let loaded = false;
const listeners = new Set<(on: boolean) => void>();

/** Reads the saved Sound Effects choice (default on). Safe to call many times. */
export async function loadSoundPref(): Promise<boolean> {
  if (loaded) return enabled;
  try {
    const raw = await AsyncStorage.getItem(SFX_KEY);
    if (raw === 'off') enabled = false;
    else if (raw === 'on') enabled = true;
  } catch {}
  loaded = true;
  listeners.forEach((l) => l(enabled));
  return enabled;
}

export function soundEnabled(): boolean {
  return enabled;
}

export async function setSoundEnabled(on: boolean): Promise<void> {
  enabled = on;
  loaded = true;
  listeners.forEach((l) => l(on));
  try {
    await AsyncStorage.setItem(SFX_KEY, on ? 'on' : 'off');
  } catch {}
}

export function subscribeSoundPref(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
