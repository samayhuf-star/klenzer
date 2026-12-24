import { SHARE_URL } from './storeText';

export function buildShareAppPayload(url: string = SHARE_URL): { title: string; message: string; url: string } {
  return {
    title: 'AI Klenzer',
    message: `Clean up duplicate photos, large videos & clutter fast with AI Klenzer: ${url}`,
    url,
  };
}
