import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, LinearTransition, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { CleanupCelebration } from '../components/CleanupCelebration';
import { ContentContainer } from '../components/ContentContainer';
import { CountUp } from '../components/CountUp';
import { Screen } from '../components/Screen';
import { ScanPulse } from '../components/ScanPulse';
import { cue } from '../lib/feedback';
import { formatBytes } from '../lib/format';
import { KINDS, kindTone } from '../lib/kinds';
import { CleanRow, useStore } from '../lib/store';
import { fonts, MAX_FONT_SCALE, radius, useElevation, useReduceMotion, useTheme } from '../theme';

export default function Cleaning() {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const { cleaning } = useStore();
  const insets = useSafeAreaInsets();
  const phase = cleaning?.phase ?? 'finished';
  const converting = cleaning?.mode === 'convert';

  useEffect(() => {
    if (phase === 'finished') {
      cue('cleanup_complete');
      // Let the celebration play (orb pull, burst, bloom) before moving on; Reduce Motion skips straight ahead.
      const t = setTimeout(() => router.replace('/done'), reduce ? 900 : 2600);
      return () => clearTimeout(t);
    }
  }, [phase, reduce]);

  const rows = cleaning?.rows ?? [];
  const finishedRows = rows.filter((r) => r.status === 'done').length;
  const freedLabel = (cleaning?.freed ?? 0) > 0 ? `+${formatBytes(cleaning!.freed)} ${converting ? 'Ready' : 'Freed'}` : 'All tidy';
  const headline = converting
    ? phase === 'cancelled'
      ? 'Nothing was converted'
      : phase === 'error'
        ? 'Something went wrong'
        : phase === 'finished'
          ? 'Converted'
          : 'Converting to stills'
    : phase === 'cancelled'
      ? 'Nothing was deleted'
      : phase === 'error'
        ? 'Something went wrong'
        : phase === 'finished'
          ? 'All tidy'
          : 'One moment';

  return (
    <Screen>
      <ContentContainer narrow>
      <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 }]}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          {phase === 'finished' ? (
            <CleanupCelebration label={freedLabel} size={190} />
          ) : phase === 'working' && !reduce ? (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><ScanPulse size={140} icon="sparkles" color={colors.accent} /></View>
          ) : (
            <Ionicons name={phase === 'working' ? 'sparkles' : 'alert-circle'} size={88} color={phase === 'working' ? colors.accent : colors.warning} accessibilityElementsHidden />
          )}
          <Text style={[styles.title, { color: colors.text }, phase === 'finished' && { fontSize: 22, opacity: 0.8 }]} accessibilityRole="header" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE.title}>{headline}</Text>
          {phase === 'working' ? (
            <CountUp
              value={rows.reduce((n, r) => n + (r.status === 'done' ? r.bytes : 0), 0)}
              format={(n) => (converting ? `${formatBytes(n)} ready to free` : `${formatBytes(n)} cleared`)}
              duration={500}
              style={[styles.sub, { color: colors.accent }]}
            />
          ) : null}
          <Text style={[styles.hint, { color: colors.text2 }]}>
            {phase === 'working'
              ? `${finishedRows} of ${rows.length} finished`
              : phase === 'cancelled'
                ? converting
                  ? 'You cancelled the confirmation.'
                  : 'You cancelled. Your photos are untouched.'
                : phase === 'error'
                  ? 'Nothing was removed.'
                  : ''}
          </Text>
        </View>
        <View style={{ gap: 10, marginTop: 22 }}>
          {rows.map((r, i) => (
            <Row key={r.kind} row={r} index={i} />
          ))}
        </View>
        <View style={{ flex: 1 }} />
        {(phase === 'cancelled' || phase === 'error') && <Button variant="light" label="Back" onPress={() => router.back()} />}
      </View>
      </ContentContainer>
    </Screen>
  );
}

function Row({ row, index }: { row: CleanRow; index: number }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const elevation = useElevation('card');
  const k = KINDS[row.kind];
  const { tone, soft } = kindTone(row.kind, colors);
  const pct = row.status === 'done' ? 1 : row.count ? row.done / row.count : row.status === 'active' ? 0.15 : 0;
  const bar = useAnimatedStyle(() => ({ width: withTiming(`${Math.round(pct * 100)}%`, { duration: reduce ? 0 : 350 }) }), [pct, reduce]);
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.delay(index * 80)}
      layout={reduce ? undefined : LinearTransition}
      accessible
      accessibilityLabel={`${k.title}, ${row.status === 'done' ? 'done' : row.status === 'active' ? 'in progress' : row.status === 'cancelled' ? 'cancelled' : 'waiting'}${row.bytes > 0 ? `, ${formatBytes(row.bytes)}` : ''}`}
      style={[styles.row, { backgroundColor: colors.card, borderColor: colors.cardBorder }, elevation]}>
      <View style={[styles.icon, { backgroundColor: soft }]}>
        <Ionicons name={k.icon as never} size={20} color={tone} />
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={2}>{k.title}</Text>
          <Text style={[styles.rowMeta, { color: colors.text2 }]}>{row.bytes > 0 ? formatBytes(row.bytes) : ''}</Text>
        </View>
        <View style={[styles.track, { backgroundColor: colors.track }]}>
          <Animated.View style={[styles.fill, { backgroundColor: row.status === 'cancelled' ? colors.warning : colors.success }, bar]} />
        </View>
        {row.note ? <Text style={[styles.note, { color: colors.text2 }]}>{row.note}</Text> : null}
      </View>
      <View style={{ width: 26, alignItems: 'center' }}>
        {row.status === 'done' ? (
          <Animated.View entering={FadeInUp.springify()}>
            <Ionicons name="checkmark-circle" size={24} color={colors.success} />
          </Animated.View>
        ) : row.status === 'active' ? (
          <ActivityIndicator color={colors.accent} />
        ) : row.status === 'cancelled' ? (
          <Ionicons name="close-circle" size={24} color={colors.warning} />
        ) : (
          <Ionicons name="ellipse-outline" size={22} color={colors.text3} />
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 22 },
  title: { fontFamily: fonts.display, fontSize: 32, letterSpacing: -0.5, textAlign: 'center' },
  sub: { fontFamily: fonts.bold, fontSize: 18, fontVariant: ['tabular-nums'] },
  hint: { fontFamily: fonts.body, fontSize: 14, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.lg, borderWidth: 1, padding: 14 },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { flex: 1, fontFamily: fonts.semi, fontSize: 15 },
  rowMeta: { fontFamily: fonts.medium, fontSize: 12.5, fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  note: { fontFamily: fonts.body, fontSize: 12 },
});
