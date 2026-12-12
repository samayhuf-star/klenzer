import type { MascotMood } from './mascot';

export type OnboardingAction = 'none' | 'photos' | 'notifications' | 'finish';

export type OnboardingSlide = {
  mood: MascotMood;
  title: string;
  body: string;
  /** Primary button label */
  cta: string;
  action: OnboardingAction;
};

export const ONBOARDING_SLIDES: OnboardingSlide[] = [
  {
    mood: 'light',
    title: 'Meet your storage buddy',
    body: 'Klenzer is a friendly phone cleaner for your camera roll — duplicates, screenshots, and big videos — all reviewed on your device.',
    cta: 'Continue',
    action: 'none',
  },
  {
    mood: 'calm',
    title: 'Find duplicate photos fast',
    body: 'We group near-identical shots and similar moments so you can keep the best copy and clear the rest in a few taps.',
    cta: 'Continue',
    action: 'none',
  },
  {
    mood: 'calm',
    title: 'Screenshots & large videos',
    body: 'Old screenshots and 100 MB+ videos pile up quietly. Klenzer surfaces them biggest-first so you reclaim space quickly.',
    cta: 'Continue',
    action: 'none',
  },
  {
    mood: 'heavy',
    title: 'When storage feels full',
    body: '“Storage almost full” slows everything down. A quick scan shows what’s safe to review — nothing is deleted automatically.',
    cta: 'Continue',
    action: 'none',
  },
  {
    mood: 'light',
    title: 'Your goal: breathing room',
    body: 'Free up gigabytes for photos you actually want. Scanning and reviewing stay free; you choose what leaves your library.',
    cta: 'Continue',
    action: 'none',
  },
  {
    mood: 'calm',
    title: 'Private on this phone',
    body: 'No account and no uploads. Your library stays on-device while Klenzer finds clutter locally.',
    cta: 'Continue',
    action: 'none',
  },
  {
    mood: 'light',
    title: 'You stay in control',
    body: 'Every delete goes through Apple’s confirmation. Recently Deleted is your safety net if you change your mind.',
    cta: 'Continue',
    action: 'none',
  },
  {
    mood: 'calm',
    title: 'Photos access',
    body: 'Klenzer needs your photo library to find duplicates and large files. We only read what you allow — never upload it.',
    cta: 'Allow photo access',
    action: 'photos',
  },
  {
    mood: 'light',
    title: 'Helpful nudges, optional',
    body: 'Get at most 2–3 gentle tips per day — like when new duplicates show up or a quick storage trick — only if you want them.',
    cta: 'Enable notifications',
    action: 'notifications',
  },
];