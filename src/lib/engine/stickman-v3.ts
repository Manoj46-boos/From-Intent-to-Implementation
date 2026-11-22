/**
 * stickman-v3.ts — THE PRINCIPAL: the ESTATE film's figure, drawn in
 * GILDED INK.
 *
 * Where the old film drew an ink figure on ivory paper, this film inverts
 * the register: a gold-inked figure standing in the dark study, lit by
 * the lamp. Every limb is a tapered stroke with a vertical gold gradient
 * over a dark under-shadow, the head is a warm ivory disc with a gold
 * rim, and the details — the watch, the lapel, the shoe caps — are the
 * champagne hardware. This is what "premium stickman" means here: not
 * more bones, but MATERIAL.
 *
 * Scrub-safe: every pixel is a pure function of (t, pose, scale).
 */

import { clamp, clamp01, lerp, mix, hash01 } from './easing';
import { PALETTE, rgba, hexMix } from './theme';
import {
  type Pose, blendPose, talkAt, visemeAt, accentPulse, breatheAt, blinkAt,
} from './stickman';
import { registerFigureArea } from './composition';

const D2R = Math.PI / 180;

// ── rig metrics (design units; scale multiplies everything) ─────────────────
const RIG = {
  unitH: 234,        // standing height head-top → ground
  unitW: 110,        // widest gesture envelope
  spineLen: 64,      // pelvis → neck base
  neckLen: 11,
  headRX: 14.5, headRY: 17.5,
  shoulderX: 23,     // half shoulder width
  hipX: 12,          // half hip width
  upperArm: 45, lowerArm: 41,
  handR: 6.4,
  upperLeg: 50, lowerLeg: 46,
  footLen: 16,
};

// ── bbox tracker (registers the drawn envelope per frame) ───────────────────
let bb = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, sceneKey: '', on: false };
function bbReset(sceneKey: string): void {
  bb = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, sceneKey, on: true };
}
function bbTouch(x: number, y: number, pad = 4): void {
  if (!bb.on) return;
  bb.x0 = Math.min(bb.x0, x - pad);
  bb.y0 = Math.min(bb.y0, y - pad);
  bb.x1 = Math.max(bb.x1, x + pad);
  bb.y1 = Math.max(bb.y1, y + pad);
}

// ── the gilded stroke ───────────────────────────────────────────────────────
/**
 * taperStroke — the estate's limb: a tapered capsule from (x1,y1) to
 * (x2,y2), widths w1→w2, painted with a gradient that runs dark ink at
 * the foot to champagne at the top, with an ink under-shadow and a warm
 * rim on the lamp side. This one primitive IS the material.
 */
function taperStroke(
  ctx: CanvasRenderingContext2D,
  x1: number, y1: number, x2: number, y2: number,
  w1: number, w2: number,
  opts: { ink?: boolean; rim?: boolean; alpha?: number; tone?: string } = {}
): void {
  const { ink = false, rim = false, alpha = 1, tone } = opts;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  const path = (scale: number, o1: number, o2: number, offX = 0, offY = 0): void => {
    ctx.beginPath();
    ctx.moveTo(x1 + nx * w1 * scale + o1 * nx + offX, y1 + ny * w1 * scale + o1 * ny + offY);
    ctx.lineTo(x2 + nx * w2 * scale + o2 * nx + offX, y2 + ny * w2 * scale + o2 * ny + offY);
    ctx.lineTo(x2 - nx * w2 * scale + o2 * nx + offX, y2 - ny * w2 * scale + o2 * ny + offY);
    ctx.lineTo(x1 - nx * w1 * scale + o1 * nx + offX, y1 - ny * w1 * scale + o1 * ny + offY);
    ctx.closePath();
  };

  ctx.save();
  ctx.globalAlpha = alpha;

  if (ink) {
    // the dark under-shadow — the ink mass the light falls on
    ctx.fillStyle = rgba(PALETTE.shadow, 0.55);
    path(1.06, 0, 0, 2.6, 3.2);
    ctx.fill();
    // the core stroke — deep ink with a vertical gold glaze
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, tone ?? '#1B2A44');
    g.addColorStop(0.75, tone ?? '#243656');
    g.addColorStop(1, hexMix(tone ?? '#243656', '#0E1830', 0.35));
    ctx.fillStyle = g;
    path(1, 0, 0);
    ctx.fill();
    if (rim) {
      // the lamp-side rim — a 1.4px champagne edge, the gilding
      ctx.strokeStyle = rgba(PALETTE.gold, 0.62);
      ctx.lineWidth = Math.max(1.4, w1 * 0.24);
      ctx.beginPath();
      ctx.moveTo(x1 + nx * (w1 * 0.82) - 1.8, y1 + ny * (w1 * 0.82) - 1.6);
      ctx.lineTo(x2 + nx * (w2 * 0.82) - 1.8, y2 + ny * (w2 * 0.82) - 1.6);
      ctx.stroke();
    }
  } else {
    // the gilded limb (arms of the host): champagne gradient over ink
    ctx.fillStyle = rgba(PALETTE.shadow, 0.5);
    path(1.08, 0, 0, 2.2, 3);
    ctx.fill();
    const g = ctx.createLinearGradient(x1, y1 - 8, x2, y2 + 8);
    g.addColorStop(0, '#D9B25F');
    g.addColorStop(0.55, '#C39D48');
    g.addColorStop(1, '#8A6A24');
    ctx.fillStyle = g;
    path(1, 0, 0);
    ctx.fill();
    if (rim) {
      ctx.strokeStyle = rgba('#F2D99A', 0.8);
      ctx.lineWidth = Math.max(1.2, w1 * 0.22);
      ctx.beginPath();
      ctx.moveTo(x1 + nx * (w1 * 0.8) - 1.6, y1 + ny * (w1 * 0.8) - 1.6);
      ctx.lineTo(x2 + nx * (w2 * 0.8) - 1.6, y2 + ny * (w2 * 0.8) - 1.6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Two-bone IK solve: returns the elbow/knee joint for a target. */
function solveIK(
  x0: number, y0: number, x1: number, y1: number,
  l1: number, l2: number, bendSign: number
): { jx: number; jy: number } {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let d = Math.hypot(dx, dy);
  d = Math.min(d, l1 + l2 - 0.5);
  d = Math.max(d, Math.abs(l1 - l2) + 0.5);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0.01, l1 * l1 - a * a));
  const ux = dx / Math.hypot(dx, dy);
  const uy = dy / Math.hypot(dx, dy);
  return {
    jx: x0 + ux * a + bendSign * uy * h,
    jy: y0 + uy * a - bendSign * ux * h,
  };
}

// ── hand glyphs ─────────────────────────────────────────────────────────────
function drawHand(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, scale: number,
  glyph: string, angleDeg: number, near: boolean
): void {
  const r = RIG.handR * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleDeg * D2R);
  // the ink under-shadow
  ctx.fillStyle = rgba(PALETTE.shadow, 0.45);
  ctx.beginPath();
  ctx.ellipse(1.6, 2.2, r * 1.12, r * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  // the gold mitt
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#E3C06A');
  g.addColorStop(1, '#8A6A24');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  // the thumb hint
  ctx.strokeStyle = rgba('#7A5D1E', 0.85);
  ctx.lineWidth = r * 0.26;
  ctx.beginPath();
  ctx.arc(-r * 0.14, -r * 0.18, r * 0.5, Math.PI * (near ? 0.75 : 1.25), Math.PI * (near ? 1.45 : 1.95));
  ctx.stroke();
  // extended fingers
  const extend = (count: number): void => {
    ctx.strokeStyle = '#E3C06A';
    ctx.lineWidth = r * 0.34;
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const fx = -r * 0.3 + i * r * 0.42;
      ctx.beginPath();
      ctx.moveTo(fx, -r * 0.4);
      ctx.lineTo(fx, -r * 1.35);
      ctx.stroke();
    }
  };
  if (glyph === 'point') {
    ctx.strokeStyle = '#E8C672';
    ctx.lineWidth = r * 0.42;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.5);
    ctx.lineTo(r * 0.06, -r * 1.9);
    ctx.stroke();
  } else if (glyph === 'count1') extend(1);
  else if (glyph === 'count2') extend(2);
  else if (glyph === 'count3') extend(3);
  else if (glyph === 'pinch') {
    ctx.strokeStyle = '#E8C672';
    ctx.lineWidth = r * 0.3;
    ctx.beginPath();
    ctx.arc(r * 0.1, -r * 0.7, r * 0.44, Math.PI * 0.4, Math.PI * 1.6);
    ctx.stroke();
  } else if (glyph === 'fist') {
    ctx.strokeStyle = rgba('#6E541B', 0.9);
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, Math.PI * 0.15, Math.PI * 0.95);
    ctx.stroke();
  }
  // the watch — the near wrist only, the estate's gold hardware
  if (near) {
    ctx.strokeStyle = '#E3C06A';
    ctx.lineWidth = r * 0.3;
    ctx.beginPath();
    ctx.arc(0, r * 1.35, r * 0.72, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = '#F2D99A';
    ctx.beginPath();
    ctx.arc(0, r * 1.12, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── the head ────────────────────────────────────────────────────────────────
function drawHead(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, scale: number,
  pose: Pose, t: number,
  opts: { talk: number; viseme: string; faceScale: number; variant?: string }
): void {
  const rx = RIG.headRX * scale * opts.faceScale;
  const ry = RIG.headRY * scale * opts.faceScale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(pose.headTilt * D2R * 0.6);

  // the neck — a short ink column
  ctx.fillStyle = rgba('#1B2A44', 0.9);
  ctx.beginPath();
  ctx.ellipse(0, ry * 0.92, rx * 0.42, ry * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // the head disc — warm ivory with lamp shading
  const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.42, rx * 0.2, 0, 0, rx * 1.35);
  g.addColorStop(0, '#F7EEDD');
  g.addColorStop(0.72, '#EFE3C8');
  g.addColorStop(1, '#C8B88E');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // the gold rim — the key side
  ctx.strokeStyle = rgba(PALETTE.gold, 0.8);
  ctx.lineWidth = Math.max(1.4, rx * 0.1);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 0.62, Math.PI * 1.52);
  ctx.stroke();
  // the ink counter-rim
  ctx.strokeStyle = rgba('#1B2A44', 0.6);
  ctx.lineWidth = Math.max(1.2, rx * 0.08);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 1.62, Math.PI * 2.4);
  ctx.stroke();

  // ── the face (ink on ivory) ──
  const ink = rgba('#101A30', 0.94);
  const eyeY = -ry * 0.08;
  const eyeGap = rx * 0.42;
  const blink = pose.blinkT ?? blinkAt(t, opts.talk > 0 ? 3 : 0);
  const eyeOpen = 1 - clamp01(blink);
  // brows
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.6, rx * 0.13);
  ctx.lineCap = 'round';
  const browY = eyeY - ry * 0.34 + pose.browRaise * ry * 0.14;
  const bA = pose.browAngle * D2R;
  ctx.beginPath();
  ctx.moveTo(-eyeGap - rx * 0.22, browY + Math.sin(bA) * rx * 0.2 + ry * 0.05);
  ctx.quadraticCurveTo(-eyeGap, browY - ry * 0.08, -eyeGap + rx * 0.2, browY + Math.sin(bA) * rx * 0.16);
  ctx.moveTo(eyeGap - rx * 0.2, browY - ry * 0.06 - Math.sin(bA) * rx * 0.1);
  ctx.quadraticCurveTo(eyeGap, browY - ry * 0.09, eyeGap + rx * 0.24, browY + ry * 0.03 - Math.sin(bA) * rx * 0.14);
  ctx.stroke();
  // eyes — short horizontal strokes that blink to lines
  if (eyeOpen > 0.06) {
    ctx.lineWidth = Math.max(1.8, rx * 0.14);
    const eh = ry * 0.13 * eyeOpen * (0.9 * pose.eyeL);
    ctx.beginPath();
    ctx.moveTo(-eyeGap - rx * 0.16, eyeY);
    ctx.lineTo(-eyeGap + rx * 0.16, eyeY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(eyeGap - rx * 0.16, eyeY);
    ctx.lineTo(eyeGap + rx * 0.18, eyeY);
    ctx.stroke();
    // the pupils' low-lid hint
    ctx.lineWidth = Math.max(1, rx * 0.07);
    ctx.beginPath();
    ctx.moveTo(-eyeGap - rx * 0.1, eyeY + eh * 0.7);
    ctx.lineTo(-eyeGap + rx * 0.1, eyeY + eh * 0.7);
    ctx.moveTo(eyeGap - rx * 0.1, eyeY + eh * 0.7);
    ctx.lineTo(eyeGap + rx * 0.12, eyeY + eh * 0.7);
    ctx.stroke();
  } else {
    ctx.lineWidth = Math.max(1.6, rx * 0.12);
    ctx.beginPath();
    ctx.moveTo(-eyeGap - rx * 0.15, eyeY);
    ctx.lineTo(-eyeGap + rx * 0.15, eyeY);
    ctx.moveTo(eyeGap - rx * 0.15, eyeY);
    ctx.lineTo(eyeGap + rx * 0.16, eyeY);
    ctx.stroke();
  }
  // the nose hint
  ctx.lineWidth = Math.max(1.2, rx * 0.08);
  ctx.strokeStyle = rgba('#101A30', 0.6);
  ctx.beginPath();
  ctx.moveTo(rx * 0.02, eyeY + ry * 0.14);
  ctx.quadraticCurveTo(rx * 0.1, eyeY + ry * 0.3, rx * 0.04, eyeY + ry * 0.34);
  ctx.stroke();
  // the mouth — viseme-driven
  const talk = opts.talk;
  const v = opts.viseme;
  const mouthY = ry * 0.5;
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.8, rx * 0.12);
  if (talk <= 0.02) {
    // the resting mouth — the composed half-smile
    ctx.beginPath();
    ctx.moveTo(-rx * 0.22, mouthY);
    ctx.quadraticCurveTo(rx * 0.02, mouthY + ry * (0.1 + pose.smile * 0.12), rx * 0.3, mouthY - ry * 0.02);
    ctx.stroke();
  } else {
    const open = clamp01(talk);
    const wide = v === 'A' || v === 'E' ? 1.25 : v === 'B' ? 0.55 : 0.95;
    const tall = v === 'A' ? 1.15 : v === 'B' ? 0.35 : v === 'C' ? 0.8 : v === 'D' ? 0.6 : 0.9;
    ctx.beginPath();
    ctx.ellipse(rx * 0.05, mouthY + open * ry * 0.05, rx * 0.16 * wide, ry * 0.13 * tall * open, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#2A1E28', 0.85);
    ctx.fill();
    ctx.stroke();
  }
  // the ear hint
  ctx.strokeStyle = rgba('#101A30', 0.4);
  ctx.lineWidth = Math.max(1, rx * 0.06);
  ctx.beginPath();
  ctx.arc(-rx * 0.96, ry * 0.06, rx * 0.16, Math.PI * 0.4, Math.PI * 1.4);
  ctx.stroke();
  // the lapel — the collar V under the chin (the estate suit)
  ctx.strokeStyle = rgba(PALETTE.gold, 0.75);
  ctx.lineWidth = Math.max(1.6, rx * 0.1);
  ctx.beginPath();
  ctx.moveTo(-rx * 0.34, ry * 1.02);
  ctx.lineTo(-rx * 0.04, ry * 1.4);
  ctx.moveTo(rx * 0.34, ry * 1.02);
  ctx.lineTo(rx * 0.06, ry * 1.4);
  ctx.stroke();
  ctx.restore();
}

// ── shoes ───────────────────────────────────────────────────────────────────
function drawShoe(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, scale: number,
  toeDeg: number, dirSign: number
): void {
  const L = RIG.footLen * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(toeDeg * D2R);
  // the ink body
  ctx.fillStyle = '#111C32';
  ctx.beginPath();
  ctx.ellipse(L * 0.38 * dirSign, -L * 0.14, L * 0.62, L * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // the gold cap
  ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
  ctx.lineWidth = Math.max(1.2, L * 0.09);
  ctx.beginPath();
  ctx.arc(L * 0.62 * dirSign, -L * 0.16, L * 0.24, -Math.PI * 0.5, Math.PI * 0.6);
  ctx.stroke();
  // the heel line
  ctx.strokeStyle = rgba('#060B14', 0.8);
  ctx.lineWidth = Math.max(1.4, L * 0.12);
  ctx.beginPath();
  ctx.moveTo(-L * 0.05 * dirSign, -L * 0.05);
  ctx.lineTo(-L * 0.05 * dirSign, L * 0.14);
  ctx.stroke();
  ctx.restore();
}

// ── the ground shadow ───────────────────────────────────────────────────────
export function groundShadowV3(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  scale: number,
  alpha = 0.5,
  skew = 0
): void {
  const rx = 64 * scale;
  const ry = 13 * scale;
  ctx.save();
  const g = ctx.createRadialGradient(cx, groundY, rx * 0.1, cx, groundY, rx);
  g.addColorStop(0, rgba('#02050B', alpha * 0.8));
  g.addColorStop(0.6, rgba('#02050B', alpha * 0.35));
  g.addColorStop(1, rgba('#02050B', 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx + skew * 0.5, groundY + ry * 0.4, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // the contact dark — a tight ellipse right under the feet
  ctx.fillStyle = rgba('#01040A', alpha);
  ctx.beginPath();
  ctx.ellipse(cx + skew * 0.3, groundY + ry * 0.24, rx * 0.46, ry * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ── The master draw ─────────────────────────────────────────────────────────
export interface StickmanV3Opts {
  pose: Pose;
  alpha?: number;
  flip?: boolean;
  shadow?: number;
  talk?: number;
  wordTimes?: number[];
  wordTexts?: string[];
  beatT?: number;
  faceScale?: number;
  prop?: 'document' | 'pen' | 'none';
  hostBody?: boolean;
  walkPhase?: number;
  parallax?: boolean;
  parallaxAmt?: number;
  shadowSkew?: number;
  smear?: number;
  variant?: 'principal' | 'heir' | 'skeptic';
  subject?: boolean;
  figureTag?: string;
  subjectGroup?: string;
  contact?: { x: number; y: number; hand?: string; bend?: 1 | -1; shadow?: boolean; easeAt?: number };
  pointAt?: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm'; bend?: 1 | -1; strength?: number; enforce?: boolean };
  sit?: boolean;
}

/**
 * drawStickmanV3 — the Principal in full. cx is the figure's center line
 * at the ground; groundY is the floor line.
 */
export function drawStickmanV3(
  ctx: CanvasRenderingContext2D,
  cx0: number,
  groundY0: number,
  scale: number,
  t: number,
  o: StickmanV3Opts,
  seed = 0
): void {
  const pose = o.pose;
  const alpha = o.alpha ?? 1;
  if (alpha <= 0.004) return;
  const sceneKey = (o.figureTag ?? 'figure') + '@' + Math.round(cx0);
  bbReset(sceneKey);
  const variant = o.variant ?? 'principal';
  const heir = variant !== 'principal';

  // ── skeleton solve ──────────────────────────────────────────────────────
  // Convention (matching the pose library): limbs measured from vertical-
  // down at their root; + = forward (+x). Knee/elbow bend adds forward.
  const flipS = o.flip ? -1 : 1;
  const px = cx0;
  const py = groundY0 + pose.rootY * scale;
  const pelvisY = py - (RIG.upperLeg + RIG.lowerLeg - 4) * scale;
  const pelvisX = px;
  const hipLX = pelvisX - RIG.hipX * scale;
  const hipRX = pelvisX + RIG.hipX * scale;
  const hipLY = pelvisY + pose.pelvisTilt * 0.12 * scale;
  const hipRY = pelvisY - pose.pelvisTilt * 0.12 * scale;
  const legSolve = (hx: number, hy: number, upperDeg: number, kneeDeg: number, liftPx: number) => {
    const a = upperDeg * D2R;
    const kx = hx + Math.sin(a) * RIG.upperLeg * scale * flipS;
    const ky = hy + Math.cos(a) * RIG.upperLeg * scale;
    const b = (upperDeg + kneeDeg) * D2R;
    const ax = kx + Math.sin(b) * RIG.lowerLeg * scale * flipS;
    const ay = ky + Math.cos(b) * RIG.lowerLeg * scale - liftPx * scale;
    return { kx, ky, ax, ay };
  };
  const legL = legSolve(hipLX, hipLY, pose.lLU, pose.lLL, pose.lLift);
  const legR = legSolve(hipRX, hipRY, pose.rLU, pose.rLL, pose.rLift);
  // the spine — pelvis → neck, leaning by `lean`
  const leanRad = pose.lean * D2R;
  const neckX = pelvisX + Math.sin(leanRad) * RIG.spineLen * scale;
  const neckY = pelvisY - Math.cos(leanRad) * RIG.spineLen * scale;
  // the shoulder line — perpendicular to the spine axis
  const cL = Math.cos(leanRad);
  const sL = Math.sin(leanRad);
  const midX = neckX;
  const midY = neckY + RIG.neckLen * scale * 0.35;
  const shoulderLX = midX - RIG.shoulderX * scale * cL;
  const shoulderLY = midY + RIG.shoulderX * scale * sL;
  const shoulderRX = midX + RIG.shoulderX * scale * cL;
  const shoulderRY = midY - RIG.shoulderX * scale * sL;
  const headX = neckX + Math.sin(leanRad * 0.4) * RIG.neckLen * scale + Math.sin(pose.headYaw * D2R) * 7 * scale;
  const headY = neckY - (RIG.neckLen + RIG.headRY * 0.85) * scale;

  const armSolve = (
    sx: number, sy: number, upperDeg: number, elbowDeg: number
  ): { ex: number; ey: number; hx: number; hy: number; handA: number } => {
    const a = upperDeg * D2R;
    const ex = sx + Math.sin(a) * RIG.upperArm * scale * flipS;
    const ey = sy + Math.cos(a) * RIG.upperArm * scale;
    const b = (upperDeg + elbowDeg) * D2R;
    const hx = ex + Math.sin(b) * RIG.lowerArm * scale * flipS;
    const hy = ey + Math.cos(b) * RIG.lowerArm * scale;
    return { ex, ey, hx, hy, handA: upperDeg + elbowDeg };
  };

  // the near-arm IK override (contact / pointAt)
  const nearShoulder = o.flip ? shoulderLX : shoulderRX;
  const nearShoulderY = o.flip ? shoulderLY : shoulderRY;
  let nearArm = armSolve(
    nearShoulder, nearShoulderY,
    o.flip ? pose.lAU : pose.rAU, o.flip ? pose.lAL : pose.rAL
  );
  const contactTarget = o.contact ?? (o.pointAt && !o.pointAt.enforce ? clearancePoint(o.pointAt, nearArm) : null);
  if (contactTarget) {
    const j = solveIK(nearShoulder, nearShoulderY, contactTarget.x, contactTarget.y, RIG.upperArm * scale, RIG.lowerArm * scale, (o.contact?.bend ?? o.pointAt?.bend ?? 1) * flipS);
    nearArm = {
      ex: j.jx, ey: j.jy,
      hx: contactTarget.x, hy: contactTarget.y,
      handA: Math.atan2(contactTarget.x - nearShoulder, -(contactTarget.y - nearShoulderY)) / D2R * flipS,
    };
  }

  // ── draw order: far limbs → torso → near limbs → head ───────────────────
  ctx.save();
  ctx.globalAlpha = alpha;

  // the far arm
  const farArm = armSolve(
    o.flip ? shoulderRX : shoulderLX, o.flip ? shoulderRY : shoulderLY,
    o.flip ? pose.rAU : pose.lAU, o.flip ? pose.rAL : pose.lAL
  );
  taperStroke(ctx, o.flip ? shoulderRX : shoulderLX, o.flip ? shoulderRY : shoulderLY, farArm.ex, farArm.ey, 5.6 * scale, 4.8 * scale, { ink: true });
  taperStroke(ctx, farArm.ex, farArm.ey, farArm.hx, farArm.hy, 4.8 * scale, 4.2 * scale, { ink: true });
  drawHand(ctx, farArm.hx, farArm.hy, scale, o.flip ? pose.rHand : pose.lHand, farArm.handA, false);

  // the far leg
  const farLeg = o.flip ? legR : legL;
  const nearLeg = o.flip ? legL : legR;
  const farLift = o.flip ? pose.rLift : pose.lLift;
  taperStroke(ctx, o.flip ? hipRX : hipLX, o.flip ? hipRY : hipLY, farLeg.kx, farLeg.ky, 10.2 * scale, 8.4 * scale, { ink: true, rim: true });
  taperStroke(ctx, farLeg.kx, farLeg.ky, farLeg.ax, farLeg.ay, 8.4 * scale, 7.0 * scale, { ink: true });
  drawShoe(ctx, farLeg.ax, farLeg.ay, scale, o.flip ? pose.rToe : pose.lToe, o.flip ? -1 : 1);

  // ── the torso — the tailored coat ────────────────────────────────────────
  const torsoMidX = mix(pelvisX, neckX, 0.52);
  const torsoMidY = mix(pelvisY, neckY, 0.52);
  const shoulderMidX = midX;
  const shoulderMidY = midY;
  const torsoGrad = ctx.createLinearGradient(pelvisX - 16 * scale, pelvisY, pelvisX + 14 * scale, neckY);
  torsoGrad.addColorStop(0, '#141F36');
  torsoGrad.addColorStop(0.55, '#22355A');
  torsoGrad.addColorStop(1, '#1B2A44');
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.moveTo(pelvisX - 12.5 * scale, pelvisY + 4 * scale);
  ctx.quadraticCurveTo(
    pelvisX - (17 + pose.shoulderDrop * 0.25) * scale,
    torsoMidY,
    shoulderLX - 3.4 * scale,
    shoulderLY + 2 * scale
  );
  ctx.quadraticCurveTo(shoulderMidX, shoulderMidY - 7 * scale, shoulderRX + 3.4 * scale, shoulderRY + 2 * scale);
  ctx.quadraticCurveTo(pelvisX + 15 * scale, torsoMidY, pelvisX + 12.5 * scale, pelvisY + 4 * scale);
  ctx.closePath();
  ctx.fill();
  // the coat's rim light — the lamp side
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  ctx.lineWidth = Math.max(1.6, 2.6 * scale);
  ctx.beginPath();
  ctx.moveTo(pelvisX - 14 * scale, pelvisY + 5 * scale);
  ctx.quadraticCurveTo(pelvisX - 18 * scale, mix(pelvisY, neckY, 0.55), shoulderLX - 3.4 * scale, shoulderLY + 2.4 * scale);
  ctx.stroke();
  // the lapel V — the estate's gold hairline on the chest
  ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
  ctx.lineWidth = Math.max(1.2, 1.8 * scale);
  ctx.beginPath();
  ctx.moveTo(shoulderLX + 7 * scale, shoulderLY + 6 * scale);
  ctx.lineTo(pelvisX - 2 * scale, pelvisY - 10 * scale);
  ctx.moveTo(shoulderRX - 7 * scale, shoulderRY + 6 * scale);
  ctx.lineTo(pelvisX + 2 * scale, pelvisY - 10 * scale);
  ctx.stroke();
  // the pocket square — one small gold mark, the signature detail
  ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.9);
  ctx.fillRect(pelvisX - 11 * scale, pelvisY - 14 * scale, 6.5 * scale, 4 * scale);
  bbTouch(pelvisX - 26 * scale, pelvisY - 6 * scale, 10);
  bbTouch(shoulderMidX + 26 * scale, shoulderMidY + 4 * scale, 10);

  // ── the near leg ─────────────────────────────────────────────────────────
  taperStroke(ctx, o.flip ? hipLX : hipRX, o.flip ? hipLY : hipRY, nearLeg.kx, nearLeg.ky, 10.8 * scale, 8.8 * scale, { ink: true, rim: true });
  taperStroke(ctx, nearLeg.kx, nearLeg.ky, nearLeg.ax, nearLeg.ay, 8.8 * scale, 7.4 * scale, { ink: true, rim: true });
  drawShoe(ctx, nearLeg.ax, nearLeg.ay, scale, o.flip ? pose.lToe : pose.rToe, o.flip ? -1 : 1);

  // ── the near arm (gilded) ────────────────────────────────────────────────
  // the accent smear — a translucent ghost of the arm on word strikes
  const acc = accentPulse(t, o.wordTimes ?? []);
  if (o.smear && acc > 0.2) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.24 * acc;
    taperStroke(ctx, nearShoulder - 6, nearShoulderY, nearArm.ex - 9, nearArm.ey - 3, 7 * scale, 6 * scale, { tone: '#8FA3C8' });
    taperStroke(ctx, nearArm.ex - 9, nearArm.ey - 3, nearArm.hx - 12, nearArm.hy - 4, 6 * scale, 5 * scale, { tone: '#8FA3C8' });
    ctx.restore();
  }
  const nsx = nearShoulder;
  const nsy = nearShoulderY;
  taperStroke(ctx, nsx, nsy, nearArm.ex, nearArm.ey, 6.4 * scale, 5.2 * scale, { rim: true });
  taperStroke(ctx, nearArm.ex, nearArm.ey, nearArm.hx, nearArm.hy, 5.2 * scale, 4.4 * scale, { rim: true });
  const nearHand = o.flip ? pose.lHand : pose.rHand;
  drawHand(ctx, nearArm.hx, nearArm.hy, scale, o.contact?.hand ?? (o.pointAt && !o.pointAt.enforce ? o.pointAt.hand ?? nearHand : nearHand), nearArm.handA, true);
  if (o.contact?.shadow) {
    ctx.fillStyle = rgba('#01040A', 0.35);
    ctx.beginPath();
    ctx.ellipse(o.contact.x, o.contact.y + 3, 16 * scale, 5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // the held props
  if (o.prop === 'document') {
    const dw = 66 * scale;
    const dh = 46 * scale;
    const dx = nearArm.hx + 8 * scale * (o.flip ? -1 : 1);
    const dy = nearArm.hy - dh * 0.45;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(-0.06);
    ctx.fillStyle = '#F2EBDB';
    ctx.fillRect(-dw / 2, -dh / 2, dw, dh);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
    ctx.lineWidth = Math.max(1, 1.6 * scale);
    ctx.strokeRect(-dw / 2, -dh / 2, dw, dh);
    ctx.strokeStyle = rgba('#3D4C68', 0.55);
    ctx.lineWidth = Math.max(0.8, 1.3 * scale);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-dw * 0.32, -dh * 0.18 + i * dh * 0.22);
      ctx.lineTo(dw * 0.32 * (i === 2 ? 0.6 : 1), -dh * 0.18 + i * dh * 0.22);
      ctx.stroke();
    }
    ctx.restore();
  } else if (o.prop === 'pen') {
    ctx.save();
    ctx.translate(nearArm.hx, nearArm.hy);
    ctx.rotate(-0.5 + Math.sin(t / 600) * 0.1);
    ctx.fillStyle = '#0E1830';
    ctx.fillRect(-2 * scale, -2 * scale, 4 * scale, 22 * scale);
    ctx.fillStyle = '#F2D99A';
    ctx.fillRect(-2 * scale, 18 * scale, 4 * scale, 6 * scale);
    ctx.restore();
  }

  // ── the head ─────────────────────────────────────────────────────────────
  const talkEnv = o.talk ?? 0;
  const viseme = o.beatT !== undefined && o.wordTexts && o.wordTimes
    ? visemeAt(o.beatT, o.wordTimes, o.wordTexts)
    : 'X';
  drawHead(ctx, headX, headY, scale, pose, t, {
    talk: talkEnv,
    viseme,
    faceScale: o.faceScale ?? 1,
    variant,
  });
  bbTouch(headX - RIG.headRX * scale, headY - RIG.headRY * scale, 8);
  bbTouch(headX + RIG.headRX * scale, headY + RIG.headRY * scale, 8);
  bbTouch(pelvisX - 28 * scale, groundY0, 6);

  ctx.restore();

  // the occupancy registration
  if (o.subject) {
    registerFigureArea(
      sceneKey, o.figureTag ?? 'subject',
      bb.x0, bb.y0, bb.x1 - bb.x0, bb.y1 - bb.y0,
      ctx.canvas.width, ctx.canvas.height,
      o.subjectGroup
    );
  }
}

/** The pointAt clearance rule: the hand parks 40–60px off the rect. */
function clearancePoint(
  p: { x: number; y: number; w: number; h: number },
  arm: { hx: number; hy: number }
): { x: number; y: number } {
  const pad = 40 + hash01(p.x * 0.13 + p.y) * 20;
  const cx = clamp(arm.hx, p.x, p.x + p.w);
  const cy = clamp(arm.hy, p.y, p.y + p.h);
  // approach from the arm's side
  const dx = arm.hx - (p.x + p.w / 2);
  const dy = arm.hy - (p.y + p.h / 2);
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  return {
    x: clamp(cx + ux * pad, p.x - pad, p.x + p.w + pad),
    y: clamp(cy + uy * pad, p.y - pad, p.y + p.h + pad),
  };
}
