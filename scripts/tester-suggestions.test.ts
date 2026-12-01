import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { faqs, shareMessage, storeUrl, tourSteps } from '../src/lib/help';
import { parseThemePref, resolveScheme } from '../src/lib/theme-logic';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('appearance', () => {
  it('System follows the phone, Light and Dark override it', () => {
    assert.equal(resolveScheme('system', 'dark'), 'dark');
    assert.equal(resolveScheme('system', 'light'), 'light');
    assert.equal(resolveScheme('system', null), 'light');
    assert.equal(resolveScheme('light', 'dark'), 'light');
    assert.equal(resolveScheme('dark', 'light'), 'dark');
  });
  it('an unknown or missing saved value means System', () => {
    assert.equal(parseThemePref(null), 'system');
    assert.equal(parseThemePref('blue'), 'system');
    assert.equal(parseThemePref('dark'), 'dark');
  });
  it('the dark palette defines every light token', () => {
    const src = readFileSync(join(root, 'src/theme.ts'), 'utf8');
    const block = (name: string) => src.slice(src.indexOf(name), src.indexOf('};', src.indexOf(name)));
    const keys = (b: string) => [...b.matchAll(/^\s+(\w+):/gm)].map((m) => m[1]).sort();
    assert.deepEqual(keys(block('export const darkColors')), keys(block('export const lightColors')));
  });
  it('the app lets the phone report dark mode', () => {
    const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
    assert.equal(app.expo.userInterfaceStyle, 'automatic');
  });
});

describe('tour and help', () => {
  it('has four tour cards on each platform', () => {
    assert.equal(tourSteps('ios').length, 4);
    assert.equal(tourSteps('android').length, 4);
  });
  it('Android copy never mentions iPhone-only things', () => {
    const text = JSON.stringify([tourSteps('android'), faqs('android')]);
    for (const word of ['Recently Deleted', 'iPhone', 'App Store', 'Face ID']) assert.ok(!text.includes(word), word);
  });
  it('iPhone copy never mentions Android-only things', () => {
    const text = JSON.stringify([tourSteps('ios'), faqs('ios')]);
    for (const word of ['Google Play', 'Android']) assert.ok(!text.includes(word), word);
  });
  it('FAQ states the current pricing model', () => {
    const pro = faqs('ios').find((f) => f.q.startsWith('What is free'));
    assert.ok(pro?.a.includes('7-day free trial'));
    assert.ok(!/free items|a day/.test(pro!.a));
  });
});

describe('share app', () => {
  it('links to the right store', () => {
    assert.ok(shareMessage('ios').includes(storeUrl('ios')));
    assert.ok(shareMessage('android').endsWith('id=com.krosz.klenzer'));
    assert.ok(storeUrl('ios').startsWith('https://apps.apple.com/'));
  });
});
