#!/usr/bin/env node
// Synthesizes the six bundled UI sound effects as 16-bit mono PCM WAV (no external assets or URLs).
// Run: node scripts/generate-sfx.js
const fs = require('fs');
const path = require('path');

const RATE = 22050;
const OUT = path.join(__dirname, '..', 'assets', 'sfx');

/** Sum of partial tones with an exponential decay and a short attack, optional pitch glide. */
function tone({ f0, f1 = f0, dur, gain = 0.5, attack = 0.004, decay = 6, partials = [[1, 1]] }) {
  const n = Math.floor(RATE * dur);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = f0 + (f1 - f0) * (t / dur);
    phase += (2 * Math.PI * f) / RATE;
    let s = 0;
    for (const [mult, amp] of partials) s += Math.sin(phase * mult) * amp;
    const env = Math.min(1, t / attack) * Math.exp(-decay * t) * Math.min(1, (dur - t) / 0.01);
    out[i] = s * env * gain;
  }
  return out;
}

function noise({ dur, gain = 0.3, decay = 20, lowpass = 0.3 }) {
  const n = Math.floor(RATE * dur);
  const out = new Float32Array(n);
  let seed = 1337;
  let y = 0;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0; // deterministic LCG
    const w = seed / 2 ** 31 - 1;
    y += lowpass * (w - y);
    out[i] = y * Math.exp(-decay * (i / RATE)) * gain;
  }
  return out;
}

function mix(layers) {
  const len = Math.max(...layers.map(([off, buf]) => Math.floor(off * RATE) + buf.length));
  const out = new Float32Array(len);
  for (const [off, buf] of layers) {
    const o = Math.floor(off * RATE);
    for (let i = 0; i < buf.length; i++) out[o + i] += buf[i];
  }
  return out;
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const bell = [[1, 1], [2, 0.35], [3, 0.12]];

const SOUNDS = {
  // Rising two-note "engage".
  scan_start: mix([
    [0, tone({ f0: 392, f1: 440, dur: 0.16, gain: 0.35, decay: 9, partials: bell })],
    [0.08, tone({ f0: 587, f1: 660, dur: 0.22, gain: 0.35, decay: 8, partials: bell })],
  ]),
  // Tiny glassy ping.
  discovery_ping: tone({ f0: 1318, dur: 0.22, gain: 0.4, decay: 14, partials: [[1, 1], [2.01, 0.25], [3.02, 0.08]] }),
  // Soft airy whoosh.
  swipe: mix([
    [0, noise({ dur: 0.14, gain: 0.55, decay: 18, lowpass: 0.18 })],
    [0, tone({ f0: 520, f1: 300, dur: 0.12, gain: 0.08, decay: 20 })],
  ]),
  // Low thud + crisp tick.
  delete: mix([
    [0, tone({ f0: 180, f1: 70, dur: 0.18, gain: 0.55, decay: 16 })],
    [0, noise({ dur: 0.05, gain: 0.35, decay: 70, lowpass: 0.5 })],
  ]),
  // Major arpeggio resolve.
  cleanup_complete: mix([
    [0, tone({ f0: 523.25, dur: 0.5, gain: 0.3, decay: 5, partials: bell })],
    [0.09, tone({ f0: 659.25, dur: 0.5, gain: 0.3, decay: 5, partials: bell })],
    [0.18, tone({ f0: 783.99, dur: 0.55, gain: 0.3, decay: 4.5, partials: bell })],
    [0.3, tone({ f0: 1046.5, dur: 0.7, gain: 0.3, decay: 4, partials: bell })],
  ]),
  // Two quick soft ticks, up then down.
  theme_switch: mix([
    [0, tone({ f0: 880, dur: 0.07, gain: 0.3, decay: 30 })],
    [0.06, tone({ f0: 1175, dur: 0.1, gain: 0.3, decay: 26 })],
  ]),
};

fs.mkdirSync(OUT, { recursive: true });
for (const [name, samples] of Object.entries(SOUNDS)) {
  const buf = wav(samples);
  fs.writeFileSync(path.join(OUT, `${name}.wav`), buf);
  console.log(`${name}.wav  ${buf.length} bytes  ${(samples.length / RATE).toFixed(2)}s`);
}
