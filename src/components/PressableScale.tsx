import { ReactNode } from 'react';
import { Platform, Pressable, StyleProp, ViewStyle } from 'react-native';
import { safeHaptic } from '../lib/feedback';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useReduceMotion } from '../theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = {
  children: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  haptic?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'link' | 'checkbox' | 'radio' | 'tab' | 'switch';
  accessibilityState?: { checked?: boolean; disabled?: boolean; selected?: boolean };
  accessibilityValue?: { text?: string };
  hitSlop?: number;
  testID?: string;
};

/** Spring press feedback (0.96 within ~80ms) and a light haptic. Reduce Motion swaps the spring for a fade. */
export function PressableScale({ children, onPress, onLongPress, style, disabled, haptic = true, testID, hitSlop, ...a11y }: Props) {
  const reduce = useReduceMotion();
  const s = useSharedValue(1);
  const h = useSharedValue(0);
  const anim = useAnimatedStyle(() =>
    reduce ? { opacity: (s.value === 1 ? 1 : 0.7) * (1 - 0.08 * h.value) } : { transform: [{ scale: s.value * (1 + 0.015 * h.value) }], opacity: 1 - 0.06 * h.value },
  );
  const down = () => {
    // eslint-disable-next-line react-hooks/immutability
    s.value = reduce ? withTiming(0.99, { duration: 60 }) : withSpring(0.96, { damping: 18, stiffness: 520 });
  };
  // Pointer hover (iPad trackpad, Mac "Designed for iPad", web). Never fires on touch-only phones.
  const hoverIn = () => {
    if (disabled) return;
    // eslint-disable-next-line react-hooks/immutability
    h.value = reduce ? withTiming(1, { duration: 100 }) : withSpring(1, { damping: 18, stiffness: 400 });
  };
  const hoverOut = () => {
    // eslint-disable-next-line react-hooks/immutability
    h.value = reduce ? withTiming(0, { duration: 100 }) : withSpring(0, { damping: 18, stiffness: 400 });
  };
  const up = () => {
    // eslint-disable-next-line react-hooks/immutability
    s.value = reduce ? withTiming(1, { duration: 120 }) : withSpring(1, { damping: 14, stiffness: 300 });
  };
  return (
    <AnimatedPressable
      {...a11y}
      testID={testID}
      hitSlop={hitSlop}
      accessibilityRole={a11y.accessibilityRole ?? 'button'}
      accessibilityState={{ ...a11y.accessibilityState, disabled: disabled || a11y.accessibilityState?.disabled }}
      disabled={disabled}
      onHoverIn={hoverIn}
      onHoverOut={hoverOut}
      onPressIn={down}
      onPressOut={up}
      onLongPress={onLongPress}
      onPress={() => {
        if (haptic) safeHaptic('light');
        onPress?.();
      }}
      style={[style, anim, Platform.OS === 'web' && ({ cursor: disabled ? 'default' : 'pointer' } as object), disabled && { opacity: 0.5 }]}>
      {children}
    </AnimatedPressable>
  );
}
