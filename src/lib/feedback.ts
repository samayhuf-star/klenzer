import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { playSfx, SfxName } from './sfx';

/**
 * One call per key moment: haptic + sound, both guarded.
 * iPad, Apple Silicon Mac ("Designed for iPad") and simulators have no Taptic Engine, so every
 * Haptics call is wrapped: sync throws and async rejections are swallowed.
 */
export type CueName = 'scan_start' | 'discovery_ping' | 'swipe' | 'delete' | 'cleanup_complete' | 'theme_switch';

type HapticKind = 'light' | 'medium' | 'select' | 'success' | 'warning';

export const CUE_HAPTIC: Record<CueName, HapticKind> = {
  scan_start: 'medium',
  discovery_ping: 'light',
  swipe: 'select',
  delete: 'warning',
  cleanup_complete: 'success',
  theme_switch: 'select',
};

export const hapticsSupported = Platform.OS === 'ios' || Platform.OS === 'android';

export function safeHaptic(kind: HapticKind): void {
  if (!hapticsSupported) return;
  try {
    let p: Promise<void> | undefined;
    switch (kind) {
      case 'light':
        p = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'medium':
        p = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'select':
        p = Haptics.selectionAsync();
        break;
      case 'success':
        p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'warning':
        p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
    }
    p?.catch(() => {});
  } catch {}
}

export function cue(name: CueName): void {
  safeHaptic(CUE_HAPTIC[name]);
  playSfx(name as SfxName);
}
