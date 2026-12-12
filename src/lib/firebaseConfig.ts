/** Gitignored folder checked in at build time (see `app.json` Firebase plugin paths). */
export const FIREBASE_CONFIG_DIR = 'config/firebase';
export const FIREBASE_ANDROID_REL = `${FIREBASE_CONFIG_DIR}/google-services.json`;
export const FIREBASE_IOS_REL = `${FIREBASE_CONFIG_DIR}/GoogleService-Info.plist`;

let detected: boolean | null = null;

/** Resolves whether the native Firebase app was linked with valid config. */
export async function ensureFirebaseReady(): Promise<boolean> {
  if (detected !== null) return detected;
  try {
    const { getApp } = await import('@react-native-firebase/app');
    const app = getApp();
    detected = Boolean(app.options?.projectId);
  } catch {
    detected = false;
  }
  return detected;
}

export function firebaseReadySync(): boolean {
  return detected === true;
}