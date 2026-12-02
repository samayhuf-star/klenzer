import type { ContactRecord } from './contacts-logic';

declare const __DEV__: boolean | undefined;

/**
 * Dev-only demo prices. Never active in a production build: `__DEV__` is false there, so DEMO is always false
 * and the paywall keeps the live store price.
 */
export const DEMO: boolean = typeof __DEV__ !== 'undefined' && __DEV__ === true && process.env.EXPO_PUBLIC_DEMO === '1';

const IMG_BASE = process.env.EXPO_PUBLIC_DEMO_IMG_BASE ?? '';
const seedNum = (seed: string) => Array.from(seed).reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Demo photo URL for dev screenshots only. */
export const pic = (seed: string, w = 600, h = 800) =>
  IMG_BASE ? `${IMG_BASE}/${(/^\d+$/.test(seed) ? Number(seed) : seedNum(seed)) % 24}.jpg` : `https://picsum.photos/seed/klenzer-${seed}/${w}/${h}`;

export function demoContacts(): ContactRecord[] {
  return [
    { id: 'c1', name: 'Priya Sharma', phones: ['+91 98100 12345'], emails: ['priya@example.com'] },
    { id: 'c2', name: 'priya sharma', phones: ['098100 12345'], emails: [] },
    { id: 'c3', name: 'Priya S', phones: ['+91-98100-12345'], emails: ['priya.s@example.com'] },
    { id: 'c4', name: 'Rahul Mehta', phones: ['+1 (415) 555-0134'], emails: [] },
    { id: 'c5', name: 'Rahul Mehta', phones: [], emails: ['rahul@example.com'] },
    { id: 'c6', name: 'Dentist', phones: ['+44 20 7946 0958'], emails: [] },
    { id: 'c7', name: 'Dr. Ana Lopez', phones: ['020 7946 0958'], emails: ['ana@example.com'] },
    { id: 'c8', name: 'Sam Lee', phones: ['+1 212 555 0199'], emails: [] },
  ];
}
