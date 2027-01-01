/**
 * stickman.ts — THE PRINCIPAL's mind: pose specs, blending, gesture
 * sentences, walks, takes.
 *
 * The character on screen is "the Counselor" — the film's host. His body
 * language is composed, deliberate, unhurried: he does not bounce; he
 * weighs his gestures. The pose system below encodes that register —
 * every pose is a full skeleton spec, blending is linear per key, and
 * all timing is a pure function of t (scrub-safe).
 */

import { clamp, clamp01, lerp, mix, hashStr, hash01, easeOutCubic, easeOutBack, easeInOutSine, easeInOutCubic, springTo, drift } from './easing';

const D2R = Math.PI / 180;

export interface Pose {
  rootY: number;          // pelvis vertical offset (px at rig scale 1)
  lean: number;           // torso lean, degrees (+ = screen right)
  headTilt: number;       // head tilt, degrees
  headYaw: number;        // head yaw toward content, degrees
  lAU: number; lAL: number;   // left arm upper/lower angle, deg
  rAU: number; rAL: number;   // right arm upper/lower angle, deg
  lLU: number; lLL: number;   // left leg upper/lower
  rLU: number; rLL: number;
  browRaise: number;      // 0..1
  browAngle: number;      // deg, + = concerned inner-up
  smile: number;          // 0..1
  eyeL: number; eyeR: number;   // per-eye scale multipliers
  shoulderDrop: number;   // px, + = near shoulder sinks (the wry slouch)
  pelvisTilt: number;     // deg, + = right hip rises
  shoulderTilt: number;   // deg, counter-rotation
  lLift: number; rLift: number; // per-foot vertical lift (px)
  lToe: number; rToe: number;   // shoe pitch, deg
  lHand: HandGlyph;
  rHand: HandGlyph;
  blinkT?: number;        // explicit blink closure 0..1
}

export type HandGlyph =
  | 'rest' | 'palm' | 'point' | 'fist' | 'grip' | 'curl'
  | 'count1' | 'count2' | 'count3' | 'pinch';

/**
 * Angle convention (one rule, the whole rig): limbs are measured from
 * VERTICAL-DOWN at their root — 0° hangs straight down, positive swings
 * forward (+x at rig scale), 90° is horizontal, 180° is straight up.
 * The knee/elbow add their own bend in the same direction. Scrub-safe,
 * blendable, and readable at a glance in the pose library below.
 */
const POSE = (p: Partial<Pose>): Pose => ({
  rootY: 0, lean: 0, headTilt: 0, headYaw: 0,
  lAU: 10, lAL: 8, rAU: 14, rAL: 6,
  // (B8 + RG-3/U8, round 2) THE RESTING STANCE STAGGERS FORWARD. Round 1
  // swung the legs OPPOSITE ways — the angle convention swings BOTH legs
  // toward +x from hips on either side of the pelvis, so opposite signs
  // CROSS at the shin (the duo hold read as an X). The split that reads
  // as a stance is a FORWARD STAGGER: one leg a clear step ahead of the
  // other, both never crossing the body's midline, toes split.
  // (RG-3 round 3) THE FEET MUST SEPARATE. At 12/4 the ankles landed one
  // trouser-width apart and the wide tapers + the skeptic's cane shaft
  // read as crossed shins; 16/1 puts a clear step between the feet.
  lLU: 16, lLL: 8, rLU: 1, rLL: 0,
  browRaise: 0, browAngle: 0, smile: 0,
  eyeL: 1, eyeR: 1, shoulderDrop: 0,
  pelvisTilt: 0, shoulderTilt: 0,
  lLift: 0, rLift: 0, lToe: 6, rToe: -4,
  lHand: 'rest', rHand: 'rest',
  ...p,
});

/**
 * The pose library — the Counselor's body language. Named for the beat
 * they serve, all angles measured from vertical-down (legs) /
 * vertical-down-shoulder (arms).
 */
export const POSES: Record<string, Pose> = {
  // the resting stance — weight even, hands quiet
  neutral: POSE({
    lean: -1, smile: 0.1,
  }),
  // present toward the right (near arm sweeps the document)
  presentR: POSE({
    lean: 2, headYaw: 6,
    rAU: 58, rAL: 44, rHand: 'palm',
    browRaise: 0.14, smile: 0.12,
  }),
  presentL: POSE({
    lean: -2, headYaw: -6,
    lAU: 58, lAL: 44, lHand: 'palm',
    browRaise: 0.14, smile: 0.12,
  }),
  // the deliberate point
  pointR: POSE({
    lean: 3, headYaw: 8,
    rAU: 74, rAL: 8, rHand: 'point',
    browRaise: 0.1, smile: 0.05,
  }),
  pointL: POSE({
    lean: -3, headYaw: -8,
    lAU: 74, lAL: 8, lHand: 'point',
    browRaise: 0.1, smile: 0.05,
  }),
  // hands folded low — the counsel's patient stance
  // (VFX-REVIEW FIX-C) THE FOLD DROPS BELOW THE JAW. rAL 58 / lAL 52
  // seated the folded grip AT the chin — at the duo rigs the mitt
  // covered the mouth and the lower face (measured 465.1s: the left
  // figure's hand merges with his jaw). rAL 46 / lAL 42 fold the hands
  // at the sternum — the patient stance reads, the face stays clear.
  counsel: POSE({
    lean: -2, headTilt: 2,
    rAU: 34, rAL: 46, rHand: 'grip',
    lAU: 38, lAL: 42, lHand: 'grip',
    pelvisTilt: -2, shoulderTilt: 1.5,
    smile: 0.16,
  }),
  // lean in — the confiding beat
  leanIn: POSE({
    lean: 8, headTilt: 5, headYaw: 4,
    rAU: 36, rAL: 60, rHand: 'grip',
    lAU: 40, lAL: 54, lHand: 'grip',
    browRaise: 0.22, smile: 0.08,
    rootY: 2,
  }),
  // hand to chin — the weighing beat
  weigh: POSE({
    lean: 3, headTilt: -3, headYaw: 6,
    rAU: 66, rAL: 118, rHand: 'pinch',
    browAngle: 6, browRaise: 0.32, smile: 0.02,
  }),
  // both palms open — the honest, broad claim
  openArms: POSE({
    lean: 0,
    rAU: 78, rAL: 26, rHand: 'palm',
    lAU: 78, lAL: 26, lHand: 'palm',
    browRaise: 0.24, smile: 0.22,
  }),
  // the shrug — "the industry says so"
  shrug: POSE({
    lean: 0, headTilt: 4,
    rAU: 24, rAL: 66, rHand: 'palm',
    lAU: 24, lAL: 66, lHand: 'palm',
    shoulderDrop: 6,
    browRaise: 0.34, smile: 0.04,
  }),
  // (U2 / F-25) THE ACTING BANK GROWS. 26 minutes on ~10 pose shapes
  // flattened the long holds (the report: "the acting vocabulary is
  // finite and it shows"). Four new shapes join the banks so every
  // register re-stages with fresh silhouettes:
  // explain — both hands mid-chest, palms up, the measured teacher
  explain: POSE({
    lean: 1, headTilt: 2, headYaw: 3,
    rAU: 44, rAL: 58, rHand: 'palm',
    lAU: 50, lAL: 62, lHand: 'palm',
    browRaise: 0.18, smile: 0.14,
  }),
  // invite — one arm sweeps wide toward the plate, the docent's beat
  invite: POSE({
    lean: -2, headYaw: 7,
    rAU: 84, rAL: 18, rHand: 'palm',
    lAU: 18, lAL: 12, lHand: 'rest',
    pelvisTilt: -2,
    browRaise: 0.2, smile: 0.2,
  }),
  // plant — hands settle on the desk edge, the verdict stance
  plant: POSE({
    lean: 4, rootY: 3,
    rAU: 22, rAL: 30, rHand: 'grip',
    lAU: 24, lAL: 32, lHand: 'grip',
    shoulderDrop: 7, pelvisTilt: 2,
    smile: 0.06, browAngle: -4,
  }),
  // nod — the chin dips, the closing beat
  nod: POSE({
    lean: 2, headTilt: 7, headYaw: 2,
    rAU: 30, rAL: 44, rHand: 'grip',
    lAU: 34, lAL: 40, lHand: 'grip',
    browRaise: 0.1, smile: 0.18,
  }),
  // the wry beat — one shoulder sinks, a dry half-smile
  wry: POSE({
    lean: -4, headTilt: -6, headYaw: -4,
    lAU: 34, lAL: 22, lHand: 'grip',
    rAU: 16, rAL: 10,
    shoulderDrop: 9, pelvisTilt: 3,
    smile: 0.3, browRaise: 0.12, eyeR: 0.82,
  }),
  // the shock — the cold open's second line
  shock: POSE({
    lean: -5, rootY: -4,
    rAU: 96, rAL: 34, rHand: 'palm',
    lAU: 96, lAL: 34, lHand: 'palm',
    browRaise: 0.9, browAngle: 10, eyeL: 1.28, eyeR: 1.28, smile: 0,
  }),
  // counting on fingers — the audit's five questions
  count1: POSE({
    rAU: 52, rAL: 88, rHand: 'count1',
    headYaw: 6, lean: 2, browRaise: 0.12, smile: 0.1,
  }),
  count2: POSE({
    rAU: 50, rAL: 86, rHand: 'count2',
    headYaw: 6, lean: 2, browRaise: 0.12, smile: 0.1,
  }),
  count3: POSE({
    rAU: 48, rAL: 84, rHand: 'count3',
    headYaw: 6, lean: 2, browRaise: 0.12, smile: 0.1,
  }),
  count4: POSE({
    rAU: 46, rAL: 82, rHand: 'count3',
    lAU: 60, lAL: 78, lHand: 'count1',
    headYaw: 2, lean: 1, browRaise: 0.1, smile: 0.08,
  }),
  // the closing warmth
  warm: POSE({
    lean: -2, headTilt: 3,
    rAU: 38, rAL: 62, rHand: 'grip',
    lAU: 42, lAL: 56, lHand: 'grip',
    smile: 0.34, browRaise: 0.1,
  }),
  // the verdict — arms crossed
  verdict: POSE({
    lean: 1, headTilt: 2,
    rAU: 54, rAL: 96, rHand: 'grip',
    lAU: 50, lAL: 92, lHand: 'grip',
    browAngle: 4, smile: 0.04,
  }),
  // the walk (mid-stride) — keys driven by the cycle
  walkPose: POSE({
    lean: 1,
    lLU: -14, lLL: 10, lLift: 3, lToe: -4,
    rLU: 22, rLL: 26, rLift: 6, rToe: 6,
    lAU: 26, lAL: 12, lHand: 'fist',
    rAU: -6, rAL: 14, rHand: 'fist',
    pelvisTilt: 4, shoulderTilt: -3,
  }),
  // the sit — perched on the bench edge (audit close)
  sitEdge: POSE({
    rootY: 26, lean: 4,
    lLU: 34, lLL: 66, lLift: 0,
    rLU: 28, rLL: 62, rLift: 0,
    rAU: 46, rAL: 100, rHand: 'grip',
    lAU: 50, lAL: 96, lHand: 'grip',
    pelvisTilt: -3,
  }),
  // the deep lean back — the steelman's disarming honesty
  leanBack: POSE({
    rootY: 4, lean: -7, headTilt: -4,
    rAU: 18, rAL: 16, rHand: 'rest',
    lAU: 16, lAL: 14, lHand: 'rest',
    pelvisTilt: 5, smile: 0.18,
  }),
  // the estate bow — for the close
  bow: POSE({
    lean: 12, headTilt: 10, rootY: 6,
    rAU: 28, rAL: 32, rHand: 'grip',
    lAU: 28, lAL: 32, lHand: 'grip',
    smile: 0.24,
  }),
  // (FIG-06 / ACTING RANGE) THE BRACE — both hands grip the desk edge,
  // torso pitched into the room: the beat where the weight of the argument
  // lands (the synthesis stamp, the paradox resolve). The pose the figure
  // never struck in 26 minutes — the banker leaning INTO his own desk.
  brace: POSE({
    lean: 7, rootY: 3, headTilt: -2, headYaw: 2,
    rAU: 30, rAL: 24, rHand: 'grip',
    lAU: 26, lAL: 22, lHand: 'grip',
    pelvisTilt: -3, shoulderDrop: 4,
    browAngle: 5, smile: 0.02,
  }),
  // (FIG-06) THE LEAF — the near hand turns the document's page: the
  // mid-sweep of a page turn (the scene clocks the sweep), so the
  // hand-off's receiving figure reads the paper he was handed.
  leaf: POSE({
    lean: 3, headTilt: 6, headYaw: 7,
    rAU: 44, rAL: 66, rHand: 'grip',
    lAU: 38, lAL: 48, lHand: 'grip',
    browRaise: 0.18, smile: 0.1,
  }),
};

// ── Blending ────────────────────────────────────────────────────────────────
const NUM_KEYS: (keyof Pose)[] = [
  'rootY', 'lean', 'headTilt', 'headYaw',
  'lAU', 'lAL', 'rAU', 'rAL',
  'lLU', 'lLL', 'rLU', 'rLL',
  'browRaise', 'browAngle', 'smile',
  'eyeL', 'eyeR', 'shoulderDrop',
  'pelvisTilt', 'shoulderTilt',
  'lLift', 'rLift', 'lToe', 'rToe',
];

export function blendPose(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = { ...a } as Pose;
  // every pose move eases in and out — no linear limb motion
  const te = easeInOutSine(clamp01(t));
  for (const k of NUM_KEYS) {
    (out as any)[k] = lerp(a[k] as number, b[k] as number, te);
  }
  out.lHand = t > 0.5 ? b.lHand : a.lHand;
  out.rHand = t > 0.5 ? b.rHand : a.rHand;
  if (a.blinkT !== undefined || b.blinkT !== undefined) {
    out.blinkT = lerp(a.blinkT ?? 0, b.blinkT ?? 0, t);
  }
  return out;
}

// ── The living idle ─────────────────────────────────────────────────────────
/** Breath cycle: 3.6s — slower than a cartoon, human at rest. */
export function breatheAt(t: number): number {
  return 0.5 + 0.5 * Math.sin((t / 3600) * Math.PI * 2);
}

/** Idle blink clock — deterministic; ~every 3-5s for 140ms. */
export function blinkAt(t: number, seed = 0): number {
  const period = 3400 + hash01(seed * 5.77) * 1600;
  const phase = (t + hash01(seed) * period) % period;
  if (phase < 60) return phase / 60;
  if (phase < 140) return 1 - (phase - 60) / 80;
  return 0;
}

/**
 * accentPulse — the word-onset gesture accent: a fast rise and slow
 * decay (280ms) keyed to content-word onsets. Drives the pose's spring
 * target and the smear ghost.
 */
export function accentPulse(t: number, wordTimes: number[]): number {
  let acc = 0;
  for (const wt of wordTimes) {
    const dt = t - wt;
    // (F-RG1) THE STRIKE RAMPS, IT DOES NOT STEP. The rise was linear
    // over 120ms: a 0.275/frame step that swung the hand 30-55px in single
    // frames at every content word. 240ms, eased — still a quick accent,
    // under the 30px/frame snap line at the host rig.
    if (dt >= -40 && dt < 460) {
      const rise = easeInOutSine(clamp01((dt + 40) / 240));
      const decay = 1 - easeOutCubic(clamp01((dt - 80) / 300));
      acc = Math.max(acc, rise * decay);
    }
  }
  return acc;
}

/**
 * take — the "take" beat: a pose springs into its accent variant on a
 * word strike (the double-take at the twist). Returns the blended pose.
 */
export function take(base: Pose, t: number, t0: number): Pose {
  const dt = t - t0;
  if (dt < 0 || dt > 640) return base;
  const p = clamp01(dt / 640);
  const s = Math.sin(p * Math.PI) * (1 - p * 0.4);
  const accent: Pose = { ...base, headTilt: base.headTilt + 4 * s, browRaise: Math.min(1, base.browRaise + 0.3 * s), rootY: base.rootY - 3 * s };
  return blendPose(base, accent, clamp01(s));
}

/**
 * talkAt — mouth openness envelope from word onsets. Word durations are
 * not known here; the envelope is onset-driven with per-word jitter from
 * the word's own hash (open longer on long words).
 */
export function syllables(word: string): string[] {
  // (F-AN4) ONSET + VOWEL chunks. The old split started every syllable on its
  // vowel run, so the viseme pick (which reads the syllable's first letter)
  // saw a vowel every time — one viseme class for the whole film. A syllable
  // is its consonant onset plus its vowel: "affluent" -> af-flu-ent (A, C, A).
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  const m = w.match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy]*$)?/g);
  return m && m.length ? m : [w || 'x'];
}

export function talkAt(t: number, wordTimes: number[], words?: string[]): number {
  let open = 0;
  for (let i = 0; i < wordTimes.length; i++) {
    const wt = wordTimes[i];
    const dt = t - wt;
    const w = words?.[i] ?? 'x';
    // one open per syllable; the mouth closes at the end of each word
    const dur = syllables(w).length * 150;
    if (dt >= -30 && dt < dur) {
      const p = clamp01(dt / dur);
      // (B4 FIX) the envelope peaks at 0.58, not 0.92 — with the damped
      // viseme spread and the 0.5-alpha fill, the mouth SPEAKS: syllabic
      // opens and closes on the word clock, never a held gasp.
      // (P0.3) the openness CAPS at 0.5 — the report's mouth law: speech
      // reads on the motion, and the oval stays a third of the face.
      const env = Math.sin(Math.min(1, p * 1.2) * Math.PI) * 0.5;
      open = Math.max(open, env * (0.78 + hash01(wt * 0.77) * 0.22));
    }
  }
  return open;
}

export type Viseme = 'X' | 'A' | 'B' | 'C' | 'D' | 'E';

/** Preston-Blair-style viseme pick from the active word's first letters. */
export function visemeAt(t: number, wordTimes: number[], words?: string[]): Viseme {
  for (let i = 0; i < wordTimes.length; i++) {
    const dt = t - wordTimes[i];
    const syl = syllables(words?.[i] ?? 'x');
    if (dt >= -20 && dt < syl.length * 150) {
      // the syllable speaking NOW picks the viseme (not the word's first letter)
      const w = syl[Math.min(syl.length - 1, Math.max(0, Math.floor(dt / 150)))];
      const c = w[0];
      if ('aeiou'.includes(c)) return 'A';
      if ('mbp'.includes(c)) return 'B';
      if ('fv'.includes(c)) return 'C';
      if ('sztc'.includes(c)) return 'D';
      if ('rl'.includes(c)) return 'E';
      return 'A';
    }
  }
  return 'X';
}

// ── Walk cycle ──────────────────────────────────────────────────────────────
/**
 * walkPoseAt — the stride. Phase 0..1 per full stride pair; the legs and
 * arms swing through the estate's unhurried gait (a boardroom pace, not
 * a sprint): contact → passing → contact.
 */
export function walkPoseAt(phase: number, dirSign: number = 1): Pose {
  const ph = phase % 1;
  // (FRAME-AUDIT U5 / FLAW-G1) THE STRIDE READS AT PLAYBACK SIZE. The old
  // 24° swing + 16° arm counter-swing + 2° lean produced a shuffle — the
  // legs moved, the walk didn't. 34° of hip swing with a 22° arm
  // counter-swing and a 4° forward lean is a real boardroom stride: the
  // silhouette changes leg-over-leg, the arms visibly counterbalance, the
  // body tips into the direction of travel.
  const swingR = Math.sin(ph * Math.PI * 2) * 34 * dirSign;
  const swingL = Math.sin((ph + 0.5) * Math.PI * 2) * 34 * dirSign;
  const kneeR = 10 + Math.max(0, -Math.sin(ph * Math.PI * 2)) * 26;
  const kneeL = 10 + Math.max(0, -Math.sin((ph + 0.5) * Math.PI * 2)) * 26;
  const liftR = Math.max(0, Math.sin(ph * Math.PI * 2)) * 7;
  const liftL = Math.max(0, Math.sin((ph + 0.5) * Math.PI * 2)) * 7;
  // (P2.1) the head bob — 3px, riding the mid-stance rise (the body is
  // highest when the weight passes over the planted leg)
  const bob = Math.abs(Math.sin(ph * Math.PI * 2)) * -3;
  // (U2 / F-26) THE WEIGHT LANDS ON CONTACT. The stride read but the
  // body never DROPPED into the foot plant — a marionette's float. A
  // contact dip now rides the plant clock (the |sin|³ term peaks exactly
  // at each leg's forward-plant, ph 0.25 / 0.75): the root sinks ~5px
  // into every plant and rises through the passing pose — the walk's
  // vertical rhythm the eye reads as body weight.
  const contactDip = Math.pow(Math.abs(Math.sin(ph * Math.PI * 2)), 3) * 5;
  const armR = 12 + Math.sin((ph + 0.5) * Math.PI * 2) * 22;
  const armL = 12 + Math.sin(ph * Math.PI * 2) * 22;
  return POSE({
    lean: 4,
    rootY: bob + contactDip,
    rLU: 4 + swingR, rLL: kneeR + 6 * Math.pow(Math.abs(Math.sin(ph * Math.PI * 2)), 3), rLift: liftR, rToe: liftR > 1 ? -6 : 4,
    lLU: 4 + swingL, lLL: kneeL + 6 * Math.pow(Math.abs(Math.sin((ph + 0.5) * Math.PI * 2)), 3), lLift: liftL, lToe: liftL > 1 ? -6 : 4,
    rAU: armR, rAL: 12, rHand: 'curl',
    lAU: armL, lAL: 12, lHand: 'curl',
    // (P2.1) THE PELVIS DROP ON THE PASSING LEG — the swing-side hip
    // sinks 6px as that leg passes under the body (the pelvic list the
    // boardroom gait carries); the tilt rides the passing clock.
    pelvisTilt: Math.sin(ph * Math.PI * 2) * 6,
    shoulderTilt: Math.sin((ph + 0.5) * Math.PI * 2) * 3,
  });
}

/** Blends the walk into an arrival pose over the last 260ms of a walk. */
export function walkArrival(base: Pose, phase: number, remain01: number): Pose {
  const walk = walkPoseAt(phase);
  return blendPose(walk, base, clamp01(1 - remain01 / 260));
}

/**
 * walkIn — position + stride phase for an entrance/exit walk.
 * Returns (x, phase | undefined, walkMs).
 *
 * (B24) THE GAIT LAWS — the old walk keyed its stride phase to RAW
 * distance (distance/155) while x followed an eased curve, so the feet
 * skated under every entrance: the body arrived where the phase clock
 * guessed it would be. And at 155px of ground per cycle and ~620px/s the
 * cadence ran ~4 cycles a second — a march, not the boardroom pace the
 * register promises. Two laws now hold:
 *
 *   THE SKATE LAW — phase keys to the ACTUAL eased displacement |x−x0|,
 *   so the feet plant exactly where the body is, every frame.
 *
 *   THE CADENCE LAW — the gait clock locks to the boardroom cadence
 *   (P2.1: 190px steps at 430px/s ≈ 2.2 steps/s, an 880ms cycle) and
 *   the cycle count comes from the walk's own duration; the stride
 *   stretches to the distance the scene allots, the way a longer walk
 *   lengthens the stride.
 */
const WALK_CYCLE_GROUND = 380;   // px of ground per full gait cycle — TWO 190px steps (P2.1)
const WALK_CYCLE_MS = 880;       // ms per full gait cycle — 430px/s ≈ 2.2 steps/s (P2.1)

export function walkIn(
  x0: number, x1: number, t: number, dur: number
): { x: number; phase?: number; walkMs: number } {
  if (t <= 0) return { x: x0, phase: 0.25, walkMs: dur }; // (F-AN3) opens on the contact pose — the same phase the stride law gives at distance 0
  if (t >= dur) return { x: x1, walkMs: dur };
  const dist = Math.abs(x1 - x0);
  // the cycle count: the walk's duration expressed at the boardroom
  // cadence, never a raw distance÷155 march
  const cycles = Math.max(1,
    Math.round(Math.min(dur, Math.max(WALK_CYCLE_MS, (dist / WALK_CYCLE_GROUND) * WALK_CYCLE_MS)) / WALK_CYCLE_MS));
  const walkMs = Math.min(dur, cycles * WALK_CYCLE_MS);
  // (UPG-V7) THE ARRIVAL PLANT. When the caller's dur outlives the gait,
  // the old path returned phase ≈ 0.9995 forever — a mid-stride freeze
  // for the rest of the beat. Arrival = feet together, stride released.
  if (t >= walkMs) return { x: x1, phase: 0, walkMs };
  const p = clamp01(t / walkMs);
  // the boardroom ease: a gentle start and a settled arrival — the old
  // easeOutCubic launched at 3× average speed (the lurch the audit read
  // as a hurry); easeInOutCubic peaks at 1.5× and lands on a foot plant
  // trapezoid velocity: 15% ease-in, constant cadence, 15% settle — the
  // stride period stays even instead of stretching with a cubic ease
  // the trapezoid integrates to exactly 1: cruise speed v = 1/0.85, a 15%
  // ease-in and a 15% settle whose areas are 0.075v each (the first draft
  // normalised by 0.925 and left a 15%-of-distance jump at p = 0.85)
  const v = 1 / 0.85;
  const vt = p < 0.15 ? 0.5 * v * (p * p) / 0.15
    : p > 0.85 ? 1 - 0.5 * v * ((1 - p) * (1 - p)) / 0.15
    : 0.075 * v + v * (p - 0.15);
  const x = lerp(x0, x1, clamp01(vt));
  // THE SKATE LAW — the phase reads the feet's real ground, not a clock
  const stride = Math.max(WALK_CYCLE_GROUND * 0.45, dist / cycles);
  // (F-AN3) THE STRIDE ENDS ON CONTACT. The gait's double-support poses sit
  // at ph 0.25 / 0.75 (walkPoseAt's contact dip); ph 0 is the passing pose
  // with one foot in the air — the old phase ended every walk there and
  // the standing pose snapped the foot to the floor (43px at the hook).
  const phase = ((Math.abs(x - x0) / stride) + 0.25) % 1;
  return { x, phase, walkMs };
}

// ── The sentence-driven host ────────────────────────────────────────────────
/** The gesture vocabulary a sentence can pull from (by register). */
const GESTURES: Record<string, string[]> = {
  neutral: ['neutral', 'counsel', 'presentR', 'presentL', 'explain', 'nod'],
  present: ['presentR', 'presentL', 'openArms', 'invite'],
  point: ['pointR', 'pointL'],
  weigh: ['weigh', 'wry', 'leanIn'],
  warm: ['warm', 'openArms', 'nod'],
  verdict: ['verdict', 'leanBack', 'plant'],
  count: ['count1', 'count2', 'count3', 'count4'],
  // (UPG-V2) THE SCRIPT REGISTERS. script-data.ts stages hosts with
  // presentR / pointR / leanIn / leanBack / bow / counsel / openArms —
  // none of which keyed a bank, so every sentence on those beats drew its
  // target from the neutral bank and the scripted gesture read ~once.
  presentR: ['presentR', 'presentL', 'openArms', 'invite', 'explain'],
  presentL: ['presentL', 'presentR', 'openArms', 'invite', 'explain'],
  pointR: ['pointR', 'presentR', 'counsel'],
  pointL: ['pointL', 'presentL', 'counsel'],
  leanIn: ['leanIn', 'weigh', 'wry'],
  leanBack: ['leanBack', 'verdict', 'wry'],
  bow: ['bow', 'warm', 'neutral'],
  counsel: ['counsel', 'presentR', 'presentL', 'weigh', 'explain'],
  openArms: ['openArms', 'presentR', 'presentL', 'warm'],
};

export interface PoseOpts {
  gesture?: string;
  speaking: boolean;
  sentenceId?: string;
  prevSentenceId?: string;
  sentenceT?: number;
  wordTimes?: number[];
  pointBias?: 'left' | 'right';
}

/**
 * poseAt — the living host. Blends: (1) the gesture cycle per sentence
 * (deterministic per sentence id), (2) the accent spring on word
 * onsets, (3) breathing + blink + a slow weight shift on long holds.
 */
/** (F-RG1) The live gesture blend (0..1) the pose system is holding at
 *  beat-local time t — the same cycle + amplitude poseAt uses. Scenes read
 *  it to ramp a hand target in as the presenting gesture rises, instead of
 *  switching the target on the frame the hand glyph changes. */
export function gestureBlendAt(t: number, o: Pick<PoseOpts, 'speaking' | 'sentenceId' | 'wordTimes'>): { blend: number; amp: number } {
  const { cycleT, amp } = gestureClock(t, o);
  const c = cycleT;
  const env = c < 0.40 ? 0 : c < 0.72 ? easeInOutSine(clamp01((c - 0.40) / 0.32)) : c < 0.80 ? 1 : 1 - easeInOutSine(clamp01((c - 0.80) / 0.20));
  return { blend: env * amp, amp };
}
/** (F-RG1) ONE GESTURE CLOCK. The cycle used to switch 3400ms ↔ 5200ms the
 *  instant `speaking` flipped, so the envelope jumped mid-gesture at every
 * pause between words (a 4-5° one-frame lean spike on the host hold). The
 *  clock is now constant; the pause shows as a smaller gesture, eased on
 *  the word clock (full amplitude while words land, 55% after 1.6s quiet). */
function gestureClock(t: number, o: Pick<PoseOpts, 'sentenceId' | 'wordTimes'>): { cycleT: number; amp: number } {
  const cycle = 3400;
  let lastW = -1e9;
  for (const wt of o.wordTimes ?? []) if (wt <= t && wt > lastW) lastW = wt;
  const talkK = 1 - 0.7 * clamp01((t - lastW - 900) / 700); // idle gestures stay small (30%): the pause used to freeze the cycle instead
  return { cycleT: (((t % cycle) + cycle) % cycle) / cycle, amp: (0.7 + 0.3 * hash01(hashStr(o.sentenceId ?? 'idle') * 3.1)) * talkK };
}

export function poseAt(t: number, o: PoseOpts): Pose {
  const base = POSES[o.gesture && POSES[o.gesture] ? o.gesture : 'neutral'];
  const speaking = o.speaking;
  // (FIX-F9) THE GESTURE CLOCK SPEEDS UP. The old 4.6s cycle spent 72%
  // of its time NEAR-STILL — a mannequin with a 1.3s blink of life. The
  // cycle re-stages every 3.4s while speaking (5.2s idle) and the blend
  // now owns 60% of the cycle (was 28%): the figure is mid-gesture far
  // more often than it is parked.
  const cycle = 3400; // (F-RG1) one clock — see gestureClock
  // the per-sentence gesture target (deterministic per sentence)
  const pickFor = (id: string): { target: Pose; amp: number } => {
    const bank = GESTURES[o.gesture ?? 'neutral'] ?? GESTURES.neutral;
    const h = hashStr(id);
    let pick = bank[Math.floor(h * bank.length) % bank.length];
    // (UPG-F03b) A TARGET NEVER SITS ON ITS OWN BASE. When the hash lands
    // the sentence on the same pose as its base register, the whole cycle
    // blends base -> base and the hold freezes (measured on c0-host-a:
    // four cells, zero pose delta). Advance one bank step in that case —
    // deterministic, hash-keyed — so every sentence re-stages.
    if (pick === o.gesture && bank.length > 1) {
      pick = bank[(Math.floor(h * bank.length) + 1) % bank.length];
    }
    // mirror point gestures by bias
    const biased = pick === 'pointR' && o.pointBias === 'left' ? 'pointL'
      : pick === 'pointL' && o.pointBias === 'right' ? 'pointR' : pick;
    return { target: POSES[biased] ?? base, amp: 0.7 + 0.3 * hash01(hashStr(id) * 3.1) };
  };
  // (F-RG1 / F-RG3) THE SENTENCE BOUNDARY IS A CROSS-FADE, NOT A SWITCH.
  // The gesture target is re-picked per sentence; the old code swapped it
  // in one frame while the cycle blend was mid-gesture, so every sentence
  // onset snapped the hand 30-140px (the reviewer's "instant gesture
  // attack"). The new target now eases in over 380ms from the pose the
  // previous sentence was actually holding. Between sentences (the ~80ms
  // before a beat's first line) the previous sentence keeps holding.
  const talkK = gestureClock(t, o).amp / (0.7 + 0.3 * hash01(hashStr(o.sentenceId ?? 'idle') * 3.1)); // the pause factor, 0.55..1
  let target = base;
  let amp = talkK;
  let prevTarget = base;
  let prevAmp = talkK;
  {
    const curId = o.sentenceId ?? o.prevSentenceId;
    if (curId) {
      const cur = pickFor(curId);
      target = cur.target; amp = cur.amp * talkK;
      const pv = o.sentenceId && o.prevSentenceId && o.prevSentenceId !== o.sentenceId ? pickFor(o.prevSentenceId) : cur;
      prevTarget = pv.target; prevAmp = pv.amp * talkK;
    }
  }
  const switchK = o.sentenceT !== undefined && o.sentenceT >= 0 ? easeInOutSine(clamp01(o.sentenceT / 380)) : 1;
  // the cycle blend: the host drifts between the base and the target on
  // the sentence clock (a slow, deliberate re-staging, never a twitch)
  const cycleT = (t % cycle) / cycle;
  // GESTURE ENVELOPE — rise 40%→72% of the cycle, hold to 80%, release
  // 80%→100%. The old blend climbed to 1 and jumped back to 0 at the
  // wrap (a one-frame pose snap every cycle).
  const gestureEnv = (c: number): number => {
    if (c < 0.40) return 0;
    if (c < 0.72) return easeInOutSine(clamp01((c - 0.40) / 0.32));
    if (c < 0.80) return 1;
    return 1 - easeInOutSine(clamp01((c - 0.80) / 0.20));
  };
  // the per-sentence amplitude is a constant from the sentence hash (the
  // old drift() was fed milliseconds and flipped every frame)
  const blend = gestureEnv(cycleT) * amp;
  const staged = (tgt: Pose, ampK: number) => blendPose(base, tgt, gestureEnv(cycleT) * ampK);
  let pose = switchK >= 1 ? staged(target, amp) : blendPose(staged(prevTarget, prevAmp), staged(target, amp), switchK);
  // the body-level terms below read the gesture's direction: cross-faded too
  target = switchK >= 1 ? target : blendPose(prevTarget, target, switchK);
  // (U16) the head-lag: the head follows the torso a beat late — the
  // gesture blend for the head runs on t−70ms, so during every blend the
  // tilt and yaw trail the shoulders, then catch up. Weight at the neck.
  const blendLag = gestureEnv((((t - 70) % cycle) + cycle) % cycle / cycle) * amp;
  if (Math.abs(blendLag - blend) > 0.005) {
    const headPose = blendPose(base, target, blendLag);
    pose = { ...pose, headTilt: headPose.headTilt, headYaw: headPose.headYaw };
  }
  // ── the anticipation (B5 + B28): the pre-gesture coil. The old cut
  // dipped lean by 0.26×dLean and the root by 1.8px in a 120ms window —
  // invisible at rig 2.6+ under the 4.2px breathing sine running on top
  // of it. The classic anticipation the panel asked for was CODED but
  // could not be SEEN. The coil now runs a 260ms window and sinks the
  // root 7.5px (nearly 2× the breath), counter-leans 0.72×dLean, drops
  // the shoulder 6.5px and nods the head — a real weight-shift wind-up
  // the eye reads at any rig, then the gesture springs out of it.
  const preWin = 260 / cycle;
  if (cycleT > 0.40 - preWin && cycleT < 0.52) {
    const preP = cycleT < 0.40
      ? easeInOutSine(clamp01((cycleT - (0.40 - preWin)) / preWin))
      : 1 - easeInOutSine(clamp01((cycleT - 0.40) / 0.12));
    const dLean = target.lean - base.lean;
    pose = {
      ...pose,
      lean: pose.lean - dLean * 0.72 * preP,
      rootY: pose.rootY + 7.5 * preP,
      shoulderDrop: pose.shoulderDrop - 6.5 * preP,
      headTilt: pose.headTilt - 4.6 * preP * Math.sign(dLean || 1),
    };
  }
  // ── the follow-through settle (B5): as the gesture lands, the body
  // overshoots the target slightly and eases back — motion carries.
  if (cycleT >= 0.40 && cycleT < 0.80) {
    // the overshoot rides the RISE of the envelope only (peaks at 78% of the rise)
    const rise = clamp01((cycleT - 0.40) / 0.32);
    const over = Math.sin(clamp01((rise - 0.55) / 0.45) * Math.PI) * 0.22 * amp;
    const dLean = target.lean - base.lean;
    pose = {
      ...pose,
      lean: pose.lean + dLean * over,
      headYaw: pose.headYaw + (target.headYaw - base.headYaw) * over,
    };
  }
  // the accent spring on content-word onsets (B5: the old 2.5° lean was
  // invisible at rig scale 3.1 — the strike now reads on the body)
  // (U21) above the perception floor at the data rigs: accent lean boost
  // 4.8° → 7°, brow raise 0.16 → 0.28 — the narrator visibly REACTS to
  // his own sentence instead of idling through it
  // (FIX-F9) and ABOVE THE ONE-SECOND READ: 7° → 11° lean, brow 0.28 →
  // 0.44, yaw 2.6° → 3.4°, root lift 2.4 → 3.4px — a word strike now
  // moves the figure ≥6px at data rigs (the old pass moved ~2px, under
  // the phone-motion floor the market's channels clear every second).
  // (U2 / F-28) THE STRIKE CARRIES. 6px at data rigs still read as
  // micro-motion — "voiceover over an illustration". The strike's
  // visible class doubles: the root lift 3.4 → 6.4px, the yaw 3.4 →
  // 4.8°, the brow 0.44 → 0.52, and the near arm gains a 9° swing on
  // the strike (the gesture answers its own word). The lean CAP STAYS
  // at ±9° — the D10 balance law holds; the added amplitude lives in
  // the limbs and the root, where weight reads.
  // (F-RG1) THE ACCENT READS THE WORD CLOCK, NOT THE POSE LEAD. Callers
  // run this pose 200ms ahead of the beat (poseAt(t + 200)), while the
  // director lists a word only from 80ms before its onset — so every word
  // entered the list already 120ms "old" and its pulse began at ~half
  // amplitude: a one-frame 4-5° lean spike at each content word.
  const acc = accentPulse(t - 200, o.wordTimes ?? []);
  if (acc > 0.01) {
    // (D10) THE STRIKE NEVER TILTS THE FIGURE. The boost ADDED 11° on top
    // of the base pose's own lean (presentR/counsel already carry 2-8°),
    // so strike frames stacked to 13-14° — energy that read as losing
    // balance ("a leaning tower of pose adjustments"). The COMBINED lean
    // now caps at ±9°: the strike keeps its ≥6px motion floor (the
    // FIX-F9 law) but the body stays inside the human lean band.
    // (F-RG1) 8° / 7° over the eased 240ms rise: the strike still moves
    // the figure ≥6px at every rig, at ≤ ~0.2× per frame instead of 0.275×.
    const rawLean = pose.lean + 8 * acc * (pose.rHand !== 'rest' ? 1 : -0.6);
    const leanBoost = Math.max(-9, Math.min(9, rawLean));
    pose = {
      ...pose,
      lean: leanBoost,
      headYaw: pose.headYaw + 4.8 * acc,
      browRaise: Math.min(1, pose.browRaise + 0.52 * acc),
      rootY: pose.rootY - 6.4 * acc,
      rAU: pose.rAU + 7 * acc * (pose.rHand !== 'rest' ? 1 : 0),
    };
  }
  // (U21) the sentence-boundary re-point: the gesture target fires ON
  // each sentence onset over the first 700ms — the cane/hand re-stages
  // with his own sentence, every boundary, not on the slow idle cycle
  if (o.sentenceId && o.sentenceT !== undefined && o.sentenceT >= 0 && o.sentenceT < 700) {
    const onsetBlend = easeOutCubic(clamp01(o.sentenceT / 700)) * 0.85;
    pose = blendPose(pose, target, onsetBlend);
  }
  // the living idle: breath, blink, the slow weight shift.
  // (D4) the old amplitudes — 1.7px breath, ±0.8° shift — were measured
  // SUB-PERCEPTUAL: 60% of frames had no readable motion at all. The
  // idle now sits above the perceptual floor while staying an idle.
  // (FIG-07 / MOTION FLOOR) the a7970f3 floor still measured ±4.2px of
  // breath on a 600px figure — the room's light pulses carried the hold
  // while the body idled. The idle amplitudes step up one visible class:
  // a ±6.4px breath, a ±3.2° weight shift, and a slow head drift — the
  // body moves at the cadence the room already had.
  const breath = breatheAt(t);
  pose.rootY += Math.sin((t / 3600) * Math.PI * 2) * 6.4;
  pose.lean += Math.sin((t / 5200) * Math.PI * 2 + 1.2) * 3.2;
  pose.shoulderDrop += Math.sin((t / 4400) * Math.PI * 2) * 3.2 * (breath - 0.5);
  pose.headTilt += Math.sin((t / 6100) * Math.PI * 2) * 1.1;
  if (!speaking) pose.lean += Math.sin((t / 8600) * Math.PI * 2) * 2.6;
  // (CA-2 / U8) THE LOWER BODY RE-WEIGHTS IN LONG HOLDS. The idle ran on
  // root-and-lean only — the legs stood mannequin-still for 20-40 s
  // stretches (44-51s, 188-228s strips): weight that never arrives reads
  // as a puppet. A slow 9 s shift now walks the stance: the carrying leg
  // straightens and re-toes, the resting knee softens, the pelvis lists
  // a step — the same grammar the walk uses, at idle cadence. 3-5° at
  // the knee is ~8-13px at the data rigs: visible, still a stance.
  {
    const shift = Math.sin((t / 9000) * Math.PI * 2);
    const carry = Math.max(0, shift);   // the forward leg carries on the positive half
    const restK = Math.max(0, -shift);  // the rear knee softens on the negative half
    pose.lLL += -2.6 * carry;
    pose.lToe += 3.2 * carry;
    pose.rLL += 4.2 * restK;
    pose.rToe += -3.0 * restK;
    pose.pelvisTilt += 2.6 * shift;
    pose.rLift += 1.4 * restK;
  }
  return pose;
}

/** Sentence-onset take: the double-take fires on the first accent of a
 *  sentence's first 600ms (driven by the scene on the twist beats). */
export function sentenceTake(pose: Pose, t: number, sentenceStartMs?: number): Pose {
  if (sentenceStartMs === undefined) return pose;
  const dt = t - sentenceStartMs;
  if (dt < 0 || dt > 700) return pose;
  const s = Math.sin(clamp01(dt / 700) * Math.PI);
  return {
    ...pose,
    headTilt: pose.headTilt + 3.4 * s,
    browRaise: Math.min(1, pose.browRaise + 0.2 * s),
    rootY: pose.rootY - 2 * s,
  };
}

// ── Poses for the second character (the Heir / the Skeptic) ─────────────────
export function heirPose(gesture: 'listen' | 'doubt' | 'eager' | 'leave' = 'listen'): Pose {
  switch (gesture) {
    case 'doubt':
      return POSE({ lean: -3, headTilt: -6, browAngle: 8, rAU: 20, rAL: 30, lAU: 24, lAL: 26, smile: 0, eyeR: 0.85, shoulderDrop: 5 });
    case 'eager':
      return POSE({ lean: 5, rAU: 62, rAL: 46, rHand: 'palm', browRaise: 0.4, smile: 0.32, lAU: 14, lAL: 10 });
    case 'leave':
      return POSE({ lean: -6, rLU: 30, rLL: 40, lLU: 8, lLL: 12, rAU: -8, rAL: 16, lAU: 20, lAL: 12, headYaw: 10, browAngle: 5 });
    case 'listen':
    default:
      return POSE({ lean: 0, rAU: 12, rAL: 10, lAU: 14, lAL: 8, headTilt: 2, smile: 0.12 });
  }
}
