import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { LayoutAnimation, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { PressableScale } from '../components/PressableScale';
import { SUPPORT_URL } from '../lib/config';
import { faqs } from '../lib/help';
import { fonts, makeStyles, radius, shadow, useColors } from '../theme';

/** Help & FAQ: short answers to the questions new users ask, plus the tour and support. */
export default function Help() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const styles = useStyles();
  const [open, setOpen] = useState<number | null>(0);
  const list = faqs(Platform.OS === 'ios' ? 'ios' : 'android');
  const toggle = (i: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((cur) => (cur === i ? null : i));
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="help-screen">
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <PressableScale onPress={() => router.back()} accessibilityLabel="Back" style={styles.back}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </PressableScale>
        <Text style={styles.title}>Help & FAQ</Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 12 }}>
        {list.map((f, i) => {
          const on = open === i;
          return (
            <PressableScale
              key={f.q}
              onPress={() => toggle(i)}
              haptic={false}
              accessibilityRole="button"
              accessibilityHint={on ? 'Hides the answer' : 'Shows the answer'}
              accessibilityLabel={f.q}
              style={styles.card}
              testID={`faq-${i}`}>
              <View style={styles.qRow}>
                <Text style={styles.q}>{f.q}</Text>
                <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={18} color={colors.ink3} />
              </View>
              {on ? <Text style={styles.a}>{f.a}</Text> : null}
            </PressableScale>
          );
        })}
        <View style={{ gap: 10, marginTop: 8 }}>
          <Button variant="light" label="Show the app tour again" onPress={() => router.dismissTo({ pathname: '/', params: { tour: '1' } })} testID="help-tour" />
          <Button
            variant="ghost"
            label="Still stuck? Contact support"
            onPress={() => WebBrowser.openBrowserAsync(SUPPORT_URL).catch(() => Linking.openURL(SUPPORT_URL))}
            testID="help-support"
          />
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 10 },
    back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    title: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
    card: { backgroundColor: colors.card, borderRadius: radius.lg, paddingVertical: 16, paddingHorizontal: 18, ...shadow },
    qRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    q: { flex: 1, minWidth: 0, fontFamily: fonts.semi, fontSize: 15.5, lineHeight: 21, color: colors.ink },
    a: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.ink2, marginTop: 10 },
  }),
);
