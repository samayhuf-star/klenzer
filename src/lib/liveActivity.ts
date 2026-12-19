import { Platform } from 'react-native';
import { loadLiveActivityNative, LiveActivityNative } from '../../modules/klenzer-live-activity';

/**
 * Dynamic Island / Live Activity + Home Screen widget bridge.
 * Every call is a safe no-op unless: iOS >= 16.1 (Live Activities), native module linked
 * (so not Expo Go / Jest / Android / web), and the user has Live Activities enabled.
 * Never throws, never blocks the scan.
 */
export type ScanPhase = 'reading' | 'measuring' | 'comparing' | 'done';

const MIN_IOS = 16.1;
const THROTTLE_MS = 1000;

let native: LiveActivityNative | null | undefined;
let active = false;
let lastSent = 0;

export const iosVersion = (v: string | number = Platform.Version): number => {
  if (typeof v === 'number') return v;
  const [maj, min] = v.split('.');
  return parseFloat(`${parseInt(maj, 10) || 0}.${parseInt(min, 10) || 0}`);
};

export function liveActivityApi(): LiveActivityNative | null {
  if (native !== undefined) return native;
  native = null;
  try {
    if (Platform.OS === 'ios' && iosVersion() >= MIN_IOS) native = loadLiveActivityNative();
  } catch {
    native = null;
  }
  return native;
}

const guard = <T>(fn: () => T): T | undefined => {
  try {
    return fn();
  } catch {
    return undefined;
  }
};

const fraction = (done: number, total: number): number => (total > 0 ? Math.min(1, Math.max(0, done / total)) : 0);

/** Overall progress across the three scan phases (reading 0-30%, measuring 30-70%, comparing 70-100%). */
export function overallProgress(phase: ScanPhase, done: number, total: number): number {
  const f = fraction(done, total);
  if (phase === 'reading') return f * 0.3;
  if (phase === 'measuring') return 0.3 + f * 0.4;
  if (phase === 'comparing') return 0.7 + f * 0.3;
  return 1;
}

export async function startScanActivity(): Promise<void> {
  const n = liveActivityApi();
  if (!n) return;
  try {
    if (!guard(() => n.isSupported())) return;
    active = (await n.start(0, 0, 'reading')) === true;
    lastSent = Date.now();
  } catch {
    active = false;
  }
}

export function updateScanActivity(phase: ScanPhase, done: number, total: number, gbFound: number): void {
  const n = liveActivityApi();
  if (!n || !active) return;
  const now = Date.now();
  if (now - lastSent < THROTTLE_MS) return;
  lastSent = now;
  n.update(overallProgress(phase, done, total), Math.max(0, gbFound), phase).catch(() => {});
}

export async function endScanActivity(gbFound: number): Promise<void> {
  const n = liveActivityApi();
  if (!n || !active) return;
  active = false;
  try {
    await n.end(Math.max(0, gbFound));
  } catch {}
}

/** Push the latest storage numbers (bytes) to the Home Screen widget via the App Group. */
export function syncWidgetSnapshot(usedBytes: number, totalBytes: number, reclaimableBytes: number): void {
  const n = liveActivityApi();
  if (!n || !(totalBytes > 0)) return;
  const pct = Math.min(100, Math.max(0, (usedBytes / totalBytes) * 100));
  guard(() => n.syncWidget(pct, Math.max(0, reclaimableBytes) / 1e9, totalBytes / 1e9));
}

/** Test hook. */
export const __resetLiveActivityForTests = () => {
  native = undefined;
  active = false;
  lastSent = 0;
};
