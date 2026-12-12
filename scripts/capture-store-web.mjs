#!/usr/bin/env node
/**
 * Captures REAL Expo web UI (screenshot demo: ?demo=1) at phone viewport, frames for App Store.
 * usage: node capture-store-web.mjs [baseUrl]
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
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
const DEMO = 'demo=1';

async function latchDemo(context) {
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem('klenzer.screenshotDemo.v1', '1');
    } catch {}
  });
}

function makeShots(base) {
  const q = (path) => `${base}${path}${path.includes('?') ? '&' : '?'}${DEMO}`;
  const seedOnboarded = async (page) => {
    await page.goto(q('/'), { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      localStorage.setItem('klenzer.onboarded.v1', '1');
      localStorage.removeItem('klenzer.paywall.pending.v1');
    });
  };

  return [
    {
      name: '01-home-scan-results.png',
      setup: async (page) => {
        await seedOnboarded(page);
        await page.goto(q('/'), { waitUntil: 'networkidle' });
        await page.getByTestId('scan-results').waitFor({ timeout: 60000 });
        await page.waitForTimeout(1000);
      },
    },
    {
      name: '02-home-storage.png',
      setup: async (page) => {
        await seedOnboarded(page);
        await page.goto(q('/'), { waitUntil: 'networkidle' });
        await page.getByTestId('home-storage').waitFor({ timeout: 60000 });
        await page.waitForTimeout(800);
      },
    },
    {
      name: '03-review-duplicates.png',
      setup: async (page) => {
        await seedOnboarded(page);
        await page.goto(q('/review/duplicates'), { waitUntil: 'networkidle' });
        await page.getByText('Duplicates and near-identical').waitFor({ timeout: 60000 });
        await page.getByText('Best').first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(900);
      },
    },
    {
      name: '04-review-screenshots.png',
      setup: async (page) => {
        await seedOnboarded(page);
        await page.goto(q('/review/screenshots'), { waitUntil: 'networkidle' });
        await page.getByText('Screenshots').first().waitFor({ timeout: 60000 });
        await page.waitForTimeout(900);
      },
    },
    {
      name: '05-review-videos.png',
      setup: async (page) => {
        await seedOnboarded(page);
        await page.goto(q('/review/videos'), { waitUntil: 'networkidle' });
        await page.getByText('Large videos').waitFor({ timeout: 60000 });
        await page.waitForTimeout(900);
      },
    },
    {
      name: '06-paywall.png',
      setup: async (page) => {
        await page.goto(q('/'), { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => {
          localStorage.setItem('klenzer.onboarded.v1', '1');
          localStorage.setItem('klenzer.paywall.pending.v1', '1');
        });
        await page.goto(q('/paywall?placement=onboarding'), { waitUntil: 'networkidle' });
        await page.getByTestId('paywall-cta').waitFor({ timeout: 60000 });
        await page.waitForTimeout(1200);
      },
    },
    {
      name: '07-post-scan-offer.png',
      setup: async (page) => {
        await seedOnboarded(page);
        await page.goto(q('/'), { waitUntil: 'networkidle' });
        await page.getByTestId('post-scan').waitFor({ timeout: 60000 });
        await page.waitForTimeout(800);
      },
    },
    {
      name: '08-onboarding-value.png',
      setup: async (page) => {
        await page.goto(q('/'), { waitUntil: 'networkidle' });
        await page.evaluate(() => localStorage.removeItem('klenzer.onboarded.v1'));
        await page.reload({ waitUntil: 'networkidle' });
        await page.getByTestId('onboarding-start').waitFor({ timeout: 60000 });
        await page.waitForTimeout(800);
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
      env: { ...process.env, CI: '1', EXPO_PUBLIC_SCREENSHOT_DEMO: '1', BROWSER: 'none' },
      stdio: 'ignore',
    });
    await waitForUrl(baseUrl);
    await new Promise((r) => setTimeout(r, 10000));
  }
  const base = baseUrl.replace(/\/$/, '');
  const shots = makeShots(base);

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
  await latchDemo(context);
  const page = await context.newPage();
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