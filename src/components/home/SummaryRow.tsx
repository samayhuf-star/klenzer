import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { fonts, MAX_FONT_SCALE, radius, useReduceMotion, useTheme } from '../../theme';
import { Text } from '../AppText';
import { PressableScale } from '../PressableScale';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  tone: string;
  soft: string;
  label: string;
  /** Display value; "—" when unknown. */
  count: string;
  /** Space these items take, e.g. "820 MB". */
  size?: string;
  spoken: string;
  onPress: () => void;
  testID?: string;
  /** Position in the stack: rows spring in one after another (staggered). */
  index?: number;
};

/** One of the three stacked rows on the right of the hero: tinted badge, label, bold count, chevron. */
export function SummaryRow({ icon, tone, soft, label, count, size, spoken, onPress, testID, index = 0 }: Props) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  return (
    <Animated.View entering={reduce ? undefined : FadeInRight.delay(160 + index * 90).springify().damping(15).stiffness(150)}>
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityLabel={`${label}, ${spoken}${size ? `, ${size}` : ''}`}
      accessibilityHint="Opens the review list"
      style={[styles.row, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
      <View style={[styles.badge, { backgroundColor: soft }]}>
        <Ionicons name={icon} size={16} color={tone} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.label, { color: colors.text2 }]} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>
          {label}
        </Text>
        <Text style={[styles.count, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>
          {count}
          {size ? <Text style={[styles.size, { color: colors.text2 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>{` · ${size}`}</Text> : null}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.text3} />
    </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderRadius: radius.md - 4, borderWidth: 1, paddingVertical: 8, paddingLeft: 8, paddingRight: 8 },
  badge: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 14 },
  size: { fontFamily: fonts.semi, fontSize: 12.5 },
  count: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, marginTop: 1, fontVariant: ['tabular-nums'] },
});
