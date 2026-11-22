/**
 * scenes-cast.ts — the presence rule (B19) made concrete.
 *
 * The old film's mascot appeared only in the host beats — roughly 25% of
 * the runtime — while every data and statement scene played to an empty
 * room. This module stages THE PRESENTER inside the data and statement
 * registers: the host stands at the desk's edge, in his own key light,
 * engaging the beat's content (pointAt — B1's discipline) with the
 * document in hand (B17: "the figure and one prop"). One shared staging
 * so the film reads as ONE man walking through ONE ledger.
 *
 * The figure registers its drawn bbox as a side effect of drawing
 * (composition.registerFigureArea) and declares its standing zone to the
 * collision guard (collision.declareHostContact — B22).
 */

import { SceneCtx } from './scene-context';
import { declareHostContact } from './collision';
import { POSES, poseAt } from './stickman';
import { drawStickmanV3 } from './stickman-v3';
import { subjectHalo } from './effects';
import { PALETTE, rgba, drawSeal } from './theme';
import { clamp01 } from './easing';

export interface PresenterOpts {
  /** which side of the frame the presenter stands on */
  side?: 'left' | 'right';
  /** figure center-line, px (overrides side) */
  x?: number;
  /** floor line, px (default H * 0.845) */
  groundY?: number;
  /** rig scale (default 2.7 — the data-beat presenter floor: A1 demands
   *  the retention asset stop being a corner stamp; 2.7 puts the figure
   *  at ~55% of frame height and ~10% of frame area with its gestures) */
  rig?: number;
  /** poseAt gesture bank key (presentR / presentL / counsel / weigh / openArms) */
  gesture?: string;
  /** the content rect the presenter ENGAGES (the B1 discipline) */
  pointAt?: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' };
  /** the one prop (B17: the figure and one prop) */
  prop?: 'document' | 'pen';
  /** subject-halo strength */
  halo?: number;
  /** mirror the blocking (a right-side presenter faces left) */
  flip?: boolean;
  figureTag?: string;
}

/** Standing height of the rig in units (head-top → ground). */
const STAND_H = 234;

/**
 * (A1) the presenter stage — the data-beat figure STOPS being a corner
 * stamp. Every presenter now stands at the AUDIT FLOOR: rig ≥ 2.55,
 * fully inside the frame's presenter column (x ≥ 0.115W), on the shared
 * floor line — near enough to the content that the hand can TOUCH it.
 * Scenes may pass a tighter stage only when the layout physically
 * forbids the floor (never below 2.4).
 */
export function presenterStage(
  W: number,
  H: number,
  side: 'left' | 'right'
): { x: number; groundY: number; rig: number } {
  return {
    x: side === 'left' ? W * 0.115 : W * 0.845,
    // (C1/E5) the shared ground law — 0.80H, above the caption band
    groundY: H * 0.80,
    rig: 2.7,
  };
}

/**
 * deskPresenter — stage the host inside a data/statement beat. Deterministic
 * in (t, sentenceId); the pose system's gestures, accent springs and
 * breathing all apply exactly as on the host beats.
 */
export function deskPresenter(g: SceneCtx, o: PresenterOpts = {}): void {
  const { ctx, W, H, t } = g;
  const side = o.side ?? 'left';
  const stage = presenterStage(W, H, side);
  const cx = o.x ?? stage.x;
  const groundY = o.groundY ?? stage.groundY;
  const rig = Math.max(o.rig ?? stage.rig, 2.4);
  const tag = o.figureTag ?? 'presenter';

  // the presenter's stage light
  subjectHalo(ctx, cx, groundY - STAND_H * rig * 0.42, W * 0.16, o.halo ?? 1);

  const pose = poseAt(t + 200, {
    gesture: o.gesture ?? (side === 'left' ? 'presentR' : 'presentL'),
    speaking: g.speaking,
    sentenceId: g.sentenceId,
    prevSentenceId: g.prevSentenceId,
    sentenceT: g.sentenceT,
    wordTimes: g.gWordTimes,
    pointBias: side === 'left' ? 'right' : 'left',
  });

  drawStickmanV3(ctx, cx, groundY, rig, t, {
    pose,
    talk: g.speaking ? 1 : 0,
    wordTimes: g.gWordTimes,
    wordTexts: g.wordTexts,
    beatT: t,
    subject: true,
    figureTag: tag,
    shadow: 0.4,
    prop: o.prop,
    flip: o.flip ?? (side === 'right'),
    pointAt: o.pointAt,
  });

  // the standing zone — declared to the guard so the sweep knows the
  // figure's furniture contact (B22)
  declareHostContact(tag, cx - 55 * rig, groundY - STAND_H * rig, 110 * rig, STAND_H * rig);
}

/**
 * statementSeal — the statement-beat rule (3.5): every bigText and
 * purposeSentence beat gets ONE visual metaphor the figure acts on. The
 * estate's ghost seal hangs behind the line; as the presenter's palm
 * arrives it DIMS, and on the statement's second beat the ledger line
 * across it CRACKS. Deterministic in t; the figure's pointAt targets the
 * seal rect, so the metaphor is acted on, not decorated with.
 */
export function statementSeal(
  g: SceneCtx,
  cx: number,
  cy: number,
  r: number
): { x: number; y: number; w: number; h: number } {
  const { ctx, t } = g;
  // the palm arrives ~t900 (the presenter's raise); the seal answers
  const dimP = clamp01((t - 900) / 900);
  const crackP = clamp01((t - 1900) / 700);
  const alpha = 0.15 - dimP * 0.075;
  ctx.save();
  ctx.globalAlpha = alpha;
  drawSeal(ctx, cx, cy, r * 0.42, 1);
  ctx.restore();
  // the ledger line across the seal — and its crack
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.28 - dimP * 0.10);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy + r * 0.18);
  ctx.lineTo(cx - r * 0.06, cy + r * 0.18);
  if (crackP > 0) {
    // the crack — one jag, driven down through the line
    const jx = cx - r * 0.06;
    const jy = cy + r * 0.18;
    ctx.lineTo(jx + r * 0.10 * crackP, jy - r * 0.16 * crackP);
    ctx.lineTo(jx + r * 0.16 * crackP, jy + r * 0.05 * crackP);
    ctx.lineTo(cx + r * (0.16 + 0.84 * crackP), cy + r * 0.18);
  } else {
    ctx.lineTo(cx + r, cy + r * 0.18);
  }
  ctx.stroke();
  ctx.restore();
  const rect = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
  declareHostContact('statement-seal', rect.x, rect.y, rect.w, rect.h);
  return rect;
}
