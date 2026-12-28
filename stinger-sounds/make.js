// Makes the bundled stinger sounds: one WAV per Stinger50 look, as long as the look runs, with its hit on the cut.
// Run: node stinger-sounds/make.js. Everything is synthesised here, so the sounds are Dryfly's own.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert");

// The looks and their timing, from the same engine the app draws them with
const window = {};
const context = vm.createContext({ window });
vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/stinger50-engine.js"), "utf8"), context);
context.Stinger50 = window.Stinger50;
vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/stinger.js"), "utf8"), context);
const { LOOKS, timing } = window.DryFlyStinger;

const RATE = 48000;
const TAU = Math.PI * 2;

// Repeatable noise, so running the script again makes the same files
let seed = 1;
const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff) - 1;

/** A resonant filter (RBJ biquad) whose frequency can change every sample. */
function filter(type, q = 0.8) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x, freq) => {
    const w = (TAU * Math.min(freq, RATE * 0.45)) / RATE, a = Math.sin(w) / (2 * q), c = Math.cos(w);
    const [b0, b1, b2] = type === "low" ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === "high" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [a, 0, -a];
    const a0 = 1 + a, a1 = -2 * c, a2 = 1 - a;
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    (x2 = x1), (x1 = x), (y2 = y1), (y1 = y);
    return y;
  };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** 0 → 1 over [from, to], curved by power: a riser. */
const rise = (t, from, to, power = 2) => clamp01((t - from) / (to - from)) ** power;
/** 1 at "at", decaying with time constant "tau" seconds; 0 before. */
const decay = (t, at, tau) => (t < at ? 0 : Math.exp(-(t - at) / tau));
const midi = (note) => 440 * 2 ** ((note - 69) / 12);
const saw = (phase) => 2 * (phase % 1) - 1;
const square = (phase) => (phase % 1 < 0.5 ? 1 : -1);
const tri = (phase) => 1 - 4 * Math.abs((phase % 1) - 0.5);

/**
 * Renders one sound: "voices" are functions of (t seconds, cut seconds) returning a sample, each given its own
 * state by "make". Summed, then levelled so the loudest moment peaks just under full scale.
 */
function render(length, cut, makeVoices) {
  const out = new Float32Array(Math.round(length * RATE));
  const voices = makeVoices(cut, length);
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    let sum = 0;
    for (const voice of voices) sum += voice(t);
    out[i] = Math.tanh(sum * 1.2); // a gentle limiter: loud hits stay round
  }
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const fade = Math.round(0.03 * RATE); // ends on silence, so nothing clicks when the stinger does
  for (let i = 0; i < out.length; i++) out[i] = (out[i] / peak) * 0.89 * Math.min(1, (out.length - 1 - i) / fade);
  return out;
}

// --- building blocks shared by the looks ---
/** Filtered noise sweeping up into the cut: the whoosh most looks build on. */
function whoosh(cut, { from = 300, to = 6000, start = 0, level = 0.5, q = 1.2, type = "band" } = {}) {
  const f = filter(type, q);
  return (t) => f(noise(), from * (to / from) ** rise(t, start, cut, 1.5)) * level * rise(t, start, cut, 2.2) * (t < cut ? 1 : decay(t, cut, 0.05));
}
/** A deep thump with its pitch falling: the impact. */
function boom(cut, { pitch = 110, low = 38, level = 1, tau = 0.45 } = {}) {
  let phase = 0;
  return (t) => {
    if (t < cut) return 0;
    const d = t - cut;
    phase += (low + (pitch - low) * Math.exp(-d / 0.04)) / RATE;
    return Math.sin(TAU * phase) * level * decay(t, cut, tau);
  };
}
/** A burst of noise: a clap, a crash or an explosion, depending on its filter and decay. */
function burst(at, { tau = 0.3, level = 0.6, freq = 3000, type = "high", q = 0.7, sweep = 1 } = {}) {
  const f = filter(type, q);
  return (t) => (t < at ? 0 : f(noise(), freq * sweep ** (t - at)) * level * decay(t, at, tau));
}
/** Tones struck at "at": [frequency, level, decay] partials, for bells, dings and stabs. */
function strike(at, partials, wave = Math.sin) {
  const phases = partials.map(() => 0);
  return (t) => {
    if (t < at) return 0;
    let sum = 0;
    partials.forEach(([freq, level, tau], k) => ((phases[k] += freq / RATE), (sum += wave(TAU * phases[k]) * level * decay(t, at, tau))));
    return sum;
  };
}
/** A detuned saw chord through a filter that opens on the hit: a brassy stab. */
function stab(at, notes, { level = 0.25, tau = 0.5, bright = 5000, wave = saw } = {}) {
  const f = filter("low", 0.9);
  const phases = notes.flatMap(() => [0, 0]);
  return (t) => {
    if (t < at) return 0;
    let sum = 0;
    notes.forEach((note, k) => {
      phases[2 * k] += midi(note) / RATE;
      phases[2 * k + 1] += (midi(note) * 1.006) / RATE;
      sum += wave(phases[2 * k]) + wave(phases[2 * k + 1]);
    });
    return f(sum, 300 + bright * decay(t, at, tau * 0.6)) * level * decay(t, at, tau);
  };
}
/** Short ticks at the given times: typing, clicks, beeps. */
function ticks(times, make) {
  const voices = times.map(make);
  return (t) => voices.reduce((sum, voice) => sum + voice(t), 0);
}
/** Times speeding up into the cut: drum rolls and typing. */
function accelerating(start, cut, first, last) {
  const times = [];
  for (let t = start; t < cut - 0.02; t += first + (last - first) * ((t - start) / (cut - start))) times.push(t);
  return times;
}

// One sound per look, keyed by its id in Stinger50's THEMES
const SOUNDS = {
  // Broadcast Newsroom: a riser and rising brass into a timpani boom and a big news stab
  news: (cut) => [
    whoosh(cut, { from: 200, to: 5000, level: 0.45 }),
    (() => {
      const f = filter("low", 1.2), phases = [0, 0, 0];
      return (t) => (t >= cut ? 0 : f([50, 57, 62].reduce((s, n, k) => s + saw((phases[k] += midi(n + 12 * rise(t, 0.3, cut, 1) * 0.2) / RATE)), 0), 200 + 3000 * rise(t, 0.3, cut)) * 0.18 * rise(t, 0.3, cut, 2));
    })(),
    boom(cut, { pitch: 120, low: 42, level: 1.1, tau: 0.5 }),
    stab(cut, [50, 57, 62, 66, 69], { level: 0.12, tau: 0.6, bright: 6000 }),
    burst(cut, { tau: 0.5, level: 0.25, freq: 6000 }),
  ],
  // Abstract: an airy resonant sweep into a soft thump and a shimmering bell cloud
  abstract: (cut) => [
    whoosh(cut, { from: 400, to: 9000, level: 0.5, q: 4 }),
    whoosh(cut, { from: 150, to: 2000, level: 0.3, q: 2, start: 0.2 }),
    boom(cut, { pitch: 90, low: 45, level: 0.8, tau: 0.35 }),
    strike(cut, [[midi(76), 0.18, 0.9], [midi(76) * 2.76, 0.1, 0.5], [midi(83), 0.14, 0.8], [midi(83) * 3.1, 0.06, 0.3], [midi(88), 0.1, 0.7]]),
  ],
  // Playful: a slide whistle up, a cartoon pop and boing, then a little xylophone sparkle
  playful: (cut) => [
    (() => {
      let phase = 0;
      return (t) => (t >= cut ? 0 : Math.sin(TAU * (phase += (500 + 1500 * rise(t, 0.2, cut, 1.3)) * (1 + 0.01 * Math.sin(TAU * 6 * t)) / RATE)) * 0.3 * rise(t, 0.2, 0.5, 1));
    })(),
    burst(cut, { tau: 0.03, level: 0.9, freq: 1200, type: "band", q: 1 }),
    (() => {
      let phase = 0;
      return (t) => (t < cut ? 0 : Math.sin(TAU * (phase += (180 + 120 * Math.sin(TAU * 9 * (t - cut)) * decay(t, cut, 0.3)) / RATE)) * 0.7 * decay(t, cut, 0.35));
    })(),
    ...[0, 1, 2, 3].map((k) => strike(cut + 0.12 + k * 0.09, [[midi(84 + [0, 4, 7, 12][k]), 0.22, 0.15], [midi(84 + [0, 4, 7, 12][k]) * 3.9, 0.06, 0.05]])),
  ],
  // 8-Bit Nostalgia: a stepped square arpeggio climbing to a noise crunch and a chiptune chord, crushed to 4 bits
  bit: (cut) => {
    const notes = [48, 52, 55, 60, 64, 67, 72, 76];
    let phase = 0;
    const arp = (t) => (t >= cut ? 0 : square((phase += midi(notes[Math.floor(t * 16) % notes.length] + 12 * Math.floor(rise(t, 0, cut, 1) * 2)) / RATE)) * 0.12);
    const crunch = burst(cut, { tau: 0.12, level: 0.7, freq: 2500, type: "low" });
    const chord = stab(cut, [60, 64, 67, 72], { level: 0.12, tau: 0.6, bright: 9000, wave: square });
    const drop = boom(cut, { pitch: 200, low: 50, level: 0.7, tau: 0.25 });
    return [(t) => Math.round((arp(t) + crunch(t) + chord(t) + drop(t)) * 8) / 8];
  },
  // Computer Science: data blips speeding up, a digital thump and a two-tone "done" beep
  cs: (cut) => [
    ticks(accelerating(0, cut, 0.12, 0.025), (at, k) => strike(at, [[800 + ((k * 389) % 1600), 0.13, 0.02]], square)),
    whoosh(cut, { from: 1000, to: 8000, level: 0.2, q: 3, start: 0.4 }),
    boom(cut, { pitch: 160, low: 50, level: 0.9, tau: 0.3 }),
    strike(cut, [[midi(79), 0.12, 0.25]], square),
    strike(cut + 0.12, [[midi(84), 0.12, 0.35]], square),
  ],
  // Math: a glissando climbing by the golden ratio to a pure, slightly inharmonic bell
  math: (cut) => [
    (() => {
      let phase = 0;
      return (t) => (t >= cut ? 0 : Math.sin(TAU * (phase += 220 * 1.618 ** (rise(t, 0, cut, 1) * 3) / RATE)) * 0.25 * rise(t, 0, cut, 1.5));
    })(),
    whoosh(cut, { from: 300, to: 4000, level: 0.2, q: 2, start: 0.3 }),
    boom(cut, { pitch: 80, low: 40, level: 0.7, tau: 0.4 }),
    strike(cut, [[440, 0.3, 1.0], [440 * 1.618, 0.18, 0.7], [440 * 2.618, 0.12, 0.45], [440 * 4.236, 0.06, 0.25]]),
  ],
  // Video Game: a power-up sweep and noise riser into an explosion and a heroic chord
  game: (cut) => [
    (() => {
      let phase = 0;
      return (t) => (t >= cut ? 0 : square((phase += (150 + 1200 * ((t * 6) % 1) * rise(t, 0, cut, 1)) / RATE)) * 0.08 * rise(t, 0.1, cut, 1));
    })(),
    whoosh(cut, { from: 300, to: 7000, level: 0.35, type: "low", q: 1 }),
    burst(cut, { tau: 0.5, level: 0.8, freq: 2500, type: "low", q: 0.7, sweep: 0.3 }),
    boom(cut, { pitch: 100, low: 35, level: 1, tau: 0.6 }),
    stab(cut, [55, 62, 67, 71], { level: 0.11, tau: 0.7, bright: 5000 }),
  ],
  // Code: keys clattering faster, a thump, then a clean "build passed" ding
  code: (cut) => [
    ticks(accelerating(0.05, cut, 0.11, 0.035), (at, k) => burst(at, { tau: 0.008, level: 0.5 + 0.2 * ((k * 7) % 3), freq: 2500 + ((k * 911) % 2500), type: "band", q: 2 })),
    whoosh(cut, { from: 500, to: 5000, level: 0.15, start: 0.6 }),
    boom(cut, { pitch: 130, low: 48, level: 0.85, tau: 0.3 }),
    strike(cut, [[midi(88), 0.22, 0.6], [midi(88) * 2, 0.06, 0.3], [midi(95), 0.1, 0.5]]),
  ],
  // Production: a projector's clatter under a riser, a clapperboard snap and a low boom
  prod: (cut) => [
    ticks(accelerating(0, cut, 0.05, 0.05), (at) => burst(at, { tau: 0.006, level: 0.25, freq: 1800, type: "band", q: 3 })),
    whoosh(cut, { from: 150, to: 4000, level: 0.45, type: "low", q: 1.5 }),
    burst(cut, { tau: 0.025, level: 1.2, freq: 1500, type: "band", q: 0.6 }),
    boom(cut, { pitch: 90, low: 36, level: 1, tau: 0.7 }),
  ],
  // Theatre: a timpani roll swelling into a cymbal crash and a final timpani stroke
  theatre: (cut) => [
    ticks(accelerating(0, cut, 0.07, 0.05), (at) => strike(at, [[midi(38), 0.3 * rise(at, 0, cut, 1.6) + 0.04, 0.25], [midi(38) * 1.5, 0.1 * rise(at, 0, cut, 1.6), 0.15]])),
    boom(cut, { pitch: 100, low: midi(38), level: 1, tau: 0.8 }),
    burst(cut, { tau: 0.9, level: 0.35, freq: 5000, type: "high", q: 0.5 }),
    burst(cut, { tau: 0.3, level: 0.2, freq: 9000, type: "band", q: 1 }),
  ],
  // Variety Show: a snare roll building into a cymbal and a showbiz "ta-da" chord
  variety: (cut) => [
    ticks(accelerating(0.1, cut, 0.06, 0.03), (at) => burst(at, { tau: 0.04, level: 0.15 + 0.45 * rise(at, 0.1, cut, 2), freq: 2500, type: "band", q: 0.8 })),
    boom(cut, { pitch: 110, low: 50, level: 0.8, tau: 0.3 }),
    burst(cut, { tau: 0.8, level: 0.35, freq: 6000, type: "high", q: 0.5 }),
    stab(cut, [53, 60, 65, 69, 72], { level: 0.11, tau: 0.9, bright: 4000 }),
  ],
};

/** 16-bit mono PCM WAV. */
function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write("RIFF", 0), head.writeUInt32LE(36 + data.length, 4), head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16), head.writeUInt16LE(1, 20), head.writeUInt16LE(1, 22), head.writeUInt32LE(RATE, 24), head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32), head.writeUInt16LE(16, 34), head.write("data", 36), head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

for (const { look, index } of LOOKS) {
  const make = SOUNDS[look.id];
  assert(make, `No sound for the ${look.name} look (${look.id}). Add one to SOUNDS.`);
  const { length, cutAt } = timing({ look: index, variation: 0, colours: 0 });
  seed = 1;
  const samples = render(length, cutAt, make);
  // The hit lands on the cut: the loudest 10 ms is within a frame after it
  let loudest = 0, at = 0;
  for (let i = 0; i + 480 < samples.length; i += 48) {
    let energy = 0;
    for (let j = i; j < i + 480; j++) energy += samples[j] ** 2;
    if (energy > loudest) (loudest = energy), (at = i / RATE);
  }
  assert(at >= cutAt - 0.01 && at <= cutAt + 1 / 59.94, `${look.name}: the loudest moment is at ${at.toFixed(3)} s, not on the cut at ${cutAt.toFixed(3)} s`);
  fs.writeFileSync(path.join(__dirname, `${look.id}.wav`), wav(samples));
  console.log(`${look.id}.wav  ${length.toFixed(3)} s, hit at ${cutAt.toFixed(3)} s`);
}
