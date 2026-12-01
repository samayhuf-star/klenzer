import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import type { MascotMood } from '../lib/mascot';
import { colors } from '../theme';

type Props = { mood: MascotMood; size?: number };

/** Crisp in-app sheep. Mood changes the face; motion comes from Reanimated. */
export function Sheep({ mood, size = 180 }: Props) {
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const rot = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(y);
    cancelAnimation(scale);
    cancelAnimation(rot);
    y.value = 0;
    scale.value = 1;
    rot.value = 0;
    if (mood === 'light') {
      y.value = withRepeat(
        withSequence(withTiming(-12, { duration: 320, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 420, easing: Easing.bounce })),
        -1,
        false,
      );
      rot.value = withRepeat(withSequence(withTiming(-6, { duration: 340 }), withTiming(6, { duration: 400 })), -1, true);
      return;
    }
    if (mood === 'heavy') {
      y.value = withRepeat(withSequence(withTiming(6, { duration: 1500 }), withTiming(0, { duration: 1500 })), -1, true);
      rot.value = withRepeat(withSequence(withTiming(-2.5, { duration: 1700 }), withTiming(2.5, { duration: 1700 })), -1, true);
      scale.value = withRepeat(withSequence(withTiming(0.97, { duration: 1500 }), withTiming(1, { duration: 1500 })), -1, true);
      return;
    }
    scale.value = withRepeat(
      withSequence(
        withTiming(1.035, { duration: 1700, easing: Easing.inOut(Easing.sin) }),
        withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
  }, [mood, rot, scale, y]);

  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }, { scale: scale.value }, { rotate: `${rot.value}deg` }],
  }));

  return (
    <View style={{ width: size, height: size * 1.05, alignItems: 'center', justifyContent: 'flex-end' }}>
      <Animated.View style={body}>
        <SheepArt mood={mood} size={size} />
      </Animated.View>
    </View>
  );
}

function SheepArt({ mood, size }: { mood: MascotMood; size: number }) {
  const heavy = mood === 'heavy';
  const light = mood === 'light';
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Ellipse cx="100" cy="186" rx="46" ry="8" fill="rgba(124,92,191,0.16)" />
      <Circle cx="100" cy="104" r="48" fill={colors.wool} />
      <Circle cx="62" cy="112" r="34" fill="#F4EEFF" />
      <Circle cx="138" cy="112" r="34" fill="#F4EEFF" />
      <Circle cx="78" cy="142" r="30" fill={colors.wool} />
      <Circle cx="122" cy="142" r="30" fill={colors.wool} />
      <Circle cx="100" cy="128" r="36" fill="#FFF" />
      <Ellipse cx="58" cy="108" rx="16" ry="22" fill="#F7F1FF" rotation={-18} origin="58, 108" />
      <Ellipse cx="142" cy="108" rx="16" ry="22" fill="#F7F1FF" rotation={18} origin="142, 108" />
      <Ellipse cx="54" cy="112" rx="8" ry="12" fill={colors.blush} />
      <Ellipse cx="146" cy="112" rx="8" ry="12" fill={colors.blush} />
      <Circle cx="100" cy="118" r="30" fill={colors.face} />
      <Ellipse cx="86" cy="128" rx="7" ry="4.5" fill={colors.blush} opacity={0.9} />
      <Ellipse cx="114" cy="128" rx="7" ry="4.5" fill={colors.blush} opacity={0.9} />
      <Ellipse cx="100" cy="126" rx="5" ry="3.4" fill="#E8A0B4" />
      {light ? (
        <>
          <Ellipse cx="90" cy="116" rx="5.2" ry="6" fill={colors.ink} />
          <Ellipse cx="110" cy="116" rx="5.2" ry="6" fill={colors.ink} />
          <Circle cx="92" cy="114" r="1.6" fill="#fff" />
          <Circle cx="112" cy="114" r="1.6" fill="#fff" />
          <Path d="M90 134 Q100 142 110 134" stroke={colors.ink} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      ) : heavy ? (
        <>
          <Path d="M84 118 Q90 114 96 118" stroke={colors.ink} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <Path d="M104 118 Q110 114 116 118" stroke={colors.ink} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <Path d="M92 136 Q100 132 108 136" stroke={colors.ink} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <Circle cx="132" cy="96" r="4" fill="#8EC9FF" />
          <Circle cx="136" cy="108" r="2.4" fill="#8EC9FF" />
        </>
      ) : (
        <>
          <Circle cx="90" cy="116" r="4.2" fill={colors.ink} />
          <Circle cx="110" cy="116" r="4.2" fill={colors.ink} />
          <Circle cx="91.4" cy="114.6" r="1.3" fill="#fff" />
          <Circle cx="111.4" cy="114.6" r="1.3" fill="#fff" />
          <Path d="M92 133 Q100 138 108 133" stroke={colors.ink} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </>
      )}
      <Ellipse cx="154" cy="78" rx="14" ry="10" fill={colors.bow} rotation={28} origin="154, 78" />
      <Ellipse cx="138" cy="70" rx="14" ry="10" fill="#A78BFA" rotation={-24} origin="138, 70" />
      <Circle cx="146" cy="76" r="5.5" fill="#6D4AFF" />
      <Circle cx="146" cy="76" r="2.2" fill="#EDE4FF" />
      <Ellipse cx="86" cy="168" rx="10" ry="7" fill="#F3E8FF" />
      <Ellipse cx="114" cy="168" rx="10" ry="7" fill="#F3E8FF" />
    </Svg>
  );
}
