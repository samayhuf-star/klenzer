import { sizeLabel } from './home-dashboard';
import { fullBytes, sumFull, uniqueById } from './itemBytes';
import { clutterBreakdown, clutterKind } from './streak';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

describe('category sizes', () => {
  const local = { id: 'a', size: 3_000_000 };
  const cloud = { id: 'b', size: 0, cloudBytes: 1_200_000_000 };

  it('counts originals that are only in iCloud', () => {
    expect(fullBytes(cloud)).toBe(1_200_000_000);
    expect(sumFull([local, cloud])).toBe(1_203_000_000);
  });
  it('never counts one photo twice', () => {
    expect(uniqueById([local, cloud, { ...local }])).toHaveLength(2);
  });
  it('hides the size while scanning or when nothing was measured', () => {
    expect(sizeLabel(1_200_000_000, false)).toBe('1.2 GB');
    expect(sizeLabel(1_200_000_000, true)).toBeUndefined();
    expect(sizeLabel(0, false)).toBeUndefined();
  });
  it("lists only today's kinds that have something new", () => {
    const c = { screenshots: 23, duplicates: 0, videos: 0, total: 23, bytes: 1 };
    expect(clutterBreakdown(c)).toBe('23 screenshots');
    expect(clutterBreakdown({ ...c, videos: 1 })).toBe('23 screenshots · 1 video');
    expect(clutterKind({ ...c, screenshots: 0, videos: 2 })).toBe('videos');
  });
});
