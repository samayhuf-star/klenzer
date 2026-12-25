import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { ContentContainer } from '../components/ContentContainer';
import { useEscapeKey, useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { safeHaptic } from '../lib/feedback';
import { getInactiveDaysAtLaunch, loadWinbackOffer, WINBACK_DEFAULTS, winbackEligible } from '../lib/winback';
import { Pill } from '../components/Pill';
import { PressableScale } from '../components/PressableScale';
import { Screen } from '../components/Screen';
import { ThemeToggle } from '../components/ThemeToggle';
import { PRIVACY_URL, TERMS_URL } from '../lib/config';
import { formatBytes } from '../lib/format';
import { CONTINUE_CTA, displayPrice, MAYBE_LATER, paywallCanDismiss, paywallCopy, planTitle, plansForPaywall, purchaseCta, trialBadge, trialHint } from '../lib/paywall';
import { logAnalyticsEvent, track } from '../lib/analytics';
import { markPaywallOrPurchasePrompt } from '../lib/ads';
import { purchaseUiEnabled } from '../lib/platformAccess';
import { buy, getPlansSnapshotSync, loadPlans, prefetchPlansAtLaunch, restore, subscribePlans } from '../lib/purchases';
import { reclaimableBytes } from '../lib/reclaim';
import { useStore } from '../lib/store';
import { fonts, MAX_FONT_SCALE, MIN_TARGET, radius, useElevation, useTheme } from '../theme';

const STORE = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
const ACCOUNT = Platform.OS === 'ios' ? 'Apple ID' : 'Google account';

export default function Paywall() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { colors, isDark } = useTheme();
  const elevation = useElevation('card');
  const { placement: raw } = useLocalSearchParams<{ placement?: string }>();
  const placement = raw || 'onboarding';
  const { result, completeUnlock, clearPaywallPending, isPro } = useStore();
  const purchaseUiOff = !purchaseUiEnabled(Platform.OS);
  useEffect(() => {
    // Android is 100% free with ads: the paywall never renders; leave immediately.
    if (!purchaseUiOff) return;
    clearPaywallPending();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [purchaseUiOff, clearPaywallPending]);
  const layout = useResponsiveLayout();
  const [winback, setWinback] = useState(WINBACK_DEFAULTS);
  const showWinback = winbackEligible(winback, getInactiveDaysAtLaunch(), isPro);
  const reclaim = reclaimableBytes(result);
  const reclaimLabel = reclaim > 0 ? formatBytes(reclaim) : null;
  const copy = paywallCopy(placement, reclaimLabel);
  const mountAt = useRef(0);
  const shownLogged = useRef(false);
  const [offers, setOffers] = useState(() => getPlansSnapshotSync());
  const [sel, setSel] = useState('com.krosz.klenzer.yearly');
  const [busy, setBusy] = useState(false);
  const compact = height < 740;

  useEffect(() => {
    let alive = true;
    void loadWinbackOffer().then((o) => alive && setWinback(o));
    return () => {
      alive = false;
    };
  }, []);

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
    void track.paywallDismissed(placement, Date.now() - (mountAt.current || Date.now()));
    clearPaywallPending();
    if (!router.canGoBack()) router.replace('/');
    else router.back();
  };

  // Hardware-keyboard Escape (iPad / Mac / web) and Android back dismiss the paywall like the close button.
  useEscapeKey(canDismiss ? leave : null);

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
      void track.purchaseCompleted(chosen.id, placement);
      if (chosen.trialDays && chosen.trialDays > 0) void track.trialStarted(chosen.id, placement, chosen.trialDays);
      safeHaptic('success');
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
      safeHaptic('success');
      clearPaywallPending();
      completeUnlock();
    } else if (r === 'none') {
      Alert.alert('Nothing to restore', `No previous Klenzer purchase was found on this ${ACCOUNT}.`);
    } else if (r === 'error') {
      Alert.alert('Restore did not finish', `Klenzer could not reach the ${STORE} just now. Please try again in a moment.`);
    }
  };

  if (purchaseUiOff) return null;
  return (
    <Screen>
      <ContentContainer narrow>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          <ThemeToggle />
          <Text style={[styles.kicker, { color: colors.text2 }]} accessibilityRole="header">AI Klenzer Pro</Text>
          {canDismiss ? (
            <PressableScale onPress={leave} accessibilityLabel="Close" accessibilityHint="Closes the plans" style={[styles.close, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
              <Ionicons name="close" size={22} color={colors.text} />
            </PressableScale>
          ) : (
            <View style={{ width: MIN_TARGET }} />
          )}
        </View>
        <View style={{ alignItems: 'center', marginTop: compact ? 4 : 14 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <LinearGradient colors={colors.ring} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={[styles.orb, { shadowColor: colors.glow, width: compact ? 72 : 92, height: compact ? 72 : 92, borderRadius: compact ? 36 : 46 }]}>
            <Ionicons name="sparkles" size={compact ? 32 : 42} color="#FFFFFF" />
          </LinearGradient>
        </View>
        {showWinback && (
          <View style={{ alignItems: 'center', marginTop: 10, gap: 6 }} testID="winback-offer">
            <Text style={[styles.kicker, { color: colors.accent }]} accessibilityRole="header">{winback.headline}</Text>
            {winback.badge ? <Pill text={winback.badge} tone="success" /> : null}
          </View>
        )}
        <Text style={[styles.title, { color: colors.text }, compact && { fontSize: 27, marginTop: 8 }]} accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE.title}>{copy.title}</Text>
        <Text style={[styles.body, { color: colors.text2 }]}>{copy.body}</Text>

        <View style={{ gap: 10, marginTop: 16 }}>
          {plans.map((plan) => {
            const on = chosen?.id === plan.id;
            const trial = trialBadge(plan);
            return (
              <PressableScale
                key={plan.id}
                testID={`plan-${plan.kind}`}
                onPress={() => setSel(plan.id)}
                haptic={false}
                accessibilityRole="button"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${planTitle(plan.kind, plan.title)}, ${displayPrice(plan.price)}${trial ? `, ${trial}` : ''}`}
                accessibilityHint={on ? 'Selected' : 'Selects this plan'}
                style={[styles.plan, { backgroundColor: on ? colors.accentSoft : colors.card, borderColor: on ? colors.accent : colors.cardBorder }, elevation, on && { borderWidth: 2 }]}>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Text style={[styles.planTitle, { color: colors.text }]}>{planTitle(plan.kind, plan.title)}</Text>
                    {plan.kind === 'yearly' && <Pill text={plan.badge || 'Best value'} />}
                    {trial && <Pill text={trial} tone="success" />}
                  </View>
                  <Text style={[styles.planHint, { color: colors.text2 }]}>{trialHint(plan)}</Text>
                </View>
                <Text style={[styles.price, { color: colors.text }]}>{displayPrice(plan.price)}</Text>
              </PressableScale>
            );
          })}
        </View>
        <Text style={[styles.legal, { color: colors.text3 }]}>
          Prices come from the {STORE}. The amount shown before you confirm is what you pay. Subscriptions renew until you cancel. Lifetime is paid once. Any free trial shown applies only if the App Store says you are eligible. Scanning and reviewing stay free, and nothing is deleted until you confirm.
        </Text>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12), backgroundColor: isDark ? 'rgba(7,10,22,0.94)' : colors.bg, borderTopColor: colors.line }]}>
        <Button testID="paywall-cta" label={plans.length ? cta : CONTINUE_CTA} busy={busy} disabled={busy || !chosen} onPress={purchase} />
        {canDismiss && <Button testID="paywall-later" variant="ghost" label={MAYBE_LATER} onPress={leave} />}
        <PressableScale onPress={doRestore} haptic={false} accessibilityLabel="Restore Purchases" style={styles.restore}>
          <Text style={[styles.restoreText, { color: colors.accent }]}>Restore Purchases</Text>
        </PressableScale>
        <View style={styles.links}>
          <PressableScale onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} haptic={false} accessibilityLabel="Terms" accessibilityRole="link" style={styles.linkBtn}>
            <Text style={[styles.link, { color: colors.text2 }]}>Terms</Text>
          </PressableScale>
          <Text style={{ color: colors.text3 }}>·</Text>
          <PressableScale onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} haptic={false} accessibilityLabel="Privacy" accessibilityRole="link" style={styles.linkBtn}>
            <Text style={[styles.link, { color: colors.text2 }]}>Privacy</Text>
          </PressableScale>
        </View>
      </View>
      </ContentContainer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.2, textTransform: 'uppercase' },
  close: { width: MIN_TARGET, height: MIN_TARGET, borderRadius: MIN_TARGET / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  orb: { alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.55, shadowRadius: 26, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  title: { fontFamily: fonts.display, fontSize: 31, lineHeight: 36, textAlign: 'center', letterSpacing: -0.6, marginTop: 14 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 8 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.lg, padding: 14, borderWidth: 1, minHeight: 68 },
  planTitle: { fontFamily: fonts.bold, fontSize: 17 },
  planHint: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  price: { fontFamily: fonts.bold, fontSize: 16, flexShrink: 1, textAlign: 'right', minWidth: 56, fontVariant: ['tabular-nums'] },
  legal: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 14 },
  footer: { paddingHorizontal: 20, paddingTop: 8, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  restore: { alignItems: 'center', justifyContent: 'center', minHeight: MIN_TARGET },
  restoreText: { fontFamily: fonts.semi, fontSize: 15 },
  links: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingBottom: 4 },
  linkBtn: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  link: { fontFamily: fonts.semi, fontSize: 13 },
});
