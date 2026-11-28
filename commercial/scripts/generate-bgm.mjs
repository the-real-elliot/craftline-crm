import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

/**
 * Generates an original 48-second (1440 frames @ 30fps), 120 BPM
 * warm ambient tech-electronic commercial soundtrack for Craftline.
 * Exact beat grid: 1 beat = 0.5s = 15 frames; 1 bar = 2.0s = 60 frames.
 */
const SAMPLE_RATE = 48000;
const DURATION_SEC = 50.0; // 48s commercial + 2s tail for clean fade
const TOTAL_SAMPLES = Math.floor(SAMPLE_RATE * DURATION_SEC);
const BPM = 120;
const BEAT_SEC = 60 / BPM; // 0.5s

const left = new Float32Array(TOTAL_SAMPLES);
const right = new Float32Array(TOTAL_SAMPLES);

// Musical progression (Cmaj9 -> Am9 -> Fmaj9 -> G6) in Hz
const CHORDS = [
  [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
  [110.0, 164.81, 246.94, 261.63, 329.63], // Am9
  [87.31, 130.81, 174.61, 220.0, 261.63],  // Fmaj9
  [98.0, 146.83, 196.0, 246.94, 329.63],   // G6
];

// Deterministic PRNG for hi-hat air texture
let seed = 1337;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

// 1. Warm evolving pad + subtle sub-bass
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  const t = i / SAMPLE_RATE;
  const barIndex = Math.floor(t / 2.0) % CHORDS.length;
  const barPos = (t % 2.0) / 2.0;
  const chord = CHORDS[barIndex];

  // Overall commercial energy envelope:
  // 0-6s: atmospheric intro; 6-42s: steady pulse; 42-48s: warm swell & resolve
  let env = 1.0;
  if (t < 1.5) env = t / 1.5;
  else if (t > 45.5) env = Math.max(0, 1 - (t - 45.5) / 4.5);

  const energy = t < 6 ? 0.55 + 0.35 * (t / 6) : t < 42 ? 0.92 : 1.0;

  let padL = 0;
  let padR = 0;
  for (let n = 0; n < chord.length; n++) {
    const f = chord[n];
    const detune = n % 2 === 0 ? 1.0018 : 0.9982;
    const phase1 = 2 * Math.PI * f * t;
    const phase2 = 2 * Math.PI * f * detune * t;
    const amp = n === 0 ? 0.14 : 0.055;
    const lfo = 0.85 + 0.15 * Math.sin(2 * Math.PI * 0.25 * t + n);
    const vL = Math.sin(phase1) * amp * lfo;
    const vR = Math.sin(phase2) * amp * lfo;
    padL += vL;
    padR += vR;
  }

  // Smooth chord crossfade dip at bar boundaries
  const barSmooth = Math.sin(Math.PI * Math.min(1, barPos * 8)) * 0.12 + 0.88;
  left[i] += padL * env * energy * barSmooth;
  right[i] += padR * env * energy * barSmooth;
}

// 2. Soft pluck/Rhodes arpeggio on eighth notes (every 0.25s) starting at t = 2.0s
const ARP_PATTERN = [2, 3, 4, 3, 1, 3, 4, 2];
for (let step = 8; step < Math.floor(46.0 / 0.25); step++) {
  const startT = step * 0.25;
  const barIndex = Math.floor(startT / 2.0) % CHORDS.length;
  const noteIdx = ARP_PATTERN[step % ARP_PATTERN.length];
  const freq = CHORDS[barIndex][noteIdx] * 2;
  const startSample = Math.floor(startT * SAMPLE_RATE);
  const noteLen = Math.floor(0.45 * SAMPLE_RATE);
  const pan = step % 2 === 0 ? 0.38 : 0.62;
  const level = startT < 6.0 ? 0.055 : 0.095;

  for (let j = 0; j < noteLen && startSample + j < TOTAL_SAMPLES; j++) {
    const dt = j / SAMPLE_RATE;
    const a = Math.min(1, dt / 0.008) * Math.exp(-dt * 7.5);
    const tone = Math.sin(2 * Math.PI * freq * dt) + 0.25 * Math.sin(4 * Math.PI * freq * dt);
    const s = tone * a * level;
    left[startSample + j] += s * (1 - pan);
    right[startSample + j] += s * pan;
  }
}

// 3. Soft tech-house kick on beats (every 0.5s) from t = 6.0s to t = 44.0s
for (let beat = 12; beat < 88; beat++) {
  const startT = beat * BEAT_SEC;
  const startSample = Math.floor(startT * SAMPLE_RATE);
  const kickLen = Math.floor(0.18 * SAMPLE_RATE);
  for (let j = 0; j < kickLen && startSample + j < TOTAL_SAMPLES; j++) {
    const dt = j / SAMPLE_RATE;
    const freq = 48 + 75 * Math.exp(-dt * 38);
    const a = Math.min(1, dt / 0.003) * Math.exp(-dt * 18);
    const s = Math.sin(2 * Math.PI * freq * dt) * a * 0.24;
    left[startSample + j] += s;
    right[startSample + j] += s;
  }
}

// 4. Crisp off-beat soft shaker/hi-hat from t = 6.0s to t = 42.0s
for (let beat = 12; beat < 84; beat++) {
  const startT = beat * BEAT_SEC + 0.25;
  const startSample = Math.floor(startT * SAMPLE_RATE);
  const hatLen = Math.floor(0.05 * SAMPLE_RATE);
  let prev = 0;
  for (let j = 0; j < hatLen && startSample + j < TOTAL_SAMPLES; j++) {
    const dt = j / SAMPLE_RATE;
    const white = rand() * 2 - 1;
    const hp = white - prev * 0.85; // simple high-pass
    prev = white;
    const a = Math.exp(-dt * 85);
    const s = hp * a * 0.032;
    left[startSample + j] += s * 0.9;
    right[startSample + j] += s * 1.1;
  }
}

// Soft limiter & WAV export
const outDir = path.resolve(process.cwd(), 'public', 'audio');
fs.mkdirSync(outDir, { recursive: true });
const wavPath = path.join(outDir, 'craftline-theme.wav');
const mp3Path = path.join(outDir, 'craftline-theme.mp3');

const dataBytes = TOTAL_SAMPLES * 2 * 2; // stereo 16-bit
const buf = Buffer.alloc(44 + dataBytes);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + dataBytes, 4);
buf.write('WAVE', 8);
buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SAMPLE_RATE, 24);
buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(dataBytes, 40);

let offset = 44;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  const l = Math.tanh(left[i] * 0.95);
  const r = Math.tanh(right[i] * 0.95);
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), offset);
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), offset + 2);
  offset += 4;
}

fs.writeFileSync(wavPath, buf);
execSync(`ffmpeg -y -i "${wavPath}" -codec:a libmp3lame -b:a 192k "${mp3Path}"`, { stdio: 'inherit' });
fs.unlinkSync(wavPath);
console.log('Generated BGM:', mp3Path);
