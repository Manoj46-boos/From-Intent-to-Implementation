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

import { clamp, clamp01, lerp, mix, hash01, landPulse, springTo } from './easing';
import { PALETTE, rgba, hexMix } from './theme';
import {
  type Pose, blendPose, talkAt, visemeAt, accentPulse, breatheAt, blinkAt, walkPoseAt,
} from './stickman';
import { registerFigureArea } from './composition';
import { registerFigureZone, registerFigureSegment } from './collision';
import { camState, cadenceWeightShift } from './effects';

const D2R = Math.PI / 180;

// ── rig metrics (design units; scale multiplies everything) ─────────────────
// (U10) exported so the staging layer can enforce the reach law against
// the rig's own segment lengths
export const RIG = {
  unitH: 234,        // standing height head-top → ground
  unitW: 110,        // widest gesture envelope
  spineLen: 64,      // pelvis → neck base
  neckLen: 11,
  // (B5 FIX) the adult tailored ratio. The old 14.5×17.5 head on a 23px
  // shoulder line made the skull two-thirds of the shoulder span — a
  // puppet on a stick. Premium figures carry the head at ~half the
  // shoulder span with a V-taper: 12.6×15.4 on 25.5.
  headRX: 12.6, headRY: 15.4,
  shoulderX: 25.5,   // half shoulder width (B5: the V-taper)
  hipX: 12,          // half hip width
  upperArm: 45, lowerArm: 41,
  // (B2 FIX) the hand hangs off the WRIST, not an independent radius:
  // 3.8 keeps the palm at ~1.7× the wrist width at every staged rig.
  handR: 3.8,
  upperLeg: 50, lowerLeg: 46,
  footLen: 11,
};

// ── the casting (B4): three figures, three materials ───────────────────────
// The Principal is gilded gold; the Skeptic is cut steel with rolled
// sleeves; the Heir is a softer brass-and-ivory register. The palette IS
// the casting — the audience must read WHO is talking at thumbnail size.
export type FigureVariant = 'principal' | 'heir' | 'skeptic';

interface VariantSpec {
  coat: [string, string, string];       // torso gradient stops
  coatRim: string;                      // torso rim light tone
  lapel: string;                        // chest hardware tone
  gild: { top: string; mid: string; bot: string; rim: string }; // near arm
  limbRim: string;                      // ink-limb rim tone (far limbs / legs)
  limbRimAlpha: number;
  headRim: string;                      // head key-side rim
  face: {
    hair: 'swept' | 'flat' | 'full';    // the silhouette hook (B10)
    hairTone: string;
    glasses: boolean;                   // the Principal's signature
    browHeavy: boolean;
  };
  farHand: string;                      // darkened far hand (B7)
  sleeve: 'gold' | 'rolled';            // the Skeptic's rolled sleeves
  pocket: string;
  /** (B8) the silhouette build — 1 = the Principal's tailored line; the
   *  Skeptic is a bulkier, boxier cut so the duo reads at thumbnail size */
  build: number;
  /** (B3/B8) trapezius slope — 1 = the tailored rise to the collar; the
   *  Skeptic's squarer cut keeps the shoulder bar by design */
  shoulderSlope: number;
  /** (B8) tie tone — the second chest hardware mark that separates the duo */
  tie?: string;
  /** (B2) the trouser mass tone — the pelvis block that joins the thighs */
  trousers: string;
}

const VARIANTS: Record<FigureVariant, VariantSpec> = {
  principal: {
    // (B30) THE COAT LEAVES THE WALL: the old coat ink #1B2A44 sat on the
    // wall #13273F at ~1.1:1 — near-zero separation, so on mobile bitrate
    // the presenter read as a floating head and hands. The coat drops a
    // full value step below the wall register and the gold rim rises to
    // a 0.9 alpha silhouette edge: the figure now carries his own light.
    coat: ['#0C1526', '#182647', '#0F1930'],
    coatRim: rgba(PALETTE.gold, 0.9),
    lapel: rgba(PALETTE.gold, 0.6),
    gild: { top: '#D9B25F', mid: '#C39D48', bot: '#8A6A24', rim: '#F2D99A' },
    limbRim: PALETTE.gold, limbRimAlpha: 0.62,
    headRim: rgba(PALETTE.gold, 0.8),
    face: { hair: 'swept', hairTone: '#18233B', glasses: true, browHeavy: false },
    farHand: '#1B2A44',
    sleeve: 'gold',
    pocket: rgba(PALETTE.goldDisplay, 0.9),
    build: 1,
    shoulderSlope: 1,
    trousers: '#101A2C',
  },
  skeptic: {
    // (B8) a full VALUE STEP below the Principal — the old skeptic coat
    // sat one shade off navy and the duo read as one man talking to his
    // mirror. Charcoal-slate, bulk build, square cut, steel tie.
    // (B30) the skeptic's cut drops below the wall too, rim to 0.8.
    coat: ['#0A1220', '#131D33', '#0C1424'],
    coatRim: rgba(PALETTE.steel, 0.8),
    lapel: rgba(PALETTE.steel, 0.62),
    gild: { top: '#9CAECF', mid: '#7187AE', bot: '#48597D', rim: '#C6D4EA' },
    limbRim: PALETTE.steel, limbRimAlpha: 0.55,
    headRim: rgba(PALETTE.steel, 0.72),
    face: { hair: 'flat', hairTone: '#0F1828', glasses: false, browHeavy: true },
    farHand: '#22304C',
    sleeve: 'rolled',
    pocket: rgba(PALETTE.steel, 0.85),
    build: 1.14,
    shoulderSlope: 0.45,
    tie: '#9DAFD0',
    trousers: '#0D1522',
  },
  heir: {
    coat: ['#2C3C5C', '#40567C', '#354868'],
    coatRim: rgba('#EBD9AE', 0.75),
    lapel: rgba('#D9C08A', 0.55),
    gild: { top: '#D9C08A', mid: '#BFA468', bot: '#8B7440', rim: '#EBD9AE' },
    limbRim: '#D9C08A', limbRimAlpha: 0.5,
    headRim: rgba('#D9C08A', 0.72),
    face: { hair: 'full', hairTone: '#2A2334', glasses: false, browHeavy: false },
    farHand: '#2C3A56',
    sleeve: 'gold',
    pocket: rgba('#D9C08A', 0.85),
    build: 1.05,
    shoulderSlope: 0.9,
    trousers: '#1E2A42',
  },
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
  opts: {
    ink?: boolean; rim?: boolean; alpha?: number; tone?: string;
    gild?: { top: string; mid: string; bot: string; rim: string };
    rimTone?: string; rimAlpha?: number;
  } = {}
): void {
  const { ink = false, rim = false, alpha = 1, tone, gild, rimTone, rimAlpha } = opts;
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
      // the lamp-side rim — a 1.4px champagne edge, the gilding (B6:
      // the far arm takes the same rim at 0.3 alpha, so no one-armed reads)
      ctx.strokeStyle = rgba(rimTone ?? PALETTE.gold, rimAlpha ?? 0.62);
      ctx.lineWidth = Math.max(1.4, w1 * 0.24);
      ctx.beginPath();
      ctx.moveTo(x1 + nx * (w1 * 0.82) - 1.8, y1 + ny * (w1 * 0.82) - 1.6);
      ctx.lineTo(x2 + nx * (w2 * 0.82) - 1.8, y2 + ny * (w2 * 0.82) - 1.6);
      ctx.stroke();
    }
  } else {
    // the gilded limb (near arms): the variant's metal over ink.
    // A plain `tone` paints a flat material (the Skeptic's rolled sleeve).
    const gildC = gild ?? { top: '#D9B25F', mid: '#C39D48', bot: '#8A6A24', rim: '#F2D99A' };
    ctx.fillStyle = rgba(PALETTE.shadow, 0.5);
    path(1.08, 0, 0, 2.2, 3);
    ctx.fill();
    const g = ctx.createLinearGradient(x1, y1 - 8, x2, y2 + 8);
    if (tone) {
      g.addColorStop(0, tone);
      g.addColorStop(1, hexMix(tone, '#0E1830', 0.42));
    } else {
      g.addColorStop(0, gildC.top);
      g.addColorStop(0.55, gildC.mid);
      g.addColorStop(1, gildC.bot);
    }
    ctx.fillStyle = g;
    path(1, 0, 0);
    ctx.fill();
    if (rim && !tone) {
      ctx.strokeStyle = rgba(gildC.rim, 0.8);
      ctx.lineWidth = Math.max(1.2, w1 * 0.22);
      ctx.beginPath();
      ctx.moveTo(x1 + nx * (w1 * 0.8) - 1.6, y1 + ny * (w1 * 0.8) - 1.6);
      ctx.lineTo(x2 + nx * (w2 * 0.8) - 1.6, y2 + ny * (w2 * 0.8) - 1.6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * jointCap — (B4) the rounded joint: one material-matched disc at every
 * elbow and knee so the tapered quads stop reading as segmented ruler
 * limbs with angular notches. A rim sliver keeps the gilding story.
 */
function jointCap(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, r: number,
  tone: string, rim?: string, rimAlpha = 0.5
): void {
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (rim) {
    ctx.strokeStyle = rim;
    ctx.lineWidth = Math.max(1, r * 0.2);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, Math.PI * 0.75, Math.PI * 1.35);
    ctx.stroke();
  }
}

/**
 * jointBridge (U11d) — the wedge that bridges the two segment normals
 * across a joint, so the tapered quads stop notching at every elbow and
 * knee: the circle caps the pivot, the bridge sews the two limbs into
 * one continuous limb across the bend.
 */
function jointBridge(
  ctx: CanvasRenderingContext2D,
  jx: number, jy: number,
  ax: number, ay: number,
  bx: number, by: number,
  w1: number, w2: number, tone: string
): void {
  const l1 = Math.max(1, Math.hypot(jx - ax, jy - ay));
  const n1x = -(jy - ay) / l1;
  const n1y = (jx - ax) / l1;
  const l2 = Math.max(1, Math.hypot(bx - jx, by - jy));
  const n2x = -(by - jy) / l2;
  const n2y = (bx - jx) / l2;
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.moveTo(jx + n1x * w1, jy + n1y * w1);
  ctx.lineTo(jx + n2x * w2, jy + n2y * w2);
  ctx.lineTo(jx - n2x * w2, jy - n2y * w2);
  ctx.lineTo(jx - n1x * w1, jy - n1y * w1);
  ctx.closePath();
  ctx.fill();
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
/**
 * drawHand (B7) — the two-shape mitt: a palm ellipse plus ONE explicit
 * finger wedge for point/pinch, so the hand reads as a hand at rig scale,
 * not a gold lamp. The far hand takes the variant's dark ink tone with a
 * faint metal rim — it must stop reading as a glowing ball.
 */
function drawHand(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, scale: number,
  glyph: string, angleDeg: number, near: boolean,
  variant: FigureVariant = 'principal'
): void {
  const spec = VARIANTS[variant];
  // (B2 FIX) THE HAND, REBUILT OFF THE WRIST. The old floor (14.5/12px)
  // plus the 2.4/rig compensation ballooned the mitt to ~2× the wrist
  // width at the data rigs — a gold balloon on the end of a broken pipe,
  // with the point wedge a giant triangle. The compensation now tops at
  // 1.1, the palm is a 1.7×-wrist oval, and every glyph carries a real
  // finger mass plus a thumb: the hand reads as a HAND at YouTube scale,
  // at every rig the film stages.
  const handScale = clamp(2.2 / scale, 1, 1.1);
  const r = Math.max(RIG.handR * scale * handScale, near ? 8.2 : 7);
  const far = !near;
  const palmTop = far ? spec.farHand : spec.gild.top;
  const palmBot = far ? hexMix(spec.farHand, '#0E1830', 0.5) : spec.gild.bot;
  const edge = far ? rgba(spec.gild.rim, 0.28) : rgba('#7A5D1E', 0.85);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleDeg * D2R);
  // the ink under-shadow — tight, hugging the new palm
  ctx.fillStyle = rgba(PALETTE.shadow, 0.45);
  ctx.beginPath();
  ctx.ellipse(1.4, 2, r * 1.06, r * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  // the palm — an oval, wider than tall, not a coin
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, palmTop);
  g.addColorStop(1, palmBot);
  const palmFill = (): void => {
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(r * 0.04, r * 0.12, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  // the palm's knuckle relief — one facet so the mass isn't a flat coin
  const knuckleRelief = (): void => {
    ctx.strokeStyle = edge;
    ctx.lineWidth = r * 0.2;
    ctx.beginPath();
    ctx.arc(-r * 0.14, -r * 0.12, r * 0.5, Math.PI * (near ? 0.75 : 1.25), Math.PI * (near ? 1.45 : 1.95));
    ctx.stroke();
  };
  // the finger wedge — a tapered finger, not a noodle, not a triangle
  const wedge = (bx: number, by: number, tx: number, ty: number, halfW: number): void => {
    halfW = Math.max(halfW, 2.6);   // (A3) the finger never thins to a hair
    const dx = tx - bx;
    const dy = ty - by;
    const l = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / l;
    const ny = dx / l;
    ctx.beginPath();
    ctx.moveTo(bx + nx * halfW, by + ny * halfW);
    ctx.lineTo(tx, ty);
    ctx.lineTo(bx - nx * halfW, by - ny * halfW);
    ctx.closePath();
    ctx.fillStyle = palmTop;
    ctx.fill();
    // (U13) the ink edge — a dark outline that keeps the wedge's silhouette
    // readable wherever it crosses an ivory document
    ctx.strokeStyle = far ? rgba('#060B14', 0.85) : rgba('#141F36', 0.9);
    ctx.lineWidth = Math.max(1, r * 0.14);
    ctx.stroke();
  };
  // the thumb — the second shape that kills the balloon read (B2); its
  // tip clears the palm's edge so it reads as a thumb, not a bump
  const thumb = (): void => {
    wedge(r * 0.42, r * 0.3, r * 1.04, -r * 0.3, r * 0.2);
  };
  // (B2 refinement) THE FINGER MASS — at data rigs the hand is ~20px;
  // individual outlined fingers collapse into claw spikes there. The
  // elite construction: fingers are ONE rounded block emerging from
  // under the palm, notched to suggest the separation, with individual
  // index fingers reserved for point/count1 where a single finger
  // carries the gesture.
  const fingerMass = (notches: number, tipScale = 1): void => {
    const fmL = -r * 0.52;
    const fmR = r * 0.46;
    const fmTip = -r * 1.3 * tipScale;
    const fmBase = -r * 0.2;
    const rr = r * 0.18;
    ctx.beginPath();
    ctx.moveTo(fmL, fmBase);
    ctx.lineTo(fmL, fmTip + rr);
    ctx.quadraticCurveTo(fmL, fmTip, fmL + rr, fmTip);
    ctx.lineTo(fmR - rr, fmTip);
    ctx.quadraticCurveTo(fmR, fmTip, fmR, fmTip + rr);
    ctx.lineTo(fmR, fmBase);
    ctx.closePath();
    ctx.fillStyle = palmTop;
    ctx.fill();
    ctx.strokeStyle = far ? rgba('#060B14', 0.85) : rgba('#141F36', 0.9);
    ctx.lineWidth = Math.max(1, r * 0.13);
    ctx.stroke();
    // the separation notches
    ctx.strokeStyle = rgba('#141F36', 0.62);
    ctx.lineWidth = Math.max(1, r * 0.1);
    for (let i = 1; i <= notches; i++) {
      const nx = fmL + ((fmR - fmL) * i) / (notches + 1);
      ctx.beginPath();
      ctx.moveTo(nx, fmTip + r * 0.12);
      ctx.lineTo(nx, fmTip + r * 0.5);
      ctx.stroke();
    }
  };
  if (glyph === 'point') {
    wedge(-r * 0.04, -r * 0.42, r * 0.06, -r * 1.9, r * 0.26);   // the index — a finger, not a fan
    thumb();
    palmFill();
    knuckleRelief();
  } else if (glyph === 'palm') {
    // the open hand: the finger mass, not claws (B2)
    thumb();
    fingerMass(2);
    palmFill();
    knuckleRelief();
  } else if (glyph === 'pinch') {
    wedge(-r * 0.14, -r * 0.3, r * 0.24, -r * 1.3, r * 0.24);
    thumb();
    palmFill();
    knuckleRelief();
  } else if (glyph === 'count1' || glyph === 'count2' || glyph === 'count3') {
    if (glyph === 'count1') {
      wedge(-r * 0.06, -r * 0.36, r * 0.0, -r * 1.44, r * 0.24);
    } else {
      const n = glyph === 'count2' ? 2 : 3;
      thumb();
      fingerMass(n - 1, glyph === 'count3' ? 1.06 : 1);
    }
    palmFill();
    knuckleRelief();
  } else {
    palmFill();
    knuckleRelief();
    if (glyph === 'fist') {
      ctx.strokeStyle = far ? rgba('#0A1220', 0.9) : rgba('#6E541B', 0.9);
      ctx.lineWidth = r * 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, Math.PI * 0.15, Math.PI * 0.95);
      ctx.stroke();
    }
  }
  // the far hand's faint rim — enough to read the form in the dark
  if (far) {
    ctx.strokeStyle = rgba(spec.gild.rim, 0.22);
    ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, Math.PI * 1.05, Math.PI * 1.65);
    ctx.stroke();
  }
  // the watch — the near wrist only, the estate's hardware
  if (near) {
    ctx.strokeStyle = spec.gild.top;
    ctx.lineWidth = r * 0.3;
    ctx.beginPath();
    ctx.arc(0, r * 1.16, r * 0.68, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.fillStyle = spec.gild.rim;
    ctx.beginPath();
    ctx.arc(0, r * 0.98, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── the head ────────────────────────────────────────────────────────────────
/**
 * drawHead (B4 / B9 / B10) — the face is the film's emotional channel and
 * the head carries the brand hook: the Principal's swept-back hair and
 * round glasses read at 320px; the Skeptic's flat block and heavy brow;
 * the Heir's fuller crest. Almond eyes with a hard lid line keep the
 * figure awake; the brow travel is doubled so the expression register
 * survives rig scale 3.1.
 * (B5/B9) the head runs TWO frames: the SKULL (skullScale — the damped
 * share of the face LOD floor) and the FEATURES (faceScale — full). The
 * skull stays adult while the glasses and eyes keep their weight.
 */
function drawHead(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, scale: number,
  pose: Pose, t: number,
  opts: { talk: number; viseme: string; faceScale: number; skullScale?: number; variant?: string;
          lookDeg?: number; lookDX?: number; lookDY?: number; faceDir?: number;
          sway?: number }
): void {
  const variant = (opts.variant ?? 'principal') as FigureVariant;
  const spec = VARIANTS[variant];
  // (B5 FIX) the skull frame — the damped scale; the feature frame rides
  // on top of it so the face keeps its identity without the bobble
  const skullK = opts.skullScale ?? 1;
  const rx = RIG.headRX * scale * skullK;
  const ry = RIG.headRY * scale * skullK;
  const featureK = Math.max(1, (opts.faceScale ?? 1) / skullK);
  ctx.save();
  ctx.translate(cx, cy);
  // the face mirrors toward whoever the figure is engaging (3.1: real
  // blocking — two figures in one frame must FACE each other)
  if ((opts.faceDir ?? 1) < 0) ctx.scale(-1, 1);
  // ── the spine-and-head chain (3.6): the head LOOKS AT whatever the
  // hand's IK target is — one clamped angle + one pupil shift. This is
  // the change that makes every interaction motif feel alive.
  ctx.rotate((pose.headTilt * 0.6 + (opts.lookDeg ?? 0)) * D2R);

  // (B9 FIX) THE NECK — the head must FLOAT on a visible throat, not sit
  // on the collar like a pin. A skin-toned cylinder drops from the jaw
  // into the shirt, the jaw casts its shadow across it (the single
  // strongest head/torso separation cue in portrait work), and the shirt
  // collar closes the base before the coat takes over.
  const neckGrad = ctx.createLinearGradient(0, ry * 0.5, 0, ry * 2);
  neckGrad.addColorStop(0, '#E2D3B2');   // in the jaw's shadow
  neckGrad.addColorStop(0.55, '#EFE3C8');
  neckGrad.addColorStop(1, '#D9CBA8');
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.26, ry * 0.5);
  ctx.lineTo(rx * 0.26, ry * 0.5);
  ctx.lineTo(rx * 0.4, ry * 2);
  ctx.lineTo(-rx * 0.4, ry * 2);
  ctx.closePath();
  ctx.fill();
  // the jaw's cast shadow — the separation the old figure never had
  ctx.fillStyle = rgba('#141F36', 0.4);
  ctx.beginPath();
  ctx.ellipse(0, ry * 0.64, rx * 0.3, ry * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // the throat's lamp-side rim — the material story
  ctx.strokeStyle = rgba(spec.gild.rim, 0.22);
  ctx.lineWidth = Math.max(1, rx * 0.05);
  ctx.beginPath();
  ctx.arc(0, ry * 0.84, rx * 0.34, Math.PI * 0.75, Math.PI * 1.2);
  ctx.stroke();

  // the head disc — warm ivory with lamp shading
  const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.42, rx * 0.2, 0, 0, rx * 1.35);
  g.addColorStop(0, '#F7EEDD');
  g.addColorStop(0.72, '#EFE3C8');
  g.addColorStop(1, '#C8B88E');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // the key-side rim — the variant's metal
  // (B3 FIX) the old rim ran brow→jaw at rx·0.1 width: a full-height
  // wire down the cheek. The rim is a CREST now — a short arc over the
  // skull's crown line, at half the old weight.
  ctx.strokeStyle = spec.headRim;
  ctx.lineWidth = Math.max(1.2, rx * 0.06);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 0.78, Math.PI * 1.3);
  ctx.stroke();
  // the ink counter-rim — likewise shortened (B3)
  ctx.strokeStyle = rgba('#1B2A44', 0.6);
  ctx.lineWidth = Math.max(1.0, rx * 0.05);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 1.86, Math.PI * 2.32);
  ctx.stroke();

  // ── the silhouette hook (B10 / B5) — the brand mark that survives 320px
  const hair = spec.face.hair;
  const hairSway = opts.sway ?? 0;
  if (hair === 'swept') {
    // (B5) the Principal's hair is no longer a swim cap: the crest
    // carries VOLUME above the skull line, a side part sweeps back off
    // the forehead, a sideburn anchors the ear and a nape lock breaks the
    // skull line at the back — the head reads as groomed estate counsel.
    ctx.save();
    ctx.translate(hairSway * 0.4, 0);
    ctx.fillStyle = rgba(spec.face.hairTone, 0.96);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.99, -ry * 0.02);
    // the back — down into the nape lock
    ctx.quadraticCurveTo(-rx * 1.1, ry * 0.16, -rx * 0.97, ry * 0.3);
    ctx.quadraticCurveTo(-rx * 0.88, ry * 0.36, -rx * 0.84, ry * 0.18);
    // up the back of the skull, over a crest that breaks the skull line
    ctx.quadraticCurveTo(-rx * 1.02, -ry * 0.78, -rx * 0.3, -ry * 1.1);
    ctx.quadraticCurveTo(rx * 0.55, -ry * 1.26, rx * 0.9, -ry * 0.55);
    // the front hairline — swept back off the forehead
    ctx.quadraticCurveTo(rx * 0.93, -ry * 0.3, rx * 0.55, -ry * 0.38);
    ctx.quadraticCurveTo(rx * 0.02, -ry * 0.62, -rx * 0.5, -ry * 0.52);
    ctx.quadraticCurveTo(-rx * 0.82, -ry * 0.44, -rx * 0.99, -ry * 0.02);
    ctx.closePath();
    ctx.fill();
    // the side part — the groom line, swept back from the crown
    ctx.strokeStyle = rgba('#F8F1E0', 0.24);
    ctx.lineWidth = Math.max(1.2, rx * 0.05);
    ctx.beginPath();
    ctx.moveTo(rx * 0.16, -ry * 1.0);
    ctx.quadraticCurveTo(-rx * 0.28, -ry * 0.9, -rx * 0.62, -ry * 0.5);
    ctx.stroke();
    // the sideburn — anchors the hair at the ear
    ctx.fillStyle = rgba(spec.face.hairTone, 0.96);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.84, -ry * 0.08);
    ctx.lineTo(-rx * 0.8, ry * 0.32);
    ctx.lineTo(-rx * 0.66, ry * 0.26);
    ctx.lineTo(-rx * 0.72, -ry * 0.14);
    ctx.closePath();
    ctx.fill();
    // the sheen — the lamp on the crest
    ctx.strokeStyle = rgba(spec.gild.rim, 0.3);
    ctx.lineWidth = Math.max(1, rx * 0.06);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.7, -ry * 0.44);
    ctx.quadraticCurveTo(-rx * 0.08, -ry * 0.94, rx * 0.6, -ry * 0.68);
    ctx.stroke();
    ctx.restore();
  } else if (hair === 'flat') {
    // the Skeptic: a flat block with a straight hairline and sideburns
    ctx.fillStyle = rgba(spec.face.hairTone, 0.96);
    ctx.beginPath();
    ctx.moveTo(-rx * 1.0, -ry * 0.34);
    ctx.lineTo(-rx * 0.96, -ry * 0.98);
    ctx.lineTo(rx * 0.88, -ry * 0.94);
    ctx.lineTo(rx * 0.78, -ry * 0.5);
    ctx.lineTo(rx * 0.3, -ry * 0.56);
    ctx.lineTo(-rx * 0.2, -ry * 0.5);
    ctx.lineTo(-rx * 0.66, -ry * 0.56);
    ctx.lineTo(-rx * 0.94, -ry * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-rx * 0.99, -ry * 0.36, rx * 0.14, ry * 0.4);
    ctx.fillRect(rx * 0.85, -ry * 0.34, rx * 0.14, ry * 0.34);
    // (U12) the jaw-length beard — the Skeptic's casting hook: a heavy
    // block hugging the cheek line and hanging past the jaw, notched
    // under the nose so the mouth still reads. The duo stays cast at
    // 320px: glasses vs beard.
    ctx.fillStyle = rgba(spec.face.hairTone, 0.96);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.86, ry * 0.04);
    ctx.quadraticCurveTo(-rx * 0.94, ry * 0.56, -rx * 0.60, ry * 0.96);
    ctx.quadraticCurveTo(-rx * 0.30, ry * 1.24, 0, ry * 1.24);
    ctx.quadraticCurveTo(rx * 0.30, ry * 1.24, rx * 0.60, ry * 0.96);
    ctx.quadraticCurveTo(rx * 0.94, ry * 0.56, rx * 0.86, ry * 0.04);
    ctx.quadraticCurveTo(rx * 0.30, ry * 0.58, 0, ry * 0.58);
    ctx.quadraticCurveTo(-rx * 0.30, ry * 0.58, -rx * 0.86, ry * 0.04);
    ctx.closePath();
    ctx.fill();
    // the beard's lamp-side rim — the material story
    ctx.strokeStyle = rgba(spec.gild.rim, 0.22);
    ctx.lineWidth = Math.max(1, rx * 0.05);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.58, ry * 1.02);
    ctx.quadraticCurveTo(0, ry * 1.18, rx * 0.58, ry * 1.02);
    ctx.stroke();
  } else {
    // the Heir: a fuller, rounder crest breaking the skull line
    ctx.fillStyle = rgba(spec.face.hairTone, 0.94);
    ctx.beginPath();
    ctx.arc(-rx * 0.42, -ry * 0.62, rx * 0.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.arc(rx * 0.24, -ry * 0.68, rx * 0.52, Math.PI * 1.1, Math.PI * 2.35);
    ctx.arc(rx * 0.72, -ry * 0.4, rx * 0.34, Math.PI * 1.2, Math.PI * 2.4);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.62, rx * 0.92, ry * 0.5, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // (U12) the longer fringe — the front lock sweeps down past the brow
    // line: the Heir's softer, younger silhouette against the Principal's
    // groomed sweep and the Skeptic's block-and-beard
    ctx.fillStyle = rgba(spec.face.hairTone, 0.94);
    ctx.beginPath();
    ctx.moveTo(rx * 0.06, -ry * 0.96);
    ctx.quadraticCurveTo(rx * 0.72, -ry * 0.88, rx * 0.86, -ry * 0.34);
    ctx.quadraticCurveTo(rx * 0.62, ry * 0.08, rx * 0.18, -ry * 0.14);
    ctx.quadraticCurveTo(rx * 0.02, -ry * 0.52, rx * 0.06, -ry * 0.96);
    ctx.closePath();
    ctx.fill();
  }

  // ── the face (ink on ivory) ──
  const ink = rgba('#101A30', 0.94);
  const eyeY = -ry * 0.02;
  const eyeGap = rx * 0.42;
  const blink = pose.blinkT ?? blinkAt(t, opts.talk > 0 ? 3 : 0);
  const eyeOpen = 1 - clamp01(blink);
  // brows (B9: the travel range is doubled — expression must survive scale)
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.9, rx * (spec.face.browHeavy ? 0.17 : 0.13) * featureK);
  ctx.lineCap = 'round';
  const browY = eyeY - ry * 0.34 + pose.browRaise * ry * 0.28;
  const bA = pose.browAngle * D2R;
  ctx.beginPath();
  ctx.moveTo(-eyeGap - rx * 0.22, browY + Math.sin(bA) * rx * 0.2 + ry * 0.05);
  ctx.quadraticCurveTo(-eyeGap, browY - ry * 0.08, -eyeGap + rx * 0.2, browY + Math.sin(bA) * rx * 0.16);
  ctx.moveTo(eyeGap - rx * 0.2, browY - ry * 0.06 - Math.sin(bA) * rx * 0.1);
  ctx.quadraticCurveTo(eyeGap, browY - ry * 0.09, eyeGap + rx * 0.24, browY + ry * 0.03 - Math.sin(bA) * rx * 0.14);
  ctx.stroke();
  // the eyes (B9) — almond shapes with a hard lid line: awake, not asleep
  // (B5) the almonds ride the FEATURE frame — the identity survives the
  // damped skull
  const almond = (ex: number, open: number, wScale: number): void => {
    const ew = rx * 0.2 * featureK * wScale;
    const eh = ry * 0.16 * featureK * open;
    if (eh < ry * 0.012) return;
    ctx.beginPath();
    ctx.moveTo(ex - ew, eyeY);
    ctx.quadraticCurveTo(ex, eyeY - eh * 1.55, ex + ew, eyeY);
    ctx.quadraticCurveTo(ex, eyeY + eh * 1.3, ex - ew, eyeY);
    ctx.closePath();
    ctx.fillStyle = '#F8F1E0';
    ctx.fill();
    // the pupil — shifted toward the look-at target (the eye leads the head)
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(ex + rx * 0.03 + (opts.lookDX ?? 0) * rx * 0.12, eyeY + eh * 0.12 + (opts.lookDY ?? 0) * ry * 0.1, Math.max(2.1, rx * 0.078 * featureK), 0, Math.PI * 2);
    ctx.fill();
    // the hard upper lid
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(2.0, rx * 0.11 * featureK);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - ew, eyeY);
    ctx.quadraticCurveTo(ex, eyeY - eh * 1.55, ex + ew, eyeY);
    ctx.stroke();
    // the soft lower lid
    ctx.lineWidth = Math.max(1, rx * 0.05);
    ctx.beginPath();
    ctx.moveTo(ex - ew * 0.72, eyeY + eh * 0.92);
    ctx.quadraticCurveTo(ex, eyeY + eh * 1.3, ex + ew * 0.72, eyeY + eh * 0.92);
    ctx.stroke();
  };
  if (eyeOpen > 0.06) {
    almond(-eyeGap, eyeOpen * (0.9 * pose.eyeL), 1);
    almond(eyeGap, eyeOpen * (0.9 * pose.eyeR), 1.08);
  } else {
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.6, rx * 0.12);
    ctx.beginPath();
    ctx.moveTo(-eyeGap - rx * 0.15, eyeY);
    ctx.lineTo(-eyeGap + rx * 0.15, eyeY);
    ctx.moveTo(eyeGap - rx * 0.15, eyeY);
    ctx.lineTo(eyeGap + rx * 0.16, eyeY);
    ctx.stroke();
  }
  // the round glasses — the Principal's thumbnail signature (B10)
  if (spec.face.glasses) {
    const lensR = rx * 0.32 * featureK;
    ctx.strokeStyle = rgba('#101A30', 0.88);
    ctx.lineWidth = Math.max(1.8, rx * 0.09 * featureK);
    ctx.beginPath();
    ctx.arc(-eyeGap, eyeY, lensR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeGap, eyeY, lensR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-eyeGap + lensR, eyeY - rx * 0.04);
    ctx.quadraticCurveTo(0, eyeY - rx * 0.14, eyeGap - lensR, eyeY - rx * 0.04);
    ctx.stroke();
    // (B3 FIX) THE TEMPLES — short arms from the lens to the EAR, angled
    // down to the ear line and half the old weight. The old strokes ran
    // to ±0.94rx at eye height and, stacked over the two full-height rim
    // arcs and the hair edge, read as headphone wires running past the
    // jaw. They now land ON the ear hints like real spectacles.
    ctx.lineWidth = Math.max(1.5, rx * 0.055);
    ctx.beginPath();
    ctx.moveTo(-eyeGap - lensR * 0.92, eyeY - ry * 0.02);
    ctx.lineTo(-rx * 0.82, ry * 0.1);
    ctx.moveTo(eyeGap + lensR * 0.92, eyeY - ry * 0.02);
    ctx.lineTo(rx * 0.82, ry * 0.1);
    ctx.stroke();
    // the lens glint — the lamp in the glass
    ctx.strokeStyle = rgba('#F8F1E0', 0.5);
    ctx.lineWidth = Math.max(1, rx * 0.05);
    ctx.beginPath();
    ctx.arc(-eyeGap, eyeY, lensR * 0.72, Math.PI * 1.05, Math.PI * 1.45);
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
  ctx.lineWidth = Math.max(2.0, rx * 0.12);
  if (talk <= 0.02) {
    // the resting mouth — the composed half-smile
    ctx.beginPath();
    ctx.moveTo(-rx * 0.22, mouthY);
    ctx.quadraticCurveTo(rx * 0.02, mouthY + ry * (0.1 + pose.smile * 0.12), rx * 0.3, mouthY - ry * 0.02);
    ctx.stroke();
  } else {
    const open = clamp01(talk);
    // (B4 FIX) THE MOUTH SPEAKS, IT DOES NOT GASP. The old 1.25×1.15
    // viseme spread on a 0.92 envelope with a 0.85-alpha ink fill made
    // every spoken line a large black oval dominating the lower face.
    // Speech reads on the MOTION, not the area: the oval is a third of
    // the old size, the fill sits at 0.5 alpha, the viseme spread is a
    // whisper of the old range.
    const wide = v === 'A' || v === 'E' ? 1.04 : v === 'B' ? 0.6 : 0.86;
    const tall = v === 'A' ? 0.72 : v === 'B' ? 0.4 : v === 'C' ? 0.55 : v === 'D' ? 0.5 : 0.62;
    ctx.beginPath();
    ctx.ellipse(rx * 0.05, mouthY + open * ry * 0.03, rx * 0.125 * wide, ry * 0.085 * tall * open, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#2A1E28', 0.5);
    ctx.fill();
    ctx.stroke();
  }
  // the ears — small hints BOTH sides; the temple arms land on them (B3)
  ctx.strokeStyle = rgba('#101A30', 0.4);
  ctx.lineWidth = Math.max(1, rx * 0.06);
  ctx.beginPath();
  ctx.arc(-rx * 0.86, ry * 0.1, rx * 0.13, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rx * 0.86, ry * 0.1, rx * 0.13, Math.PI * 1.7, Math.PI * 2.5);
  ctx.stroke();
  // (B9 FIX) THE SHIRT COLLAR — an ivory chevron closing over the throat
  // base with the variant's metal edge: the neck enters the coat
  // visibly, the pin-head read is gone. Shallow by design — it reads as
  // the shirt's collar band, not a bib.
  ctx.fillStyle = '#F3EADA';
  ctx.beginPath();
  ctx.moveTo(-rx * 0.34, ry * 1.84);
  ctx.lineTo(0, ry * 2.04);
  ctx.lineTo(rx * 0.34, ry * 1.84);
  ctx.quadraticCurveTo(0, ry * 1.96, -rx * 0.34, ry * 1.84);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(spec.gild.rim, 0.32);
  ctx.lineWidth = Math.max(1, rx * 0.05);
  ctx.beginPath();
  ctx.moveTo(-rx * 0.34, ry * 1.84);
  ctx.lineTo(0, ry * 2.04);
  ctx.lineTo(rx * 0.34, ry * 1.84);
  ctx.stroke();
  ctx.restore();
}

// ── shoes ───────────────────────────────────────────────────────────────────
/**
 * drawShoe (B8) — the shorter dress shoe with a heel notch: the foot now
 * reads as a foot with a heel and a toe, not a 50px ski paddle.
 */
function drawShoe(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, scale: number,
  toeDeg: number, dirSign: number
): void {
  const L = RIG.footLen * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(toeDeg * D2R);
  // the sole — a slim base under the foot
  ctx.fillStyle = '#0A1220';
  ctx.beginPath();
  ctx.ellipse(L * 0.3 * dirSign, L * 0.06, L * 0.72, L * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  // the ink body — toe lobe
  ctx.fillStyle = '#111C32';
  ctx.beginPath();
  ctx.ellipse(L * 0.42 * dirSign, -L * 0.12, L * 0.5, L * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  // the heel lobe — separated by the notch
  ctx.beginPath();
  ctx.ellipse(-L * 0.26 * dirSign, -L * 0.1, L * 0.3, L * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  // the heel notch — the read of a real shoe
  ctx.strokeStyle = rgba('#060B14', 0.9);
  ctx.lineWidth = Math.max(1.2, L * 0.1);
  ctx.beginPath();
  ctx.moveTo(-L * 0.02 * dirSign, -L * 0.34);
  ctx.lineTo(-L * 0.02 * dirSign, L * 0.16);
  ctx.stroke();
  // the arch shear between heel and toe
  ctx.beginPath();
  ctx.moveTo(-L * 0.02 * dirSign, L * 0.14);
  ctx.lineTo(L * 0.16 * dirSign, -L * 0.02);
  ctx.stroke();
  // (U15) the gold reflected rim — the standing-in-lamplight cue: the
  // floor's warm bounce along the sole's bottom edge (~3px at data rigs)
  ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
  ctx.lineWidth = Math.max(2.4, L * 0.14);
  ctx.beginPath();
  ctx.ellipse(L * 0.3 * dirSign, L * 0.06, L * 0.72, L * 0.18, 0, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();
  // the gold cap
  ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
  ctx.lineWidth = Math.max(1.2, L * 0.09);
  ctx.beginPath();
  ctx.arc(L * 0.68 * dirSign, -L * 0.14, L * 0.2, -Math.PI * 0.5, Math.PI * 0.6);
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
  /** ms since the figure landed (walk arrival) — drives the body land-squash (B5) */
  landAt?: number;
}

// ── the interaction ledger (gate 2, 3.7): counts pointAt/contact fires
// per frame — the sweep asserts every data beat puts the hand on the object
export const interactionLedger = { pointAt: 0, contact: 0 };
export function resetInteractionLedger(): void {
  interactionLedger.pointAt = 0;
  interactionLedger.contact = 0;
}

// (audit B15) the drawn-head registry — drawStickmanV3 reports each
// staged figure's TRUE head center and radius as a side effect of
// drawing, so scene-level furniture anchored to the head (the speaker
// cue arcs, the speech tails) lands on the actual pixels, not on a
// formula's guess of where the head might be. Read AFTER the figure
// draws, keyed by figureTag.
export const figureHeadRegistry = new Map<string, { x: number; y: number; r: number }>();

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
  const alpha = o.alpha ?? 1;
  if (alpha <= 0.004) return;
  const sceneKey = (o.figureTag ?? 'figure') + '@' + Math.round(cx0);
  bbReset(sceneKey);
  const variant: FigureVariant = o.variant ?? 'principal';
  const spec = VARIANTS[variant];

  // ── the rig consumes the stride (B2): walkPhase was declared since the
  // v3 rewrite and never read — the walk slid a frozen pose across the
  // floor. The stride phase now drives a walk cycle blended over the
  // scene pose, so the feet plant at the coded 155px stride.
  const walk = o.walkPhase !== undefined
    ? walkPoseAt(o.walkPhase, o.flip ? -1 : 1)
    : null;
  let pose = walk ? blendPose(o.pose, walk, 0.9) : o.pose;

  // ── (C6) the crop guard — ALWAYS ON, inside the rig. The audit caught
  // presenters half-cropped at the frame edge (the decision matrix beat
  // shipped a bbox that ran past the right border; the engine's area gate
  // only ran with --guard). A SETTLED figure's drawn envelope must sit
  // inside the frame: the rig clamps its own center-line so the body
  // stays on screen, in SCREEN space (the camera's dolly scale and drift
  // are part of the math).
  // (P3.2 / audit B10 refinement) the envelope is DIRECTIONAL: the
  // gesture arm reaches to the figure's FACING side, so that side is
  // held to the full arm reach, while the far side is held to the
  // torso's own envelope. The old symmetric estimate (full arm reach on
  // BOTH sides) pushed every left-column presenter ~280px right of his
  // stage — ONTO the content he was meant to stand beside (the hidden
  // mechanism behind the left-presenter half of the occlusion table).
  if (!walk) {
    const leanRad0 = (pose.lean) * D2R;
    const torsoHalf = 34 * scale
      + Math.abs(Math.sin(leanRad0)) * RIG.spineLen * scale
      + RIG.headRX * scale * 2.2;
    const gestureHalf = (RIG.upperArm + RIG.lowerArm + RIG.shoulderX) * scale + 22;
    const camS = camState.scale || 1;
    const camDx = camState.dx || 0;
    const frameW = ctx.canvas.width;
    // screen_x = camS * x + camDx  (the director's transform about center)
    // flip=true faces LEFT: the gesture arm swings left of the center-line
    const cxMax = (frameW - 22 - camDx) / camS - (o.flip ? torsoHalf : gestureHalf);
    const cxMin = (22 - camDx) / camS + (o.flip ? gestureHalf : torsoHalf);
    if (cxMax > cxMin) cx0 = clamp(cx0, cxMin, cxMax);
  }

  // ── the body takes the classic principles (B5 + B25): the land-squash —
  // pelvis drops, knees fold — was applied to panels and props but never
  // to the figure. landAt is ms-since-landing; landPulse is 0 outside
  // the 300ms window, so standing figures are untouched.
  // (B25) THE WEIGHT ARRIVES: the old squash (a 5px·scale root drop and
  // an 18° knee fold in 226ms) measured ~2% of the figure's height at
  // the data rigs — a twitch under the perceptual floor, not weight
  // arriving. The landing now sinks the PELVIS ~5.5% of the figure
  // (a 38px drop at rig 2.7) through a 34° knee fold, pitches the torso
  // into the impact and drops the shoulder — while the FEET STAY
  // PLANTED (the old root drop pushed the shoes below the floor line).
  const land = o.landAt !== undefined ? landPulse(o.landAt) : 0;
  if (land > 0) {
    pose = {
      ...pose,
      lLL: pose.lLL + land * 34,
      rLL: pose.rLL + land * 34,
      lLU: pose.lLU + land * 6.5,
      rLU: pose.rLU + land * 6.5,
      lean: pose.lean + land * 3.2,
      shoulderDrop: pose.shoulderDrop + land * 5.5,
      headTilt: pose.headTilt + land * 2.4,
    };
  }

  // ── the gesture accent clocks (B7): acc + followAge drive the coat's
  // hem sway, the pocket square's flutter and the hair's settle — the
  // secondary motion must exist before the torso paints, not only at
  // the near arm. Pure in (t, wordTimes).
  const acc = accentPulse(t, o.wordTimes ?? []);
  let followAge = 1e9;
  for (const wt of o.wordTimes ?? []) {
    const dt = t - wt;
    if (dt >= 0 && dt < followAge) followAge = dt;
  }
  const followSpring = followAge < 900 ? springTo(0, acc, followAge, 110, 13) : 0;
  // the stride sway — the cloth trails the body's last move: opposite
  // the stride swing on a walk, opposite the gesture strike at rest
  const walkSwing = walk ? Math.sin((o.walkPhase ?? 0) * Math.PI * 2) : 0;

  // ── skeleton solve ──────────────────────────────────────────────────────
  // Convention (matching the pose library): limbs measured from vertical-
  // down at their root; + = forward (+x). Knee/elbow bend adds forward.
  const flipS = o.flip ? -1 : 1;
  // (B7) the hem sway — flipped figures trail their cloth the other way
  const hemLag = -walkSwing * 3.2 * scale + followSpring * 2.4 * scale * flipS;
  // (U16) the weight pass — the coat hem's ANGULAR sway: ±1.2° at the
  // hem control points on the walk/lean clock, and the accent settle
  // layered on top. The cloth now answers the body's turn, not just its
  // stride — the cheapest weight-and-personality upgrade in the engine.
  const hemClock = walk
    ? Math.sin((o.walkPhase ?? 0) * Math.PI * 2)
    : Math.sin((t / 5200) * Math.PI * 2 + 1.2) + followSpring * 0.35 * flipS;
  const hemSwayX = Math.sin(hemClock * 1.2 * D2R) * RIG.spineLen * scale * 0.42;
  const px = cx0;
  // (B25) the feet STAY PLANTED on the ground line through the squash —
  // the old `land * 5 * scale` root drop sank the shoes below the floor
  // while the pelvis never moved; the pelvis now sinks instead (below).
  const py = groundY0 + pose.rootY * scale;
  // (U19) the figure weight shift — 1.5% of the body's height on the
  // cadence clock: the room's one breath moves the banker with it (the
  // shift rides rootY BEFORE the pelvis solves, so the feet stay planted)
  pose = { ...pose, rootY: pose.rootY + cadenceWeightShift(t) * 1.0 };
  // the pelvis auto-plants: standing height follows the pose's own leg
  // reach, so the bent resting knees (B8) keep the feet on the floor.
  const legReach = (lu: number, ll: number): number =>
    RIG.upperLeg * Math.cos(lu * D2R) + RIG.lowerLeg * Math.cos((lu + ll) * D2R);
  const reachL = legReach(pose.lLU, pose.lLL) - pose.lLift;
  const reachR = legReach(pose.rLU, pose.rLL) - pose.rLift;
  const pelvisAllowance = walk
    ? RIG.upperLeg + RIG.lowerLeg - 4
    : clamp(Math.max(reachL, reachR), 78, 96) - land * 14;   // (B25) the pelvis sinks to the planted feet
  const pelvisY = py - pelvisAllowance * scale;
  const pelvisX = px;
  // (B8) the variant's build — the Skeptic stands wider at the hips
  const bulk = spec.build;
  const hipHalf = RIG.hipX * (0.86 + 0.14 * bulk);
  const hipLX = pelvisX - hipHalf * scale;
  const hipRX = pelvisX + hipHalf * scale;
  // (3.3) weight and ground contact: the pelvis TILTS WITH the spine —
  // tilt follows every lean change (tilt = lean × 0.4) instead of being a
  // static pose constant
  const pelvisTiltUsed = pose.pelvisTilt + pose.lean * 0.4;
  const hipLY = pelvisY + pelvisTiltUsed * 0.12 * scale;
  const hipRY = pelvisY - pelvisTiltUsed * 0.12 * scale;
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
  let neckX = pelvisX + Math.sin(leanRad) * RIG.spineLen * scale;
  let neckY = pelvisY - Math.cos(leanRad) * RIG.spineLen * scale;

  // ── the reach lean (A2): when the hand's target sits beyond the arm's
  // arc, the TORSO carries the last of the distance — the spine leans
  // toward the target — instead of the arm straightening into a pole
  // and the hand parking 40–60px short of the object it is meant to
  // touch. The shoulder shifts up to 30% of the spine length; the
  // head, shoulders and coat ride the same lean, so the body reads as
  // one piece reaching, not an arm extruding.
  const armReach = (RIG.upperArm + RIG.lowerArm) * scale;
  {
    let tx: number | null = null;
    let ty: number | null = null;
    if (o.contact) {
      tx = o.contact.x;
      ty = o.contact.y;
    } else if (o.pointAt) {
      tx = clamp(neckX, o.pointAt.x, o.pointAt.x + o.pointAt.w);
      ty = clamp(neckY, o.pointAt.y, o.pointAt.y + o.pointAt.h);
    }
    if (tx !== null && ty !== null) {
      const dx0 = tx - neckX;
      const dy0 = ty - neckY;
      const dist0 = Math.max(1, Math.hypot(dx0, dy0));
      const excess = dist0 - armReach * 0.94;
      if (excess > 0) {
        const shift = Math.min(excess * 0.85, RIG.spineLen * scale * 0.30);
        neckX += (dx0 / dist0) * shift;
        neckY += (dy0 / dist0) * shift;
      }
    }
  }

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
  // (B6) the face has a LOD floor: the glasses, the almond eyes, the
  // watch and the pocket square were designed at rig 3.1 — below rig
  // ~2.4 they collapsed to ~5px noise and the character lost his
  // identity exactly where he spends most screen time. The head keeps
  // a constant visual weight across the film's rig range (the classic
  // small-figure proportion trick), with its center lifted so the jaw
  // stays on the collar line.
  // (B5 FIX) the LOD floor is a WHISPER of the old boost — the old
  // 1.25–1.42 inflation was the bobblehead's accomplice: the skull
  // itself blew up exactly where the film stages him most. The floor
  // now protects the FEATURES only; the SKULL takes a damped 40% share
  // (skullScale), so the head reads adult at every rig while the
  // glasses and eyes keep their weight.
  const faceTotal = (o.faceScale ?? 1)
    * (scale < 2.4 ? Math.max(1.1, Math.min(1.22, 2.1 / scale)) : 1);
  const skullScale = 1 + (faceTotal - 1) * 0.4;
  // (B9 FIX) the head hangs on a VISIBLE NECK: the jaw underside is
  // pinned 7px·scale above the collar line at every rig and face scale —
  // the throat, its cast shadow and the shirt collar live in that band.
  // The old center-off-(neckLen + 0.85·head) formula let the inflated
  // face sink INTO the collar: the pin-head read.
  const headY = neckY - (2.6 + 7.0 + RIG.headRY * skullScale * 0.96) * scale;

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
    interactionLedger.contact += o.contact ? 1 : 0;
    interactionLedger.pointAt += o.contact ? 0 : 1;
    // (B1 FIX — THE NATURAL ELBOW) the old bendSign = bend × flipS let
    // scene hints park the elbow on EITHER side of the reach; half the
    // film held a crane arm — elbow above the hand, forearm angling
    // back down, a pose no human arm can hold (frames 03, 07, 08, 09,
    // 12, 14, 18, 26, 39, 43). The arm has ONE bend law: the elbow
    // rides the DOWN side of the shoulder→hand line for a forward
    // reach, mirrored when the figure is flipped — the forearm always
    // RISES toward the hand. Scene bend hints are no longer trusted
    // for the side.
    const j = solveIK(nearShoulder, nearShoulderY, contactTarget.x, contactTarget.y, RIG.upperArm * scale, RIG.lowerArm * scale, -flipS);
    nearArm = {
      ex: j.jx, ey: j.jy,
      hx: contactTarget.x, hy: contactTarget.y,
      handA: Math.atan2(contactTarget.x - nearShoulder, -(contactTarget.y - nearShoulderY)) / D2R * flipS,
    };
  }

  // ── draw order: far limbs → torso → near limbs → head ───────────────────
  ctx.save();
  ctx.globalAlpha = alpha;

  // the far arm (B6): rim-lit at 0.3 alpha like the far leg — the far
  // limbs must survive the silhouette, or both figures read one-armed.
  const farArm = armSolve(
    o.flip ? shoulderRX : shoulderLX, o.flip ? shoulderRY : shoulderLY,
    o.flip ? pose.rAU : pose.lAU, o.flip ? pose.rAL : pose.lAL
  );
  // (U15) THE GROUNDING — groundShadowV3 in EVERY scene (the old cut
  // skipped it entirely: figures floated with no floor relationship).
  // Drawn under the figure at the feet midpoint with the lean skew, the
  // shadow alpha raised 0.5 → 0.55 so the contact reads at mobile bitrate.
  if ((o.shadow ?? 0) > 0) {
    const shadowA = (o.shadow ?? 0.5) * 1.1;
    groundShadowV3(ctx, (legL.ax + legR.ax) / 2, groundY0, scale, Math.min(0.62, shadowA), pose.lean * 3.2);
  }
  const farRim = { rim: true, rimTone: spec.limbRim, rimAlpha: 0.3 };
  taperStroke(ctx, o.flip ? shoulderRX : shoulderLX, o.flip ? shoulderRY : shoulderLY, farArm.ex, farArm.ey, 5.6 * scale, 4.8 * scale, { ink: true, ...farRim });
  taperStroke(ctx, farArm.ex, farArm.ey, farArm.hx, farArm.hy, 4.8 * scale, 4.2 * scale, { ink: true, ...farRim });
  // (B4) the far elbow cap + (U11d) the normal bridge
  jointCap(ctx, farArm.ex, farArm.ey, 4.2 * scale, '#22314E');
  jointBridge(ctx, farArm.ex, farArm.ey, o.flip ? shoulderRX : shoulderLX, o.flip ? shoulderRY : shoulderLY, farArm.hx, farArm.hy, 4.8 * scale, 4.2 * scale, '#22314E');
  drawHand(ctx, farArm.hx, farArm.hy, scale, o.flip ? pose.rHand : pose.lHand, farArm.handA, false, variant);
  bbTouch(farArm.hx, farArm.hy, 10);

  // the far leg
  const farLeg = o.flip ? legR : legL;
  const nearLeg = o.flip ? legL : legR;
  const farLift = o.flip ? pose.rLift : pose.lLift;
  // (U11b) the pelvis mass — the trouser block BEHIND both legs, from
  // hipX±14·scale spanning ~18·scale below the hip line: the hollow
  // crotch between the two thigh strokes fills with trouser, not with
  // the room
  ctx.fillStyle = spec.trousers;
  ctx.beginPath();
  ctx.moveTo(pelvisX - 14 * scale * bulk, pelvisY - 5 * scale);
  ctx.lineTo(pelvisX + 14 * scale * bulk, pelvisY - 5 * scale);
  ctx.lineTo(pelvisX + 12.4 * scale, pelvisY + 18 * scale);
  ctx.quadraticCurveTo(pelvisX, pelvisY + 24 * scale, pelvisX - 12.4 * scale, pelvisY + 18 * scale);
  ctx.closePath();
  ctx.fill();
  taperStroke(ctx, o.flip ? hipRX : hipLX, o.flip ? hipRY : hipLY, farLeg.kx, farLeg.ky, 10.2 * scale, 8.4 * scale, { ink: true, rim: true });
  taperStroke(ctx, farLeg.kx, farLeg.ky, farLeg.ax, farLeg.ay, 8.4 * scale, 7.0 * scale, { ink: true });
  // (B4) the knee cap — the bend reads as a joint, not a notch
  // (U11d) + the normal bridge across the two segment normals
  jointCap(ctx, farLeg.kx, farLeg.ky, 7.6 * scale, '#22314E');
  jointBridge(ctx, farLeg.kx, farLeg.ky, o.flip ? hipRX : hipLX, o.flip ? hipRY : hipLY, farLeg.ax, farLeg.ay, 8.4 * scale, 7.0 * scale, '#22314E');
  drawShoe(ctx, farLeg.ax, farLeg.ay, scale, o.flip ? pose.rToe : pose.lToe, o.flip ? -1 : 1);
  bbTouch(farLeg.ax, farLeg.ay, 9);

  // ── the torso — the tailored coat ────────────────────────────────────────────
  const torsoMidX = mix(pelvisX, neckX, 0.52);
  const torsoMidY = mix(pelvisY, neckY, 0.52);
  const shoulderMidX = midX;
  const shoulderMidY = midY;
  const torsoGrad = ctx.createLinearGradient(pelvisX - 16 * scale, pelvisY, pelvisX + 14 * scale, neckY);
  torsoGrad.addColorStop(0, spec.coat[0]);
  torsoGrad.addColorStop(0.55, spec.coat[1]);
  torsoGrad.addColorStop(1, spec.coat[2]);
  ctx.fillStyle = torsoGrad;
  // (B7) the hem trails the body: the coat's foot shifts against the
  // stride and settles after every gesture strike — the cloth lags.
  // (U16) + the ±1.2° angular sway on the hem control points.
  const hemLagFull = hemLag + hemSwayX;
  const hemY = pelvisY + 4 * scale + Math.abs(hemLagFull) * 0.1;
  const hemW = 12.5 * scale * (0.9 + 0.1 * bulk) + Math.abs(hemLagFull) * 0.28;
  ctx.beginPath();
  ctx.moveTo(pelvisX - hemW + hemLagFull * 0.7, hemY);
  ctx.quadraticCurveTo(
    pelvisX - (17 + pose.shoulderDrop * 0.25) * scale * bulk,
    torsoMidY,
    shoulderLX - 3.4 * scale,
    shoulderLY + 2 * scale
  );
  // (B3 + U11c) the shoulder caps — the coat top leaves the collar root
  // and slopes ~8° down to each shoulder point as its own quadratic,
  // ending in a DELTOID CAP (the filled round drawn after the coat): the
  // straight mannequin bar becomes a tailored shoulder that reads as an
  // arm socket at every rig. The Skeptic's squarer cut keeps a bar-er
  // slope by casting (B8), now softened into the same two-quadratic form.
  const slope = spec.shoulderSlope;
  ctx.quadraticCurveTo(
    shoulderLX + 2.2 * scale, shoulderLY - 3.8 * scale * slope,
    midX - 9.6 * scale, neckY - 2.4 * scale
  );
  ctx.quadraticCurveTo(midX, neckY - 2.4 * scale - 2.6 * scale * slope, midX + 9.6 * scale, neckY - 2.4 * scale);
  ctx.quadraticCurveTo(
    shoulderRX - 2.2 * scale, shoulderRY - 3.8 * scale * slope,
    shoulderRX + 3.4 * scale, shoulderRY + 2 * scale
  );
  ctx.quadraticCurveTo(pelvisX + 15 * scale * bulk + hemSwayX * 0.5, torsoMidY, pelvisX + hemW + hemLagFull * 0.7, hemY);
  ctx.closePath();
  ctx.fill();
  // (U11c) the deltoid caps — one material-matched round per shoulder.
  // (B8 FIX) THE CAP IS THE SLEEVE HEAD: anchored ON the shoulder point,
  // biased INTO the coat (up-spine), sized to swallow the arm root. The
  // old −0.6/+0.8·scale offset let the disc drift off the coat edge and
  // read as a dark ball floating beside the shoulder (frame 13 crop).
  // A coat-tone gradient seats it in the garment; the lamp rim rides
  // the top like before.
  const capR = 5.2 * scale * (0.9 + 0.1 * bulk);
  const capLX = shoulderLX + 0.6 * scale;
  const capLY = shoulderLY - 0.4 * scale;
  const capRX = shoulderRX - 0.6 * scale;
  const capRY2 = shoulderRY - 0.4 * scale;
  const capGrad = ctx.createLinearGradient(0, capLY - capR, 0, capLY + capR);
  capGrad.addColorStop(0, spec.coat[1]);
  capGrad.addColorStop(1, spec.coat[0]);
  ctx.fillStyle = capGrad;
  ctx.beginPath();
  ctx.arc(capLX, capLY, capR, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(capRX, capRY2, capR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(spec.gild.rim, 0.3);
  ctx.lineWidth = Math.max(1, capR * 0.16);
  ctx.beginPath();
  ctx.arc(capLX, capLY, capR * 0.66, Math.PI * 1.05, Math.PI * 1.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(capRX, capRY2, capR * 0.66, Math.PI * 1.05, Math.PI * 1.55);
  ctx.stroke();
  // the coat's rim light — the lamp side, in the variant's metal
  ctx.strokeStyle = spec.coatRim;
  ctx.lineWidth = Math.max(1.6, 2.6 * scale);
  ctx.beginPath();
  ctx.moveTo(pelvisX - 14 * scale * bulk - hemLagFull * 0.3, hemY);
  ctx.quadraticCurveTo(pelvisX - 18 * scale * bulk, mix(pelvisY, neckY, 0.55), shoulderLX - 3.4 * scale, shoulderLY + 2.4 * scale);
  ctx.stroke();
  // (B30) the shadow-side rim — a cool sliver tracing the FAR edge so
  // the coat separates from the navy wall on BOTH silhouettes. The old
  // rim lit only the lamp side; on the shadow side the coat ink melted
  // straight into the wall and the torso vanished at mobile bitrate.
  ctx.strokeStyle = rgba('#8FA6C9', 0.5);
  ctx.lineWidth = Math.max(1.2, 1.7 * scale);
  ctx.beginPath();
  ctx.moveTo(pelvisX + 14 * scale * bulk + hemLagFull * 0.3, hemY);
  ctx.quadraticCurveTo(pelvisX + 18 * scale * bulk, mix(pelvisY, neckY, 0.55), shoulderRX + 3.4 * scale, shoulderRY + 2 * scale);
  ctx.stroke();
  // (B8) the tie — the Skeptic's chest hardware, drawn under the lapel
  if (spec.tie) {
    ctx.fillStyle = spec.tie;
    ctx.beginPath();
    ctx.moveTo(midX - 3.2 * scale, neckY + 1.5 * scale);
    ctx.lineTo(midX + 3.2 * scale, neckY + 1.5 * scale);
    ctx.lineTo(midX + 4.6 * scale, neckY + 24 * scale);
    ctx.lineTo(midX, neckY + 30 * scale);
    ctx.lineTo(midX - 4.6 * scale, neckY + 24 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba('#0A1424', 0.35);
    ctx.beginPath();
    ctx.moveTo(midX - 3.6 * scale, neckY + 1.5 * scale);
    ctx.lineTo(midX + 3.6 * scale, neckY + 1.5 * scale);
    ctx.lineTo(midX, neckY + 7 * scale);
    ctx.closePath();
    ctx.fill();
  }
  // (B7 FIX) THE LAPELS ARE A TAILORED V, not two parallel stripes that
  // stop mid-torso. Both sides sweep from the shoulder with the roll's
  // outward bow and MEET at the button stance; a notch breaks each side
  // a third of the way down; a low-alpha inner line carries the roll;
  // and the coat's closure seam finishes the front below the V — the
  // chest reads as a buttoned jacket, not an unbuttoned sack with two
  // random gold strips.
  const stanceY = pelvisY - 24 * scale;
  const stanceX = 2.4 * scale;
  const lapelRX0 = shoulderRX - 7 * scale;
  const lapelRY0 = shoulderRY + 6 * scale;
  const lapelLX0 = shoulderLX + 7 * scale;
  const lapelLY0 = shoulderLY + 6 * scale;
  ctx.strokeStyle = spec.lapel;
  ctx.lineWidth = Math.max(1.2, 1.8 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(lapelRX0, lapelRY0);
  ctx.quadraticCurveTo(pelvisX + 10.5 * scale, pelvisY - 30 * scale, pelvisX + stanceX, stanceY);
  ctx.moveTo(lapelLX0, lapelLY0);
  ctx.quadraticCurveTo(pelvisX - 10.5 * scale, pelvisY - 30 * scale, pelvisX - stanceX, stanceY);
  ctx.stroke();
  // the notch — the tailored break a third down each side
  {
    const nX = mix(lapelRX0, pelvisX + stanceX, 0.38);
    const nY = mix(lapelRY0, stanceY, 0.38);
    const fX = mix(lapelLX0, pelvisX - stanceX, 0.38);
    const fY = mix(lapelLY0, stanceY, 0.38);
    ctx.lineWidth = Math.max(1.0, 1.4 * scale);
    ctx.beginPath();
    ctx.moveTo(nX + 2.2 * scale, nY + 1.2 * scale);
    ctx.lineTo(nX - 1.4 * scale, nY + 3.0 * scale);
    ctx.moveTo(fX - 2.2 * scale, fY + 1.2 * scale);
    ctx.lineTo(fX + 1.4 * scale, fY + 3.0 * scale);
    ctx.stroke();
  }
  // the lapel roll — the low-alpha inner line, one coat-width inside
  ctx.save();
  ctx.globalAlpha *= 0.42;
  ctx.lineWidth = Math.max(1.0, 1.5 * scale);
  ctx.beginPath();
  ctx.moveTo(lapelRX0 - 2.6 * scale, lapelRY0 + 1.2 * scale);
  ctx.quadraticCurveTo(pelvisX + 8.2 * scale, pelvisY - 28 * scale, pelvisX + stanceX * 0.7, stanceY + 1.6 * scale);
  ctx.moveTo(lapelLX0 + 2.6 * scale, lapelLY0 + 1.2 * scale);
  ctx.quadraticCurveTo(pelvisX - 8.2 * scale, pelvisY - 28 * scale, pelvisX - stanceX * 0.7, stanceY + 1.6 * scale);
  ctx.stroke();
  ctx.restore();
  // the closure seam — the coat's front below the button stance
  ctx.lineWidth = Math.max(1.0, 1.5 * scale);
  ctx.beginPath();
  ctx.moveTo(pelvisX + stanceX, stanceY);
  ctx.quadraticCurveTo(pelvisX + 3.4 * scale, pelvisY - 12 * scale, pelvisX + 2.6 * scale, pelvisY + 1 * scale);
  ctx.stroke();
  // (B6 FIX) THE POCKET SQUARE LIVES IN A BREAST POCKET. The welt is
  // drawn FIRST — a dark slit with the variant's metal rim, seated at
  // the chest line just under the lapel's V — and the folded square
  // rises OUT of it with its flutter. The old square was a gold sticker
  // glued to the sternum with no pocket geometry under it (frames 03,
  // 13 close-ups).
  const pocketX = pelvisX + 8.6 * scale;
  const pocketY = pelvisY - 19 * scale;
  // the welt slit
  ctx.fillStyle = rgba('#0D1626', 0.92);
  ctx.beginPath();
  ctx.moveTo(pocketX - 4.8 * scale, pocketY);
  ctx.lineTo(pocketX + 4.8 * scale, pocketY);
  ctx.lineTo(pocketX + 3.9 * scale, pocketY + 2.4 * scale);
  ctx.lineTo(pocketX - 3.9 * scale, pocketY + 2.4 * scale);
  ctx.closePath();
  ctx.fill();
  // the welt's metal rim
  ctx.strokeStyle = rgba(spec.gild.rim, 0.4);
  ctx.lineWidth = Math.max(0.9, 1.1 * scale);
  ctx.beginPath();
  ctx.moveTo(pocketX - 4.8 * scale, pocketY);
  ctx.lineTo(pocketX + 4.8 * scale, pocketY);
  ctx.stroke();
  // the folded square — a two-peak silk fold rising from the welt
  ctx.save();
  ctx.translate(pocketX, pocketY);
  ctx.rotate(hemLagFull * 0.012 + acc * 0.05 * flipS);
  ctx.fillStyle = spec.pocket;
  ctx.beginPath();
  ctx.moveTo(-3.6 * scale, 0.3 * scale);
  ctx.lineTo(-1.4 * scale, -4.4 * scale - acc * 1.6);
  ctx.lineTo(0.4 * scale, -1.1 * scale);
  ctx.lineTo(2.1 * scale, -3.9 * scale - acc * 1.6);
  ctx.lineTo(3.5 * scale, 0.3 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // ── the trouser yoke (B2): the pelvis block that joins both thighs —
  // the tailored seat. The old coat hem ended above two sticks springing
  // from hipX±12 and the background read through between them — an open
  // compass, not trousers.
  ctx.fillStyle = spec.trousers;
  ctx.beginPath();
  ctx.moveTo(pelvisX - hemW * 0.96 + hemLagFull * 0.6, hemY - 0.5 * scale);
  ctx.lineTo(pelvisX + hemW * 0.96 + hemLagFull * 0.6, hemY - 0.5 * scale);
  ctx.quadraticCurveTo(pelvisX + 10.5 * scale, pelvisY + 20 * scale, pelvisX + 6.8 * scale, pelvisY + 33 * scale);
  ctx.quadraticCurveTo(pelvisX, pelvisY + 28.5 * scale, pelvisX - 6.8 * scale, pelvisY + 33 * scale);
  ctx.quadraticCurveTo(pelvisX - 10.5 * scale, pelvisY + 20 * scale, pelvisX - hemW * 0.96 + hemLagFull * 0.6, hemY - 0.5 * scale);
  ctx.closePath();
  ctx.fill();
  // the trouser crease — one tailored line down the seat
  ctx.strokeStyle = rgba('#0A1424', 0.5);
  ctx.lineWidth = Math.max(1.2, 1.6 * scale);
  ctx.beginPath();
  ctx.moveTo(pelvisX, pelvisY + 2 * scale);
  ctx.lineTo(pelvisX, pelvisY + 26 * scale);
  ctx.stroke();
  bbTouch(pelvisX - 26 * scale, pelvisY - 6 * scale, 10);
  bbTouch(shoulderMidX + 26 * scale, shoulderMidY + 4 * scale, 10);

  // ── the near leg ─────────────────────────────────────────────────────────
  taperStroke(ctx, o.flip ? hipLX : hipRX, o.flip ? hipLY : hipRY, nearLeg.kx, nearLeg.ky, 10.8 * scale, 8.8 * scale, { ink: true, rim: true });
  taperStroke(ctx, nearLeg.kx, nearLeg.ky, nearLeg.ax, nearLeg.ay, 8.8 * scale, 7.4 * scale, { ink: true, rim: true });
  // (B4) the near knee cap + (U11d) the normal bridge
  jointCap(ctx, nearLeg.kx, nearLeg.ky, 8.0 * scale, '#243454', rgba(spec.limbRim, 0.4));
  jointBridge(ctx, nearLeg.kx, nearLeg.ky, o.flip ? hipLX : hipRX, o.flip ? hipLY : hipRY, nearLeg.ax, nearLeg.ay, 8.8 * scale, 7.4 * scale, '#243454');
  drawShoe(ctx, nearLeg.ax, nearLeg.ay, scale, o.flip ? pose.lToe : pose.rToe, o.flip ? -1 : 1);
  bbTouch(nearLeg.ax, nearLeg.ay, 9);

  // ── the near arm (gilded) ────────────────────────────────────────────────
  // the accent smear — a translucent ghost of the arm on word strikes
  // (B7: acc/followAge are hoisted above the torso — the coat's settle
  // and the arm's strike share one clock)
  // (B29) THE SMEAR IS ON SCREEN: the old ghost drew at 0.24 alpha in a
  // cool steel tone against navy — at YouTube bitrates it vanished, and
  // the film's one fast-motion cue was wasted. The trail is now a warm
  // parchment tone (it separates from BOTH the navy wall and the coat),
  // two ghosts deep along the motion arc at 0.50/0.24 alpha — visible
  // at 480p, gone in a blink at full speed.
  if (o.smear && acc > 0.2) {
    ctx.save();
    const gsx1 = nearShoulder - 6, gsy1 = nearShoulderY;
    const gsx2 = nearArm.ex - 9, gsy2 = nearArm.ey - 3;
    const gsx3 = nearArm.hx - 12, gsy3 = nearArm.hy - 4;
    ctx.globalAlpha = alpha * 0.5 * acc;
    taperStroke(ctx, gsx1 - 8, gsy1 - 2, gsx2 - 8, gsy2 - 2, 7 * scale, 6 * scale, { tone: '#E3D2A8' });
    taperStroke(ctx, gsx2 - 8, gsy2 - 2, gsx3 - 8, gsy3 - 2, 6 * scale, 5 * scale, { tone: '#E3D2A8' });
    ctx.globalAlpha = alpha * 0.24 * acc;
    taperStroke(ctx, gsx1 - 18, gsy1 - 3, gsx2 - 18, gsy2 - 3, 6 * scale, 5 * scale, { tone: '#E3D2A8' });
    taperStroke(ctx, gsx2 - 18, gsy2 - 3, gsx3 - 18, gsy3 - 3, 5 * scale, 4 * scale, { tone: '#E3D2A8' });
    ctx.restore();
  }
  const nsx = nearShoulder;
  const nsy = nearShoulderY;
  // ── the strike stretch (3.3): on a word-onset strike the striking limb
  // extends along its own axis — squash and stretch ON the body, not
  // just on panels. Pure in (t, followAge).
  // (B26) NO MORE GLITCH POP: the old cue snapped to 1.09, HELD the
  // stretch 100ms and released in a hard 90ms fall — the arm visibly
  // SNAPPED longer for a frame on every word onset. The stretch is now
  // one smooth sine pulse across the whole 260ms window at 1.06, scaled
  // by the accent itself — the limb ACCELERATES out of the strike and
  // eases back, reading as force through the arm instead of a one-frame
  // error. Gated off on planted hands (a push does not stretch).
  const strikeP = !contactTarget && acc > 0.25 && followAge < 260
    ? Math.sin(clamp01(followAge / 260) * Math.PI) * Math.min(1, acc + 0.15)
    : 0;
  const fDx0 = nearArm.hx - nearArm.ex;
  const fDy0 = nearArm.hy - nearArm.ey;
  const fLen0 = Math.max(1, Math.hypot(fDx0, fDy0));
  const strikeEndX = nearArm.hx + (fDx0 / fLen0) * fLen0 * 0.06 * strikeP;
  const strikeEndY = nearArm.hy + (fDy0 / fLen0) * fLen0 * 0.06 * strikeP;
  // the near arm — the variant's gild; the Skeptic's rolled sleeve puts
  // the forearm in shirt ivory instead of metal (B4)
  const sleeveTone = spec.sleeve === 'rolled' ? '#EFE3C8' : undefined;
  taperStroke(ctx, nsx, nsy, nearArm.ex, nearArm.ey, 6.4 * scale, 5.2 * scale, { rim: true, gild: spec.gild });
  taperStroke(ctx, nearArm.ex, nearArm.ey, strikeEndX, strikeEndY, 5.2 * scale, 4.4 * scale * (1 + 0.05 * strikeP), { rim: true, gild: spec.gild, tone: sleeveTone });
  // (B4) the near elbow cap — gilded, with the rim sliver
  // (U11d) + the normal bridge across the two segment normals
  jointCap(ctx, nearArm.ex, nearArm.ey, 4.8 * scale, spec.gild.mid, rgba(spec.gild.rim, 0.55));
  jointBridge(ctx, nearArm.ex, nearArm.ey, nsx, nsy, strikeEndX, strikeEndY, 5.2 * scale, 4.4 * scale, spec.gild.mid);

  // ── the wrist follow-through (B5 + B27): the hand is the last joint on
  // the whip — it lags the forearm, overshoots, and settles. Keyed to the
  // word-onset accent, pure in t; disabled while the hand is planted on
  // a contact/pointAt target (a pointing hand does not wobble).
  // (B27) THE WRIST SETTLES, IT DOES NOT WOBBLE: the old 5.5px·scale
  // overshoot on a 170ms/12 spring read as a balloon wobbling on a
  // string. The lag now runs 3.2px·scale (≈8px at the data rigs — above
  // the floor, under the jitter) on a slower, softer spring (210ms,
  // damping 10), and the hand's angle answers at 5° not 9° — the hand
  // arrives like a wrist, not like a tethered ball.
  const follow = !contactTarget
    ? springTo(0, acc, Math.max(0, followAge), 210, 10)
    : 0;
  const fArmDx = nearArm.hx - nearArm.ex;
  const fArmDy = nearArm.hy - nearArm.ey;
  const fArmLen = Math.max(1, Math.hypot(fArmDx, fArmDy));
  const handX = nearArm.hx + (fArmDx / fArmLen) * follow * 3.2 * scale;
  const handY = nearArm.hy + (fArmDy / fArmLen) * follow * 3.2 * scale;
  const handA = nearArm.handA + follow * 5 * flipS;
  const nearHand = o.flip ? pose.lHand : pose.rHand;
  drawHand(ctx, handX, handY, scale, o.contact?.hand ?? (o.pointAt && !o.pointAt.enforce ? o.pointAt.hand ?? nearHand : nearHand), handA, true, variant);
  bbTouch(handX, handY, 10);
  // (P1.3 / audit B13) THE CONTACT RIM — 'touching' is a lighting event.
  // Where the engaged hand meets its object: a 3px dark junction ellipse
  // plus a brighter rim on the near hand. This is what makes the pointAt
  // motif read as physical contact instead of hover or impalement.
  if (contactTarget) {
    ctx.save();
    ctx.fillStyle = rgba('#01040A', 0.42);
    ctx.beginPath();
    ctx.ellipse(handX, handY + 2.4 * scale, 7.2 * scale, 2.6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(spec.gild.rim, 0.5);
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.beginPath();
    ctx.arc(handX, handY + 2.2 * scale, 6.4 * scale, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.restore();
  }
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
    // (P3.3 / audit B12) THE PROP LAW — the held document never rises
    // above chest height while an engagement target is live, and when
    // the near hand engages HIGH (the seal, the numeral) the folder
    // DOCKS on the ground line beside the figure: the banker sets his
    // folder down and gestures with a free hand — the display line is
    // never self-vandalized (frames 27 'FOR', 45 'position'/'unbet one').
    const docHigh = contactTarget !== null && nearArm.hy < midY + 6 * scale;
    const docHand = docHigh ? farArm : nearArm;
    const docFlip = docHigh ? !o.flip : o.flip;
    const dx = docHand.hx + 8 * scale * (docFlip ? -1 : 1);
    const dy = docHigh
      ? groundY0 - dh * 0.45
      : Math.max(docHand.hy - dh * 0.45, midY + 4 * scale);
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

  // ── the head — with the spine-and-head look-at chain (3.6) ────────────
  // (B4 FIX) `talk` arrives as a speaking FLAG (1/0) from every scene;
  // the mouth ran at FULL OPEN the whole sentence — a held gasp, not
  // speech. The envelope is now the real talkAt clock: syllabic opens
  // on word onsets, closing between them. Scenes without word times
  // fall back to a damped constant, never 1.
  const talkFlag = (o.talk ?? 0) > 0.02;
  const talkEnv = talkFlag
    ? (o.wordTimes && o.wordTimes.length
        ? talkAt(o.beatT ?? t, o.wordTimes, o.wordTexts)
        : 0.38)
    : 0;
  const viseme = o.beatT !== undefined && o.wordTexts && o.wordTimes
    ? visemeAt(o.beatT, o.wordTimes, o.wordTexts)
    : 'X';
  const lookTarget = contactTarget
    ? { x: contactTarget.x, y: contactTarget.y }
    : o.pointAt
      ? { x: o.pointAt.x + o.pointAt.w / 2, y: o.pointAt.y + o.pointAt.h / 2 }
      : null;
  let lookDeg = 0;
  let lookDX = 0;
  let lookDY = 0;
  let faceDir = o.flip ? -1 : 1;
  if (lookTarget) {
    const ddx = lookTarget.x - headX;
    const ddy = lookTarget.y - headY;
    faceDir = Math.sign(ddx) || faceDir;
    // relative to the face's own direction, clamped ±20° — the head
    // turns toward the hand's target without ever breaking the neck
    lookDeg = clamp(Math.atan2(ddy, ddx * faceDir) * 180 / Math.PI, -20, 20);
    const dLen = Math.max(1, Math.hypot(ddx, ddy));
    lookDX = (ddx / dLen) * faceDir;
    lookDY = ddy / dLen;
  }
  drawHead(ctx, headX, headY, scale, pose, t, {
    talk: talkEnv,
    viseme,
    faceScale: faceTotal,
    skullScale,
    variant,
    lookDeg, lookDX, lookDY, faceDir,
    sway: hemLagFull * 0.05 + acc * 0.5,
  });
  // (audit B15) report the TRUE drawn head to the scene-level anchors
  if (o.figureTag) {
    figureHeadRegistry.set(o.figureTag, {
      x: headX,
      y: headY,
      r: RIG.headRY * scale * skullScale,
    });
  }
  bbTouch(headX - RIG.headRX * scale * skullScale, headY - RIG.headRY * scale * skullScale, 8);
  bbTouch(headX + RIG.headRX * scale * skullScale, headY + RIG.headRY * scale * skullScale, 8);
  bbTouch(pelvisX - 28 * scale, groundY0, 6);

  ctx.restore();

  // (P3.1 / audit B10) the figure's TRUE drawn footprint goes to the
  // collision guard as a side effect of drawing — head, torso and every
  // limb sampled as segments, so the sweep holds the presenter to the
  // figure-versus-content law: the hand may land ON an edge, the body
  // may never cover the data. A diagonal arm is charged only for the
  // pixels it actually crosses. The WALK phase is exempt: a routed
  // walk-in crosses content BEHIND it by design (the statCards row
  // paints over him), which is staging, not occlusion.
  if (o.subject && !o.walkPhase && bb.x1 > bb.x0) {
    const seg = (id: string, ax: number, ay: number, bx2: number, by2: number, w: number): void =>
      registerFigureSegment(`${sceneKey}:${id}`, ax, ay, bx2, by2, w);
    // the head + the torso spine
    registerFigureZone(`${sceneKey}:head`, headX - RIG.headRX * scale * skullScale * 1.3, headY - RIG.headRY * scale * skullScale * 1.3, RIG.headRX * scale * skullScale * 2.6, RIG.headRY * scale * skullScale * 2.6);
    seg('torso', pelvisX, pelvisY, neckX, neckY, 44 * scale);
    // the arms — shoulder → elbow → hand
    seg('armN', nearShoulder, nearShoulderY, nearArm.ex, nearArm.ey, 11 * scale);
    seg('armN', nearArm.ex, nearArm.ey, handX, handY, 10 * scale);
    const farShoulderX2 = o.flip ? shoulderRX : shoulderLX;
    const farShoulderY2 = o.flip ? shoulderRY : shoulderLY;
    seg('armF', farShoulderX2, farShoulderY2, farArm.ex, farArm.ey, 11 * scale);
    seg('armF', farArm.ex, farArm.ey, farArm.hx, farArm.hy, 10 * scale);
    // the legs — hip → knee → ankle
    seg('legN', o.flip ? hipLX : hipRX, o.flip ? hipLY : hipRY, nearLeg.kx, nearLeg.ky, 20 * scale);
    seg('legN', nearLeg.kx, nearLeg.ky, nearLeg.ax, nearLeg.ay, 16 * scale);
    seg('legF', o.flip ? hipRX : hipLX, o.flip ? hipRY : hipLY, farLeg.kx, farLeg.ky, 20 * scale);
    seg('legF', farLeg.kx, farLeg.ky, farLeg.ax, farLeg.ay, 16 * scale);
  }

  // the occupancy registration. (U9) subjects register their VISUAL
  // ENVELOPE — the ink bbox plus the halo/gesture margin the audit's
  // area numbers were measured on ("the 10% figure in the audit was
  // measured on the visual envelope") — so the scale law's floors are
  // enforced on the same measure they were written against.
  if (o.subject) {
    const env = 30 * scale;
    registerFigureArea(
      sceneKey, o.figureTag ?? 'subject',
      bb.x0 - env, bb.y0 - env,
      (bb.x1 - bb.x0) + 2 * env, (bb.y1 - bb.y0) + 2 * env,
      ctx.canvas.width, ctx.canvas.height,
      o.subjectGroup
    );
  }
}

/** The pointAt contact rule (A8): the hand lands ON the target — 3–8px
 *  of pad so the finger pad reads as touching the edge at YouTube scale.
 *  The old 40–60px park made every advertised interaction read as hovering.
 */
function clearancePoint(
  p: { x: number; y: number; w: number; h: number },
  arm: { hx: number; hy: number }
): { x: number; y: number } {
  const pad = 3 + hash01(p.x * 0.13 + p.y) * 5;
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
