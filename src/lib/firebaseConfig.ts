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