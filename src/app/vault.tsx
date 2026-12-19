import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { router } from 'expo-router';
import { fonts, MAX_FONT_SCALE, useTheme } from '../theme';

/** Secret Vault. Not built yet, so this screen says so plainly instead of pretending to protect anything. */
export default function Vault() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <Screen>
      <ScreenHeader title="Secret Vault" />
      <View style={[styles.wrap, { paddingBottom: insets.bottom + 24 }]}>
        <Card raised style={styles.card}>
          <View style={[styles.icon, { backgroundColor: colors.successSoft }]}>
            <Ionicons name="lock-closed" size={34} color={colors.success} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.title}>
            A private place for photos
          </Text>
          <Text style={[styles.body, { color: colors.text2 }]}>
            The Secret Vault is coming in an upcoming update. It will keep chosen photos behind Face ID, on this device only. Nothing is stored in a vault today.
          </Text>
        </Card>
        <Button variant="light" label="Back to Clean" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 20, justifyContent: 'center', gap: 16 },
  card: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  icon: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 24, textAlign: 'center' },
  body: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 22, textAlign: 'center' },
});
