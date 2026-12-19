import fs from 'fs';
import path from 'path';

const DIR = path.join(__dirname, '..', '..', 'assets', 'sfx');
const NAMES = ['scan_start', 'discovery_ping', 'swipe', 'delete', 'cleanup_complete', 'theme_switch'];

describe('bundled sound effects', () => {
  it.each(NAMES)('%s.wav is a valid, small, 16-bit mono PCM WAV', (name) => {
    const b = fs.readFileSync(path.join(DIR, `${name}.wav`));
    expect(b.toString('ascii', 0, 4)).toBe('RIFF');
    expect(b.toString('ascii', 8, 12)).toBe('WAVE');
    expect(b.readUInt16LE(20)).toBe(1); // PCM
    expect(b.readUInt16LE(22)).toBe(1); // mono
    expect(b.readUInt16LE(34)).toBe(16);
    expect(b.readUInt32LE(40)).toBe(b.length - 44);
    expect(b.length).toBeLessThan(60_000);
    // Not silent.
    let peak = 0;
    for (let i = 44; i < b.length; i += 2) peak = Math.max(peak, Math.abs(b.readInt16LE(i)));
    expect(peak).toBeGreaterThan(2000);
  });
  it('sfx.ts has no external URLs', () => {
    const src = fs.readFileSync(path.join(__dirname, 'sfx.ts'), 'utf8');
    expect(src).not.toMatch(/https?:\/\//);
  });
});
