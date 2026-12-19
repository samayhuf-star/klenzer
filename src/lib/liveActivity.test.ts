import {
  __resetLiveActivityForTests,
  endScanActivity,
  iosVersion,
  overallProgress,
  startScanActivity,
  syncWidgetSnapshot,
  updateScanActivity,
} from './liveActivity';

const mockNative = {
  isSupported: jest.fn(() => true),
  start: jest.fn(async () => true),
  update: jest.fn(async () => {}),
  end: jest.fn(async () => {}),
  syncWidget: jest.fn(),
};
let mockModule: unknown = null;
let mockOS = 'ios';
let mockVersion: string | number = '17.0';

jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockOS;
    },
    get Version() {
      return mockVersion;
    },
  },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => mockModule }));


beforeEach(() => {
  jest.clearAllMocks();
  __resetLiveActivityForTests();
  mockModule = null;
  mockOS = 'ios';
  mockVersion = '17.0';
});

describe('liveActivity guards (zero crashes)', () => {
  it('is a safe no-op without the native module (Expo Go / Jest)', async () => {
    await expect(startScanActivity()).resolves.toBeUndefined();
    expect(() => updateScanActivity('reading', 1, 2, 1)).not.toThrow();
    await expect(endScanActivity(1)).resolves.toBeUndefined();
    expect(() => syncWidgetSnapshot(50, 100, 10)).not.toThrow();
  });
  it('never touches native on Android or iOS < 16.1', async () => {
    mockModule = mockNative;
    mockOS = 'android';
    await startScanActivity();
    expect(mockNative.start).not.toHaveBeenCalled();
    __resetLiveActivityForTests();
    mockOS = 'ios';
    mockVersion = '15.8';
    await startScanActivity();
    syncWidgetSnapshot(1, 2, 1);
    expect(mockNative.start).not.toHaveBeenCalled();
    expect(mockNative.syncWidget).not.toHaveBeenCalled();
  });
  it('swallows native failures', async () => {
    mockModule = { ...mockNative, start: jest.fn(async () => { throw new Error('boom'); }), syncWidget: jest.fn(() => { throw new Error('boom'); }) };
    await expect(startScanActivity()).resolves.toBeUndefined();
    expect(() => syncWidgetSnapshot(1, 2, 1)).not.toThrow();
  });
  it('does not start when Live Activities are disabled', async () => {
    mockModule = { ...mockNative, isSupported: jest.fn(() => false) };
    await startScanActivity();
    expect(mockNative.start).not.toHaveBeenCalled();
  });
  it('drives start -> update -> end and syncs the widget on iOS 16.1+', async () => {
    mockModule = mockNative;
    await startScanActivity();
    expect(mockNative.start).toHaveBeenCalledWith(0, 0, 'reading');
    updateScanActivity('measuring', 5, 10, 1.5); // throttled right after start
    expect(mockNative.update).not.toHaveBeenCalled();
    await endScanActivity(2);
    expect(mockNative.end).toHaveBeenCalledWith(2);
    syncWidgetSnapshot(64e9, 128e9, 6.4e9);
    expect(mockNative.syncWidget).toHaveBeenCalledWith(50, 6.4, 128);
  });
});

describe('helpers', () => {
  it('parses iOS versions', () => {
    expect(iosVersion('16.1')).toBe(16.1);
    expect(iosVersion('15.8.2')).toBe(15.8);
    expect(iosVersion(17)).toBe(17);
  });
  it('maps phases onto one monotonic 0..1 progress', () => {
    expect(overallProgress('reading', 0, 10)).toBe(0);
    expect(overallProgress('measuring', 0, 10)).toBeCloseTo(0.3);
    expect(overallProgress('comparing', 10, 10)).toBeCloseTo(1);
    expect(overallProgress('measuring', 5, 0)).toBeCloseTo(0.3);
  });
});
