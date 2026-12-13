import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { sheepAssetKey, type SheepMood } from '../lib/mascot';
import { Sparkle } from './Sparkle';

const AnimatedImage = Animated.createAnimatedComponent(Image);

const ASSETS = {
  happy: require('../../assets/mascot/sheep-happy.png'),
  calm: require('../../assets/mascot/sheep-calm.png'),
  heavy: require('../../assets/mascot/sheep-heavy.png'),
} as const;

type Props = {
  /** `light` / `calm` / `heavy` stay valid. Extra names map onto the same three illustrations. */
  mood?: SheepMood;
  size?: number;
  /** Visual only: wool puffs lift off while a scan is running. Nothing is deleted. */
  shedding?: boolean;
};

const TUFTS = [
  { x: -0.16, y: 0.08, dx: -36, dy: -78, delay: 0, scale: 0.16 },
  { x: 0.18, y: 0.02, dx: 34, dy: -84, delay: 220, scale: 0.13 },
  { x: 0.02, y: -0.08, dx: 8, dy: -96, delay: 440, scale: 0.11 },
  { x: -0.28, y: 0.2, dx: -48, dy: -52, delay: 160, scale: 0.1 },
  { x: 0.3, y: 0.22, dx: 46, dy: -58, delay: 380, scale: 0.12 },
];

/**
 * Illustrated sheep. Call sites can keep using `Sheep`; `SheepMascot` is the same component.
 */
export function Sheep({ mood = 'calm', size = 180, shedding = false }: Props) {
  const asset = sheepAssetKey(mood);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const rot = useSharedValue(0);
  const glow = useSharedValue(0.35);

  useEffect(() => {
    cancelAnimation(y);
    cancelAnimation(scale);
    cancelAnimation(rot);
    cancelAnimation(glow);
    y.value = 0;
    scale.value = 1;
    rot.value = 0;
    glow.value = 0.28;
    if (shedding) {
      y.value = withRepeat(
        withSequence(withTiming(-8, { duration: 260, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 280, easing: Easing.bounce })),
        -1,
        false,
      );
      rot.value = withRepeat(withSequence(withTiming(-7, { duration: 180 }), withTiming(7, { duration: 180 })), -1, true);
      return;
    }
    if (asset === 'happy') {
      y.value = withRepeat(
        withSequence(
          withTiming(-14, { duration: 420, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 520, easing: Easing.bounce }),
        ),
        -1,
        false,
      );
      rot.value = withRepeat(withSequence(withTiming(-4, { duration: 480 }), withTiming(4, { duration: 520 })), -1, true);
      glow.value = withRepeat(withSequence(withTiming(0.72, { duration: 900 }), withTiming(0.32, { duration: 900 })), -1, true);
      return;
    }
    if (asset === 'heavy') {
      y.value = 6;
      scale.value = withRepeat(
        withSequence(withTiming(0.97, { duration: 1900, easing: Easing.inOut(Easing.sin) }), withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) })),
        -1,
        false,
      );
      rot.value = withRepeat(withSequence(withTiming(-3.5, { duration: 2200 }), withTiming(2, { duration: 2200 })), -1, true);
      return;
    }
    scale.value = withRepeat(
      withSequence(
        withTiming(1.035, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
        withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    y.value = withRepeat(
      withSequence(withTiming(-6, { duration: 1700, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1700, easing: Easing.inOut(Easing.sin) })),
      -1,
      false,
    );
  }, [asset, glow, rot, scale, shedding, y]);

  const motion = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }, { scale: scale.value }, { rotate: `${rot.value}deg` }],
  }));
  const halo = useAnimatedStyle(() => ({ opacity: glow.value }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          { width: size * 0.78, height: size * 0.78, borderRadius: size, backgroundColor: asset === 'heavy' ? 'rgba(196,181,253,0.28)' : 'rgba(167,243,208,0.45)' },
          asset === 'happy' ? halo : { opacity: asset === 'heavy' ? 0.45 : 0.35 },
        ]}
      />
      {asset === 'happy' && (
        <>
          <Sparkle size={16} color="#C4B5FD" delay={0} style={{ top: size * 0.06, right: size * 0.04 }} />
          <Sparkle size={12} color="#7DDFC3" delay={260} style={{ top: size * 0.18, left: size * 0.02 }} />
          <Sparkle size={11} color="#F9A8D4" delay={480} style={{ bottom: size * 0.12, right: size * 0.08 }} />
        </>
      )}
      <Animated.View style={motion}>
        <AnimatedImage source={ASSETS[asset]} contentFit="contain" style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
      </Animated.View>
      {shedding && TUFTS.map((tuft) => <WoolTuft key={`${tuft.dx}-${tuft.delay}`} size={size} tuft={tuft} />)}
    </View>
  );
}

export const SheepMascot = Sheep;

function WoolTuft({ size, tuft }: { size: number; tuft: (typeof TUFTS)[number] }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(tuft.delay, withRepeat(withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic) }), -1, false));
  }, [t, tuft.delay]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.12 ? t.value / 0.12 : t.value > 0.72 ? Math.max(0, (1 - t.value) / 0.28) : 0.95,
    transform: [
      { translateX: tuft.dx * t.value },
      { translateY: tuft.dy * t.value - 8 },
      { scale: 0.45 + t.value * 0.7 },
    ],
  }));
  const puff = size * tuft.scale;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.tuft,
        {
          width: puff,
          height: puff,
          borderRadius: puff,
          left: size * (0.5 + tuft.x) - puff / 2,
          top: size * (0.46 + tuft.y) - puff / 2,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
  tuft: { position: 'absolute', backgroundColor: '#FFF8FF', borderWidth: 2, borderColor: '#F3E8FF' },
});
