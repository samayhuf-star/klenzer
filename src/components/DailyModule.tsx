import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { formatBytes } from '../lib/format';
import { clutterBreakdown, type NewClutter } from '../lib/streak';
import { fonts, MAX_FONT_SCALE, radius, useElevation, useReduceMotion, useTheme } from '../theme';
import { Text } from './AppText';
import { PressableScale } from './PressableScale';
import { RollingNumber } from './RollingNumber';

type Props = {
  streak: { current: number; best: number; doneToday: boolean };
  clutter: NewClutter;
  scanned: boolean;
  onReview: () => void;
};

/** Daily Cleanup Streak + "Today's New Clutter": the reason to open the app tomorrow. */
export function DailyModule({ streak, clutter, scanned, onReview }: Props) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const elevation = useElevation('card');
  const flame = streak.current > 0;
  const clutterLine = !scanned
    ? 'Scan to see what piled up today'
    : clutter.total === 0
      ? 'Nothing new today. Nice and tidy.'
      : clutterBreakdown(clutter);
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.delay(40).springify().damping(16)}
      testID="daily-module"
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }, elevation]}>
      <View
        style={styles.half}
        accessible
        accessibilityLabel={flame ? `${streak.current} day cleanup streak${streak.doneToday ? ', done for today' : ', clean something today to keep it'}` : 'No streak yet. Clean something to start one.'}>
        <View style={[styles.badge, { backgroundColor: flame ? colors.warningSoft : colors.row }]}>
          <Ionicons name="flame" size={22} color={flame ? colors.warning : colors.text3} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            <RollingNumber text={String(streak.current)} style={[styles.big, { color: colors.text }]} lineHeight={28} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome} />
            <Text style={[styles.unit, { color: colors.text2 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>{streak.current === 1 ? 'day' : 'days'}</Text>
          </View>
          <Text style={[styles.sub, { color: colors.text2 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome} numberOfLines={2}>
            {streak.doneToday ? 'Streak kept today' : flame ? 'Clean today to keep it' : 'Start a streak today'}
          </Text>
        </View>
      </View>
      <View style={[styles.divider, { backgroundColor: colors.line }]} />
      <PressableScale
        style={styles.half}
        onPress={onReview}
        accessibilityLabel={`Today's new clutter. ${clutterLine}${clutter.bytes ? `, ${formatBytes(clutter.bytes)}` : ''}`}
        accessibilityHint="Opens the review list">
        <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name="today" size={22} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>Today’s New Clutter</Text>
          {clutter.bytes > 0 && (
            <Text style={[styles.size, { color: colors.accent }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome} numberOfLines={1}>{formatBytes(clutter.bytes)}</Text>
          )}
          <Text style={[styles.sub, { color: colors.text2 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome} numberOfLines={3}>{clutterLine}</Text>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'stretch', borderRadius: radius.lg, borderWidth: 1, padding: 12, gap: 10 },
  half: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 },
  divider: { width: StyleSheet.hairlineWidth },
  badge: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  big: { fontFamily: fonts.bold, fontSize: 26, fontVariant: ['tabular-nums'] },
  unit: { fontFamily: fonts.semi, fontSize: 14 },
  title: { fontFamily: fonts.bold, fontSize: 15 },
  size: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  sub: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17 },
});
