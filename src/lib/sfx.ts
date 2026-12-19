import { Platform } from 'react-native';
import { loadSoundPref, soundEnabled } from './soundPrefs';

/** The six bundled, locally synthesized UI sounds (see scripts/generate-sfx.js). No network involved. */
export type SfxName = 'scan_start' | 'discovery_ping' | 'swipe' | 'delete' | 'cleanup_complete' | 'theme_switch';

type Player = { play: () => void; seekTo: (s: number) => Promise<void> | void; volume: number; release?: () => void };

const SOURCES: Record<SfxName, () => number> = {
  scan_start: () => require('../../assets/sfx/scan_start.wav'),
  discovery_ping: () => require('../../assets/sfx/discovery_ping.wav'),
  swipe: () => require('../../assets/sfx/swipe.wav'),
  delete: () => require('../../assets/sfx/delete.wav'),
  cleanup_complete: () => require('../../assets/sfx/cleanup_complete.wav'),
  theme_switch: () => require('../../assets/sfx/theme_switch.wav'),
};

const VOLUME: Record<SfxName, number> = { scan_start: 0.5, discovery_ping: 0.35, swipe: 0.4, delete: 0.55, cleanup_complete: 0.6, theme_switch: 0.4 };

const players = new Map<SfxName, Player>();
let audioReady: Promise<boolean> | null = null;
let unavailable = false;
const lastPlayed = new Map<SfxName, number>();
/** Minimum gap per sound so a burst of events (e.g. discovery pings) never turns into a buzz. */
const MIN_GAP_MS = 90;

type AudioMod = typeof import('expo-audio');
let mod: AudioMod | null = null;

function ensureAudio(): Promise<boolean> {
  if (audioReady) return audioReady;
  audioReady = (async () => {
    if (unavailable || Platform.OS === 'web') return false;
    try {
      mod = require('expo-audio') as AudioMod;
      // Respect the iOS silent switch: UI sounds never override it. Mix so music/podcasts keep playing.
      await mod.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', allowsRecording: false, shouldPlayInBackground: false });
      return true;
    } catch {
      unavailable = true;
      return false;
    }
  })();
  return audioReady;
}

function playerFor(name: SfxName): Player | null {
  const cached = players.get(name);
  if (cached) return cached;
  if (!mod) return null;
  try {
    const p = mod.createAudioPlayer(SOURCES[name]()) as unknown as Player;
    p.volume = VOLUME[name];
    players.set(name, p);
    return p;
  } catch {
    return null;
  }
}

/** Fire-and-forget. Never throws; silently no-ops when disabled, muted, or unsupported. */
export function playSfx(name: SfxName): void {
  if (!soundEnabled()) return;
  const now = Date.now();
  if (now - (lastPlayed.get(name) ?? 0) < MIN_GAP_MS) return;
  lastPlayed.set(name, now);
  void (async () => {
    try {
      if (!(await ensureAudio())) return;
      const p = playerFor(name);
      if (!p) return;
      await p.seekTo(0);
      p.play();
    } catch {}
  })();
}

/** Warms the pref and audio session at launch so the first cue is instant. */
export async function initSfx(): Promise<void> {
  await loadSoundPref();
  if (soundEnabled()) await ensureAudio();
}
