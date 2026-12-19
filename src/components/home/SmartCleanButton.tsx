import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import { fonts, MAX_FONT_SCALE, radius, useTheme } from '../../theme';
import { Text } from '../AppText';
import { PressableScale } from '../PressableScale';

/** The one primary action on Home. Straddles the bottom edge of the hero card with a soft glow. */
export function SmartCleanButton({ onPress, label = 'Smart Cleaning', hint, disabled }: { onPress: () => void; label?: string; hint?: string; disabled?: boolean }) {
  const { colors, isDark } = useTheme();
  return (
    <PressableScale
      testID="smart-clean"
      haptic={false}
      disabled={disabled}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onPress();
      }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={[styles.wrap, { shadowColor: colors.glow, shadowOpacity: isDark ? 0.6 : 0.35 }]}>
      <LinearGradient colors={colors.cta} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill}>
        <Ionicons name="sparkles" size={20} color={colors.onCta} />
        <Text style={[styles.text, { color: colors.onCta }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome} numberOfLines={1}>
          {label}
        </Text>
      </LinearGradient>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.pill, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  fill: { minHeight: 54, minWidth: 220, paddingHorizontal: 28, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  text: { fontFamily: fonts.bold, fontSize: 17 },
});
