import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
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
};

/**
 * Illustrated sheep. Call sites can keep using `Sheep`; `SheepMascot` is the same component.
 */
export function Sheep({ mood = 'calm', size = 180 }: Props) {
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
  }, [asset, glow, rot, scale, y]);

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
        <AnimatedImage source={ASSETS[asset]} resizeMode="contain" style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
      </Animated.View>
    </View>
  );
}

export const SheepMascot = Sheep;

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
});
