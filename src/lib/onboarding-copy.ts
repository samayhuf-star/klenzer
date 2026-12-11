import type { MascotMood } from './mascot';

export const ONBOARDING_SLIDES: { mood: MascotMood; title: string; body: string }[] = [
  { mood: 'light', title: 'Meet your storage buddy', body: 'A fluffy friend who notices when your phone feels full, and celebrates when it feels light.' },
  { mood: 'calm', title: 'You decide, always', body: 'Scan and review for free. Nothing is deleted until you tap, and your phone asks you to confirm.' },
  { mood: 'heavy', title: 'Private on this device', body: 'Photos stay on your phone. No account and no uploads. Anonymous usage and crash reports help us improve the app.' },
];
