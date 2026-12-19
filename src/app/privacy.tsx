import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { PRIVACY_SECTIONS, PRIVACY_UPDATED } from '../lib/privacy';
import { fonts, useTheme } from '../theme';

export default function Privacy() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <Screen>
      <ScreenHeader title="Privacy Policy" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 18 }}>
        <Text style={[styles.updated, { color: colors.text3 }]}>Last updated {PRIVACY_UPDATED}</Text>
        {PRIVACY_SECTIONS.map((s) => (
          <View key={s.h} style={{ gap: 6 }}>
            <Text accessibilityRole="header" style={[styles.h, { color: colors.text }]}>{s.h}</Text>
            <Text style={[styles.p, { color: colors.text2 }]}>{s.p}</Text>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  updated: { fontFamily: fonts.medium, fontSize: 13 },
  h: { fontFamily: fonts.bold, fontSize: 17 },
  p: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
});
