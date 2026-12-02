/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ONESIGNAL_APP_ID } from './config';
import { resolveOneSignalAppId, startOneSignalSdk } from './oneSignalAppId';

const APP_ID = '6849a926-8ea6-4413-8531-b6fab30ce812';

test('config fallback is the public OneSignal App ID', () => {
  assert.equal(ONESIGNAL_APP_ID, APP_ID);
});

test('App ID resolution prefers env, then app.json extra, then config', () => {
  assert.equal(resolveOneSignalAppId({ env: 'env-id', extra: 'extra-id', fallback: 'fallback-id' }), 'env-id');
  assert.equal(resolveOneSignalAppId({ env: '  ', extra: ' extra-id ', fallback: APP_ID }), 'extra-id');
  assert.equal(resolveOneSignalAppId({ env: '', extra: undefined, fallback: ` ${APP_ID} ` }), APP_ID);
  assert.equal(resolveOneSignalAppId({}), '');
});

test('startup requires consent before initialize', () => {
  const calls: string[] = [];
  const ok = startOneSignalSdk(
    {
      setConsentRequired: (required) => calls.push(`consent:${required}`),
      initialize: (id) => calls.push(`init:${id}`),
    },
    `  ${APP_ID}  `,
  );
  assert.equal(ok, true);
  assert.deepEqual(calls, [`consent:true`, `init:${APP_ID}`]);
});

test('startup skips initialize when the App ID is blank', () => {
  let called = false;
  const ok = startOneSignalSdk(
    {
      setConsentRequired: () => {
        called = true;
      },
      initialize: () => {
        called = true;
      },
    },
    '   ',
  );
  assert.equal(ok, false);
  assert.equal(called, false);
});

test('eas.json, app.json, and startup initialization are wired', () => {
  const eas = JSON.parse(readFileSync('eas.json', 'utf8')) as {
    build: Record<string, { env?: Record<string, string> }>;
  };
  for (const profile of ['development', 'preview', 'production', 'simulator'] as const) {
    assert.equal(eas.build[profile].env?.EXPO_PUBLIC_ONESIGNAL_APP_ID, APP_ID, profile);
  }

  const app = JSON.parse(readFileSync('app.json', 'utf8')) as {
    expo: { extra: { oneSignalAppId?: string }; plugins: unknown[] };
  };
  assert.equal(app.expo.extra.oneSignalAppId, APP_ID);
  const plugin = app.expo.plugins.find(
    (entry): entry is [string, { mode?: string; disableLocation?: boolean }] =>
      Array.isArray(entry) && entry[0] === 'onesignal-expo-plugin',
  );
  if (!plugin) throw new Error('onesignal-expo-plugin missing from app.json');
  assert.equal(plugin[1].mode, 'production');
  assert.equal(plugin[1].disableLocation, true);
  assert.equal(
    app.expo.plugins.some((entry) => entry === './plugins/withoutPushEntitlement'),
    false,
  );

  const layout = readFileSync('src/app/_layout.tsx', 'utf8');
  assert.match(layout, /initOneSignal\(\)/);
  const push = readFileSync('src/lib/push.ts', 'utf8');
  assert.match(push, /startOneSignalSdk\(/);
  assert.match(push, /setConsentGiven\(true\)/);
  assert.match(push, /react-native-onesignal/);
});
