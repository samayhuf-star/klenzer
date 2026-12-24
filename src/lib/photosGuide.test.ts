import { recentlyDeletedGuide } from './photosGuide';

describe('Recently Deleted guide', () => {
  it('matches the Photos layout of each iOS version', () => {
    expect(recentlyDeletedGuide('27.1').layout).toBe('collections');
    expect(recentlyDeletedGuide('26.0').steps[0]).toContain('Collections');
    expect(recentlyDeletedGuide('18.5').layout).toBe('scroll');
    expect(recentlyDeletedGuide('16.4').steps[0]).toContain('Albums');
  });
  it('always ends with the tap that frees the space', () => {
    for (const v of ['16.4', '18.0', '26.2']) {
      expect(recentlyDeletedGuide(v).steps.at(-1)).toContain('Delete All');
      expect(recentlyDeletedGuide(v).hint.body).toContain('Recently Deleted');
    }
  });
});
