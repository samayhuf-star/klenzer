import { buildShareAppPayload } from './shareApp';
import * as ios from './storeText';
import * as android from './storeText.android';

describe('Share AI Klenzer helper', () => {
  it('shares the link of the store this build came from', () => {
    expect(buildShareAppPayload().url).toBe('https://apps.apple.com/app/id6820685404');
    expect(buildShareAppPayload().message).toContain(ios.SHARE_URL);
    expect(buildShareAppPayload(android.SHARE_URL).url).toBe('https://play.google.com/store/apps/details?id=com.krosz.klenzer');
  });
  it('keeps both platform files in step, and the iPhone one free of any other store', () => {
    expect(Object.keys(android).sort()).toEqual(Object.keys(ios).sort());
    expect(Object.values(ios).join(' ')).not.toMatch(/android|google|play/i);
  });
});
