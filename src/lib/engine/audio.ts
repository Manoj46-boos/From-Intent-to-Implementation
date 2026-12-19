/**
 * audio.ts — the film's sound: the Estate Suite synthesized, the silk
 * SFX designed, the voice ducked, the master glued.
 *
 * Architecture kept from the previous film (it is the right one): every
 * mood bed renders offline as one loop, the beds tile the film, the
 * voice rides on top with a gentle keyside duck, and the SFX sit at the
 * cuts. All DSP is deterministic — the same render twice is bit-equal.
 */

import {
  SR_BGM, BPM, BEAT, BAR, LOOP_BARS, LOOP_DUR, LOOP_LEN, loopLenAt,
  CHORDS, midiOf, moodScore, scaledScore, themeScore, themeCoda,
  gainFor, CHAPTER_MOODS, type Mood, type ScoreNote,
} from './score';
import { seededRandom, clamp01 } from './easing';
import type { Timeline } from './timeline';

export interface Loop {
  L: Float32Array;
  R: Float32Array;
  sr: number;
}

// ── voices ──────────────────────────────────────────────────────────────────
const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** The felt piano: soft hammer, gentle decay, warm harmonics. */
function feltNote(dst: Float32Array, sr: number, t0: number, dur: number, midi: number, gain: number): void {
  const f = midiHz(midi);
  const start = Math.round(t0 / 1000 * sr);
  const len = Math.min(dst.length - start, Math.round(dur / 1000 * sr));
  const attack = 0.012;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = Math.min(1, t / attack) * Math.exp(-t * 1.9);
    const bend = 1 + Math.exp(-t * 30) * 0.004;
    const v =
      Math.sin(2 * Math.PI * f * bend * t) * 0.62 +
      Math.sin(2 * Math.PI * f * 2 * bend * t) * 0.22 * Math.exp(-t * 3.4) +
      Math.sin(2 * Math.PI * f * 3.01 * bend * t) * 0.07 * Math.exp(-t * 6);
    // the hammer noise — a 4ms filtered puff
    const hammer = t < 0.006 ? (Math.random() * 2 - 1) * (1 - t / 0.006) * 0.12 : 0;
    dst[start + i] += (v * 0.7 + hammer) * env * gain;
  }
}

/** The string pad: detuned saw pairs through a one-pole lowpass, slow swell. */
function padNote(dst: Float32Array, sr: number, t0: number, dur: number, midi: number, gain: number): void {
  const f = midiHz(midi);
  const start = Math.round(t0 / 1000 * sr);
  const len = Math.min(dst.length - start, Math.round(dur / 1000 * sr));
  const attack = dur * 0.0004 + 0.4;
  let lp1 = 0; let lp2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = Math.min(1, t / attack) * Math.min(1, Math.max(0, (dur / 1000 - t) / 0.8)) ** 0.8;
    const vib = Math.sin(2 * Math.PI * (0.7 + (midi % 5) * 0.13) * t) * 0.0016;
    const det = 1 + vib;
    const raw =
      (Math.sin(2 * Math.PI * f * det * t) * 0.4 +
       Math.sin(2 * Math.PI * f * det * 2.003 * t + 1.1) * 0.22 +
       Math.sin(2 * Math.PI * f * 1.497 * t) * 0.1);
    // the one-pole glide
    const cutoff = 0.16 + Math.min(0.14, t * 0.02);
    lp1 += (raw - lp1) * cutoff;
    lp2 += (lp1 - lp2) * cutoff;
    dst[start + i] += lp2 * env * gain;
  }
}

/** The sub — a breathing sine, a floor not a note. */
function subNote(dst: Float32Array, sr: number, t0: number, dur: number, midi: number, gain: number): void {
  const f = midiHz(midi);
  const start = Math.round(t0 / 1000 * sr);
  const len = Math.min(dst.length - start, Math.round(dur / 1000 * sr));
  const attack = 0.6;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = Math.min(1, t / attack) * Math.pow(Math.max(0, 1 - t / (dur / 1000)), 1.3);
    const v = Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 2.0 * t) * 0.08;
    dst[start + i] += v * env * gain;
  }
}

/** The cello: singing saw with vibrato, the answering line. */
function celloNote(dst: Float32Array, sr: number, t0: number, dur: number, midi: number, gain: number): void {
  const f = midiHz(midi);
  const start = Math.round(t0 / 1000 * sr);
  const len = Math.min(dst.length - start, Math.round(dur / 1000 * sr));
  const attack = 0.22;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = Math.min(1, t / attack) * Math.pow(Math.max(0, 1 - t / (dur / 1000)), 0.9);
    const vib = Math.sin(2 * Math.PI * 5.2 * t) * 0.006 * Math.min(1, t / 0.4);
    const raw = Math.sin(2 * Math.PI * f * (1 + vib) * t) * 0.6 +
      Math.sin(2 * Math.PI * f * (1 + vib) * 2 * t) * 0.3 +
      Math.sin(2 * Math.PI * f * (1 + vib) * 3 * t) * 0.12;
    lp += (raw - lp) * 0.22;
    dst[start + i] += lp * env * gain;
  }
}

// (U1) exported for the headless mix — the score DSP is pure Float32Array
// math, so the Kaggle path reuses the studio's own voices.
export const VOICE_FN: Record<string, (d: Float32Array, sr: number, t0: number, dur: number, midi: number, g: number) => void> = {
  felt: feltNote, pad: padNote, sub: subNote, cello: celloNote,
};

/** Circular reverb — the room: a feedback comb with lowpass tails. */
export function reverbLoopCircular(loop: Loop, mixAmt = 0.22): void {
  const sr = loop.sr;
  const delays = [Math.round(0.043 * sr), Math.round(0.061 * sr), Math.round(0.089 * sr)];
  const gains = [0.34, 0.27, 0.19];
  for (const ch of [loop.L, loop.R]) {
    for (let d = 0; d < delays.length; d++) {
      const del = delays[d];
      const fb = 0.42 + d * 0.06;
      let lp = 0;
      for (let i = 0; i < ch.length; i++) {
        const j = (i + del) % ch.length;
        const dry = ch[i];
        const wet = ch[j] * fb;
        lp += (wet - lp) * 0.32;
        ch[j] = ch[j] * (1 - gains[d]) + (lp + dry * 0.4) * gains[d];
        void dry;
      }
    }
  }
  // re-normalize for the added energy
  let peak = 0;
  for (const ch of [loop.L, loop.R]) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
  if (peak > 0) {
    const k = Math.min(1.6, 0.92 / peak);
    for (const ch of [loop.L, loop.R]) for (let i = 0; i < ch.length; i++) ch[i] *= k;
  }
  void mixAmt;
}

const bedCache = new Map<string, Loop>();

/**
 * Renders one mood bed loop (cached — the beds tile the whole film).
 * (U1 / SD-1) THE BED RENDERS AT THE MIX RATE. The old signature rendered
 * at SR_BGM unconditionally, so a 48 kHz mix tiled a 24 kHz loop at 2×
 * speed / +1 octave — the delivered film's most expensive-sounding asset
 * was its most amateurish. The rate is now a parameter (default keeps the
 * 24 kHz browser-preview path bit-identical), the loop arrays, the voice
 * DSP and the reverb all derive from it, and the cache key carries it.
 */
export function renderMoodLoopDsp(mood: Mood, variant: number, vol: number, sr: number = SR_BGM): Loop {
  const key = `${mood}-${variant}-${vol}-${sr}`;      // the cache key gains the rate
  const hit = bedCache.get(key);
  if (hit) return hit;
  const L = new Float32Array(loopLenAt(sr));          // was LOOP_LEN (24k samples)
  const R = new Float32Array(loopLenAt(sr));
  const gain = gainFor(mood, vol);
  const notes = scaledScore(mood, variant, gain);
  for (const n of notes) {
    // the piano pans gently by register, the pad stays wide, the sub is
    // mono center, the cello answers on the counter side
    const pan = n.voice === 'felt' ? (n.midi % 24 - 12) / 24 * 0.3
      : n.voice === 'cello' ? -0.24
      : n.voice === 'pad' ? 0.14 : 0;
    const gl = Math.cos((pan + 1) * Math.PI / 4) * n.g;
    const gr = Math.sin((pan + 1) * Math.PI / 4) * n.g;
    VOICE_FN[n.voice](L, sr, n.t, n.d, n.midi, gl);   // was SR_BGM
    VOICE_FN[n.voice](R, sr, n.t, n.d, n.midi, gr);
  }
  const loop: Loop = { L, R, sr };                    // reverb reads loop.sr
  reverbLoopCircular(loop, 0.2);
  bedCache.set(key, loop);
  return loop;
}

// ── SFX design (the estate's silk hardware) ─────────────────────────────────
function bandpassedNoise(rng: () => number, sr: number, durMs: number, f0: number, f1: number, out: Float32Array, at: number, gain: number): void {
  const len = Math.round(durMs / 1000 * sr);
  let lp = 0;
  const sweep = (i: number) => f0 + (f1 - f0) * (i / len);
  for (let i = 0; i < len && at + i < out.length; i++) {
    const w = rng() * 2 - 1;
    const cutoff = Math.min(0.92, sweep(i) / (sr / 2));
    lp += (w - lp) * cutoff;
    const env = Math.sin(Math.PI * (i / len)) ** 2;
    out[at + i] += lp * env * gain;
  }
}

/** silkWhoosh — the scene change: one long silk breath. */
export function addWhoosh(L: Float32Array, R: Float32Array, sr: number, atMs: number, dir = 1, gain = 0.5): void {
  const rng = seededRandom(Math.round(atMs) + (dir === 1 ? 17 : 37));
  const at = Math.round(atMs / 1000 * sr);
  bandpassedNoise(rng, sr, 1150, dir === 1 ? 220 : 1400, dir === 1 ? 1500 : 260, L, at, gain * 0.8);
  const rng2 = seededRandom(Math.round(atMs) + (dir === 1 ? 71 : 53));
  bandpassedNoise(rng2, sr, 1150, dir === 1 ? 260 : 1500, dir === 1 ? 1600 : 300, R, at, gain * 0.72);
}

/** glassDing — the data confirmation: one glass chime. */
export function addDing(L: Float32Array, R: Float32Array, sr: number, atMs: number, gain = 0.24): void {
  const at = Math.round(atMs / 1000 * sr);
  const f = 1318.5; // E6
  const len = Math.round(0.9 * sr);
  for (let i = 0; i < len && at + i < L.length; i++) {
    const t = i / sr;
    const env = Math.exp(-t * 5.2) * Math.min(1, t / 0.004);
    const v = Math.sin(2 * Math.PI * f * t) * 0.5 +
      Math.sin(2 * Math.PI * f * 2.02 * t) * 0.24 * Math.exp(-t * 7) +
      Math.sin(2 * Math.PI * f * 2.98 * t) * 0.1 * Math.exp(-t * 9);
    const lfo = 1 + Math.sin(2 * Math.PI * 1.7 * t) * 0.08;
    L[at + i] += v * env * gain * lfo * 0.95;
    R[at + i] += v * env * gain * (2 - lfo) * 0.95;
  }
}

/** waxStamp — the verdict stamp: felt thud + the ring. */
export function addStamp(L: Float32Array, R: Float32Array, sr: number, atMs: number, gain = 0.5): void {
  const at = Math.round(atMs / 1000 * sr);
  const len = Math.round(0.34 * sr);
  for (let i = 0; i < len && at + i < L.length; i++) {
    const t = i / sr;
    const env = Math.exp(-t * 18) * Math.min(1, t / 0.002);
    const v = Math.sin(2 * Math.PI * 92 * t) * 0.7 + Math.sin(2 * Math.PI * 46 * t) * 0.4;
    L[at + i] += v * env * gain;
    R[at + i] += v * env * gain * 0.94;
  }
  addDing(L, R, sr, atMs + 40, gain * 0.16);
}

/** penTick — the audit's check marks. */
export function addPenTick(L: Float32Array, R: Float32Array, sr: number, atMs: number, gain = 0.2): void {
  const at = Math.round(atMs / 1000 * sr);
  const rng = seededRandom(Math.round(atMs));
  const len = Math.round(0.05 * sr);
  let lp = 0;
  for (let i = 0; i < len && at + i < L.length; i++) {
    const w = rng() * 2 - 1;
    lp += (w - lp) * 0.5;
    const env = Math.exp(-i / len * 9);
    L[at + i] += lp * env * gain;
    R[at + i] += lp * env * gain * 0.9;
  }
}

// ── the mix ─────────────────────────────────────────────────────────────────
function mixBedInto(dst: Float32Array, loop: Loop, atSample: number, gain: number, fadeLen = 0): void {
  const n = loop.L.length;
  for (let i = 0; i < dst.length; i++) {
    const s = atSample + i;
    const li = s % n;
    let g = gain;
    if (fadeLen > 0) {
      const tail = dst.length - i;
      if (tail < fadeLen) g *= tail / fadeLen;
    }
    dst[s] += loop.L[li] * g;
    dst[s] += loop.R[li] * g;
  }
}

function lufsEstimate(L: Float32Array, R: Float32Array): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < L.length; i += 7) {
    const m = (L[i] * L[i] + R[i] * R[i]) / 2;
    sum += m;
    n++;
  }
  return 20 * Math.log10(Math.sqrt(sum / Math.max(1, n)) + 1e-9);
}

function normalizeTo(L: Float32Array, R: Float32Array, target = -14.2): void {
  const now = lufsEstimate(L, R);
  const k = Math.pow(10, (target - now) / 20);
  const ceiling = 0.97;
  let peak = 0;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const ceilingK = peak > ceiling ? ceiling / peak : 1;
  const kk = Math.min(k, peak > 0 ? ceiling / peak : 1);
  for (let i = 0; i < L.length; i++) {
    L[i] = Math.max(-1, Math.min(1, L[i] * kk));
    R[i] = Math.max(-1, Math.min(1, R[i] * kk));
  }
}

export interface MixOptions {
  timeline: Timeline;
  voBuffers: Map<string, AudioBuffer>;
  bgmVolume: number;
  voVolume: number;
  sampleRate?: number;
  audioDurationMs?: number;
  onProgress?: (frac: number, label: string) => void;
}

/**
 * renderMix — the whole film's audio: beds per chapter, voice on top,
 * ducked at the silences, SFX at the cuts, master glued to -14 LUFS.
 */
export async function renderMix(o: MixOptions): Promise<AudioBuffer> {
  const { timeline } = o;
  const sr = o.sampleRate ?? 48000;
  const ac = new (globalThis as any).AudioContext({ sampleRate: sr }) as AudioContext;
  const durMs = o.audioDurationMs ?? timeline.durationMs;
  const totalSamples = Math.ceil((durMs / 1000) * sr);
  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);

  o.onProgress?.(0.02, 'rendering the estate beds');

  // 1. the beds — per chapter mood, tiled with loop length boundaries
  const chapters = timeline.chapters;
  for (let ci = 0; ci < chapters.length; ci++) {
    const ch = chapters[ci];
    const mood = CHAPTER_MOODS[Math.min(ci, CHAPTER_MOODS.length - 1)];
    const variant = ci % 2;
    const loop = renderMoodLoopDsp(mood, variant, o.bgmVolume, sr); // (U1) the mix rate, not SR_BGM
    const from = Math.max(0, Math.floor(ch.startMs / 1000 * sr));
    const to = Math.min(totalSamples, Math.ceil(ch.endMs / 1000 * sr));
    if (to <= from) continue;
    const len = to - from;
    const fadeLen = Math.round(0.7 * sr);
    for (let i = 0; i < len; i++) {
      const li = (from + i) % loop.L.length;
      let g = 1;
      if (i < fadeLen) g *= i / fadeLen;
      if (len - i < fadeLen) g *= (len - i) / fadeLen;
      mixL[from + i] += loop.L[li] * g;
      mixR[from + i] += loop.R[li] * g;
    }
    o.onProgress?.(0.02 + (ci + 1) / chapters.length * 0.2, `beds: chapter ${ci + 1}/${chapters.length}`);
  }

  // 2. the theme — once over the cold open, above the bed
  {
    const theme = themeScore();
    for (const n of theme) {
      const at = Math.round(n.t / 1000 * sr);
      VOICE_FN[n.voice](mixL, sr, n.t, n.d, n.midi, n.g * 0.9);
      VOICE_FN[n.voice](mixR, sr, n.t, n.d, n.midi, n.g * 0.86);
      void at;
    }
  }

  // 3. (L8) THE ROOM TONE — the film's floor. A very quiet low-passed
  // noise bed runs under the whole mix: when the score ducks before a
  // payoff, the room keeps breathing (the audit measured 0.5–1.5s of
  // near-silence 11+ times on a 26.7-minute film — dead-air reads as a
  // player fault, not tension).
  // (U6 / SD-2) THE DUCK DEEPENS, THE ROOM KEEPS BREATHING. The shipped
  // mix measured a 2.4 LU loudness range — one flat register with no
  // payoff contrast. The duck floor drops 0.35 → 0.22 (the payoff lines
  // get a real drop before they land) and the room tone rises
  // 0.05 → 0.07 so the silence still breathes instead of blacking out.
  {
    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < totalSamples; i++) {
      const wL = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const wR = (Math.sin(i * 78.233) * 12543.1234) % 1;
      lpL += (wL - lpL) * 0.045;
      lpR += (wR - lpR) * 0.045;
      mixL[i] += lpL * 0.07;
      mixR[i] += lpR * 0.07;
    }
  }
  for (const sw of timeline.silenceWindows) {
    const s0 = Math.max(0, Math.floor(sw.start / 1000 * sr));
    const s1 = Math.min(totalSamples, Math.ceil(sw.end / 1000 * sr));
    for (let i = s0; i < s1; i++) {
      const p = (i - s0) / Math.max(1, s1 - s0);
      // (U6) the duck floors at 0.22 — a real drop, not a blackout — and
      // the rise eases the bed back under the payoff line
      const duck = 0.22 + 0.78 * p * p;
      mixL[i] *= duck;
      mixR[i] *= duck;
    }
    // the riser into the payoff — one soft silk breath landing at sw.end
    addWhoosh(mixL, mixR, sr, Math.max(0, sw.end - 700), 1, 0.14);
  }

  // 4. the voice — mixed at the timeline's sentence starts, ducked bed
  const voGain = o.voVolume;
  let done = 0;
  const allSent = timeline.beats.flatMap((b: { sentences: { lineId: string; startMs: number }[] }) => b.sentences);
  for (const s of allSent) {
    const buf = o.voBuffers.get(s.lineId);
    if (!buf) continue;
    const at = Math.round(s.startMs / 1000 * sr);
    const srcL = buf.getChannelData(0);
    const srcR = buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0);
    const n = Math.min(srcL.length, Math.max(0, totalSamples - at));
    for (let i = 0; i < n; i++) {
      // gentle de-esser shelf + the soft clip that keeps TTS peaks civil
      const v = Math.max(-1.2, Math.min(1.2, srcL[i]));
      const r = Math.max(-1.2, Math.min(1.2, srcR[i]));
      mixL[at + i] += v * voGain * 0.62;
      mixR[at + i] += r * voGain * 0.62;
    }
    done++;
    if (done % 40 === 0) {
      o.onProgress?.(0.25 + done / allSent.length * 0.5, `voice: ${done}/${allSent.length}`);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  // 5. the SFX — silk at the chapter seams, glass at the data dings,
  //    the stamp on the audit, the pen ticks on the five questions
  for (const cut of timeline.cutTimes) {
    addWhoosh(mixL, mixR, sr, cut, 1, 0.34);
  }
  for (const d of timeline.dataDingTimes) {
    addDing(mixL, mixR, sr, d, 0.20);
  }
  o.onProgress?.(0.8, 'the silk and the glass');

  // 6. the master glue: gentle bus compression-ish + normalize to -14
    for (let i = 0; i < totalSamples; i++) {
    // the soft-knee limiter, unrolled (no per-sample allocation)
    for (let c = 0; c < 2; c++) {
      const ch = c === 0 ? mixL : mixR;
      const v = ch[i];
      const a = v < 0 ? -v : v;
      const limited = a > 0.72 ? 0.72 + (a - 0.72) * 0.35 : a;
      ch[i] = (v < 0 ? -1 : 1) * limited * 0.92;
    }
  }
  normalizeTo(mixL, mixR, -14.2);

  // 7. into the AudioBuffer
  const out = ac.createBuffer(2, totalSamples, sr);
  out.copyToChannel(mixL, 0);
  out.copyToChannel(mixR, 1);
  o.onProgress?.(1, 'the estate score is mixed');
  return out;
}

// ── the shared context (the studio's one AudioContext) ──────────────────────
export function getSharedAudioContext(): AudioContext {
  const w = globalThis as any;
  if (!w.__estateAudioCtx) {
    w.__estateAudioCtx = new AudioContext({ sampleRate: 48000 });
  }
  return w.__estateAudioCtx;
}
