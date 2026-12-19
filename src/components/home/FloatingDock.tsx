import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout';
import { DOCK_ITEMS, DockId } from '../../lib/home-dashboard';
import { fonts, MAX_FONT_SCALE, MIN_TARGET, radius, useElevation, useTheme } from '../../theme';
import { Text } from '../AppText';
import { PressableScale } from '../PressableScale';

/** Floating pill dock: Clean (active gradient pill) / Swipe / Vault. */
export function FloatingDock({ active = 'clean', onSelect }: { active?: DockId; onSelect: (id: DockId) => void }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const elevation = useElevation('raised');
  const wide = useResponsiveLayout().isWide;
  return (
    <View
      testID="home-dock"
      accessibilityRole="tablist"
      style={[styles.dock, { bottom: Math.max(insets.bottom, 12), backgroundColor: colors.dock, borderColor: colors.cardBorder }, wide && { left: '50%', right: undefined, width: 420, marginLeft: -210 }, elevation]}>
      {DOCK_ITEMS.map((item) => {
        const on = item.id === active;
        const icon = (on ? item.icon : `${item.icon}-outline`) as keyof typeof Ionicons.glyphMap;
        return (
          <PressableScale
            key={item.id}
            testID={`home-dock-${item.id}`}
            onPress={() => onSelect(item.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={item.label}
            accessibilityHint={on ? undefined : `Opens ${item.label}`}
            style={styles.item}>
            {on ? (
              <LinearGradient colors={colors.cta} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.active}>
                <Ionicons name={icon} size={18} color={colors.onCta} />
                <Text style={[styles.label, { color: colors.onCta }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome} numberOfLines={1}>
                  {item.label}
                </Text>
              </LinearGradient>
            ) : (
              <View style={styles.idle}>
                <Ionicons name={icon} size={22} color={colors.text2} />
                <Text style={[styles.idleLabel, { color: colors.text2 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome} numberOfLines={1}>
                  {item.label}
                </Text>
              </View>
            )}
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 22, right: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', borderRadius: radius.pill, borderWidth: 1, padding: 6, gap: 4 },
  item: { flex: 1, minHeight: MIN_TARGET + 8, justifyContent: 'center' },
  active: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: MIN_TARGET + 6, borderRadius: radius.pill, paddingHorizontal: 12 },
  label: { fontFamily: fonts.bold, fontSize: 13.5 },
  idle: { alignItems: 'center', justifyContent: 'center', gap: 1, minHeight: MIN_TARGET + 6 },
  idleLabel: { fontFamily: fonts.semi, fontSize: 10.5 },
});
