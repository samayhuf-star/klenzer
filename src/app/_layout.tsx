import { Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AnalyticsNavigation } from '../components/AnalyticsNavigation';
import { AnimatedSplash } from '../components/AnimatedSplash';
import { initFirebaseTelemetry } from '../lib/analytics';
import { initOneSignal } from '../lib/push';
import { StoreProvider, useStore } from '../lib/store';
import { colors } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function FirstLaunchPaywallGate() {
  const { ready, onboarded, firstLaunchPaywall, isPro } = useStore();
  const path = usePathname();
  useEffect(() => {
    if (!ready || onboarded || isPro || !firstLaunchPaywall) return;
    if (path === '/paywall') return;
    router.replace({ pathname: '/paywall', params: { placement: 'first_launch' } });
  }, [ready, onboarded, firstLaunchPaywall, isPro, path]);
  return null;
}

function PostOnboardingPaywallGate() {
  const { ready, onboarded, paywallPending, isPro } = useStore();
  const path = usePathname();
  useEffect(() => {
    if (!ready || !onboarded || !paywallPending || isPro) return;
    if (path === '/paywall') return;
    router.replace({ pathname: '/paywall', params: { placement: 'post_onboarding' } });
  }, [ready, onboarded, paywallPending, isPro, path]);
  return null;
}

function Shell() {
  const { ready, onboarded } = useStore();
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Fraunces_700Bold });
  const [splashDone, setSplashDone] = useState(false);
  const done = useCallback(() => setSplashDone(true), []);
  const loaded = fontsLoaded || !!fontError;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="dark" />
      <AnalyticsNavigation />
      <FirstLaunchPaywallGate />
      <PostOnboardingPaywallGate />
      {loaded && ready && (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'slide_from_right' }}>
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
            <Stack.Screen name="paywall" options={{ animation: 'fade', gestureEnabled: false }} />
          </Stack.Protected>
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="index" />
            <Stack.Screen name="review/[kind]" />
            <Stack.Screen name="cleaning" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="done" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="swipe" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="privacy" />
            <Stack.Screen name="paywall" options={{ animation: 'fade', gestureEnabled: false }} />
          </Stack.Protected>
        </Stack>
      )}
      {!splashDone && <AnimatedSplash ready={loaded && ready} onDone={done} />}
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => {
    initOneSignal();
    initFirebaseTelemetry().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </SafeAreaProvider>
  );
}