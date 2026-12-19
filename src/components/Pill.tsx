import { Ionicons } from '@expo/vector-icons';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { fonts, MAX_FONT_SCALE, radius, useTheme } from '../theme';
import { Text } from './AppText';

type Tone = 'accent' | 'success' | 'warning' | 'neutral';

export function Pill({ text, icon, tone = 'accent', style }: { text: string; icon?: keyof typeof Ionicons.glyphMap; tone?: Tone; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const fg = tone === 'success' ? colors.success : tone === 'warning' ? colors.warning : tone === 'neutral' ? colors.text2 : colors.accent;
  const bg = tone === 'success' ? colors.successSoft : tone === 'warning' ? colors.warningSoft : tone === 'neutral' ? colors.row : colors.accentSoft;
  return (
    <View style={[styles.pill, { backgroundColor: bg }, style]}>
      {icon ? <Ionicons name={icon} size={12} color={fg} /> : null}
      <Text style={[styles.text, { color: fg }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>
        {text}
      </Text>
    </View>
  );
}

/** "On-Device" trust badge: shield plus a live green dot. */
export function OnDevicePill() {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel="On-Device. Your photos are processed privately on this phone."
      style={[styles.pill, { backgroundColor: colors.successSoft, paddingVertical: 6, paddingHorizontal: 10 }]}>
      <Ionicons name="shield-checkmark" size={13} color={colors.success} />
      <Text style={[styles.text, { color: colors.success }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome} numberOfLines={1}>
        On-Device
      </Text>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  text: { fontFamily: fonts.bold, fontSize: 11.5 },
});
