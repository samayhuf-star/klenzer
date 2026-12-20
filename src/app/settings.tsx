import { Ionicons } from '@expo/vector-icons';
import * as Application from 'expo-application';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, ScrollView, Share, StyleSheet, Switch, View } from 'react-native';
import { purchaseUiEnabled } from '../lib/platformAccess';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Card } from '../components/Card';
import { ContentContainer } from '../components/ContentContainer';
import { PressableScale } from '../components/PressableScale';
import { Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { cue } from '../lib/feedback';
import { formatBytes } from '../lib/format';
import { loadSoundPref, setSoundEnabled } from '../lib/soundPrefs';
import { requestReviewFromSettings } from '../lib/storeReview';
import { buildShareAppPayload } from '../lib/shareApp';
import { GO_UNLIMITED } from '../lib/paywall';
import { SUPPORT_EMAIL } from '../lib/config';
import { restore } from '../lib/purchases';
import { useStore } from '../lib/store';
import { announce, fonts, MAX_FONT_SCALE, MIN_TARGET, radius, ThemeId, useElevation, useTheme } from '../theme';

export default function Settings() {
  const insets = useSafeAreaInsets();
  const { colors, themes, themeId, setTheme } = useTheme();
  const elevation = useElevation('card');
  const layout = useResponsiveLayout();
  const [sfx, setSfx] = useState(true);
  useEffect(() => {
    void loadSoundPref().then(setSfx);
  }, []);
  const toggleSfx = (on: boolean) => {
    setSfx(on);
    void setSoundEnabled(on).then(() => on && cue('discovery_ping'));
  };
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

  const doShare = async () => {
    try {
      const payload = buildShareAppPayload(Platform.OS);
      await Share.share(
        Platform.OS === 'ios'
          ? { title: payload.title, message: payload.message, url: payload.url }
          : { title: payload.title, message: payload.message },
      );
    } catch {}
  };

  const pick = (id: ThemeId, name: string) => {
    setTheme(id);
    announce(`${name} theme`);
  };

  return (
    <Screen>
      <ScreenHeader title="Settings" />
      <ContentContainer narrow={!layout.isExtraWide}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        {purchaseUiEnabled(Platform.OS) && (
        <PressableScale
          testID="go-unlimited"
          onPress={() => router.push({ pathname: '/paywall', params: { placement: 'settings' } })}
          style={[styles.pro, { backgroundColor: colors.card, borderColor: colors.cardBorder }, elevation]}
          accessibilityLabel={isPro ? 'AI Klenzer Pro, active' : GO_UNLIMITED}
          accessibilityHint={isPro ? 'Shows your plan' : 'Opens plans'}>
          <LinearGradient colors={colors.ring} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={styles.proIcon}>
            <Ionicons name="sparkles" size={24} color="#FFFFFF" />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={[styles.proKicker, { color: colors.accent }]}>{isPro ? 'You are on Pro' : 'AI Klenzer Pro'}</Text>
            <Text style={[styles.proTitle, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.title}>{isPro ? 'Unlimited cleanups' : GO_UNLIMITED}</Text>
            <Text style={[styles.proBody, { color: colors.text2 }]}>{isPro ? 'Live Photo convert is included.' : 'Unlimited cleanups and Live Photo convert.'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.text3} />
        </PressableScale>
        )}

        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={[styles.section, { color: colors.text2 }]}>COLOR THEME</Text>
          <View style={styles.themes}>
            {themes.map((t) => {
              const on = t.id === themeId;
              return (
                <PressableScale
                  key={t.id}
                  testID={`theme-${t.id}`}
                  haptic={false}
                  onPress={() => pick(t.id, t.name)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${t.name}, ${t.isDark ? 'dark' : 'light'}`}
                  style={[styles.themeCard, { backgroundColor: colors.card, borderColor: on ? colors.accent : colors.cardBorder, borderWidth: on ? 2 : 1 }]}>
                  <View style={styles.swatchRow}>
                    {t.swatches.map((c, k) => (
                      <View key={k} style={[styles.swatch, { backgroundColor: c, borderColor: colors.line }]} />
                    ))}
                  </View>
                  <Text style={[styles.themeName, { color: colors.text }]} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>{t.name}</Text>
                  {on && <Ionicons name="checkmark-circle" size={18} color={colors.accent} style={styles.themeCheck} />}
                </PressableScale>
              );
            })}
          </View>
        </View>

        <Card style={styles.group}>
          <Row icon="images-outline" label="Photo access" value={accessLabel} onPress={openSettings} />
          <Row icon="leaf-outline" label="Space freed" value={formatBytes(lifetimeFreed)} />
          <View style={styles.row} accessible accessibilityRole="switch" accessibilityLabel="Cleanup reminders" accessibilityState={{ checked: reminders }} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => void toggle(!reminders)}>
            <Ionicons name="notifications-outline" size={22} color={colors.accent} />
            <Text style={[styles.label, { color: colors.text }]}>Cleanup reminders</Text>
            <Switch value={reminders} onValueChange={toggle} trackColor={{ true: colors.accent, false: colors.track }} accessible={false} />
          </View>
          <View style={styles.row} accessible accessibilityRole="switch" accessibilityLabel="Sound effects" accessibilityState={{ checked: sfx }} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => toggleSfx(!sfx)}>
            <Ionicons name="volume-medium-outline" size={22} color={colors.accent} />
            <Text style={[styles.label, { color: colors.text }]}>Sound effects</Text>
            <Switch testID="sfx-toggle" value={sfx} onValueChange={toggleSfx} trackColor={{ true: colors.accent, false: colors.track }} accessible={false} />
          </View>
          {purchaseUiEnabled(Platform.OS) && (
            <Row icon="refresh-outline" label="Restore Purchases" onPress={doRestore} chevron />
          )}
        </Card>
        <Card style={styles.group}>
          <Row icon="shield-checkmark-outline" label="Privacy Policy" onPress={() => router.push('/privacy')} chevron />
          <Row icon="share-outline" label="Share AI Klenzer" onPress={() => void doShare()} chevron />
          <Row icon="star-outline" label="Rate Klenzer" onPress={() => void requestReviewFromSettings()} chevron />
          <Row icon="mail-outline" label="Contact support" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Klenzer%20support`)} chevron />
        </Card>
        <Card style={styles.group}>
          <Row icon="lock-closed-outline" label="Your photos stay on this device" />
        </Card>
        <Text style={[styles.ver, { color: colors.text3 }]}>Klenzer {Application.nativeApplicationVersion} ({Application.nativeBuildVersion})</Text>
      </ScrollView>
      </ContentContainer>
    </Screen>
  );
}

function Row({ icon, label, value, onPress, chevron }: { icon: string; label: string; value?: string; onPress?: () => void; chevron?: boolean }) {
  const { colors } = useTheme();
  const body = (
    <View style={styles.row}>
      <Ionicons name={icon as never} size={22} color={colors.accent} />
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      {value && <Text style={[styles.value, { color: colors.text2 }]}>{value}</Text>}
      {chevron && <Ionicons name="chevron-forward" size={18} color={colors.text3} />}
    </View>
  );
  return onPress ? (
    <PressableScale onPress={onPress} haptic={false} accessibilityLabel={value ? `${label}, ${value}` : label}>{body}</PressableScale>
  ) : (
    <View accessible accessibilityLabel={value ? `${label}, ${value}` : label}>{body}</View>
  );
}

const styles = StyleSheet.create({
  pro: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.lg, borderWidth: 1, padding: 14 },
  proIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  proKicker: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  proTitle: { fontFamily: fonts.display, fontSize: 23, marginTop: 2 },
  proBody: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, marginTop: 2 },
  section: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1 },
  themes: { flexDirection: 'row', gap: 10 },
  themeCard: { flex: 1, minHeight: 96, borderRadius: radius.md, padding: 10, gap: 8, justifyContent: 'space-between' },
  swatchRow: { flexDirection: 'row' },
  swatch: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, marginRight: -6 },
  themeName: { fontFamily: fonts.semi, fontSize: 13 },
  themeCheck: { position: 'absolute', top: 8, right: 8 },
  group: { padding: 0, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 18, minHeight: MIN_TARGET + 8 },
  label: { flex: 1, fontFamily: fonts.semi, fontSize: 16 },
  value: { fontFamily: fonts.medium, fontSize: 15 },
  ver: { fontFamily: fonts.medium, fontSize: 13, textAlign: 'center', marginTop: 8 },
});
