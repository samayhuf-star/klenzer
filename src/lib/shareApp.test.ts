import { APP_STORE_URL, buildShareAppPayload, getShareAppUrl, PLAY_STORE_URL } from './shareApp';

describe('Share AI Klenzer helper', () => {
  it('returns the iOS App Store URL on iOS and Play Store URL on Android', () => {
    expect(getShareAppUrl('ios')).toBe(APP_STORE_URL);
    expect(getShareAppUrl('ios')).toBe('https://apps.apple.com/app/id6820685404');
    expect(getShareAppUrl('android')).toBe(PLAY_STORE_URL);
    expect(getShareAppUrl('android')).toBe('https://play.google.com/store/apps/details?id=com.krosz.klenzer');
  });

  it('builds a clean share payload with the platform URL', () => {
    const ios = buildShareAppPayload('ios');
    expect(ios.title).toBe('AI Klenzer');
    expect(ios.message).toContain(APP_STORE_URL);
    expect(ios.url).toBe(APP_STORE_URL);

    const android = buildShareAppPayload('android');
    expect(android.message).toContain(PLAY_STORE_URL);
    expect(android.url).toBe(PLAY_STORE_URL);
  });
});
