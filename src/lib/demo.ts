import { isScreenshotDemo } from './screenshot-demo';

declare const __DEV__: boolean | undefined;

/**
 * Dev-only demo prices. Never active in a production build: `__DEV__` is false there, so DEMO is always false
 * and the paywall keeps the live store price.
 */
export const DEMO: boolean = typeof __DEV__ !== 'undefined' && __DEV__ === true && process.env.EXPO_PUBLIC_DEMO === '1';

/** Store UI demo (web screenshot seed or EXPO_PUBLIC_DEMO paywall prices). Never in production builds. */
export function isStoreDemo(): boolean {
  return DEMO || isScreenshotDemo();
}
