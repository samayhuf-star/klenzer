/**
 * Copy for the first-run Home tour, the Help & FAQ screen and the Share app message.
 * Pure (no React Native imports) so tests can check it in Node. Every answer describes
 * what the app does today; keep it in step with src/lib/privacy.ts and src/lib/gating.ts.
 */

export type HelpPlatform = 'ios' | 'android';

export const TOUR_SEEN_KEY = 'klenzer.tour.seen.v1';

export type TourStep = { icon: string; title: string; body: string };

export function tourSteps(platform: HelpPlatform): TourStep[] {
  const phone = platform === 'ios' ? 'iPhone' : 'phone';
  return [
    {
      icon: 'pie-chart-outline',
      title: 'Your storage at a glance',
      body: `The top card shows how full your ${phone} is and how much Ai Klenzer has found for you to review.`,
    },
    {
      icon: 'grid-outline',
      title: 'Tap a card to review',
      body: 'Similar photos, screenshots, large videos and more each have a card. Open one, check the picks and clear only what you choose.',
    },
    {
      icon: 'swap-horizontal-outline',
      title: 'Swipe to organize',
      body: 'Go through your gallery month by month. Swipe left to clear a photo, right to keep it, then confirm once.',
    },
    {
      icon: 'shield-checkmark-outline',
      title: 'Nothing goes without you',
      body:
        platform === 'ios'
          ? 'You confirm every delete. Deleted photos wait in Recently Deleted for 30 days, so empty it in Photos to get the space back.'
          : 'You confirm every delete, and your phone asks once more before anything is removed. Your photos never leave this phone.',
    },
  ];
}

export type Faq = { q: string; a: string };

export function faqs(platform: HelpPlatform): Faq[] {
  const store = platform === 'ios' ? 'App Store' : 'Google Play';
  const list: Faq[] = [
    {
      q: 'How do I start cleaning?',
      a: 'Tap Scan library on the home screen, or let the scan that started during setup finish. Then open any card, check what is selected and tap Delete. Smart Clean gathers the extra copies of similar photos in one place.',
    },
    {
      q: 'Are my photos uploaded anywhere?',
      a: 'No. Ai Klenzer reads your library on this phone only. There is no account, no tracking and no ads, and nothing is sent to us.',
    },
    {
      q: 'Which photo does Ai Klenzer keep in a group of similar photos?',
      a: 'It keeps the largest file by default and selects the others. Tap any photo to change the pick before you delete.',
    },
    platform === 'ios'
      ? {
          q: 'I deleted photos but my free space did not go up. Why?',
          a: 'iPhone moves deleted photos to Recently Deleted for 30 days. Open Photos, go to Albums, then Recently Deleted, tap Select and Delete All to get the space back now.',
        }
      : {
          q: 'Can I undo a delete?',
          a: 'On Android the system removes the items you confirm, and Ai Klenzer cannot bring them back. Check each selection before you tap Delete.',
        },
    {
      q: 'What is free and what needs Pro?',
      a: 'Scanning and reviewing are free. Deleting, merging contacts, adding to Secret Album and the other cleaning tools need Pro. Weekly, monthly and annual plans start with a 7-day free trial.',
    },
    {
      q: 'How do I cancel my free trial or subscription?',
      a: `Cancel any time in your ${store} subscriptions, at least 24 hours before the trial or period ends, and you will not be charged again. Settings in this app has a shortcut.`,
    },
    {
      q: 'I paid before. How do I get Pro back?',
      a: `Open Settings and tap Restore purchases while signed in to the same ${store} account you paid with.`,
    },
    {
      q: 'What are Chat images and AI Images?',
      a: 'Chat images gathers pictures saved from chat apps, such as WhatsApp forwards, memes and greetings, with repeats first. AI Images lists pictures whose file says it was made by an AI tool.',
    },
    {
      q: 'How does Merge contacts work?',
      a: 'Ai Klenzer finds contacts with the same name, phone number or email. You preview the result first. Missing numbers and emails are copied onto the contact that stays, then the duplicates are removed.',
    },
    {
      q: 'What is Secret Album?',
      a: `An encrypted album that lives only on this phone, unlocked with ${platform === 'ios' ? 'Face ID' : 'your fingerprint or face'} or a PIN. If you delete the app, the album is deleted with it, so use Save to Photos on anything you want to keep first.`,
    },
    {
      q: 'How do I switch to dark mode?',
      a: 'Open Settings and pick Light, Dark or System under Appearance. System follows your phone.',
    },
  ];
  return list;
}

/** Store page for this app, used in the Share app message. */
export function storeUrl(platform: HelpPlatform): string {
  return platform === 'ios' ? 'https://apps.apple.com/app/id6820685404' : 'https://play.google.com/store/apps/details?id=com.krosz.klenzer';
}

export function shareMessage(platform: HelpPlatform): string {
  return `I free up space on my phone with Ai Klenzer. It finds duplicate photos, screenshots and big videos, and my photos never leave the phone. Try it: ${storeUrl(platform)}`;
}
