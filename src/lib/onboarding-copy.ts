import type { MascotMood } from './mascot';

export const ONBOARDING_SLIDES: { mood: MascotMood; title: string; body: string }[] = [
  {
    mood: 'light',
    title: 'Meet your storage buddy',
    body: 'Klenzer is a fluffy sheep who notices when your phone feels full, and celebrates when it feels light again.',
  },
  {
    mood: 'calm',
    title: 'Scan your library free',
    body: 'Find duplicates, similar shots, blurry photos, screenshots, large videos, and more. Reviewing never costs anything.',
  },
  {
    mood: 'calm',
    title: 'You tap, you confirm',
    body: 'Nothing is deleted automatically. You choose every item, and your phone asks you to confirm before anything is removed.',
  },
  {
    mood: 'light',
    title: 'See real space numbers',
    body: 'Your home screen shows how much storage is in use, and how much you could free after you review clutter.',
  },
  {
    mood: 'calm',
    title: 'Swipe month by month',
    body: 'Go through your gallery by month. Swipe to mark photos to delete or keep, then confirm once when you are ready.',
  },
  {
    mood: 'heavy',
    title: 'Videos and Live Photos',
    body: 'Large videos and duplicate clips stand out so you can reclaim space fast. Pro can also convert a Live Photo to a still.',
  },
  {
    mood: 'calm',
    title: 'Ten free cleanups a day',
    body: 'Deleting, merging contacts, and Secret Album each use your daily free items. Pro removes that limit when you need more.',
  },
  {
    mood: 'heavy',
    title: 'Private on this device',
    body: 'Photos and contacts stay on your phone. No account and no uploads. Anonymous usage and crash reports help us improve Klenzer.',
  },
  {
    mood: 'light',
    title: 'Ready to tidy together',
    body: 'Your buddy is set up. Unlock Pro any time for unlimited cleanups, or start with the free daily limit.',
  },
];