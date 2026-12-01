import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { PressableScale } from '../components/PressableScale';
import { PRIVACY_URL, SUPPORT_URL, TERMS_URL } from '../lib/config';
import { formatBytes } from '../lib/format';
import { DEMO } from '../lib/demo';
import { trialHint } from '../lib/introOffer';
import { buy, defaultPlanKind, loadPlans, Plan, PLANS_UNAVAILABLE_MESSAGE, restore, type PlansLoad } from '../lib/purchases';
import { paywallCopy } from '../lib/onboarding-profile';
import { scanReclaimableBytes } from '../lib/reclaim';
import { useStore } from '../lib/store';
import { fonts, radius, shadow, useColors, makeStyles } from '../theme';

// Demo mode (dev-only, web screenshots) shows the iOS copy.
const IS_IOS = Platform.OS === 'ios' || DEMO;
const STORE = IS_IOS ? 'App Store' : 'Google Play';
const ACCOUNT = IS_IOS ? 'Apple ID' : 'Google account';
const RENEW_NOTE = IS_IOS
  ? 'Renews automatically until you cancel in Settings, under your Apple ID subscriptions.'
  : 'Renews automatically until you cancel in your Google Play subscriptions.';

/** iPhone SE is 667pt and iPhone 8 Plus is 736pt. Taller phones keep the button in the list. */
const PIN_CTA_BELOW_HEIGHT = 740;

/** Seconds before the close button appears on the first paywall, right after onboarding. */
const CLOSE_DELAY_MS = 3000;

const PERIOD: Record<Plan['kind'], string> = { yearly: 'year', monthly: 'month', weekly: 'week', lifetime: 'purchase' };
const PERKS = ['Review duplicates, screenshots and big videos, then delete only what you choose', 'Scanning always stays free', 'Your photos never leave your phone'];

export default function Paywall() {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { source } = useLocalSearchParams<{ source?: string }>();
  const afterOnboarding = source === 'onboarding';
  const { result, completeUnlock, profile, clearPaywallPending } = useStore();
  const [closeVisible, setCloseVisible] = useState(!afterOnboarding);
  const reclaim = scanReclaimableBytes(result);
  const [offers, setOffers] = useState<PlansLoad | null>(null);
  const [sel, setSel] = useState<Plan['kind']>('yearly');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!afterOnboarding) return;
    const t = setTimeout(() => setCloseVisible(true), CLOSE_DELAY_MS);
    return () => clearTimeout(t);
  }, [afterOnboarding]);

  useEffect(() => {
    let alive = true;
    loadPlans().then((o) => {
      if (!alive) return;
      // Lifetime is never sold here. It is offered in Settings, to people who already subscribe.
      const shown = { ...o, plans: o.plans.filter((p) => p.kind !== 'lifetime') };
      setOffers(shown);
      const kind = defaultPlanKind(shown.plans.map((p) => p.kind));
      if (kind) setSel(kind);
    });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const plans = offers?.plans ?? [];
  const chosen = plans.find((p) => p.kind === sel) ?? plans[0];
  const loading = offers === null;
  const showPlans = !loading && plans.length > 0;
  // Short phones pin the purchase button. Plans, the renewal line and the legal links scroll above it.
  const pinCta = showPlans && windowHeight < PIN_CTA_BELOW_HEIGHT;

  const close = () => {
    clearPaywallPending();
    router.back();
  };

  const purchase = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    const r = await buy(chosen);
    setBusy(false);
    if (r === 'purchased') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      clearPaywallPending();
      completeUnlock();
    } else if (r === 'pending') {
      Alert.alert('Purchase pending', 'This purchase is waiting for approval. Ai Klenzer will unlock once it is confirmed.');
    } else if (r === 'error') {
      Alert.alert('Purchase didn’t go through', 'You haven’t been charged. Please try again in a moment.');
    }
  };

  const doRestore = async () => {
    if (busy) return;
    setBusy(true);
    const r = await restore();
    setBusy(false);
    if (r === 'restored') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      clearPaywallPending();
      completeUnlock();
    } else if (r === 'none') {
      Alert.alert('Nothing to restore', `We couldn’t find a previous Ai Klenzer purchase on this ${ACCOUNT}.`);
    } else if (r === 'error') {
      Alert.alert('Restore didn’t finish', `We couldn’t reach the ${STORE} just now. Please try again in a moment.`);
    }
    // 'cancelled': the user closed the sign-in prompt, so stay silent.
  };

  const copy = paywallCopy(profile, reclaim, formatBytes(reclaim));
  const headline = copy.title;

  const unlockButton = (
    <Button
      label={busy ? 'Please wait' : chosen?.trialDays ? 'Start free trial' : 'Continue'}
      icon={<Ionicons name="sparkles" size={20} color="#fff" />}
      onPress={purchase}
      busy={busy}
      style={pinCta ? undefined : { marginTop: 6 }}
      testID="unlock"
    />
  );

  const renewal = showPlans ? (
    <Text style={styles.fine}>
      {chosen?.kind === 'lifetime'
        ? `${chosen.price} one time. No subscription, no renewal, no free trial.`
        : chosen?.trialDays
          ? `${chosen.trialDays} days free, then ${chosen.price} per ${PERIOD[chosen.kind]}. ${RENEW_NOTE}`
          : `${chosen?.price} per ${chosen ? PERIOD[chosen.kind] : 'month'}. ${RENEW_NOTE}`}
    </Text>
  ) : null;

  const legal = (
    <View style={styles.links}>
      <Text style={styles.link} onPress={doRestore} accessibilityRole="button">
        Restore purchase
      </Text>
      <Text style={styles.dot}>·</Text>
      <Text style={styles.link} onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} accessibilityRole="link">
        Terms
      </Text>
      <Text style={styles.dot}>·</Text>
      <Text style={styles.link} onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} accessibilityRole="link">
        Privacy
      </Text>
      <Text style={styles.dot}>·</Text>
      <Text style={styles.link} onPress={() => WebBrowser.openBrowserAsync(SUPPORT_URL)} accessibilityRole="link">
        Support
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="paywall-screen">
      <LinearGradient colors={['#0B1020', '#1E3A8A']} style={[styles.hero, { paddingTop: insets.top + 12 }]}>
        {closeVisible ? (
          <Animated.View entering={FadeIn.duration(400)} style={styles.close}>
            <PressableScale onPress={close} accessibilityLabel="Close" testID="paywall-close" style={styles.closeHit}>
              <Ionicons name="close" size={22} color="#fff" />
            </PressableScale>
          </Animated.View>
        ) : (
          <View style={styles.close} />
        )}
        <Text style={styles.title} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>{headline}</Text>
        <Text style={styles.sub}>{copy.sub}</Text>
      </LinearGradient>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: pinCta ? 16 : insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
        testID="paywall-scroll">
        <Animated.View entering={FadeInDown.duration(350)} style={styles.perks}>
          {PERKS.map((p) => (
            <View key={p} style={styles.perk}>
              <Ionicons name="checkmark-circle" size={20} color={colors.mint} />
              <Text style={styles.perkText}>{p}</Text>
            </View>
          ))}
        </Animated.View>

        {loading ? (
          <ActivityIndicator style={{ marginVertical: 28 }} color={colors.blue} />
        ) : plans.length === 0 ? (
          <View style={styles.unavailable} testID="plans-unavailable">
            <Text style={styles.unavailableTitle}>Plans didn’t load</Text>
            <Text style={styles.unavailableBody}>{PLANS_UNAVAILABLE_MESSAGE}</Text>
            <Button variant="light" label="Retry" onPress={() => {
                setOffers(null);
                setAttempt((n) => n + 1);
              }}
              testID="plans-retry" />
          </View>
        ) : (
          <>
            {plans.map((p) => (
              <PlanCard key={p.kind} plan={p} selected={chosen?.kind === p.kind} onPress={() => setSel(p.kind)} />
            ))}
            {pinCta ? null : unlockButton}
            {renewal}
          </>
        )}

        {legal}
      </ScrollView>

      {pinCta ? (
        <View style={[styles.ctaBar, { paddingBottom: insets.bottom + 12 }]}>
          {unlockButton}
        </View>
      ) : null}
    </View>
  );
}

function PlanCard({ plan, selected, onPress }: { plan: Plan; selected: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale
      onPress={onPress}
      /* One stable label per row (testID plan-<kind>): title, price and the visible hint, e.g. lifetime's "Pay once, clean forever." */
      accessibilityLabel={`${plan.title} plan, ${plan.price}, ${trialHint({ price: plan.price, kind: plan.kind, trialDays: plan.trialDays, fallback: plan.hint })}`}
      accessibilityState={{ checked: selected }}
      testID={`plan-${plan.kind}`}
      style={[styles.plan, selected && styles.planOn]}>
      <View style={[styles.radio, selected && styles.radioOn]}>{selected && <Ionicons name="checkmark" size={15} color="#fff" />}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.planTitle}>{plan.title}</Text>
        <Text style={styles.planHint}>{trialHint({ price: plan.price, kind: plan.kind, trialDays: plan.trialDays, fallback: plan.hint })}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        {!!plan.badge && (
          <View style={styles.best}>
            <Text style={styles.bestText}>{plan.badge}</Text>
          </View>
        )}
        <Text style={styles.planPrice}>{plan.price}</Text>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  scroll: { flex: 1, overflow: 'hidden' },
  scrollContent: { paddingHorizontal: 20, paddingTop: 20, gap: 12 },
  ctaBar: { paddingHorizontal: 20, paddingTop: 8, gap: 12, backgroundColor: colors.bg },
  hero: { paddingHorizontal: 22, paddingBottom: 28, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-end' },
  closeHit: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  offerTag: { alignSelf: 'flex-start', backgroundColor: colors.amber, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5, marginBottom: 10 },
  offerTagText: { fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 1.2, color: '#3A2300' },
  title: { fontFamily: fonts.display, fontSize: 34, color: '#fff', letterSpacing: -1, marginTop: 6, width: '100%' },
  sub: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 22, color: '#C8D3F2', marginTop: 8 },
  perks: { backgroundColor: colors.card, borderRadius: radius.md, padding: 16, gap: 12, ...shadow },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  perkText: { flex: 1, fontFamily: fonts.medium, fontSize: 14.5, color: colors.ink },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.card, borderRadius: radius.md, padding: 18, borderWidth: 2, borderColor: 'transparent', ...shadow },
  planOn: { borderColor: colors.blue },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  planTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  planHint: { fontFamily: fonts.body, fontSize: 13, color: colors.ink3, marginTop: 2 },
  planPrice: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  best: { backgroundColor: colors.mintSoft, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  bestText: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 0.8, color: colors.green },
  fine: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: colors.ink3, textAlign: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 6 },
  link: { fontFamily: fonts.semi, fontSize: 13.5, color: colors.blue, paddingVertical: 6 },
  dot: { color: colors.ink3 },
  unavailable: { backgroundColor: colors.card, borderRadius: radius.md, padding: 18, gap: 10, ...shadow },
  unavailableTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  unavailableBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink2 },
}));
