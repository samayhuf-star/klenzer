/* eslint-disable @typescript-eslint/no-require-imports -- each test needs a fresh copy of the module */
const mockCalls: string[] = [];
const mockStore = new Map<string, string>();
let mockOS = 'android';

jest.mock('react-native', () => ({ Platform: { get OS() { return mockOS; } } }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { oneSignalAppId: 'app-id' } } } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => { mockStore.set(k, v); },
  },
}));
jest.mock('react-native-onesignal', () => ({
  OneSignal: {
    setConsentRequired: (v: boolean) => mockCalls.push(`required:${v}`),
    initialize: () => mockCalls.push('init'),
    setConsentGiven: (v: boolean) => mockCalls.push(`consent:${v}`),
    Notifications: {
      addEventListener: () => mockCalls.push('listen'),
      removeEventListener: () => mockCalls.push('unlisten'),
    },
    User: {
      addTags: (t: Record<string, string>) => mockCalls.push(`tags:${Object.keys(t).join(',')}`),
      pushSubscription: { optIn: () => mockCalls.push('optIn'), optOut: () => mockCalls.push('optOut') },
    },
  },
}));

const CAPS = 'tags:klenzer_remote_daily_cap,klenzer_remote_daily_min';

function load(os: string): typeof import('./push') {
  mockOS = os;
  jest.resetModules();
  return require('./push');
}

beforeEach(() => {
  mockCalls.length = 0;
  mockStore.clear();
});

describe('OneSignal on Android', () => {
  it('is not started at launch while notifications are off', async () => {
    const push = load('android');
    push.initOneSignal();
    push.listenForPushOpens(() => {});
    await push.syncPush(false);
    await push.syncPush(true); // allowed by the phone, but never turned on in Klenzer
    await push.setRetentionTags({ streak: '1' });
    await push.disablePush();
    expect(mockCalls).toEqual([]);
  });

  it('is not started when turned on in Klenzer but blocked by the phone', async () => {
    mockStore.set('klenzer.push.v1', 'on');
    const push = load('android');
    push.initOneSignal();
    await push.setRetentionTags({ streak: '1' });
    await push.syncPush(false);
    expect(mockCalls).toEqual([]);
  });

  it('starts when notifications are turned on, then unsubscribes when turned off', async () => {
    const push = load('android');
    push.initOneSignal();
    push.listenForPushOpens(() => {});
    await push.enablePush();
    expect(mockCalls).toEqual(['required:true', 'init', 'listen', 'consent:true', 'optIn', CAPS]);
    mockCalls.length = 0;
    await push.disablePush();
    expect(mockCalls).toEqual(['optOut', 'consent:false']);
  });

  it('keeps labels and tap tracking on a normal launch with notifications on', async () => {
    mockStore.set('klenzer.push.v1', 'on');
    const push = load('android');
    push.initOneSignal();
    const stop = push.listenForPushOpens(() => {});
    await push.setRetentionTags({ streak: '1' }); // before syncPush
    await push.syncPush(true);
    await push.setRetentionTags({ streak: '2' }); // after syncPush
    expect(mockCalls).toEqual(['required:true', 'init', 'listen', 'consent:true', 'optIn', CAPS, 'tags:streak', 'tags:streak']);
    stop();
    expect(mockCalls.at(-1)).toBe('unlisten');
  });
});

describe('OneSignal on iPhone', () => {
  it('still starts at launch with consent required', async () => {
    const push = load('ios');
    push.initOneSignal();
    push.listenForPushOpens(() => {});
    await push.syncPush(false);
    expect(mockCalls).toEqual(['required:true', 'init', 'listen', 'optOut', 'consent:false']);
  });
});
