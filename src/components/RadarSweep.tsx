import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, SharedValue, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useReduceMotion, useTheme } from '../theme';

/**
 * Live-scan radar: a track ring, a progress arc that springs toward the current %, and a soft sweep
 * wedge rotating around it. Reduce Motion: no sweep, the arc simply sets to the value.
 */
export function RadarSweep({ size = 132, progress, children }: { size?: number; progress: number; children?: ReactNode }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const spin = useSharedValue(0);
  const p = useSharedValue(0);
  const stroke = Math.max(6, Math.round(size / 18));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;

  useEffect(() => {
    if (reduce) {
      spin.value = 0;
      return;
    }
    spin.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.linear }), -1, false);
  }, [reduce, spin]);

  useEffect(() => {
    const v = Math.min(1, Math.max(0, progress));
    p.value = reduce ? v : withSpring(v, { damping: 20, stiffness: 120, mass: 0.8 });
  }, [progress, reduce, p]);

  const sweep = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.track} strokeWidth={stroke} fill="none" />
      </Svg>
      <ProgressArc size={size} stroke={stroke} r={r} c={c} progress={p} color={colors.accent} />
      {!reduce && (
        <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, sweep]}>
          <LinearGradient
            colors={[`${colors.accent}00`, `${colors.accent}55`]}
            start={{ x: 0.5, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ position: 'absolute', left: size / 2, top: size / 2 - 2, width: size / 2, height: 4 }}
          />
          <LinearGradient
            colors={[`${colors.accent}00`, `${colors.accent}33`]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ position: 'absolute', left: size / 2, top: 0, width: size / 2, height: size / 2 }}
          />
        </Animated.View>
      )}
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function ProgressArc({ size, stroke, r, c, progress, color }: { size: number; stroke: number; r: number; c: number; progress: SharedValue<number>; color: string }) {
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - progress.value) }));
  return (
    <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
      <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} strokeLinecap="round" fill="none" strokeDasharray={`${c} ${c}`} animatedProps={props} />
    </Svg>
  );
}
