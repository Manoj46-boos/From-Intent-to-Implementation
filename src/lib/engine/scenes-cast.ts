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
import { declareHostContact, liveContentRects } from './collision';
import { POSES, poseAt, walkIn } from './stickman';
import { drawStickmanV3, RIG } from './stickman-v3';
import { subjectHalo } from './effects';
import { PALETTE, rgba, drawSeal, deskEdgeY } from './theme';
import { stageGroundY } from './scenes-host';
import { clamp01, clamp, easeOutCubic } from './easing';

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
  /** (F-RG1) 0..1 ramp of the pointAt / contact takeover of the near arm */
  engageK?: number;
  /** the one prop (B17: the figure and one prop) */
  prop?: 'document' | 'pen';
  /** subject-halo strength */
  halo?: number;
  /** (U8/CD-1) the face's register — the smile ladder keys on it */
  register?: 'neutral' | 'wry' | 'warm' | 'grave';
  /** mirror the blocking (a right-side presenter faces left) */
  flip?: boolean;
  figureTag?: string;
  /** (U3) opt the rig's draw-time content nudge out — deliberate staging only */
  noNudge?: boolean;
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
    // (C1/E5 → P0.6) the shared ground law — the DESK LAW: the visible
    // ground is the desk's far edge (0.66H); the rig draws in the
    // footwell below it and the rig's footwell pass hides the feet BY
    // THE DESK. One constant, every presenter.
    groundY: stageGroundY(H),
    rig: 2.7,
  };
}
/**
 * reachRoute (U10) — THE REACH LAW: walk, don't skewer. If the engage
 * target sits beyond 1.15× the arm's reach, the presenter ROUTES through
 * a walkIn to a stand point 60–90px from the object and only then
 * points or touches. The walk system, the contact system and the
 * clearance logic all exist — this helper re-orders them, so
 * straight-arm pointing into empty space disappears from the film.
 * Deterministic in t: before arrival the figure walks (walkPose, no
 * engage); after arrival the pointAt goes through.
 */
function reachRoute(
  t: number,
  cx: number,
  groundY: number,
  rig: number,
  facesLeft: boolean,
  target: { x: number; y: number; w: number; h: number },
  W: number
): { x: number; walkPhase?: number; engaged: boolean; standX: number; dur: number; collapsed?: boolean } {
  const reachPx = (RIG.upperArm + RIG.lowerArm) * 1.15 * rig;
  let collapsed = false;
  // the shoulder the near arm swings from
  const shX = cx + (facesLeft ? -RIG.shoulderX : RIG.shoulderX) * rig;
  const shY = groundY - (90 + RIG.spineLen) * rig;
  // the nearest point of the target rect to that shoulder
  const tx = clamp(shX, target.x, target.x + target.w);
  const ty = clamp(shY, target.y, target.y + target.h);
  const dist = Math.hypot(tx - shX, ty - shY);
  if (dist <= reachPx) {
    // inside the reach envelope — stand and engage, no reroute
    return { x: cx, engaged: true, standX: cx, dur: 0 };
  }
  // the stand point: 75px off the target's near edge (the 60–90px band),
  // clamped so the walked stance stays fully inside the frame
  const standoff = 75;
  const halfEst = (RIG.upperArm + RIG.lowerArm + 64) * rig;
  const rawStand = facesLeft ? target.x + target.w + standoff : target.x - standoff;
  let standX = clamp(rawStand, 22 + halfEst, W - 22 - halfEst);
  // (UPGRADE-R5) THE ROUTE NEVER LANDS ON THE DATA. The standoff clamp
  // above only knows the frame edges — a walk whose stance fell INSIDE a
  // registered content rect put the presenter's coat ON the document
  // (the constitution parchment shipped a presenter covering clauses for
  // a 45s hold). The stand point now searches outward for the nearest
  // seat whose envelope clears every live content rect; if no seat
  // exists, the route collapses to the staged column (the rig's own
  // reach clamp does the honest stretch from there).
  // (P1.2 THE HONEST ENVELOPE) the old test measured the TORSO only
  // (0.72 × halfEst) — a stance that cleared the torso could still put
  // the coat hem, the grounded feet and the planted cane ON the plate
  // (the measured contrast/constitution overlaps all passed through this
  // hole). The envelope is the report's full standing box: coat hem +
  // arm at rest on both edges, the cane claiming its own lane.
  const bodyHalf = (RIG.shoulderX + 8) * rig + 26;      // coat hem + arm at rest
  const caneHalf = 30 * rig;                            // the Principal's cane claims its lane
  const clearOfContent = (x: number): boolean => {
    const camS = 1;
    for (const c of liveContentRects()) {
      const gx0 = (c.x - 8) / camS, gx1 = (c.x + c.w + 8) / camS;
      if (x + bodyHalf + caneHalf > gx0 && x - bodyHalf - caneHalf < gx1) return false;
    }
    return true;
  };
  if (!clearOfContent(standX)) {
    let found: number | null = null;
    for (let step = 40; step <= 560; step += 40) {
      const cands = [standX + step, standX - step].filter(
        (x) => x > 22 + halfEst && x < W - 22 - halfEst && clearOfContent(x)
      );
      if (cands.length) { found = cands[0]; break; }
    }
    if (found === null) {
      // (P1.2) no seat clears the content anywhere — the route collapses
      // to the staged column AND flags the collapse so deskPresenter can
      // drop the pointAt to an honest air-reach beside the plate.
      collapsed = true;
      found = cx;
    }
    standX = found;
  }
  // (B24) THE BOARDROOM PACE — the route allots time at the walk law's
  // cadence (~0.29px/ms: one 320px stride per 1.1s), not the old
  // 0.62px/ms march; the floor keeps short hops readable
  const dur = clamp(Math.abs(standX - cx) / 0.29, 600, 2400);
  if (t >= dur) {
    return { x: standX, engaged: true, standX, dur, collapsed };
  }
  // the walk — the stride phase follows the eased displacement (walkIn)
  const w = walkIn(cx, standX, t, dur);
  return { x: w.x, walkPhase: w.phase, engaged: false, standX, dur, collapsed };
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
  const cx0 = o.x ?? stage.x;
  const groundY = o.groundY ?? stage.groundY;
  // (U9) the FIGURE SCALE LAW: the data-scene presenter floor is rig 2.6
  // (≥11% of frame area at the gesture envelope) — at 2.6 the face and
  // hand details are legible again and the presenter stops being a stamp
  const rig = Math.max(o.rig ?? stage.rig, 2.6);
  const tag = o.figureTag ?? 'presenter';
  const facesLeft = o.flip ?? side === 'right';

  // (U10) the reach law — beyond 1.15× arm reach the presenter walks to
  // the object first; the pointAt only fires once he is standing in range.
  // (P3.2) THE COLUMN LAW OVERRIDES THE REROUTE — a presenter staged in
  // his own presenter column (cx0 ≥ 0.86W on the right, ≤ 0.14W on the
  // left) may settle DEEPER into it, but the route never walks him OUT of
  // the column onto the data plate. From the column the rig's reach
  // clamp + touch-height lean do the honest reach — the hand extends to
  // full stretch toward the object, the body never covers the data.
  let cx = cx0;
  let walkPhase: number | undefined;
  let pointAt = o.pointAt;
  if (pointAt) {
    const route = reachRoute(t, cx0, groundY, rig, facesLeft, pointAt, W);
    if (facesLeft && cx0 >= W * 0.86) route.x = Math.max(route.x, cx0);
    if (!facesLeft && cx0 <= W * 0.14) route.x = Math.min(route.x, cx0);
    if (Math.abs(route.x - cx0) < 20) {
      // the route collapsed into the staged column — engage from it
      route.x = cx0;
      route.walkPhase = undefined;
      route.engaged = true;
    }
    cx = route.x;
    walkPhase = route.walkPhase;
    if (!route.engaged || !pointAt) {
      pointAt = undefined;
    } else if (route.x === cx0 && route.collapsed) {
      // (P1.2 THE HONEST AIR-REACH) when the route had to COLLAPSE (no
      // stance clears the content anywhere), the pointAt drops to an air
      // target BESIDE the plate: the rect shrinks to a 56px column just
      // outside the plate's near edge, so the hand presents the document
      // from its margin air and never rides over the data. The body stays
      // in its column; the gesture stays honest.
      const near = facesLeft ? pointAt.x + pointAt.w : pointAt.x;
      const ax = facesLeft ? near + 24 : near - 24 - 56;
      pointAt = { x: ax, y: pointAt.y + pointAt.h * 0.18, w: 56, h: pointAt.h * 0.5, hand: pointAt.hand ?? 'point' };
    }
  }

  // the presenter's stage light — rides the (possibly walked) stance
  subjectHalo(ctx, cx, groundY - 234 * rig * 0.42, W * 0.16, o.halo ?? 1);

  const pose = poseAt(t + 200, {
    gesture: walkPhase !== undefined ? 'walkPose' : (o.gesture ?? (side === 'left' ? 'presentR' : 'presentL')),
    speaking: g.speaking,
    sentenceId: g.sentenceId,
    prevSentenceId: g.prevSentenceId,
    sentenceT: g.sentenceT,
    wordTimes: g.gWordTimes,
    pointBias: side === 'left' ? 'right' : 'left',
  });

  // (U8) the desk rest — when the beat gives him nothing to engage, his
  // hand RESTS ON the ledger desk edge (contact target ON the desk line,
  // 0.66H): the banker at his desk, not a figure floating at the frame's
  // side. When the beat stages a pointAt, the hand goes to the content;
  // open-arm poses keep both hands free.
  const gesture = o.gesture ?? (side === 'left' ? 'presentR' : 'presentL');
  const restable = ['presentR', 'presentL', 'counsel', 'neutral', 'weigh'].includes(gesture);
  const deskRest = !pointAt && !walkPhase && restable
    ? {
        x: cx + (facesLeft ? -1 : 1) * 30 * rig,
        // (P0.6) the palm rests ON the desk's gold edge — a hand-clearance
        // above the edge line, fingertips kissing the hairline.
        y: deskEdgeY(H) - 10,
        hand: 'palm' as const,
        bend: (facesLeft ? -1 : 1) as 1 | -1,
      }
    : undefined;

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
    walkPhase,
    pointAt,
    contact: deskRest,
    noNudge: o.noNudge,
    engageK: o.engageK,
    register: o.register, // (U8/CD-1) the face register rides through
  });

  // the standing zone — declared to the guard so the sweep knows the
  // figure's furniture contact (B22) — at the walked stance
  declareHostContact(tag, cx - 55 * rig, groundY - 234 * rig, 110 * rig, 234 * rig);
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
  r: number,
  reComposeP = 0 // (VFX-REVIEW FIX-V2 / F-15) the late-hold second state
): { x: number; y: number; w: number; h: number } {
  const { ctx, t } = g;
  // the palm arrives ~t900 (the presenter's raise); the seal answers
  // (S18 FIX) THE SEAL IS VISIBLE AND UNCOVERED. Two problems: the seal
  // drew at alpha 0.15→0.075 (a smudge on navy — the palm "dimmed" and
  // "cracked" nothing a viewer could see) AND the 0.80W seat sat under
  // the presenter's raised arm (his gesture envelope covers 0.72–0.83W
  // at chest height, so even the fixed alpha hid behind the arm). The
  // seal seats at 0.735W / 0.27H — above the arm lane, left of the
  // torso, still inside the palm's reach — and draws at 0.65, dimming
  // to 0.42 under the palm.
  // (UPGRADE-R9 / FIX-F09) THE METAPHOR MUST REGISTER AT DELIVERY SCALE.
  // At r×0.42 (~31px) and 0.65 alpha the seal was a faint coin beside
  // the headline — the dim and the crack were sub-perceptual at 480p,
  // and interaction that does not register is worse than none (the
  // layout paid space for it). The seal draws at r×0.85 and 0.85 alpha:
  // the palm's dim (to 0.55) and the ledger-line crack read as EVENTS,
  // and the beat's staging concept finally ships.
  const dimP = clamp01((t - 900) / 900);
  const crackP = clamp01((t - 1900) / 700);
  // (FIX-V2 round 2) the second state does NOT dim further — the shear and
  // the settled fragment carry it at the crack law's own alpha (the dim
  // acts on the seal body only; a re-composed state that fades is a state
  // nobody sees)
  const alpha = 0.85 - dimP * 0.30;
  // (FIX-V2 / F-15) the second strike: the two halves shear APART — a
  // broken instrument, not a stamped one, once the hold's back half begins
  const shear = reComposeP * 12;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (reComposeP > 0) {
    // the two halves separate about the crack line
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - r * 1.2, cy - r * 1.2, r * 1.2, r * 2.4);
    ctx.clip();
    ctx.translate(-shear, reComposeP * 2);
    drawSeal(ctx, cx, cy, r * 0.85, 1);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy - r * 1.2, r * 1.2, r * 2.4);
    ctx.clip();
    ctx.translate(shear, reComposeP * 3.2);
    drawSeal(ctx, cx, cy, r * 0.85, 1);
    ctx.restore();
  } else {
    drawSeal(ctx, cx, cy, r * 0.85, 1);
  }
  ctx.restore();
  // the fragment falls to the desk AND STAYS — the second state's
  // persistent element, at its own full alpha (a settled object on the
  // desk reads through the room, the seal's dim does not apply)
  if (reComposeP > 0) {
    const fall = easeOutCubic(clamp01(reComposeP * 1.6));
    const fragY = cy + r * 0.55 + fall * r * 1.55;
    ctx.save();
    ctx.fillStyle = rgba('#01040A', 0.34);
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.22, fragY + r * 0.26, r * 0.24, r * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.gold, 0.95);
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.16, fragY);
    ctx.lineTo(cx + r * 0.34, fragY + r * 0.16);
    ctx.lineTo(cx + r * 0.1, fragY + r * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.85);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.16, fragY);
    ctx.lineTo(cx + r * 0.34, fragY + r * 0.16);
    ctx.stroke();
    ctx.restore();
  }
  // the ledger line across the seal — and its crack
  // (UPGRADE-R9 round-3 / FIX-F09) THE BREAK READS AT ANY SIZE. The old
  // crack was a 3-4px jag running through the seal's ENGRAVING band — at
  // delivery scale it dissolved into the monogram (the panel's three 7x
  // arc passes found smooth rings). The line now BREAKS: two offset
  // segments with a shear gap and a branch stub — a broken seal, not a
  // hairline — and the break holds its own alpha (the dim acts on the
  // seal body, not on the fracture).
  ctx.save();
  ctx.lineCap = 'round';
  const crackY = cy + r * 0.18;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.85 - dimP * 0.15);
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(cx - r, crackY);
  if (crackP > 0) {
    // the break — the left segment shears down, the right shears up
    // (FIX-V2) the second strike WIDENS the gap by the re-compose amount
    const gap = reComposeP * 7;
    ctx.lineTo(cx - r * 0.16 - gap, crackY);
    ctx.lineTo(cx - r * 0.10 - gap, crackY + r * 0.14 * crackP);
    ctx.moveTo(cx + r * 0.05 + gap, crackY - r * 0.12 * crackP);
    ctx.lineTo(cx + r, crackY - r * 0.05 * crackP);
    // the branch stub — the secondary fault, angled down from the break
    ctx.strokeStyle = rgba(PALETTE.gold, 0.60 - dimP * 0.15);
    ctx.lineWidth = 3;
    ctx.moveTo(cx - r * 0.10 - gap, crackY + r * 0.14 * crackP);
    ctx.lineTo(cx + r * 0.02 - gap * 0.4, crackY + r * 0.30 * crackP);
  } else {
    ctx.lineTo(cx + r, crackY);
  }
  ctx.stroke();
  ctx.restore();
  const rect = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
  declareHostContact('statement-seal', rect.x, rect.y, rect.w, rect.h);
  return rect;
}
