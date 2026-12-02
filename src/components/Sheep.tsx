import { useId, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, Path, Stop } from 'react-native-svg';
import type { MascotMood } from '../lib/mascot';
import { Sparkle } from './Sparkle';

type Props = { mood: MascotMood; size?: number };

/** Closed, bumpy outline so the wool reads as a cloud instead of a flat circle. */
function cloud(cx: number, cy: number, rx: number, ry: number, lobes = 12): string {
  const pts: [number, number][] = [];
  for (let i = 0; i < lobes; i++) {
    const a = -Math.PI / 2 + (i / lobes) * Math.PI * 2;
    const wobble = 1 + 0.2 * Math.sin(i * 2.15) + (i % 2 === 0 ? 0.1 : -0.06);
    pts.push([cx + Math.cos(a) * rx * wobble, cy + Math.sin(a) * ry * wobble]);
  }
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return `${d} Z`;
}

const PUFF = {
  shade: cloud(122, 176, 86, 62, 14),
  body: cloud(118, 164, 82, 58, 14),
  belly: cloud(118, 178, 48, 28, 10),
  left: cloud(58, 162, 36, 32, 10),
  right: cloud(180, 158, 36, 32, 10),
  hip: cloud(146, 188, 28, 20, 8),
  head: cloud(118, 96, 62, 50, 13),
  crown: cloud(104, 74, 28, 18, 8),
  cheekPuff: cloud(78, 112, 18, 14, 7),
};

/**
 * Fluffy sheep. Wool is layered cloud outlines; the bow, eyes, and hooves
 * change posture with the storage mood.
 */
export function Sheep({ mood, size = 180 }: Props) {
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const rot = useSharedValue(0);
  const blink = useSharedValue(1);
  const gid = useId().replace(/:/g, '');

  useEffect(() => {
    cancelAnimation(y);
    cancelAnimation(scale);
    cancelAnimation(rot);
    cancelAnimation(blink);
    y.value = 0;
    scale.value = 1;
    rot.value = 0;
    blink.value = 1;
    if (mood === 'light') {
      y.value = withRepeat(
        withSequence(
          withTiming(-16, { duration: 280, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 460, easing: Easing.bounce }),
        ),
        -1,
        false,
      );
      rot.value = withRepeat(withSequence(withTiming(-7, { duration: 320 }), withTiming(7, { duration: 420 })), -1, true);
      return;
    }
    if (mood === 'heavy') {
      y.value = 8;
      blink.value = 1;
      scale.value = withRepeat(withSequence(withTiming(0.96, { duration: 1700 }), withTiming(1, { duration: 1700 })), -1, true);
      rot.value = withRepeat(withSequence(withTiming(-1.5, { duration: 1800 }), withTiming(1.5, { duration: 1800 })), -1, true);
      return;
    }
    y.value = withRepeat(
      withSequence(
        withTiming(-7, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    blink.value = withRepeat(
      withSequence(withTiming(1, { duration: 2600 }), withTiming(0.08, { duration: 80 }), withTiming(1, { duration: 110 })),
      -1,
      false,
    );
  }, [blink, mood, rot, scale, y]);

  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }, { scale: scale.value }, { rotate: `${rot.value}deg` }],
  }));
  const eyes = useAnimatedStyle(() => ({
    transform: [{ scaleY: blink.value }],
  }));

  const height = size * 1.16;
  return (
    <View style={{ width: size, height, alignItems: 'center', justifyContent: 'flex-end' }}>
      {mood === 'light' && (
        <>
          <Sparkle size={18} color="#C4B5FD" delay={0} style={{ top: height * 0.08, right: size * 0.08 }} />
          <Sparkle size={12} color="#7DDFC3" delay={280} style={{ top: height * 0.22, left: size * 0.06 }} />
          <Sparkle size={14} color="#F9A8D4" delay={520} style={{ top: height * 0.14, left: size * 0.22 }} />
        </>
      )}
      <Animated.View style={[{ width: size, height: size }, body]}>
        <Svg width={size} height={size} viewBox="0 0 240 240">
          <Defs>
            <LinearGradient id={`${gid}-wool`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset="0.55" stopColor="#FFF8FF" />
              <Stop offset="1" stopColor="#E7D9FF" />
            </LinearGradient>
            <LinearGradient id={`${gid}-face`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFEBD8" />
              <Stop offset="1" stopColor="#FFD0B8" />
            </LinearGradient>
            <LinearGradient id={`${gid}-bow`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#C4B5FD" />
              <Stop offset="0.45" stopColor="#8B6CFF" />
              <Stop offset="1" stopColor="#6D4AFF" />
            </LinearGradient>
            <LinearGradient id={`${gid}-bowHi`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#F5F3FF" />
              <Stop offset="1" stopColor="#DDD6FE" />
            </LinearGradient>
          </Defs>
          <Ellipse cx="120" cy="222" rx="62" ry="10" fill="rgba(124,92,191,0.16)" />
          <Path d={PUFF.shade} fill="#D9C6F8" />
          <Path d={PUFF.left} fill="#F7F1FF" />
          <Path d={PUFF.right} fill="#F4EEFF" />
          <Path d={PUFF.body} fill={`url(#${gid}-wool)`} />
          <Path d={PUFF.belly} fill="#FFFFFF" opacity={0.72} />
          <Path d={PUFF.hip} fill="#EFE4FF" opacity={0.9} />
          <Path d="M70 168 C62 196 78 214 96 210 C90 190 84 176 70 168 Z" fill="#F3E8FF" />
          <Path d="M168 164 C184 188 176 214 154 208 C160 188 164 174 168 164 Z" fill="#EDE3FF" />
          <Path d="M96 214 C100 226 112 230 118 220 C110 214 102 210 96 214 Z" fill="#F7C9D8" />
          <Path d="M150 212 C158 224 172 226 174 214 C164 208 156 206 150 212 Z" fill="#F4C3D4" />
          <Path d="M78 92 C46 78 34 118 52 156 C66 142 70 112 86 98 Z" fill="#F6F0FF" />
          <Path d="M84 104 C62 108 56 136 70 150 C78 132 82 114 88 106 Z" fill="#FFD0DE" />
          <Path d="M160 90 C196 74 210 120 188 154 C174 138 172 108 156 96 Z" fill="#F6F0FF" />
          <Path d="M156 104 C178 112 182 140 168 152 C162 132 158 116 152 106 Z" fill="#FFD0DE" />
          <Path d={PUFF.head} fill={`url(#${gid}-wool)`} />
          <Path d={PUFF.cheekPuff} fill="#FFF" opacity={0.8} />
          <Path d={PUFF.crown} fill="#FFFFFF" opacity={0.92} />
          <Ellipse cx="118" cy="112" rx="34" ry="30" fill={`url(#${gid}-face)`} />
          <Ellipse cx="100" cy="124" rx="8" ry="5" fill="#FFB3C8" opacity={0.85} />
          <Ellipse cx="136" cy="124" rx="8" ry="5" fill="#FFB3C8" opacity={0.85} />
          <Ellipse cx="118" cy="122" rx="6" ry="4.2" fill="#F0A0B6" />
          <Path d="M112 120 Q118 124 124 120" stroke="#E089A4" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          {mood === 'light' ? (
            <Path d="M104 132 Q118 144 132 132" stroke="#5C4E78" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          ) : mood === 'heavy' ? (
            <Path d="M108 136 Q118 130 128 136" stroke="#5C4E78" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          ) : (
            <Path d="M106 132 Q118 138 130 132" stroke="#5C4E78" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          )}
          {mood === 'heavy' && (
            <>
              <Path d="M168 78 C174 70 182 74 178 86 C174 96 166 94 166 86 C166 82 167 80 168 78 Z" fill="#9ED4FF" />
              <Path d="M174 92 C176 98 174 104 170 102 C168 96 170 92 174 92 Z" fill="#BFE4FF" />
            </>
          )}
          <Path d="M156 58 C176 28 214 36 196 70 C214 86 184 108 160 84 C148 104 118 92 132 64 C118 40 140 28 156 58 Z" fill={`url(#${gid}-bow)`} />
          <Path d="M160 46 C172 34 196 40 188 58 C178 50 168 48 160 52 Z" fill={`url(#${gid}-bowHi)`} opacity={0.85} />
          <Path d="M150 50 C138 36 124 48 136 62 C144 54 150 52 156 56 Z" fill="#A78BFA" />
          <Path d="M168 78 C160 96 150 108 142 96" stroke="#6D4AFF" strokeWidth="5" fill="none" strokeLinecap="round" />
          <Path d="M176 80 C190 98 198 108 190 116" stroke="#7C5CBF" strokeWidth="5" fill="none" strokeLinecap="round" />
          <Path d="M164 74 C158 88 152 96 146 90" stroke="#EDE9FE" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <Ellipse cx="166" cy="72" rx="7" ry="6" fill="#5B3FE0" />
          <Ellipse cx="164" cy="70" rx="2.4" ry="1.6" fill="#F5F3FF" />
        </Svg>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, transformOrigin: '50% 46%' }, eyes]}>
          <Svg width={size} height={size} viewBox="0 0 240 240">
            <Eye cx={102} cy={110} mood={mood} />
            <Eye cx={136} cy={110} mood={mood} />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function Eye({ cx, cy, mood }: { cx: number; cy: number; mood: MascotMood }) {
  if (mood === 'heavy') {
    return (
      <>
        <Path d={`M ${cx - 12} ${cy + 2} Q ${cx} ${cy - 8} ${cx + 12} ${cy + 2}`} stroke="#3A3158" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Path d={`M ${cx - 8} ${cy + 6} Q ${cx} ${cy + 2} ${cx + 8} ${cy + 6}`} stroke="#3A3158" strokeWidth="2" fill="none" strokeLinecap="round" />
      </>
    );
  }
  const tall = mood === 'light' ? 13 : 11;
  return (
    <>
      <Ellipse cx={cx} cy={cy} rx="11" ry={tall} fill="#FFFFFF" />
      <Ellipse cx={cx} cy={cy + 1} rx="7.2" ry={tall * 0.72} fill="#4C3D78" />
      <Ellipse cx={cx} cy={cy + 2} rx="4.2" ry={tall * 0.48} fill="#241A33" />
      <Ellipse cx={cx - 2.4} cy={cy - 3} rx="2.3" ry="2.6" fill="#FFFFFF" />
      <Ellipse cx={cx + 2.6} cy={cy + 1.5} rx="1.1" ry="1.2" fill="#FFFFFF" />
    </>
  );
}
