/**
 * easing.ts — the animation math layer of the ESTATE engine.
 *
 * Everything here is a pure function of its arguments: the film is
 * scrub-deterministic BY CONSTRUCTION (frame 12,000 renders identically
 * whether you arrive at it playing or seeking). No shared mutable state,
 * no clocks, no randomness that is not a seeded hash of an id.
 */

export const clamp = (v: number, min: number, max: number): number =>
  v < min ? min : v > max ? max : v;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export const invLerp = (a: number, b: number, v: number): number =>
  b === a ? 0 : clamp((v - a) / (b - a), 0, 1);

export const clamp01 = (v: number): number => clamp(v, 0, 1);

/** Deterministic LCG stream — one canonical generator for the score DSP
 *  and any procedural texture that must not vary between renders. */
export function seededRandom(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 42;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Normalized progress of `t` inside [start, end]. */
export const rng01 = (t: number, start: number, end: number): number =>
  end <= start ? 1 : clamp01((t - start) / (end - start));

// ── Easing library ──────────────────────────────────────────────────────────
// The estate film's motion register is SLOW and GRAVITY-BACKED: fewer
// bouncy easings than the old engine, more long expo/quint tails. The
// "silk" family (expo tails) is the house default for entrances.

export const easeLinear = (t: number): number => t;
export const easeInQuad = (t: number): number => t * t;
export const easeOutQuad = (t: number): number => t * (2 - t);
export const easeInOutQuad = (t: number): number =>
  t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
export const easeInCubic = (t: number): number => t * t * t;
export const easeOutCubic = (t: number): number => {
  const f = 1 - t;
  return 1 - f * f * f;
};
export const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutQuart = (t: number): number => {
  const f = 1 - t;
  return 1 - f * f * f * f;
};
export const easeInOutQuart = (t: number): number =>
  t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
export const easeOutQuint = (t: number): number => {
  const f = 1 - t;
  return 1 - f * f * f * f * f;
};
/** THE HOUSE EASE — the long silk tail every premium entrance uses. */
export const easeOutExpo = (t: number): number =>
  t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
export const easeInOutExpo = (t: number): number =>
  t <= 0 ? 0 : t >= 1 ? 1
    : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
export const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * t) - 1) / 2;
/** A restrained settle — small overshoot, one pass, no wobble. */
export const easeOutBack = (t: number): number => {
  const c1 = 0.9;
  const c3 = c1 + 1;
  const f = 1 - t;
  return 1 + c3 * f * f * f + c1 * f * f;
};

/** Smooth window that rises 0→1 over [a,b], holds, falls over [c,d]. */
export function window4(t: number, a: number, b: number, c: number, d: number): number {
  if (t < a || t > d) return 0;
  if (t >= b && t <= c) return 1;
  if (t < b) return easeInOutSine(clamp01((t - a) / Math.max(1, b - a)));
  return 1 - easeInOutSine(clamp01((t - c) / Math.max(1, d - c)));
}

/**
 * The closed-form analytic spring. Under-damped spring step from `from`
 * to `to` over tMs, zero state, pure function → scrub-safe. The estate
 * tune is HEAVIER than a toy spring: stiffness 130 / damping 20 — a
 * dignified settle with ~5% overshoot, not a cartoon bounce.
 */
export function springTo(
  from: number,
  to: number,
  tMs: number,
  stiffness = 130,
  damping = 20
): number {
  const w0 = Math.sqrt(stiffness);
  const zeta = damping / (2 * w0);
  const t = tMs / 1000;
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * w0 * t);
    return (
      to +
      (from - to) *
        decay *
        (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t))
    );
  }
  const decay = Math.exp(-w0 * t);
  return to + (from - to) * (1 + w0 * t) * decay;
}

/** Staggered index reveal: 0..1 for item i entering at time t. */
export function stagger(
  t: number,
  i: number,
  per = 140,
  dur = 700,
  start = 0,
  fn: (x: number) => number = easeOutExpo
): number {
  return fn(clamp01((t - (start + i * per)) / dur));
}

// ── Deterministic pseudo-random ─────────────────────────────────────────────
export function hash01(n: number): number {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  x -= Math.floor(x);
  return x;
}

export function hashRange(n: number, min: number, max: number): number {
  return min + hash01(n) * (max - min);
}

export function hashPick<T>(n: number, arr: T[]): T {
  return arr[Math.floor(hash01(n) * arr.length) % arr.length];
}

/** Deterministic STRING hash → 0..1 (FNV-1a). Same string → same pick,
 *  every render, every scrub. */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in 1D — organic drift without a noise library. */
export function noise1(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash01(i), hash01(i + 1), u) * 2 - 1;
}

/** Layered drift: sum of sines at incommensurate frequencies. */
export function drift(t: number, seed = 0): number {
  return (
    Math.sin(t * 0.9 + seed * 12.9) * 0.5 +
    Math.sin(t * 0.31 + seed * 7.1 + 1.7) * 0.3 +
    Math.sin(t * 1.7 + seed * 3.3 + 4.2) * 0.2
  );
}

// ── Number formatting ────────────────────────────────────────────────────────
export function fmtCountUp(
  target: number | string,
  p: number,
  opts: { decimals?: number; prefix?: string; suffix?: string } = {}
): string {
  if (typeof target === 'string') return target;
  const { decimals = 0, prefix = '', suffix = '' } = opts;
  const eased = easeOutExpo(clamp01(p));
  const v = target * eased;
  const formatted = v.toFixed(decimals);
  return `${prefix}${formatted}${suffix}`;
}

/** Formats seconds as m:ss (for chapter timestamps). */
export function fmtTimestamp(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

/** Split a beat's VO into sentence-level chunks for TTS. */
const ABBREV = [
  'U.S.', 'Mr.', 'Ms.', 'Dr.', 'St.', 'vs.', 'e.g.', 'i.e.', 'a.m.', 'p.m.',
  'No.', 'Co.', 'Inc.', 'Ltd.', 'J.P.', 'J.B.',
];

export function splitSentences(text: string): string[] {
  let guarded = text;
  for (let i = 0; i < ABBREV.length; i++) {
    guarded = guarded.split(ABBREV[i]).join(`\u27E6A${i}\u27E7`);
  }
  const parts = guarded
    .split(/(?<=[.!?])\s+(?=["\u201cA-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);
  const restored = parts.map((p) => {
    let r = p;
    for (let i = 0; i < ABBREV.length; i++) {
      r = r.split(`\u27E6A${i}\u27E7`).join(ABBREV[i]);
    }
    return r;
  });
  const out: string[] = [];
  for (const s of restored) {
    if (out.length > 0 && s.split(/\s+/).length < 3 && out[out.length - 1].length < 90) {
      out[out.length - 1] += ' ' + s;
    } else {
      out.push(s);
    }
  }
  return out.length ? out : [text];
}

// ── The land-settle squash (weight grammar) ─────────────────────────────────
/**
 * Every panel, plate and prop that ARRIVES shares one two-frame settle:
 * 5% vertical compress / 3% widen for ~200ms, then release. Volume
 * preserving; reads as weight without becoming cartoonish.
 */
export function settleSquash(dt: number): { sy: number; sx: number } {
  const p = dt >= 0 && dt < 226 ? landPulse(dt) : 0;
  return { sy: 1 - 0.05 * p, sx: 1 + 0.03 * p };
}

export function landPulse(dt: number, riseMs = 70, decayMs = 230): number {
  if (dt < 0 || dt > riseMs + decayMs) return 0;
  if (dt <= riseMs) return 1 - easeOutCubic(dt / riseMs) * 0.22;
  return (1 - easeInOutSine((dt - riseMs) / decayMs)) * 0.78;
}

/**
 * seamArrival — long holds (≥ 9.5s) earn one demoted content arrival at
 * ~half the hold (scene-keyed jitter), so a long scene never reads as a
 * still frame. Reveal, never a new layout.
 */
export function seamArrival(sceneKey: string, groupDur: number, demoteMs: number): number {
  if (!(groupDur >= 9500)) return demoteMs;
  let h = 0;
  for (let i = 0; i < sceneKey.length; i++) h += sceneKey.charCodeAt(i) * (i + 7);
  return (0.5 + 0.06 * hash01(h)) * groupDur;
}

/**
 * cadenceAct — the B20 motion-cadence clock. One PERCEPTIBLE state change
 * every `period` ms (3.4–4.0s — the window where a cold, high-RPM audience
 * decides the frame is static and scrolls). Returns the act index for the
 * scene-group time `t`; scenes sequence their existing primitives against
 * it (lamp bloom, light sweep, accent ticks), deterministic in t.
 */
export function cadenceAct(t: number, period = 3600): number {
  return Math.floor(Math.max(0, t) / Math.max(800, period));
}

/** Progress through the current cadence act, 0..1 (scrub-safe). */
export function cadencePhase(t: number, period = 3600): number {
  return (Math.max(0, t) % Math.max(800, period)) / Math.max(800, period);
}

/** Word-aware wrap: never breaks mid-word. Pure function of the args. */
export function wrapWords(
  measure: (s: string) => number,
  text: string,
  maxWidth: number,
  maxLines = 99
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w;
    if (measure(trial) > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = trial;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}
