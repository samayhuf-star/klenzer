/** Where Recently Deleted sits in Apple Photos. It moved in iOS 18 and again in iOS 26. Pure, so it is unit-tested. */
export type PhotosGuide = {
  layout: 'collections' | 'scroll' | 'albums';
  steps: string[];
  hint: { title: string; body: string };
};

export function recentlyDeletedGuide(version: string | number): PhotosGuide {
  const major = parseInt(String(version), 10) || 26;
  const layout = major >= 26 ? 'collections' : major >= 18 ? 'scroll' : 'albums';
  const find = {
    collections: ['Tap Collections at the bottom', 'Scroll to the very end, to Utilities'],
    scroll: ['Swipe up to the very end, to Utilities'],
    albums: ['Tap Albums at the bottom', 'Scroll to the very end, to Utilities'],
  }[layout];
  const path = { collections: 'Collections → scroll to the end', scroll: 'Swipe up to the end', albums: 'Albums → scroll to the end' }[layout];
  return {
    layout,
    steps: [...find, 'Tap Recently Deleted and unlock with Face ID', 'Tap Select, then Delete All'],
    hint: { title: 'Find the trash can: Recently Deleted', body: `${path} → Recently Deleted → Select → Delete All` },
  };
}
