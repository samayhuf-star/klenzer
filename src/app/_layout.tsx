import { Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { adsSuppressed, purchaseUiEnabled } from '../lib/platformAccess';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AnimatedSplash } from '../components/AnimatedSplash';
import { AppOpenAds } from '../components/AppOpenAds';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { initAnalytics, track } from '../lib/analytics';
import { initCrashlytics, recordNonFatal } from '../lib/crashlytics';
import { initSfx } from '../lib/sfx';
import { listenForNotificationOpens } from '../lib/reminders';
import { markLaunch } from '../lib/winback';
import { prefetchPlansAtLaunch } from '../lib/purchases';
import { markScreenshotDemoUi } from '../lib/screenshot-demo';
import { initOneSignal, listenForPushOpens } from '../lib/push';
import { StoreProvider, useStore } from '../lib/store';
import { ReduceMotionProvider, ThemeProvider, useTheme } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function PaywallGate() {
  const { ready, onboarded, paywallPending } = useStore();
  const path = usePathname();
  useEffect(() => {
    if (!purchaseUiEnabled(Platform.OS)) return; // Android is free with ads: never open the paywall.
    if (!ready || !onboarded || !paywallPending) return;
    if (path === '/paywall') return;
    router.replace({ pathname: '/paywall', params: { placement: 'onboarding' } });
  }, [ready, onboarded, paywallPending, path]);
  return null;
}

function Shell() {
  const { ready, onboarded, isPro } = useStore();
  const { colors, theme } = useTheme();
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Fraunces_700Bold });
  const [splashDone, setSplashDone] = useState(Platform.OS === 'web');
  const done = useCallback(() => setSplashDone(true), []);
  const loaded = fontsLoaded || !!fontError;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={theme.statusBar} />
      <PaywallGate />
      <AppOpenAds isSubscriber={adsSuppressed(isPro, Platform.OS)} onboarded={onboarded} />
      {loaded && ready && (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
          </Stack.Protected>
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="index" />
            <Stack.Screen name="review/[kind]" />
            <Stack.Screen name="cleaning" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="done" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="swipe" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="contacts" />
            <Stack.Screen name="vault" />
            <Stack.Screen name="privacy" />
            <Stack.Screen name="paywall" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="smart-clean" />
          </Stack.Protected>
        </Stack>
      )}
      {!splashDone && <AnimatedSplash ready={loaded && ready} onDone={done} />}
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => {
    markScreenshotDemoUi();
    prefetchPlansAtLaunch();
    initOneSignal();
    void initAnalytics();
    void initCrashlytics();
    void initSfx();
    void markLaunch();
    const stopLocal = listenForNotificationOpens();
    const stopPush = listenForPushOpens((kind) => void track.notificationOpened(kind, 'push'));
    // Unhandled JS errors outside React render (timers, promises) are reported as non-fatals, then the default handler runs.
    const eu = (globalThis as unknown as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
    const prev = eu?.getGlobalHandler?.();
    eu?.setGlobalHandler?.((e, fatal) => {
      recordNonFatal(e, fatal ? 'global_fatal' : 'global_error');
      prev?.(e, fatal);
    });
    return () => {
      stopLocal();
      stopPush();
      if (prev) eu?.setGlobalHandler?.(prev);
    };
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ReduceMotionProvider>
          <ErrorBoundary>
            <StoreProvider>
              <Shell />
            </StoreProvider>
          </ErrorBoundary>
        </ReduceMotionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
