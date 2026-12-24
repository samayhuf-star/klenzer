import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useReduceMotion, useTheme } from '../theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = { size: number; stroke: number; progress: number; children?: React.ReactNode };

/** Concentric glowing storage ring: faint outer halo, track, then the animated gradient arc. */
export function Ring({ size, stroke, progress, children }: Props) {
  const { colors, isDark } = useTheme();
  const reduce = useReduceMotion();
  // Room for the outermost hairline (r + stroke * 1.35), so the canvas never slices it flat at the edges.
  const halo = stroke * 2.7 + 2;
  const r = (size - halo) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    const v = Math.min(1, Math.max(0, progress));
    p.value = reduce ? v : withTiming(v, { duration: 1100, easing: Easing.out(Easing.cubic) });
  }, [progress, p, reduce]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  const glow = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  const cx = size / 2;
  const id = `ring-${colors.ring[0].slice(1)}`;
  return (
    <View style={{ width: size, height: size }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.ring[0]} />
            <Stop offset="0.55" stopColor={colors.ring[1]} />
            <Stop offset="1" stopColor={colors.ring[2]} />
          </LinearGradient>
        </Defs>
        {/* outer concentric hairlines */}
        <Circle cx={cx} cy={cx} r={r + stroke * 1.35} stroke={colors.ring[1]} strokeOpacity={isDark ? 0.18 : 0.14} strokeWidth={1.2} fill="none" />
        <Circle cx={cx} cy={cx} r={r - stroke * 1.35} stroke={colors.ring[1]} strokeOpacity={isDark ? 0.14 : 0.1} strokeWidth={1.2} fill="none" />
        <Circle cx={cx} cy={cx} r={r} stroke={colors.track} strokeWidth={stroke} fill="none" />
        {/* soft glow underlay */}
        <AnimatedCircle
          cx={cx}
          cy={cx}
          r={r}
          stroke={`url(#${id})`}
          strokeOpacity={isDark ? 0.45 : 0.28}
          strokeWidth={stroke * 1.9}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          animatedProps={glow}
          rotation={-90}
          origin={`${cx}, ${cx}`}
        />
        <AnimatedCircle
          cx={cx}
          cy={cx}
          r={r}
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          animatedProps={arc}
          rotation={-90}
          origin={`${cx}, ${cx}`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>{children}</View>
    </View>
  );
}
