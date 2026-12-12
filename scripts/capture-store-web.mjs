#!/usr/bin/env node
/**
 * Captures REAL Expo web UI at a phone viewport, then frames for App Store sizes.
 * usage: node capture-store-web.mjs [baseUrl]
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dir, '..');
const rawDir = join(repoRoot, 'store', 'screenshots', 'ios', '_raw');
const out67 = join(repoRoot, 'store', 'screenshots', 'ios', '6.7-inch');
const out65 = join(repoRoot, 'store', 'screenshots', 'ios', '6.5-inch');

mkdirSync(rawDir, { recursive: true });

const VIEWPORT = { width: 393, height: 852 };

function makeShots(base) {
  const home = `${base}/`;
  return [
    {
      name: '01-onboarding-welcome.png',
      setup: async (page) => {
        await page.goto(home, { waitUntil: 'networkidle' });
        await page.getByTestId('onboarding-start').waitFor({ timeout: 60000 });
        await page.waitForTimeout(800);
      },
    },
    {
      name: '02-onboarding-duplicates.png',
      setup: async (page) => {
        await page.getByTestId('onboarding-continue').click({ timeout: 15000 });
        await page.waitForTimeout(700);
      },
    },
    {
      name: '03-onboarding-storage.png',
      setup: async (page) => {
        for (let n = 0; n < 3; n++) {
          const btn = page.getByTestId('onboarding-continue');
          if (await btn.isVisible().catch(() => false)) await btn.click();
          await page.waitForTimeout(450);
        }
      },
    },
    {
      name: '04-onboarding-photos.png',
      setup: async (page) => {
        for (let n = 0; n < 4; n++) {
          const btn = page.getByTestId('onboarding-continue');
          if (await btn.isVisible().catch(() => false)) await btn.click();
          await page.waitForTimeout(400);
        }
      },
    },
    {
      name: '05-paywall.png',
      setup: async (page) => {
        await page.goto(home, { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => {
          localStorage.setItem('klenzer.onboarded.v1', '1');
          localStorage.setItem('klenzer.paywall.pending.v1', '1');
        });
        await page.goto(`${base}/paywall?placement=onboarding`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(2500);
      },
    },
    {
      name: '06-home.png',
      setup: async (page) => {
        await page.goto(home, { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => {
          localStorage.setItem('klenzer.onboarded.v1', '1');
          localStorage.removeItem('klenzer.paywall.pending.v1');
        });
        await page.goto(home, { waitUntil: 'networkidle' });
        await page.waitForTimeout(1800);
      },
    },
    {
      name: '07-settings.png',
      setup: async (page) => {
        await page.goto(home, { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => localStorage.setItem('klenzer.onboarded.v1', '1'));
        await page.goto(`${base}/settings`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(1400);
      },
    },
    {
      name: '08-privacy.png',
      setup: async (page) => {
        await page.goto(home, { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => localStorage.setItem('klenzer.onboarded.v1', '1'));
        await page.goto(`${base}/privacy`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(1400);
      },
    },
  ];
}

async function waitForUrl(baseUrl, ms = 180000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const r = await fetch(baseUrl);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`Server not ready at ${baseUrl}`);
}

async function main() {
  let baseUrl = process.argv[2];
  let child;
  if (!baseUrl) {
    baseUrl = 'http://127.0.0.1:8081';
    child = spawn('npx', ['expo', 'start', '--web', '--port', '8081', '--non-interactive'], {
      cwd: repoRoot,
      env: { ...process.env, CI: '1', EXPO_PUBLIC_DEMO: '1', BROWSER: 'none' },
      stdio: 'ignore',
    });
    await waitForUrl(baseUrl);
    await new Promise((r) => setTimeout(r, 8000));
  }
  const base = baseUrl.replace(/\/$/, '');
  const shots = makeShots(base);

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 2 });
  for (const shot of shots) {
    try {
      await shot.setup(page);
      await page.screenshot({ path: join(rawDir, shot.name), fullPage: false });
      console.log('captured', shot.name);
    } catch (e) {
      console.warn('skip', shot.name, e.message);
    }
  }
  await browser.close();
  if (child) child.kill('SIGTERM');

  const frameScript = join(__dir, 'frame-ios-store.mjs');
  execSync(`node "${frameScript}" "${rawDir}" "${out67}" "${out65}"`, { stdio: 'inherit', cwd: repoRoot });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});