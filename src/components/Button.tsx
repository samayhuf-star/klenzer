import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { fonts, MAX_FONT_SCALE, MIN_TARGET, radius, useTheme } from '../theme';
import { Text } from './AppText';
import { PressableScale } from './PressableScale';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'light';
  icon?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

export function Button({ label, onPress, variant = 'primary', icon, busy, disabled, style, accessibilityLabel, accessibilityHint, testID }: Props) {
  const { colors, isDark } = useTheme();
  const textColor =
    variant === 'primary' ? colors.onCta : variant === 'danger' ? '#FFFFFF' : variant === 'light' ? colors.text : colors.accent;
  const dangerFill = isDark ? '#B91C1C' : '#B91C1C';
  const inner = (
    <View style={styles.row}>
      {busy ? <ActivityIndicator color={textColor} /> : icon}
      <Text style={[styles.label, { color: textColor }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || busy, ...(busy ? { } : {}) }}
      testID={testID}
      style={[
        styles.wrap,
        variant === 'primary' && { shadowColor: colors.glow, shadowOpacity: isDark ? 0.45 : 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
        style,
      ]}>
      {variant === 'primary' ? (
        <LinearGradient colors={colors.cta} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill}>
          {inner}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.fill,
            variant === 'danger' && { backgroundColor: dangerFill },
            variant === 'light' && { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
            variant === 'ghost' && { backgroundColor: colors.accentSoft },
          ]}>
          {inner}
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.pill, minHeight: MIN_TARGET },
  fill: { minHeight: 54, paddingVertical: 15, paddingHorizontal: 26, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontFamily: fonts.bold, fontSize: 17, letterSpacing: 0.1, flexShrink: 1, textAlign: 'center' },
});
