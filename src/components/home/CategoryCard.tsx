import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { fonts, MAX_FONT_SCALE, radius, useElevation, useTheme } from '../../theme';
import { Text } from '../AppText';
import { Pill } from '../Pill';
import { PressableScale } from '../PressableScale';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  tone: string;
  soft: string;
  title: string;
  subtitle: string;
  /** Space this category takes, e.g. "4.1 GB". Shown above the count. */
  size?: string;
  badge?: string;
  onPress: () => void;
  testID?: string;
  hint?: string;
};

/** Rounded-square category tile for the 2x2 grid. */
export function CategoryCard({ icon, tone, soft, title, subtitle, size, badge, onPress, testID, hint }: Props) {
  const { colors } = useTheme();
  const elevation = useElevation('card');
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityLabel={`${title}, ${size ? `${size}, ` : ''}${subtitle}`}
      accessibilityHint={hint}
      style={[styles.card, { backgroundColor: colors.card }, elevation]}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: soft }]}>
          <Ionicons name={icon} size={24} color={tone} />
        </View>
        {badge ? <Pill text={badge} tone="accent" /> : null}
      </View>
      <View style={{ gap: 2 }}>
        <Text style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.title}>
          {title}
        </Text>
        {size ? (
          <Text style={[styles.size, { color: tone }]} maxFontSizeMultiplier={MAX_FONT_SCALE.title} numberOfLines={1} adjustsFontSizeToFit>
            {size}
          </Text>
        ) : null}
        <Text style={[styles.sub, { color: colors.text2 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.body}>
          {subtitle}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minHeight: 138, borderRadius: radius.lg, borderWidth: 1, padding: 14, justifyContent: 'space-between', gap: 14 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  icon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 16 },
  size: { fontFamily: fonts.bold, fontSize: 20, fontVariant: ['tabular-nums'] },
  sub: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17 },
});
