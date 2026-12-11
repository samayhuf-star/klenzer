import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { lifetimeAppTrialExpired } from '../lib/lifetime-trial';
import { LIFETIME_PRODUCT_ID } from '../lib/products';
import { pickAutoPaywallPlacement } from '../lib/paywall-gate';
import { useStore } from '../lib/store';

/** Shows the paywall at most once per session when daily / usage / post-onboarding rules fire. */
export function PaywallAutoGate() {
  const { ready, onboarded, isPro } = useStore();
  const pathname = usePathname();
  const checking = useRef(false);

  useEffect(() => {
    if (!ready || !onboarded || isPro || pathname !== '/') return;
    if (checking.current) return;

    checking.current = true;
    void (async () => {
      try {
        const placement = await pickAutoPaywallPlacement({ isPro, onboarded });
        if (!placement) return;
        const preset = (await lifetimeAppTrialExpired()) ? LIFETIME_PRODUCT_ID : undefined;
        router.push({
          pathname: '/paywall',
          params: { placement, ...(preset ? { preset } : {}) },
        });
      } finally {
        checking.current = false;
      }
    })();
  }, [ready, onboarded, isPro, pathname]);

  return null;
}