/**
 * particles.ts — the estate's atmosphere emitters.
 *
 * The old film's emitters threw confetti. This film breathes: gold dust
 * rising through the lamplight, cold ash sinking in the ledger chapters,
 * paper motes lifting on the case chapters. Cap is structural (140), and
 * every particle's position is a pure function of (t, seed) — scrub-safe.
 */

import { hash01, clamp01 } from './easing';
import { PALETTE, rgba } from './theme';
import { camState } from './effects';

export const PARTICLE_CAP = 140;

export type EmitterKind = 'goldDust' | 'coldAsh' | 'paperMotes' | 'lampFlare' | 'none';

/** The scene-family → emitter map (the director asks per beat). */
export function emitterKindFor(sceneType: string): EmitterKind {
  if (['bigText', 'stampCard', 'auditCard', 'quoteCard'].includes(sceneType)) return 'none';
  // (UPG-X11) every emitter list is registry-aligned: the old lists named
  // drawers that do not exist (caseFile, verdictTimeline, assetSplit,
  // surveyBars...), so their intended emitters silently fell through to
  // the goldDust default and most data beats never saw their particle kind.
  if (['host', 'duoCounsel', 'reckoning'].includes(sceneType)) return 'lampFlare';
  if (['endScreen', 'commentPrompt'].includes(sceneType)) return 'goldDust';
  if (['caseTimeline', 'h51Lock', 'poolGrid'].includes(sceneType)) return 'paperMotes';
  if (['statCards', 'gapBars', 'contrastColumns', 'readinessSplit', 'wealthRiver', 'treeCollapse', 'failureBars', 'citeCollapse', 'passRates'].includes(sceneType)) return 'coldAsh';
  return 'goldDust';
}

interface Particle {
  seed: number;
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  a: number;
  hue: string;
}

function build(
  kind: EmitterKind,
  W: number,
  H: number,
  seed: number
): Particle {
  const u = hash01(seed * 3.13);
  const v = hash01(seed * 7.71);
  const q = hash01(seed * 11.37);
  switch (kind) {
    case 'goldDust':
      return {
        seed,
        x: u * W,
        y: v * H,
        r: 2.0 + q * 1.8,             // (F-FX1) 2–4 px: visible at 1080p and after the 480p transcode
        vy: -(10 + q * 16),           // px/s upward
        vx: Math.sin(seed * 12.9898) * 6,
        a: 0.26 + v * 0.14,           // (F-FX1) 0.26–0.40 alpha (was 0.05–0.17: invisible)
        hue: PALETTE.key,
      };
    case 'coldAsh':
      return {
        seed,
        x: u * W,
        y: v * H,
        r: 2.0 + q * 1.6,
        vy: 8 + q * 12,               // sinking
        vx: Math.sin(seed * 4.898) * 4,
        a: 0.18 + v * 0.12,
        hue: PALETTE.steel,
      };
    case 'paperMotes':
      return {
        seed,
        x: u * W,
        y: v * H,
        r: 1.6 + q * 3.2,
        vy: -(6 + q * 10),
        vx: Math.cos(seed * 2.33) * 9,
        a: 0.06 + v * 0.06,          // (F-FX1) paper motes stay a hint (the gold dust carries the visibility law)
        hue: '#EFE7D3',
      };
    case 'lampFlare':
    default:
      return {
        seed,
        x: u * W,
        y: v * H * 0.7,
        r: 0.8 + q * 1.8,
        vy: -(14 + q * 20),
        vx: Math.sin(seed * 9.11) * 3,
        a: 0.03 + v * 0.07,
        hue: '#FFE9BE',
      };
  }
}

/**
 * drawParticles — the ambient layer between the scene and the lens.
 * Positions are pure functions of t: y(t) = y0 + vy·t wrapped in the
 * frame, x(t) = x0 + vx·sin. The mix eases in over the first 900ms of a
 * scene group so a cut never pops dust onto the frame.
 */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  kind: EmitterKind,
  seed = 7,
  groupAgeMs = 99999
): void {
  if (kind === 'none') return;
  // (U4a / F-27) THE ATMOSPHERE BECOMES REAL. The emitters ran 46 motes
  // at 0.04-0.13 alpha — across a 197-frame sweep not one mote survived
  // compression: the README sold "three adaptive audio emitters" and the
  // viewer saw none. On DATA beats (coldAsh / paperMotes — the scenes
  // where the frame is emptiest and the chrome-recede law already
  // whispers) the emitters run ~2.4× denser, ~2.4× hotter and ~1.25×
  // larger: the dust finally reads at 480p, on the beats that need it,
  // without touching the host beats' calm.
  const dense = kind === 'coldAsh' || kind === 'paperMotes';
  const count = kind === 'lampFlare' ? 34 : dense ? 110 : 46;
  // (U4a round 2) THE 480p BAR IS THE LAW. 2.4× still left the motes at
  // the edge of perception after the 480p downscale — the check measures
  // PLAYBACK scale, not design scale. Data beats run 3.4× the old alpha
  // and 1.55× the radius: the dust reads as clear specks at 480p on the
  // emptiest frames, without touching the host beats' calm.
  const alphaK = dense ? 3.4 : 1;
  const sizeK = dense ? 1.55 : 1;
  const mix = clamp01(groupAgeMs / 900);
  if (mix <= 0.001) return;
  ctx.save();
  for (let i = 0; i < Math.min(count, PARTICLE_CAP); i++) {
    const p = build(kind, W, H, seed * 100 + i + 1);
    const elapsed = t / 1000;
    const y = ((p.y + p.vy * elapsed) % (H + 120)) - 60;
    const yy = y < -60 ? y + H + 120 : y;
    // (U12 / F-39) THE MOTES LIVE IN THE ROOM. The dust ignored the
    // camera — same size and alpha at every push, a screen-space sticker
    // layer. Each mote now carries a DEPTH seed: the camera's push scales
    // near motes up and fades far motes, and the whole layer drifts
    // against the pan — air with parallax, not a decal.
    const depth = 0.35 + hash01(p.seed * 9.7) * 0.95;          // 0.35 far → 1.3 near
    const push = Math.max(0.2, camState.scale);
    const depthK = Math.pow(push, (depth - 0.8) * 1.6);        // near > 1, far < 1
    const x = p.x + p.vx * Math.sin(elapsed * 0.5 + i * 1.7) - camState.dx * (depth - 0.8) * 0.55;
    const tw = 0.55 + 0.45 * Math.sin(elapsed * (0.6 + p.seed * 0.01 % 1) + i * 2.3);
    ctx.fillStyle = rgba(p.hue, Math.min(0.5, p.a * alphaK) * mix * (0.65 + 0.35 * tw) * clamp01(0.4 + depthK * 0.6));
    ctx.beginPath();
    ctx.arc(x, yy, Math.max(0.4, p.r * sizeK * depthK), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
