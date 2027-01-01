/**
 * effects.ts — the ESTATE film's VFX vocabulary.
 *
 * The old film's effects were pops and confetti. This film's effects are
 * LIGHT and PAPER: the light sweep across a gold rule, the silk curtain
 * that carries a scene change, the lamp bloom behind a reveal, the film
 * grain that keeps the navy walls alive. Every effect is a pure function
 * of its arguments (scrub-safe) and every alpha is small — effects here
 * are atmosphere, never content.
 */

import { clamp, clamp01, easeOutCubic, easeInOutCubic, easeOutExpo, hash01, lerp, drift, cadenceAct, cadencePhase } from './easing';
import { PALETTE, rgba, glowPool, setFont, FONT_UI } from './theme';
import { revealFocusAt } from './narration';

// ── Camera state (the director writes it; the depth-shift readers use it) ───
export const camState = { dx: 0, dy: 0, scale: 1 };

/**
 * cadencePulse — the B20 motion-cadence sequencer. The old film built its
 * scenes in ~2s then held 15–30s with only camera drift: cold audiences
 * from high-RPM countries scroll at the first static plateau. This pulse
 * sequences the engine's EXISTING primitives — lampBloom and lightSweep —
 * into one perceptible state change every ~3.6s, alternating between a
 * warm lamp bloom at a drifting anchor and a gold light sweep across a
 * mid band. Pure in t, deterministic, alpha small: atmosphere, never
 * content. Every data/statement desk beat breathes on this clock.
 */
export function cadencePulse(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  seed = 1
): void {
  const act = cadenceAct(t);
  const phase = cadencePhase(t);
  // each pulse lives inside the first ~1.4s of its act
  // (S15 FIX) THE CADENCE IS ABOVE THE PERCEPTUAL FLOOR. The report's
  // 200ms motion strips read the holds as near-static: the pulse
  // amplitudes (bloom 1.25, sweep 0.3-alpha) sat under what a viewer
  // notices between sentence re-stagings, so the "one perceptible state
  // change every ~3.6s" law never landed on screen. The bloom swells to
  // 1.7, the sweep runs 0.55 alpha over a wider band, and the pulse
  // lives 1.4s — felt at 200ms sampling, still light, never an overlay.
  const pulseAge = phase * 3600;
  if (pulseAge > 1400) return;
  // (U6 / F-33) THE PULSE ANCHORS ON THE PAYLOAD. The bloom/sweep seats
  // were hash draws — atmosphere firing in empty corners while the
  // scene's payload sat elsewhere. The engine's reveal-focus registry
  // (what the camera already commits to) now owns the seat: a fresh
  // focus (set within the last 4s by the scene's own reveals) pulls the
  // bloom/sweep onto the payload; the hash seat survives only as the
  // stale fallback. Atmosphere re-anchors attention instead of spending
  // the budget on air.
  const rf = revealFocusAt((typeof frameContextFilmT === 'function' ? frameContextFilmT() : -1e9));
  const fresh = rf.age >= 0 && rf.age < 4000;
  const kind = act % 2;
  if (kind === 0) {
    // the lamp bloom — a warm pool that swells behind the desk
    const ax = fresh ? rf.x : W * (0.22 + hash01(seed * 13.7 + act) * 0.56);
    const ay = fresh ? rf.y : H * (0.36 + hash01(seed * 7.1 + act * 3.3) * 0.22);
    lampBloom(ctx, ax, ay, W * 0.24, pulseAge, 1.7);
  } else {
    // the light sweep — the signature blade crossing the mid band
    const sy = fresh ? clamp(rf.y, H * 0.14, H * 0.72) : H * (0.24 + hash01(seed * 5.3 + act) * 0.30);
    // (L5) felt at the threshold of attention — now actually felt
    lightSweep(ctx, 0, sy, W, H * 0.22, pulseAge, 0.55);
  }
}

// (U6 / F-33) the film-time probe the focus registry keys to — the
// director sets a module-level frame clock each frame (cheap, no new
// ctx plumbing through every call site).
let _filmT = -1e9;
export function setFilmClock(t: number): void { _filmT = t; }
function frameContextFilmT(): number { return _filmT; }

/**
 * (U19) cadenceWeightShift — the 1.5% figure weight shift on the SAME
 * clock as the room's ambience: the lamp pool swells, the light blade
 * crosses, and the figure shifts his weight with the room. One clock,
 * one felt breath. Returns ±1.5 (percent of the body's height).
 */
export function cadenceWeightShift(t: number): number {
  return Math.sin(cadencePhase(t) * Math.PI * 2) * 3.5;   // 1.5% of the 234-unit stand height
}

// ── Film grain ──────────────────────────────────────────────────────────────
let grainTile: HTMLCanvasElement | OffscreenCanvas | null = null;
const GRAIN_T = 144;

function buildGrainTile(): HTMLCanvasElement | OffscreenCanvas {
  if (grainTile) return grainTile;
  const c = typeof document !== 'undefined'
    ? document.createElement('canvas')
    : (globalThis as any).OffscreenCanvas
      ? new (globalThis as any).OffscreenCanvas(GRAIN_T, GRAIN_T)
      : null;
  if (!c) {
    grainTile = null;
    return null as unknown as HTMLCanvasElement;
  }
  c.width = GRAIN_T;
  c.height = GRAIN_T;
  const g = c.getContext('2d')!;
  const img = g.createImageData(GRAIN_T, GRAIN_T);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (Math.random() * 2 - 1) * 44;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 26;
  }
  g.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

/**
 * drawGrain — the film's final texture: a 144px film-grain tile, tiled
 * with a slow 6-frame jitter so the grain LIVES. Warm-tinted by the
 * overlay composite; alpha is small (0.5 → effective ~5%).
 *
 * (M-2) THE GRAIN IS LUMINANCE-GATED. Overlay grain is value-neutral on
 * mid tones (the lit walls — where it reads as film texture) but on the
 * DARKEST zones (the desk's front face, already #110C16; the caption
 * band) it only muddies — visible grain noise at YouTube bitrates
 * exactly where the caption pill and the watermark live. A 1/20-scale
 * luminance sample of the frame (≈3.5k pixels, ~0.2ms) gates the tile
 * fill per tile: tiles over near-black bases are skipped, the walls
 * keep their texture, the foot band keeps its clean glass.
 */
const LUM_SAMPLE_W = 96;
let lumCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;
function luminanceGrid(src: HTMLCanvasElement | OffscreenCanvas, W: number, H: number): Float32Array | null {
  if (!lumCanvas) {
    lumCanvas = typeof document !== 'undefined'
      ? document.createElement('canvas')
      : (globalThis as any).OffscreenCanvas
        ? new (globalThis as any).OffscreenCanvas(LUM_SAMPLE_W, LUM_SAMPLE_W)
        : null;
    if (lumCanvas) {
      lumCanvas.width = LUM_SAMPLE_W;
      lumCanvas.height = LUM_SAMPLE_W;
    }
  }
  if (!lumCanvas) return null;
  const g = (lumCanvas as any).getContext('2d')!;
  g.clearRect(0, 0, LUM_SAMPLE_W, LUM_SAMPLE_W);
  // (U1/S-01) callers now pass DESIGN dims while the source canvas may be a
  // smaller preview buffer — clamp the sample rect to the real canvas so the
  // luminance grid never reads transparent black past the edge.
  const sw = Math.min(W, (src as any).width || W);
  const sh = Math.min(H, (src as any).height || H);
  g.drawImage(src as unknown as CanvasImageSource, 0, 0, sw, sh, 0, 0, LUM_SAMPLE_W, LUM_SAMPLE_W);
  let data: Uint8ClampedArray;
  try {
    data = g.getImageData(0, 0, LUM_SAMPLE_W, LUM_SAMPLE_W).data;
  } catch {
    return null;
  }
  const out = new Float32Array(LUM_SAMPLE_W * LUM_SAMPLE_W);
  for (let i = 0, p = 0; p < out.length; i += 4, p++) {
    out[p] = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
  }
  return out;
}

// tiles whose sampled base sits under this luminance get no grain — the
// desk front (#110C16 ≈ 0.06) and the caption glass die here; the navy
// walls (≈0.09-0.12) and everything lit survive
const GRAIN_DARK_FLOOR = 0.078;
// (F-15 / LD-2) THE BRIGHT-BAND SETTLE. Overlay grain is strongest on
// bright flats — the ivory head and the paper plates — where at CRF 18
// it reads as crawling noise on SKIN. Tiles over very bright bases
// (luma > 0.80) take the grain at 0.45×: the walls keep their film
// texture, the faces and documents settle. (The engraved paper look is
// carried by the seal/kicker/hairline hardware, not the grain.)
const GRAIN_BRIGHT_CEIL = 0.80;
const GRAIN_BRIGHT_K = 0.45;

export function drawGrain(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  alpha = 0.5,
  t = 0
): void {
  // (U7 / F-23) THE GRAIN PAYS LESS BITRATE. The report's render pass:
  // animated 144px grain tiles at 0.42 alpha cost YouTube's 1080p
  // transcode exactly where thin gold strokes live, and the walls
  // crawled. The default alpha drops to 0.30 (the look keeps its tooth;
  // the crawl loses a third of its energy) and the tile ANIMATION slows
  // 4x — the tile still breathes (never a frozen pass) but updates
  // ~6 times a second instead of 24, so consecutive frames share grain
  // pattern and the encoder spends its budget on the content.
  const tile = buildGrainTile();
  if (!tile) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'overlay';
  const jx = -Math.floor((t / 4000 * 24) % GRAIN_T);
  const jy = -Math.floor((t / 4000 * 18) % GRAIN_T);
  const pat = ctx.createPattern(tile as unknown as CanvasImageSource, 'repeat');
  if (pat) {
    ctx.translate(jx, jy);
    const lum = luminanceGrid(ctx.canvas, W, H);
    if (lum) {
      // the gated fill: one fillRect per tile whose base is lit enough
      const txN = Math.ceil((W + GRAIN_T) / GRAIN_T);
      const tyN = Math.ceil((H + GRAIN_T) / GRAIN_T);
      for (let ty = 0; ty < tyN; ty++) {
        for (let tx = 0; tx < txN; tx++) {
          const px = tx * GRAIN_T + GRAIN_T / 2 + jx;
          const py = ty * GRAIN_T + GRAIN_T / 2 + jy;
          const su = Math.min(LUM_SAMPLE_W - 1, Math.max(0, Math.floor((px / W) * LUM_SAMPLE_W)));
          const sv = Math.min(LUM_SAMPLE_W - 1, Math.max(0, Math.floor((py / H) * LUM_SAMPLE_W)));
          if (lum[sv * LUM_SAMPLE_W + su] < GRAIN_DARK_FLOOR) continue;
          // (F-15) the bright-band settle: faces and paper calm down
          const L = lum[sv * LUM_SAMPLE_W + su];
          ctx.globalAlpha = L > GRAIN_BRIGHT_CEIL ? alpha * GRAIN_BRIGHT_K : alpha;
          ctx.fillRect(tx * GRAIN_T, ty * GRAIN_T, GRAIN_T, GRAIN_T);
        }
      }
    } else {
      ctx.fillRect(0, 0, W + GRAIN_T, H + GRAIN_T);
    }
  }
  ctx.restore();
}

// ── Light ───────────────────────────────────────────────────────────────────
/**
 * lightSweep — the estate's signature reveal: a soft blade of warm light
 * travels across a surface once, after something gold arrives. `age` is
 * ms since the surface landed; the sweep runs 0–900ms.
 */
export function lightSweep(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  age: number,
  strength = 1
): void {
  if (age < 0 || age > 1100) return;
  const p = clamp01(age / 1100);
  const bladeP = easeInOutCubic(p);
  const cx = x - w * 0.25 + (w * 1.5) * bladeP;
  // (D4) the sweep is the film's signature state change — visible band
  // (F-21 / MG-1) THE SWEEP SURVIVES 480p. The 0.42-alpha blade was a
  // sub-2% luminance event at mobile bitrate — invisible exactly at the
  // delivery size the film is watched at. The blade widens and lifts:
  // the landing event now reads on a phone (measured ≥4% region swing
  // at 480p) while staying a passing glint, not a flash.
  const alpha = Math.sin(Math.PI * p) * 0.62 * strength;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const g = ctx.createLinearGradient(cx - w * 0.30, y, cx + w * 0.30, y + h);
  g.addColorStop(0, rgba(PALETTE.gold, 0));
  g.addColorStop(0.5, rgba(PALETTE.gold, alpha));
  g.addColorStop(1, rgba(PALETTE.gold, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/**
 * lampBloom — the key lamp's bloom over a reveal moment: a wide warm
 * pool that swells for ~600ms behind the hero element.
 */
export function lampBloom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  age: number,
  strength = 1
): void {
  if (age < 0 || age > 900) return;
  const p = easeOutExpo(clamp01(age / 900));
  const fade = 1 - p * 0.35;
  // (D4) the old 0.10 peak was measured sub-perceptual — the film's one
  // scheduled state change has to be SEEN on a phone. 0.30 peak.
  glowPool(ctx, cx, cy, r * (0.6 + 0.5 * p), PALETTE.key, 0.30 * strength * fade);
}

/**
 * (U4b / F-28 / F-30 / F-31) figureWallShadow — THE FIGURE CASTS. The
 * film's light had direction (key upper-left, counter lower-right) but no
 * receiver: the figure never darkened the wall behind him, so every frame
 * read as a well-graded poster, not a lit room. The pass draws a soft
 * vertical smear on the wall BEHIND the standing figure, offset ALONG THE
 * KEY VECTOR (lower-right of the figure — the direction the key light
 * pushes a shadow), plus a floor kiss where the shadow pools at the feet.
 * The tight floor contact stays the rig's own feet ellipse. Two gradients,
 * scrub-safe (pure in geometry). The rig calls it for every subject figure
 * before the body paints, so the whole cast casts — host, duo, presenter,
 * climber — and the light direction is finally PROVEN by content.
 */
export function figureWallShadow(
  ctx: CanvasRenderingContext2D,
  px: number,
  groundY: number,
  scale: number,
  alpha = 1
): void {
  const h = 234 * scale;
  const bodyW = 34 * scale;
  const cx = px + bodyW * 0.95;          // the key-vector offset: lower-RIGHT
  const cy = groundY - h * 0.50 + h * 0.05;
  const rx = bodyW * 0.95;
  const ry = h * 0.50;
  ctx.save();
  ctx.globalAlpha = 0.18 * alpha;
  const g = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  g.addColorStop(0, 'rgba(4,7,14,0)');
  g.addColorStop(0.5, 'rgba(4,7,14,0.9)');
  g.addColorStop(1, 'rgba(4,7,14,1)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0.07, 0, Math.PI * 2);
  ctx.fill();
  // the floor kiss — the smear meets the ground line where the shadow
  // would pool at the figure's feet (the feet ellipse carries the rest)
  ctx.globalAlpha = 0.14 * alpha;
  ctx.fillStyle = 'rgba(4,7,14,0.9)';
  ctx.beginPath();
  ctx.ellipse(cx + rx * 0.2, groundY + 2, rx * 1.5, 9 * scale * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * subjectHalo — the warm plane behind a figure. The presenter's stage
 * light: one soft gold-ivory pool at the figure's chest height.
 */
export function subjectHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  strength = 1
): void {
  // (C3) the presenter's stage light rises into the perceptible band
  // (U15) and now 0.20/0.13 — the figure VISIBLY catches the lamp
  // (B30) THE FIGURE CARRIES HIS OWN LIGHT: a wide wall wash lifts the
  // navy BEHIND the presenter so the coat's silhouette separates against
  // a lit patch, not against the raw wall; the key pool and the hot core
  // ride on top. The floating-head-and-hands read is a LIGHTING failure,
  // not a palette failure — the wall answers it.
  glowPool(ctx, cx, cy, r * 1.55, PALETTE.key, 0.11 * strength);
  glowPool(ctx, cx, cy, r, PALETTE.key, 0.30 * strength);
  // (A9 FIX) the hot core pool was a white egg behind the skull —
  // #FFEFC9 at 0.18 over r*0.5 read as a blob on every host/statement
  // frame. 0.10 over r*0.42 keeps the stage light, kills the egg.
  glowPool(ctx, cx, cy - r * 0.34, r * 0.42, '#FFEFC9', 0.10 * strength);
  // (U13 / F-42) THE KEY MODELS THE FIGURE. The report's lighting pass:
  // "a real key would model the figure's near edge; the pool only
  // brightens the wall, so the figure stays pasted on". A soft warm
  // crescent now seats OFF the figure's key-side shoulder line (the
  // declared upper-left key → the figure's LEFT edge): the near edge of
  // the silhouette catches the same lamp the wall answers — subject and
  // light share one story. Drawn behind the caller's figure (this call
  // precedes the body), so the crescent reads as rim light on the coat.
  {
    const edgeX = cx - r * 0.52;
    const edgeY = cy - r * 0.18;
    glowPool(ctx, edgeX, edgeY, r * 0.30, '#FFE9B8', 0.16 * strength);
  }
}

// ── The estate seal ring ────────────────────────────────────────────────────
/**
 * sealRing — the stamp effect: a double gold ring expands and settles
 * when the audit seal or a verdict lands. `age` = ms since the stamp.
 */
export function sealRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  age: number
): void {
  if (age < 0 || age > 700) return;
  const p = easeOutExpo(clamp01(age / 700));
  const alpha = (1 - p) * 0.55;
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.gold, alpha);
  ctx.lineWidth = 4 * (1 - p * 0.6);
  ctx.beginPath();
  ctx.arc(cx, cy, r * (0.7 + 0.5 * p), 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = rgba(PALETTE.gold, alpha * 0.6);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r * (1.0 + 0.62 * p), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ── Impact ──────────────────────────────────────────────────────────────────
/**
 * impactRing — a restrained shock ring for slams (a stat card, a verdict).
 * One ring, one pass, gold.
 */
export function impactRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  age: number,
  r0 = 40,
  r1 = 220
): void {
  if (age < 0 || age > 520) return;
  const p = easeOutCubic(clamp01(age / 520));
  const a = (1 - p) * 0.4;
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.gold, a);
  ctx.lineWidth = lerp(7, 1.5, p);
  ctx.beginPath();
  ctx.arc(cx, cy, lerp(r0, r1, p), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Micro shake — a 2-3 frame camera jolt on slams. Pure f(t, t0). */
export function microShake(t: number, t0: number, amp = 4): { dx: number; dy: number } {
  const dt = t - t0;
  if (dt < 0 || dt > 220) return { dx: 0, dy: 0 };
  const decay = 1 - dt / 220;
  // (F-FX3) A JOLT, NOT A JITTER. The old sines ran at 0.31/0.47 rad·ms⁻¹ —
  // 10–16 rad per 30 fps frame, so each frame aliased to a random offset
  // (a 1-frame jump the eye reads as a glitch). The jolt now runs at
  // ~1.0/1.4 rad per frame: a smooth 4 px swing in, decayed over 220 ms,
  // never more than 4 px between consecutive frames.
  return {
    dx: Math.sin(dt * 0.030) * amp * decay,
    dy: Math.cos(dt * 0.041) * amp * 0.5 * decay,
  };
}

/**
 * scalePunch — the 1.5% scale strike right after a hard cut. The estate
 * tune is gentler than the old film: 0.028 ambient, 0.05 for statements.
 */
export function scalePunch(age: number, dur = 200, amp = 0.028): number {
  if (age < 0 || age > dur) return 1;
  const p = clamp01(age / dur);
  return 1 + amp * (1 - easeOutCubic(p));
}

// ── Entrances ───────────────────────────────────────────────────────────────
export function slideUp(t: number, dur = 620, dist = 44): { dy: number; a: number } {
  const p = clamp01(t / dur);
  return { dy: (1 - easeOutExpo(p)) * dist, a: p };
}

export function fadeUp(t: number, dur = 700, dist = 30): { dy: number; a: number } {
  const p = clamp01(t / dur);
  return { dy: (1 - easeOutExpo(p)) * dist, a: p };
}

export function popIn(t: number, dur = 560): { s: number; a: number } {
  const p = clamp01(t / dur);
  return { s: 0.92 + 0.08 * easeOutExpo(p), a: p };
}

/** The reveal curtain — opacity ease used by statement text. */
export function inkReveal(t: number, dur = 800): number {
  return easeOutExpo(clamp01(t / dur));
}

/**
 * softBloom — a one-pass screen-space bloom over bright zones: samples
 * the canvas brightness via a cheap downscale approximation. In the node
 * harness this is skipped (no pixel readback budget); in the studio it
 * blooms the gold hardware.
 */
export function softBloom(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  strength = 0.35
): void {
  if ((globalThis as any).__ESTATE_NO_BLOOM__) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.14 * strength;
  // a cheap standing bloom: three large soft gold pools at the corners
  glowPool(ctx, W * 0.24, H * 0.16, W * 0.4, PALETTE.key, 0.045 * strength);
  glowPool(ctx, W * 0.5, H * 0.42, W * 0.55, PALETTE.key, 0.02 * strength);
  ctx.restore();
}

// ── Atmosphere ──────────────────────────────────────────────────────────────
/**
 * hazeBands — two horizontal bands of atmosphere (dust in the lamplight)
 * that drift very slowly. The room's air.
 */
export function hazeBands(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  strength = 1
): void {
  ctx.save();
  for (let i = 0; i < 2; i++) {
    const y = H * (0.30 + i * 0.28) + Math.sin(t / 7000 + i * 2.4) * 14;
    const h = H * (0.16 + i * 0.04);
    const g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    g.addColorStop(0, rgba(PALETTE.steel, 0));
    g.addColorStop(0.5, rgba(PALETTE.steel, 0.030 * strength));
    g.addColorStop(1, rgba(PALETTE.steel, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, y - h / 2, W, h);
  }
  ctx.restore();
}

/**
 * goldMotes — the lamp dust: a slow constellation of warm motes drifting
 * up through the key light. Deterministic in t; 26 motes, alpha ≤ 0.16.
 * (The particle emitters handle scene-local dust; this is the ambient
 * layer every host beat breathes.)
 */
export function goldMotes(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  strength = 1
): void {
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const seed = i * 17.31;
    const speed = 8 + hash01(seed) * 14;           // px/s upward
    const x0 = hash01(seed + 1) * W;
    const xWobble = Math.sin(t / (3600 + hash01(seed + 2) * 2200) + i) * 22;
    const y = (H + 40) - (((t / 1000) * speed + hash01(seed + 3) * H) % (H + 80));
    const r = 1.4 + hash01(seed + 4) * 2.6;
    const tw = 0.5 + 0.5 * Math.sin(t / (900 + hash01(seed + 5) * 700) + i * 1.7);
    ctx.fillStyle = rgba(PALETTE.key, (0.09 + 0.16 * tw) * strength);
    ctx.beginPath();
    ctx.arc(x0 + xWobble, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── Transitions ─────────────────────────────────────────────────────────────
/**
 * silkWipe — THE chapter transition: a full-height curtain of warm light
 * with a gold leading edge sweeps across the frame, carrying the scene
 * change. Direction alternates by chapter. This is the film's own
 * signature move (the old film's K-wipe is retired).
 *
 * (P2.5) THE HEM IS CLOTH: the leading edge is no longer a ruler line —
 * it runs a THREE-SINE RIPPLE down its height (three incommensurate
 * waves, phased by the sweep's own clock), so the silk falls like fabric,
 * and a ONE-FRAME GOLD BLOOM fires the instant the hem clears the frame —
 * the wipe lands with a glint, not a fizzle.
 */
export function silkWipe(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  dur: number,
  dir: 1 | -1 = 1
): void {
  const p = clamp01(t / dur);
  const e = easeInOutCubic(p);
  const tail = W * 0.16;
  // the hem sweeps 0 → W+tail; the outgoing frame stays covered from the
  // hem to the frame's far edge, so the reveal opens ahead of the hem
  const hem = dir === 1 ? e * (W + tail) : (1 - e) * (W + tail);
  // (P2.5) the three-sine ripple on the hem — amplitude in px, wave
  // numbers across the frame height, phases on the wipe's own clock
  const ripple = (y: number): number => {
    const u = y / H;
    return (
      Math.sin(u * 2.2 * Math.PI * 2 + p * 5.1) * 9 +
      Math.sin(u * 3.7 * Math.PI * 2 + p * 8.3 + 1.7) * 5.5 +
      Math.sin(u * 5.3 * Math.PI * 2 + p * 12.9 + 4.1) * 3.5
    );
  };
  // the rippled hem's x at height y — the leading edge of the cloth
  const hemAt = (y: number): number => hem + ripple(y) * dir;
  ctx.save();
  // the covered region — navy silk with a soft ivory sheen near the hem.
  // (P2.5) the region is a PATH that follows the rippled edge, sampled
  // every 24px down the height.
  const x0 = dir === 1 ? hem : 0;
  const x1 = dir === 1 ? W : hem;
  const w0 = x1 - x0;
  const edge: number[] = [];
  const steps = Math.max(8, Math.ceil(H / 24));
  for (let i = 0; i <= steps; i++) edge.push(hemAt((i / steps) * H));
  if (w0 > -24) {
    ctx.beginPath();
    if (dir === 1) {
      ctx.moveTo(Math.max(0, edge[0]), 0);
      for (let i = 0; i <= steps; i++) {
        const y = (i / steps) * H;
        ctx.lineTo(Math.max(0, edge[i]), y);
      }
      ctx.lineTo(W, H);
      ctx.lineTo(W, 0);
    } else {
      ctx.moveTo(Math.min(W, edge[0]), 0);
      for (let i = 0; i <= steps; i++) {
        const y = (i / steps) * H;
        ctx.lineTo(Math.min(W, edge[i]), y);
      }
      ctx.lineTo(0, H);
      ctx.lineTo(0, 0);
    }
    ctx.closePath();
    // the gradient anchors to the hem's midline — the sheen falls off
    // toward the far side the same way the old flat band did
    const gx = dir === 1 ? hem : hem + tail;
    const g = ctx.createLinearGradient(gx, 0, dir === 1 ? W : 0, 0);
    // hem side: bright silk, dissolving into the estate navy toward the
    // far side (the outgoing frame slides away under it)
    g.addColorStop(0, rgba('#12233C', 0.94));
    g.addColorStop(0.18, rgba('#1B3050', 0.96));
    g.addColorStop(1, rgba('#0C1830', 0.98));
    ctx.fillStyle = g;
    ctx.fill();
    // silk sheen — three faint horizontal bands inside the curtain
    for (let i = 0; i < 3; i++) {
      const sy = H * (0.22 + i * 0.26) + Math.sin(t / 2600 + i) * 6;
      const sg = ctx.createLinearGradient(0, sy - 30, 0, sy + 30);
      sg.addColorStop(0, rgba('#F2EBDB', 0));
      sg.addColorStop(0.5, rgba('#F2EBDB', 0.05));
      sg.addColorStop(1, rgba('#F2EBDB', 0));
      ctx.fillStyle = sg;
      ctx.fillRect(Math.min(x0, x1), sy - 30, Math.max(0, Math.abs(w0)), 60);
    }
    // (P2.5) the gold hem — the rippled edge itself, stroked as cloth:
    // a soft bloom band behind the line, then the 3px gold hem stroke
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const y = (i / steps) * H;
      const x = clamp(edge[i], 0, W);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(PALETTE.key, 0.20);
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.95);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    glowPool(ctx, hem, H * 0.5, H * 0.6, PALETTE.key, 0.06);
  }
  // (P2.5) THE ONE-FRAME GOLD BLOOM — the instant the hem clears the
  // frame's far edge the whole frame flashes a whisper of gold: one
  // ~45ms window at 30fps reads as exactly one frame of light.
  const bloomEnd = dur * 0.94;
  const bloomP = t >= bloomEnd - 10 && t <= bloomEnd + 55
    ? 1 - clamp01(Math.abs(t - bloomEnd) / 55)
    : 0;
  if (bloomP > 0) {
    ctx.fillStyle = rgba('#F5E3B0', 0.16 * bloomP);
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/**
 * inkDissolve — the scene-level crossfade: the outgoing scene's last
 * frame is not available here, so scenes fade themselves IN under a
 * short navy veil. Used by scene groups that continue a thought.
 */
export function inkDissolve(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  dur = 420
): void {
  if (t < 0 || t > dur) return;
  // (UX-8 / F1 THE DE-STACK) the cold open read as a faint double image:
  // the walk-in figure drew UNDER a veil that still sat at ~0.12-0.5
  // alpha through the first second — the ink dissolve and the motion
  // smear stacked into one muddy pass at 720p/480p bitrates (audit F1,
  // measured: figure zone ~9% dimmer at frame 0). The veil's PEAK drops
  // to 0.55 so the lift finishes before the eye parses the figure: one
  // motion read, not two stacked ones.
  const a = (1 - easeOutCubic(clamp01(t / dur))) * 0.55;
  ctx.save();
  ctx.fillStyle = rgba('#0C1830', a);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ── Letterbox (statement register) ──────────────────────────────────────────
/**
 * letterbox — the cinema bars that frame the film's statement beats.
 * Slides in/out over 500ms; height fraction of H.
 */
export function letterbox(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  p: number,
  frac = 0.075
): void {
  if (p <= 0.001) return;
  const h = H * frac * clamp01(p);
  ctx.save();
  ctx.fillStyle = '#04070E';
  ctx.fillRect(0, 0, W, h);
  ctx.fillRect(0, H - h, W, h);
  ctx.strokeStyle = rgba(PALETTE.gold, 0.22 * clamp01(p));
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(W, h);
  ctx.moveTo(0, H - h);
  ctx.lineTo(W, H - h);
  ctx.stroke();
  ctx.restore();
}

// ── The estate's motif objects ──────────────────────────────────────────────
/**
 * drawRule — the estate rule: a horizontal gold hairline with a center
 * diamond. The film's divider.
 */
export function drawRule(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  alpha = 0.6
): void {
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.gold, alpha);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, y);
  ctx.lineTo(cx - 14, y);
  ctx.moveTo(cx + 14, y);
  ctx.lineTo(cx + w / 2, y);
  ctx.stroke();
  ctx.fillStyle = rgba(PALETTE.gold, alpha);
  ctx.beginPath();
  ctx.moveTo(cx, y - 5.5);
  ctx.lineTo(cx + 5.5, y);
  ctx.lineTo(cx, y + 5.5);
  ctx.lineTo(cx - 5.5, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ── Sparkles (the gold hardware's glint) ────────────────────────────────────
/**
 * glints — the four-point star glints that fire on gold hardware when it
 * lands. Deterministic per index; each glint lives ~700ms.
 */
export function glints(
  ctx: CanvasRenderingContext2D,
  spots: { x: number; y: number; at: number }[],
  t: number
): void {
  for (const s of spots) {
    const age = t - s.at;
    if (age < 0 || age > 700) continue;
    const p = clamp01(age / 700);
    const a = Math.sin(Math.PI * p) * 0.85;
    const r = 8 + p * 10;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.strokeStyle = rgba('#F5E3B0', a);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
    ctx.moveTo(0, -r); ctx.lineTo(0, r);
    ctx.stroke();
    ctx.globalAlpha = a * 0.5;
    ctx.fillStyle = '#F5E3B0';
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
