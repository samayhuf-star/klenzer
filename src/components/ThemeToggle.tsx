import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';
import { announce, MIN_TARGET, nextThemeId, THEMES, useTheme } from '../theme';
import { PressableScale } from './PressableScale';

/** Palette icon: one tap cycles Midnight Pulse, Electric Azure, Emerald Mint. Choice persists. */
export function ThemeToggle() {
  const { colors, theme, themeId, cycleTheme } = useTheme();
  return (
    <PressableScale
      testID="theme-toggle"
      haptic={false}
      onPress={() => {
        const next = cycleTheme();
        announce(`${THEMES[next].name} theme`);
      }}
      accessibilityLabel={`Change color theme. Current: ${theme.name}`}
      accessibilityHint={`Switches to ${THEMES[nextThemeId(themeId)].name}`}
      style={[styles.btn, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
      <Ionicons name="color-palette-outline" size={20} color={colors.text} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  btn: { width: MIN_TARGET, height: MIN_TARGET, borderRadius: MIN_TARGET / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
