import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { PastelScreen } from '../components/PastelScreen';
import { PressableScale } from '../components/PressableScale';
import { Sheep } from '../components/Sheep';
import { PRIVACY_URL, TERMS_URL } from '../lib/config';
import { formatBytes } from '../lib/format';
import { MAYBE_LATER, paywallCanDismiss, paywallCopy, plansForPaywall, purchaseCta, TRIAL_CTA, displayPrice, planTitle } from '../lib/paywall';
import { logAnalyticsEvent } from '../lib/analytics';
import { markPaywallOrPurchasePrompt } from '../lib/ads';
import { buy, getPlansSnapshotSync, loadPlans, prefetchPlansAtLaunch, restore, subscribePlans } from '../lib/purchases';
import { reclaimableBytes } from '../lib/reclaim';
import { useStore } from '../lib/store';
import { colors, fonts, radius, shadow } from '../theme';

const STORE = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
const ACCOUNT = Platform.OS === 'ios' ? 'Apple ID' : 'Google account';

export default function Paywall() {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const { placement: raw } = useLocalSearchParams<{ placement?: string }>();
  const placement = raw || 'onboarding';
  const { result, completeUnlock, clearPaywallPending } = useStore();
  const reclaim = reclaimableBytes(result);
  const reclaimLabel = reclaim > 0 ? formatBytes(reclaim) : null;
  const copy = paywallCopy(placement, reclaimLabel);
  const mountAt = useRef(0);
  const shownLogged = useRef(false);
  const [offers, setOffers] = useState(() => getPlansSnapshotSync());
  const [sel, setSel] = useState('com.krosz.klenzer.yearly');
  const [busy, setBusy] = useState(false);
  const compact = height < 740;
  const sheepSize = Math.min(168, Math.max(112, width * 0.38), compact ? 124 : 168);

  useEffect(() => {
    prefetchPlansAtLaunch();
    const stop = subscribePlans((loaded) => {
      setOffers(loaded);
      const plans = plansForPaywall(loaded.plans);
      const yearly = plans.find((p) => p.kind === 'yearly');
      setSel((current) => {
        if (plans.some((p) => p.id === current)) return current;
        return yearly?.id ?? plans[0]?.id ?? current;
      });
    });
    return stop;
  }, []);

  const plans = plansForPaywall(offers.plans);
  const chosen = plans.find((p) => p.id === sel) ?? plans[0];
  const cta = purchaseCta(chosen ?? null);
  const canDismiss = paywallCanDismiss(placement);

  useLayoutEffect(() => {
    if (!mountAt.current) mountAt.current = Date.now();
    if (shownLogged.current || !plans.length) return;
    shownLogged.current = true;
    const load_ms = Math.max(0, Date.now() - mountAt.current);
    void logAnalyticsEvent('paywall_shown', { placement, load_ms });
    markPaywallOrPurchasePrompt();
  }, [placement, plans.length]);

  useEffect(() => {
    if (canDismiss) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [canDismiss]);

  const leave = () => {
    if (!canDismiss) return;
    clearPaywallPending();
    if (!router.canGoBack()) router.replace('/');
    else router.back();
  };

  const purchase = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    markPaywallOrPurchasePrompt();
    void logAnalyticsEvent('purchase_started', { product_id: chosen.id, placement });
    let plan = chosen;
    if (!plan.product) {
      const refreshed = await loadPlans();
      plan = plansForPaywall(refreshed.plans).find((p) => p.id === chosen.id) ?? plan;
    }
    const r = await buy(plan);
    setBusy(false);
    if (r === 'purchased') {
      void logAnalyticsEvent('purchase_completed', { product_id: chosen.id, placement });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      clearPaywallPending();
      completeUnlock();
    } else if (r === 'pending') {
      Alert.alert('Purchase pending', 'This purchase is waiting for approval. Klenzer will unlock once it is confirmed.');
    } else if (r === 'error') {
      Alert.alert('Purchase did not go through', 'You have not been charged. Please try again in a moment.');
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
      Alert.alert('Nothing to restore', `No previous Klenzer purchase was found on this ${ACCOUNT}.`);
    } else if (r === 'error') {
      Alert.alert('Restore did not finish', `Klenzer could not reach the ${STORE} just now. Please try again in a moment.`);
    }
  };

  return (
    <PastelScreen>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          <View style={{ width: 44 }} />
          <Text style={styles.kicker}>Klenzer Pro</Text>
          {canDismiss ? (
            <PressableScale onPress={leave} accessibilityLabel="Close" style={styles.close}>
              <Ionicons name="close" size={22} color={colors.ink} />
            </PressableScale>
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>
        <View style={{ alignItems: 'center', marginTop: compact ? 0 : 6 }}>
          <Sheep mood={copy.mood} size={sheepSize} />
        </View>
        <Text style={[styles.title, compact && { fontSize: 28, marginTop: 4 }]}>{copy.title}</Text>
        <Text style={styles.body}>{copy.body}</Text>

        <View style={{ gap: 10, marginTop: 16 }}>
          {plans.map((plan) => {
            const on = chosen?.id === plan.id;
            const trial = plan.trialDays === 7;
            return (
              <PressableScale
                key={plan.id}
                testID={`plan-${plan.kind}`}
                onPress={() => setSel(plan.id)}
                haptic={false}
                accessibilityRole="button"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${planTitle(plan.kind, plan.title)}, ${displayPrice(plan.price)}`}
                style={[styles.plan, on && styles.planOn]}>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Text style={styles.planTitle}>{planTitle(plan.kind, plan.title)}</Text>
                    {plan.kind === 'yearly' && <Pill text={plan.badge || 'Best value'} />}
                    {trial && <Pill text="7-day free trial" mint />}
                  </View>
                  <Text style={styles.planHint}>{trial ? '7 days free, then the store price. Cancel any time.' : plan.hint}</Text>
                </View>
                <Text style={styles.price}>{displayPrice(plan.price)}</Text>
              </PressableScale>
            );
          })}
        </View>
        <Text style={styles.legal}>
          Prices come from the {STORE}. The amount shown before you confirm is what you pay. Subscriptions renew until you cancel. Lifetime is paid once and has no trial. Scanning and reviewing stay free, and nothing is deleted until you confirm.
        </Text>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button testID="paywall-cta" label={plans.length ? cta : TRIAL_CTA} busy={busy} disabled={busy || !chosen} onPress={purchase} />
        {canDismiss && <Button testID="paywall-later" variant="ghost" label={MAYBE_LATER} onPress={leave} />}
        <PressableScale onPress={doRestore} haptic={false} accessibilityLabel="Restore Purchases" style={styles.restore}>
          <Text style={styles.restoreText}>Restore Purchases</Text>
        </PressableScale>
        <View style={styles.links}>
          <PressableScale onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} haptic={false} accessibilityLabel="Terms">
            <Text style={styles.link}>Terms</Text>
          </PressableScale>
          <Text style={styles.dot}>·</Text>
          <PressableScale onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} haptic={false} accessibilityLabel="Privacy">
            <Text style={styles.link}>Privacy</Text>
          </PressableScale>
        </View>
      </View>
    </PastelScreen>
  );
}

function Pill({ text, mint }: { text: string; mint?: boolean }) {
  return (
    <View style={[styles.pill, mint && { backgroundColor: colors.mintSoft }]}>
      <Text style={[styles.pillText, mint && { color: colors.mintDeep }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.2, color: colors.ink3, textTransform: 'uppercase' },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, color: colors.ink, textAlign: 'center', letterSpacing: -0.6, marginTop: 8 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.ink2, textAlign: 'center', marginTop: 8 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, borderWidth: 2, borderColor: 'transparent', ...shadow },
  planOn: { borderColor: colors.blue, backgroundColor: '#F7F2FF' },
  planTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  planHint: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.ink3 },
  price: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, flexShrink: 1, textAlign: 'right', minWidth: 56 },
  pill: { backgroundColor: colors.blueSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { fontFamily: fonts.bold, fontSize: 11, color: colors.blue },
  legal: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.ink3, textAlign: 'center', marginTop: 14 },
  footer: { paddingHorizontal: 20, paddingTop: 8, gap: 8, backgroundColor: 'rgba(247,242,255,0.92)' },
  restore: { alignItems: 'center', paddingVertical: 6 },
  restoreText: { fontFamily: fonts.semi, fontSize: 15, color: colors.blue },
  links: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingBottom: 4 },
  link: { fontFamily: fonts.semi, fontSize: 13, color: colors.ink3 },
  dot: { color: colors.ink3 },
});