// Frames raw phone viewport PNGs into App Store marketing sizes.
// usage: node frame-ios-store.mjs <raw-dir> <6.7-out> <6.5-out>
import sharp from 'sharp';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [rawDir, out67, out65] = process.argv.slice(2);
if (!rawDir || !out67 || !out65) {
  console.error('usage: node frame-ios-store.mjs <raw-dir> <6.7-out> <6.5-out>');
  process.exit(1);
}

const CAPTIONS = {
  '01-onboarding-welcome.png': { head: 'Meet your storage buddy', sub: 'A friendly phone cleaner for your camera roll' },
  '02-onboarding-duplicates.png': { head: 'Find duplicate photos', sub: 'Keep the best copy — you clear the rest' },
  '03-onboarding-storage.png': { head: 'When storage feels full', sub: 'See what’s safe to review on your iPhone' },
  '04-onboarding-photos.png': { head: 'Private on your device', sub: 'No uploads. You confirm every delete.' },
  '05-paywall.png': { head: 'Go unlimited with Pro', sub: 'Annual plan includes a 7-day free trial' },
  '06-home.png': { head: 'Scan in one tap', sub: 'Real storage numbers, scanned locally' },
  '07-settings.png': { head: 'Restore & manage', sub: 'StoreKit plans · clear privacy controls' },
  '08-privacy.png': { head: 'Built for privacy', sub: 'On-device cleaning — no cloud uploads' },
};

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

async function frame(src, shot, W, H, outPath) {
  const headSize = Math.round(W * 0.058);
  const subSize = Math.round(W * 0.029);
  const top = Math.round(H * 0.042);
  const textBlock = Math.round(headSize * 1.2 + subSize * 1.9);
  const phoneTop = top + textBlock + Math.round(H * 0.028);
  const phoneH = H - phoneTop - Math.round(H * 0.028);
  const meta = await sharp(src).metadata();
  const phoneW = Math.round((phoneH * meta.width) / meta.height);
  const radius = Math.round(phoneW * 0.11);
  const px = Math.round((W - phoneW) / 2);

  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C5CBF"/><stop offset="0.5" stop-color="#5DDCB8"/><stop offset="1" stop-color="#2F8CF0"/></linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
    <text x="${W / 2}" y="${top + headSize}" text-anchor="middle" font-family="Helvetica Neue, Arial" font-weight="800" font-size="${headSize}" letter-spacing="-0.5" fill="#fff">${esc(shot.head)}</text>
    <text x="${W / 2}" y="${top + headSize + Math.round(subSize * 1.65)}" text-anchor="middle" font-family="Helvetica Neue, Arial" font-weight="500" font-size="${subSize}" fill="#F7F2FF" fill-opacity="0.95">${esc(shot.sub)}</text>
  </svg>`);

  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${phoneW}" height="${phoneH}"><rect width="${phoneW}" height="${phoneH}" rx="${radius}" fill="#fff"/></svg>`);
  const phone = await sharp(src).resize(phoneW, phoneH, { fit: 'cover' }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const bezel = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${phoneW + 20}" height="${phoneH + 20}"><rect x="2" y="2" width="${phoneW + 16}" height="${phoneH + 16}" rx="${radius + 8}" fill="#1A1430" stroke="#9A91B2" stroke-width="2"/></svg>`);

  await sharp(bg)
    .composite([
      { input: bezel, left: px - 10, top: phoneTop - 10 },
      { input: phone, left: px, top: phoneTop },
    ])
    .png()
    .toFile(outPath);
}

mkdirSync(out67, { recursive: true });
mkdirSync(out65, { recursive: true });

const files = readdirSync(rawDir).filter((f) => f.endsWith('.png')).sort();
let n = 0;
for (const file of files) {
  const cap = CAPTIONS[file] ?? { head: 'Clean your iPhone', sub: 'Duplicates, screenshots & large videos' };
  const src = join(rawDir, file);
  if (!existsSync(src)) continue;
  n++;
  const stem = file.replace(/\.png$/, '');
  await frame(src, cap, 1290, 2796, join(out67, `${String(n).padStart(2, '0')}-${stem}.png`));
  await frame(src, cap, 1284, 2778, join(out65, `${String(n).padStart(2, '0')}-${stem}.png`));
  console.log('framed', file);
}
console.log(`done: ${n} frames -> ${out67} , ${out65}`);