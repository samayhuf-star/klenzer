import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { fonts, MAX_FONT_SCALE, radius, useTheme } from '../../theme';
import { Text } from '../AppText';
import { PressableScale } from '../PressableScale';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  tone: string;
  soft: string;
  label: string;
  /** Display value; "—" when unknown. */
  count: string;
  spoken: string;
  onPress: () => void;
  testID?: string;
};

/** One of the three stacked rows on the right of the hero: tinted badge, label, bold count, chevron. */
export function SummaryRow({ icon, tone, soft, label, count, spoken, onPress, testID }: Props) {
  const { colors } = useTheme();
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityLabel={`${label}, ${spoken}`}
      accessibilityHint="Opens the review list"
      style={[styles.row, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
      <View style={[styles.badge, { backgroundColor: soft }]}>
        <Ionicons name={icon} size={16} color={tone} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.label, { color: colors.text2 }]} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>
          {label}
        </Text>
        <Text style={[styles.count, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.hero}>
          {count}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.text3} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderRadius: radius.md - 4, borderWidth: 1, paddingVertical: 8, paddingLeft: 8, paddingRight: 8 },
  badge: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 14 },
  count: { fontFamily: fonts.bold, fontSize: 17, marginTop: 1, fontVariant: ['tabular-nums'] },
});
