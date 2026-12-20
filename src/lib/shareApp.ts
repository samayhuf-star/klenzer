export const APP_STORE_URL = 'https://apps.apple.com/app/id6820685404';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.krosz.klenzer';

export function getShareAppUrl(platform: string): string {
  return platform === 'android' ? PLAY_STORE_URL : APP_STORE_URL;
}

export function buildShareAppPayload(platform: string): { title: string; message: string; url: string } {
  const url = getShareAppUrl(platform);
  return {
    title: 'AI Klenzer',
    message: `Clean up duplicate photos, large videos & clutter fast with AI Klenzer: ${url}`,
    url,
  };
}
