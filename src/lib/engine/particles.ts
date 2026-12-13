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
        r: 1.2 + q * 2.6,
        vy: -(10 + q * 16),           // px/s upward
        vx: Math.sin(seed * 12.9898) * 6,
        a: 0.05 + v * 0.12,
        hue: PALETTE.key,
      };
    case 'coldAsh':
      return {
        seed,
        x: u * W,
        y: v * H,
        r: 1.0 + q * 2.0,
        vy: 8 + q * 12,               // sinking
        vx: Math.sin(seed * 4.898) * 4,
        a: 0.04 + v * 0.09,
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
        a: 0.045 + v * 0.08,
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
  const count = kind === 'lampFlare' ? 34 : 46;
  const mix = clamp01(groupAgeMs / 900);
  if (mix <= 0.001) return;
  ctx.save();
  for (let i = 0; i < Math.min(count, PARTICLE_CAP); i++) {
    const p = build(kind, W, H, seed * 100 + i + 1);
    const elapsed = t / 1000;
    const y = ((p.y + p.vy * elapsed) % (H + 120)) - 60;
    const yy = y < -60 ? y + H + 120 : y;
    const x = p.x + p.vx * Math.sin(elapsed * 0.5 + i * 1.7);
    const tw = 0.55 + 0.45 * Math.sin(elapsed * (0.6 + p.seed * 0.01 % 1) + i * 2.3);
    ctx.fillStyle = rgba(p.hue, p.a * mix * (0.5 + 0.5 * tw));
    ctx.beginPath();
    ctx.arc(x, yy, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
