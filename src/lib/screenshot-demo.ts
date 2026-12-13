import { Platform } from 'react-native';
import type { DiskInfo } from './disk';
import { LARGE_VIDEO_BYTES, type DuplicateGroup, type Item, type ScanResult } from './scanner';

declare const __DEV__: boolean | undefined;

const SESSION_KEY = 'klenzer.screenshotDemo.v1';
let latched = false;

function readQueryDemo(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('demo') === '1';
  } catch {
    return false;
  }
}

function readSessionDemo(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Web-only seeded library for store screenshots. Never active in production (`__DEV__` is false there).
 * Enable with `?demo=1` or `EXPO_PUBLIC_SCREENSHOT_DEMO=1` while running Expo web locally.
 * The `?demo=1` flag is latched for the browser tab so Expo Router client navigations keep the seed data.
 */
export function isScreenshotDemo(): boolean {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return false;
  if (Platform.OS !== 'web') return false;
  if (process.env.EXPO_PUBLIC_SCREENSHOT_DEMO === '1') return true;
  if (latched || readSessionDemo()) {
    latched = true;
    return true;
  }
  if (readQueryDemo()) {
    latched = true;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {}
    return true;
  }
  return false;
}

export function markScreenshotDemoUi(): void {
  if (!isScreenshotDemo() || typeof document === 'undefined') return;
  document.title = 'Klenzer · screenshot demo';
}

const DEMO_FILES = {
  dupA: 'dup-a.jpg',
  dupB: 'dup-b.jpg',
  park: 'park.jpg',
  sunset: 'sunset.jpg',
  ss1: 'screenshot-1.jpg',
  ss2: 'screenshot-2.jpg',
  ss3: 'screenshot-3.jpg',
  vid1: 'video-poster-1.jpg',
  vid2: 'video-poster-2.jpg',
} as const;

function assetUri(file: string): string {
  if (Platform.OS === 'web') {
    const base = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    return `${base}/demo/${file}`;
  }
  return `klenzer-demo:///${file}`;
}

function photo(id: string, filename: string, file: string, size: number, creationTime: number, w = 1200, h = 1600): Item {
  return {
    id,
    uri: assetUri(file),
    filename,
    width: w,
    height: h,
    creationTime,
    duration: 0,
    size,
    isVideo: false,
  };
}

function video(id: string, filename: string, file: string, size: number, creationTime: number, duration: number): Item {
  return {
    id,
    uri: assetUri(file),
    filename,
    width: 1920,
    height: 1080,
    creationTime,
    duration,
    size,
    isVideo: true,
  };
}

const T0 = new Date('2026-11-08T14:22:11.000Z').getTime();

export function screenshotDemoDisk(): DiskInfo {
  const total = 128 * 1e9;
  const free = 6.2 * 1e9;
  return { total, free, used: total - free };
}

export const SCREENSHOT_DEMO_TEMP_BYTES = 48 * 1e6;

export function screenshotDemoScanResult(): ScanResult {
  const dupGroup1: DuplicateGroup = {
    key: '1200x1600|' + T0,
    items: [
      photo('demo-dup-1a', 'IMG_4821.JPG', DEMO_FILES.dupA, 4_200_000, T0),
      photo('demo-dup-1b', 'IMG_4821 (1).JPG', DEMO_FILES.dupA, 4_180_000, T0),
      photo('demo-dup-1c', 'IMG_4821 copy.JPG', DEMO_FILES.dupB, 4_175_000, T0),
    ],
  };
  const dupGroup2: DuplicateGroup = {
    key: '1200x1600|' + (T0 - 86_400_000),
    items: [
      photo('demo-dup-2a', 'IMG_5102.JPG', DEMO_FILES.park, 3_850_000, T0 - 86_400_000),
      photo('demo-dup-2b', 'IMG_5103.JPG', DEMO_FILES.park, 3_840_000, T0 - 86_400_000),
    ],
  };
  const screenshots = [
    photo('demo-ss-1', 'Screenshot_2026-11-01.png', DEMO_FILES.ss1, 1_240_000, T0 - 2 * 86_400_000, 1170, 2532),
    photo('demo-ss-2', 'Screenshot_2026-10-28.png', DEMO_FILES.ss2, 980_000, T0 - 5 * 86_400_000, 1170, 2532),
    photo('demo-ss-3', 'Screenshot_2026-10-15.png', DEMO_FILES.ss3, 760_000, T0 - 12 * 86_400_000, 1170, 2532),
  ];
  const largeVideos = [
    video('demo-vid-1', 'vacation_clip.MOV', DEMO_FILES.vid1, 842 * 1e6, T0 - 3 * 86_400_000, 312),
    video('demo-vid-2', 'screen_recording.MP4', DEMO_FILES.vid2, 156 * 1e6, T0 - 7 * 86_400_000, 184),
  ];
  const livePhotos = [photo('demo-live-1', 'IMG_5501.JPG', DEMO_FILES.sunset, 2_100_000, T0 - 4 * 86_400_000)];

  return {
    scannedAt: T0,
    photoCount: 12_842,
    videoCount: 318,
    duplicates: [dupGroup1, dupGroup2],
    screenshots,
    largeVideos: largeVideos.filter((v) => v.size >= LARGE_VIDEO_BYTES),
    livePhotos,
  };
}