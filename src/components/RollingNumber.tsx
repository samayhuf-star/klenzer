import { useEffect } from 'react';
import { StyleProp, StyleSheet, TextStyle, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useReduceMotion } from '../theme';
import { Text } from './AppText';

/**
 * Rolling odometer: each digit sits in a 0-9 column that springs to the right offset.
 * Non-digits (commas, units) render statically. Reduce Motion renders plain text.
 */
export function RollingNumber({ text, style, lineHeight = 26 }: { text: string; style?: StyleProp<TextStyle>; lineHeight?: number }) {
  const reduce = useReduceMotion();
  if (reduce) return <Text style={style} accessibilityLabel={text}>{text}</Text>;
  return (
    <View style={styles.row} accessible accessibilityLabel={text} accessibilityRole="text">
      {text.split('').map((ch, i) => {
        // Key from the right so existing digits keep their column when the number grows.
        const key = text.length - i;
        return /\d/.test(ch) ? <Digit key={key} digit={Number(ch)} style={style} lineHeight={lineHeight} /> : <Text key={key} style={[style, { lineHeight }]}>{ch}</Text>;
      })}
    </View>
  );
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function Digit({ digit, style, lineHeight }: { digit: number; style?: StyleProp<TextStyle>; lineHeight: number }) {
  const y = useSharedValue(-digit * lineHeight);
  useEffect(() => {
    y.value = withSpring(-digit * lineHeight, { damping: 16, stiffness: 140, mass: 0.7 });
  }, [digit, lineHeight, y]);
  const col = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={{ height: lineHeight, overflow: 'hidden' }}>
      <Animated.View style={col}>
        {DIGITS.map((d) => (
          <Text key={d} style={[style, { height: lineHeight, lineHeight }]}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });
