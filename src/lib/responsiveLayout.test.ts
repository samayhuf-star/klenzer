import { computeLayout } from './responsiveLayout';

describe('computeLayout', () => {
  it('leaves phones untouched', () => {
    const l = computeLayout(390, 844);
    expect(l.isWide).toBe(false);
    expect(l.columns).toBe(1);
    expect(l.contentMaxWidth).toBe(390);
    expect(l.splitView).toBe(false);
  });
  it('centers a comfortable column on iPad portrait', () => {
    const l = computeLayout(834, 1194);
    expect(l.isWide).toBe(true);
    expect(l.contentMaxWidth).toBe(760);
    expect(l.columns).toBe(2);
    expect(l.splitView).toBe(false);
  });
  it('uses split view and 3 columns on iPad 13" landscape / Mac windows', () => {
    const l = computeLayout(1376, 1032);
    expect(l.isExtraWide).toBe(true);
    expect(l.columns).toBe(3);
    expect(l.splitView).toBe(true);
    expect(l.contentMaxWidth).toBe(1080);
  });
});
