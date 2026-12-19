import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, SharedValue, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { fonts, useReduceMotion, useTheme } from '../theme';
import { Text } from './AppText';

const TILES = 8;
const PARTICLES = 16;

/**
 * Cleanup celebration: thumbnail tiles are magnetically pulled into an orb (spring), the orb pulses,
 * a particle burst radiates out, and "+X GB Freed" blooms in. Reduce Motion: the finished state fades in, nothing flies.
 */
export function CleanupCelebration({ label, size = 220, tint }: { label: string; size?: number; tint?: string }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const color = tint ?? colors.success;
  const pull = useSharedValue(reduce ? 1 : 0);
  const burst = useSharedValue(reduce ? 1 : 0);
  const orb = useSharedValue(reduce ? 1 : 0);
  const bloom = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) {
      pull.value = 1;
      burst.value = 1;
      orb.value = withTiming(1, { duration: 200 });
      bloom.value = withTiming(1, { duration: 250 });
      return;
    }
    pull.value = withSpring(1, { damping: 13, stiffness: 70, mass: 1.1 });
    orb.value = withDelay(520, withSequence(withSpring(1.28, { damping: 6, stiffness: 260 }), withSpring(1, { damping: 12, stiffness: 160 })));
    burst.value = withDelay(620, withTiming(1, { duration: 820, easing: Easing.out(Easing.cubic) }));
    bloom.value = withDelay(700, withSpring(1, { damping: 11, stiffness: 120 }));
  }, [reduce, pull, burst, orb, bloom]);

  const tiles = useMemo(
    () => Array.from({ length: TILES }, (_, i) => ({ angle: (i / TILES) * Math.PI * 2 + 0.3, dist: size * (0.62 + (i % 3) * 0.08), rot: (i % 2 ? 1 : -1) * (10 + i * 7) })),
    [size],
  );
  const particles = useMemo(
    () => Array.from({ length: PARTICLES }, (_, i) => ({ angle: (i / PARTICLES) * Math.PI * 2, dist: size * (0.5 + ((i * 37) % 10) / 22), s: 5 + (i % 3) * 2 })),
    [size],
  );

  const orbStyle = useAnimatedStyle(() => ({ transform: [{ scale: reduce ? 1 : 0.35 + 0.65 * Math.min(1, pull.value) * orb.value }], opacity: reduce ? orb.value : Math.min(1, pull.value * 1.4) }));
  const bloomStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, bloom.value), transform: [{ scale: reduce ? 1 : 0.6 + 0.4 * bloom.value }] }));
  const orbSize = size * 0.42;

  return (
    <View style={{ width: size * 1.6, height: size + 70, alignItems: 'center' }} accessible accessibilityLabel={label}>
      <View style={{ width: size * 1.6, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {!reduce && tiles.map((t, i) => <Tile key={i} cfg={t} pull={pull} color={color} bg={colors.card} border={colors.cardBorder} />)}
        {!reduce && particles.map((p, i) => <Particle key={i} cfg={p} burst={burst} color={i % 2 ? color : colors.accent} />)}
        <Animated.View style={[styles.orb, { width: orbSize, height: orbSize, borderRadius: orbSize / 2, backgroundColor: color, shadowColor: colors.glow }, orbStyle]}>
          <Ionicons name="checkmark" size={orbSize * 0.55} color="#FFFFFF" />
        </Animated.View>
      </View>
      <Animated.View style={bloomStyle}>
        <Text style={[styles.bloom, { color: colors.text }]} maxFontSizeMultiplier={1.4}>{label}</Text>
      </Animated.View>
    </View>
  );
}

function Tile({ cfg, pull, color, bg, border }: { cfg: { angle: number; dist: number; rot: number }; pull: SharedValue<number>; color: string; bg: string; border: string }) {
  const s = useAnimatedStyle(() => {
    const k = 1 - pull.value; // 1 = far out, 0 = in the orb
    return {
      opacity: Math.max(0, Math.min(1, 1.2 - pull.value * 0.9)) * (pull.value > 0.97 ? 0 : 1),
      transform: [
        { translateX: Math.cos(cfg.angle) * cfg.dist * k },
        { translateY: Math.sin(cfg.angle) * cfg.dist * k },
        { rotate: `${cfg.rot * k}deg` },
        { scale: 0.3 + 0.7 * k },
      ],
    };
  });
  return (
    <Animated.View style={[styles.tile, { backgroundColor: bg, borderColor: border }, s]}>
      <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: color, opacity: 0.55 }} />
    </Animated.View>
  );
}

function Particle({ cfg, burst, color }: { cfg: { angle: number; dist: number; s: number }; burst: SharedValue<number>; color: string }) {
  const s = useAnimatedStyle(() => ({
    opacity: burst.value <= 0 || burst.value >= 1 ? 0 : 1 - burst.value,
    transform: [{ translateX: Math.cos(cfg.angle) * cfg.dist * burst.value }, { translateY: Math.sin(cfg.angle) * cfg.dist * burst.value }, { scale: 1 - burst.value * 0.6 }],
  }));
  return <Animated.View style={[{ position: 'absolute', width: cfg.s, height: cfg.s, borderRadius: cfg.s / 2, backgroundColor: color }, s]} />;
}

const styles = StyleSheet.create({
  orb: { alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.7, shadowRadius: 28, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  tile: { position: 'absolute', width: 34, height: 44, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bloom: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.6, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
