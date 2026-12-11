import { Ionicons } from '@expo/vector-icons';
import * as Application from 'expo-application';
import { router } from 'expo-router';
import * as StoreReview from 'expo-store-review';
import { Alert, Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PastelScreen } from '../components/PastelScreen';
import { PressableScale } from '../components/PressableScale';
import { Sheep } from '../components/Sheep';
import { formatBytes } from '../lib/format';
import { GO_UNLIMITED } from '../lib/paywall';
import { SUPPORT_EMAIL } from '../lib/config';
import { restore } from '../lib/purchases';
import { useStore } from '../lib/store';
import { colors, fonts, radius, shadow } from '../theme';

export default function Settings() {
  const insets = useSafeAreaInsets();
  const { access, openSettings, lifetimeFreed, reminders, setReminders, isPro } = useStore();
  const toggle = async (on: boolean) => {
    if ((await setReminders(on)) === 'blocked') {
      Alert.alert('Notifications are off', 'Turn on notifications for Klenzer in Settings to get reminders.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: openSettings },
      ]);
    }
  };
  const accessLabel = access === 'granted' ? 'Full access' : access === 'limited' ? 'Limited' : access === 'denied' ? 'Off' : 'Not asked yet';

  const doRestore = async () => {
    const r = await restore();
    if (r === 'restored') Alert.alert('Restored', 'Klenzer Pro is unlocked on this device.');
    else if (r === 'none') Alert.alert('Nothing to restore', 'No previous Klenzer purchase was found for this store account.');
    else if (r === 'error') Alert.alert('Restore did not finish', 'Please try again in a moment.');
  };

  return (
    <PastelScreen>
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <PressableScale onPress={() => router.back()} accessibilityLabel="Back" style={styles.back}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </PressableScale>
        <Text style={styles.title}>Settings</Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <PressableScale
          testID="go-unlimited"
          onPress={() => router.push({ pathname: '/paywall', params: { placement: 'settings' } })}
          style={styles.pro}
          accessibilityLabel={isPro ? 'Klenzer Pro' : GO_UNLIMITED}>
          <Sheep mood={isPro ? 'light' : 'calm'} size={84} />
          <View style={{ flex: 1 }}>
            <Text style={styles.proKicker}>{isPro ? 'You are on Pro' : 'Klenzer Pro'}</Text>
            <Text style={styles.proTitle}>{isPro ? 'Unlimited cleanups' : GO_UNLIMITED}</Text>
            <Text style={styles.proBody}>{isPro ? 'Live Photo convert is included.' : 'Unlimited cleanups and Live Photo convert.'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.blue} />
        </PressableScale>
        <View style={styles.card}>
          <Row icon="images-outline" label="Photo access" value={accessLabel} onPress={openSettings} />
          <Row icon="leaf-outline" label="Space freed" value={formatBytes(lifetimeFreed)} />
          <View style={styles.row}>
            <Ionicons name="notifications-outline" size={22} color={colors.blue} />
            <Text style={styles.label}>Cleanup reminders</Text>
            <Switch value={reminders} onValueChange={toggle} trackColor={{ true: colors.blue, false: colors.line }} />
          </View>
          <Row icon="refresh-outline" label="Restore Purchases" onPress={doRestore} chevron />
        </View>
        <View style={styles.card}>
          <Row icon="shield-checkmark-outline" label="Privacy Policy" onPress={() => router.push('/privacy')} chevron />
          <Row icon="star-outline" label="Rate Klenzer" onPress={async () => (await StoreReview.hasAction()) && StoreReview.requestReview()} chevron />
          <Row icon="mail-outline" label="Contact support" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Klenzer%20support`)} chevron />
        </View>
        <View style={styles.card}>
          <Row icon="lock-closed-outline" label="Your photos stay on this device" />
          <View style={styles.noteRow}>
            <Ionicons name="analytics-outline" size={22} color={colors.blue} />
            <Text style={styles.noteText}>
              Klenzer collects anonymous usage analytics and crash reports to improve the app. Your photos are never uploaded.
            </Text>
          </View>
        </View>
        <Text style={styles.ver}>Klenzer {Application.nativeApplicationVersion} ({Application.nativeBuildVersion})</Text>
      </ScrollView>
    </PastelScreen>
  );
}

function Row({ icon, label, value, onPress, chevron }: { icon: string; label: string; value?: string; onPress?: () => void; chevron?: boolean }) {
  const body = (
    <View style={styles.row}>
      <Ionicons name={icon as never} size={22} color={colors.blue} />
      <Text style={styles.label}>{label}</Text>
      {value && <Text style={styles.value}>{value}</Text>}
      {chevron && <Ionicons name="chevron-forward" size={18} color={colors.ink3} />}
    </View>
  );
  return onPress ? <PressableScale onPress={onPress} haptic={false}>{body}</PressableScale> : body;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 6 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  pro: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radius.lg, paddingVertical: 8, paddingRight: 14, paddingLeft: 4, ...shadow },
  proKicker: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.8, color: colors.blue, textTransform: 'uppercase' },
  proTitle: { fontFamily: fonts.display, fontSize: 24, color: colors.ink, marginTop: 2 },
  proBody: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.ink2, marginTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, paddingHorizontal: 18 },
  label: { flex: 1, fontFamily: fonts.semi, fontSize: 16, color: colors.ink },
  value: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink3 },
  ver: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink3, textAlign: 'center', marginTop: 8 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 16, paddingHorizontal: 18 },
  noteText: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink2 },
});
