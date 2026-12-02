import { Fraunces_700Bold } from "@expo-google-fonts/fraunces";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { router, Stack, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AnimatedSplash } from "../components/AnimatedSplash";
import { StoreProvider, useStore } from "../lib/store";
import { colors } from "../theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

function PaywallGate() {
  const { ready, onboarded, paywallPending } = useStore();
  const path = usePathname();
  useEffect(() => {
    if (!ready || !onboarded || !paywallPending) return;
    if (path === "/paywall") return;
    router.replace({
      pathname: "/paywall",
      params: { placement: "onboarding" },
    });
  }, [ready, onboarded, paywallPending, path]);
  return null;
}

function Shell() {
  const { ready, onboarded } = useStore();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Fraunces_700Bold,
  });
  const [splashDone, setSplashDone] = useState(false);
  const done = useCallback(() => setSplashDone(true), []);
  const loaded = fontsLoaded || !!fontError;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="dark" />
      <PaywallGate />
      {loaded && ready && (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "transparent" },
            animation: "slide_from_right",
          }}
        >
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen name="onboarding" options={{ animation: "fade" }} />
          </Stack.Protected>
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="index" />
            <Stack.Screen name="review/[kind]" />
            <Stack.Screen
              name="cleaning"
              options={{ animation: "fade", gestureEnabled: false }}
            />
            <Stack.Screen
              name="done"
              options={{ animation: "fade", gestureEnabled: false }}
            />
            <Stack.Screen name="settings" />
            <Stack.Screen
              name="secret-album"
              options={{ gestureEnabled: true }}
            />
            <Stack.Screen name="contacts" />
            <Stack.Screen name="swipe" options={{ gestureEnabled: false }} />
            <Stack.Screen name="privacy" />
            <Stack.Screen
              name="paywall"
              options={{ animation: "fade", gestureEnabled: false }}
            />
          </Stack.Protected>
        </Stack>
      )}
      {!splashDone && <AnimatedSplash ready={loaded && ready} onDone={done} />}
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StoreProvider>
          <Shell />
        </StoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
