export type OnboardingAction = 'none' | 'photos' | 'notifications' | 'finish';

export type OnboardingSlide = {
  icon: string;
  title: string;
  body: string;
  /** Primary button label */
  cta: string;
  action: OnboardingAction;
};

/** Three screens, skippable, value first. Permissions are asked in context, after the reason. */
export const ONBOARDING_SLIDES: OnboardingSlide[] = [
  {
    icon: 'sparkles',
    title: 'Reclaim Gigabytes. Effortlessly.',
    body: 'Klenzer finds duplicate photos, large videos and clutter, so you can free space in a few taps. Nothing is deleted until you confirm.',
    cta: 'Continue',
    action: 'none',
  },
  {
    icon: 'shield-checkmark',
    title: 'Your Photos Stay on Your Phone.',
    body: 'No account and no uploads. Your library is analysed on this phone, and every delete goes through Apple’s confirmation.',
    cta: 'Continue',
    action: 'none',
  },
  {
    icon: 'images',
    title: 'Find what you can clear',
    body: 'Allow photo access so Klenzer can look for duplicates and large files. We only read what you allow, and never upload it.',
    cta: 'Allow photo access',
    action: 'photos',
  },
];
