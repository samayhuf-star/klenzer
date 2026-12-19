import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEscapeKey, useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { fonts, MAX_FONT_SCALE, MIN_TARGET, useTheme } from '../theme';
import { Text } from './AppText';
import { PressableScale } from './PressableScale';

/** Standard internal-screen header: back chevron, centered title, optional right slot. */
export function ScreenHeader({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const l = useResponsiveLayout();
  const back = onBack ?? (() => router.back());
  // Hardware-keyboard Escape (iPad / Mac / web) goes back, like the chevron.
  useEscapeKey(back);
  return (
    <View style={[styles.top, { paddingTop: insets.top + 6 }, l.isWide && { width: '100%', maxWidth: l.contentMaxWidth, alignSelf: 'center' }]}>
      <PressableScale onPress={back} accessibilityLabel="Back" accessibilityHint="Returns to the previous screen" style={styles.side}>
        <Ionicons name="chevron-back" size={24} color={colors.text} />
      </PressableScale>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE.title}>
        {title}
      </Text>
      <View style={styles.side}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 8 },
  side: { width: MIN_TARGET, height: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontFamily: fonts.bold, fontSize: 17 },
});
