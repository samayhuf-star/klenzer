// Native bridge. Kept optional so Android, Jest, web and Expo Go never throw.
import { Platform } from 'react-native';

export type LiveActivityNative = {
  isSupported: () => boolean;
  start: (progress: number, gbFound: number, phase: string) => Promise<boolean>;
  update: (progress: number, gbFound: number, phase: string) => Promise<void>;
  end: (gbFound: number) => Promise<void>;
  syncWidget: (usedPercent: number, reclaimableGB: number, totalGB: number) => void;
};

export function loadLiveActivityNative(): LiveActivityNative | null {
  if (Platform.OS !== 'ios') return null;
  try {
    const { requireOptionalNativeModule } = require('expo') as {
      requireOptionalNativeModule: (name: string) => LiveActivityNative | null;
    };
    return requireOptionalNativeModule('KlenzerLiveActivity');
  } catch {
    return null;
  }
}
