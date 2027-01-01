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

import { clamp, clamp01, lerp, mix, hash01, landPulse, springTo, easeOutCubic } from './easing';
import { glowPool, PALETTE, rgba, hexMix, drawDeskFootwell, snapshotDeskBand } from './theme';
import {
  type Pose, blendPose, talkAt, visemeAt, accentPulse, breatheAt, blinkAt, walkPoseAt,
} from './stickman';
import { registerFigureArea, frameContext } from './composition';
import { registerFigureZone, registerFigureSegment, liveContentRects, registerGuardIntent } from './collision';
import { camState, cadenceWeightShift, figureWallShadow } from './effects';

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
  // (P0.4) THE PROPORTION PASS — the tailored banker's frame. The head
  // runs at 0.85 of the old design scale at every staged rig (the adult
  // skull; see the faceTotal law below) and the shoulder line widens 12%
  // to carry it: headRX 12.6·0.85 = 10.7 against a 28.5 half-shoulder —
  // the head sits at ~38% of the shoulder span, the V-taper of a
  // tailored coat, not a puppet on a stick.
  headRX: 12.6, headRY: 15.4,
  // (H8) the silhouette rebalance — the 0.85-skull fix corrected the
  // bobblehead but left the mass distribution a wardrobe: the shoulder
  // line narrows one step so the head carries ~44% of the shoulder span
  // and the coat stops reading 3× the head's width at data rigs.
  shoulderX: 26.8,   // half shoulder width (was 28.5)
  hipX: 12,          // half hip width
  upperArm: 45, lowerArm: 41,
  // (B2 FIX) the hand hangs off the WRIST, not an independent radius:
  // 3.8 keeps the palm at ~1.7× the wrist width at every staged rig.
  handR: 3.8,
  upperLeg: 50, lowerLeg: 46,
  footLen: 11,
};

/** (F-AN1) THE STANDING FRAME CLAMP, SHARED. drawStickmanV3 clamps a flipped
 *  presenter so his pointing arm never leaves the frame — but the clamp was
 *  wider while walking, so an authored stance beyond the standing limit
 *  "teleported" the figure at every walk start and end. A scene can now
 *  pre-clamp its walk target with the SAME law. */
export function stanceClampX(x: number, scale: number, camDx = 0, camS = 1): number {
  const gH = (RIG.upperArm + RIG.lowerArm + RIG.shoulderX) * scale + 22;
  const tH = 34 * scale + RIG.spineLen * scale * 0.17 + RIG.headRX * scale * 2.2; // torsoHalf at the ±10° lean cap
  const lo = (22 - camDx) / camS + gH;          // the pointing side (a flipped presenter faces left)
  const hi = (1920 - 22 - camDx) / camS - tH;   // body on the standing side (the rig's own law for a flipped figure)
  return hi > lo ? clamp(x, lo, hi) : x;
}
/** (F-ED2) THE CONTENT NUDGE, PRE-COMPUTED. The hook's walk-in must land
 *  where the standing nudge will keep the figure (clear of the portrait
 *  frames), or the figure snaps on arrival. Same law as the in-rig nudge,
 *  with the torso half taken at the ±10° lean cap. */
export function stanceNudgeX(x: number, scale: number, flip: boolean, groundY: number, camDx = 0, camS = 1): number {
  const torsoHalf = 34 * scale + RIG.spineLen * scale * 0.17 + RIG.headRX * scale * 2.2;
  const hemHalf = RIG.hipX * 1.6 * scale + 10;
  const bodyHalf = Math.max(torsoHalf, hemHalf);
  const caneLane = 30 * scale + 10;
  const clearL = bodyHalf + (!flip ? caneLane : 0);
  const clearR = bodyHalf + (flip ? caneLane : 0);
  const headTop = groundY - 192 * scale;
  let cx0 = x;
  for (const c of liveContentRects()) {
    const gx0 = (c.x - 8 - camDx) / camS, gx1 = (c.x + c.w + 8 - camDx) / camS;
    const gy0 = (c.y - 8) / camS, gy1 = (c.y + c.h + 8) / camS;
    if (headTop > gy1 || groundY < gy0) continue;
    if (cx0 + clearR > gx0 && cx0 - clearL < gx1) {
      const exitLeft = gx0 - clearR - 8, exitRight = gx1 + clearL + 8;
      cx0 = Math.abs(cx0 - exitLeft) <= Math.abs(exitRight - cx0) ? exitLeft : exitRight;
    }
  }
  return cx0;
}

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
    // (FRAME-AUDIT U3 / FLAW-07) THE SIGNATURE VALUE PASS. The B30 stop
    // still measured 1.10:1 against the lifted wall (#1B2C52 on #13273F) —
    // the torso was a void carried by its gold rim, and the brightest
    // figure pixels were the ARMS. The coat rises two value steps inside
    // the navy family, the trousers a further step off the desk front:
    // head → torso → legs now read as ONE lit banker at conversation
    // distance, the gold arms become the accent instead of the body — the
    // "name the silhouette at 120 px" test the winning channels pass.
    // (FIG-02 / TAILORED BREAK) the coat's bottom stop lifts one value
    // step off the walnut front: #1E2F55 sat within one step of the desk
    // ink (#150F1B), so the figure's lower third read as one dark mass —
    // the "floor-length cassock" tell. #263A63 keeps the navy family and
    // separates the coat's foot from the desk at thumbnail size.
    // (F-LD2) THE PRINCIPAL'S COAT SITS ONE VALUE STEP DARKER: the host
    // frame's coat read within 3% of the BEFORE luminance; ~16% darker
    // stops separate him from the lamplit wall and the walnut desk while
    // keeping the navy family (the thumbnail silhouette test above).
    coat: ['#1D2C4C', '#2B3D66', '#203153'],
    coatRim: rgba(PALETTE.gold, 0.9),
    lapel: rgba(PALETTE.gold, 0.6),
    // (FRAME-AUDIT U3 / FLAW-02) ONE MATERIAL ON THE NEAR ARM. The gild's
    // bottom stop was #8A6A24 — the forearm faded to a dark bronze under
    // the champagne upper arm and the film's most-replayed shot read as a
    // gold stick taped to a dark stick. The whole metal rises one step:
    // top #E3C06C, mid #CBA551, bot #93702B, rim #F6E0A8 — one continuous
    // material from shoulder to cuff.
    gild: { top: '#E3C06C', mid: '#CBA551', bot: '#93702B', rim: '#F6E0A8' },
    limbRim: PALETTE.gold, limbRimAlpha: 0.62,
    headRim: rgba(PALETTE.gold, 0.8),
    face: { hair: 'swept', hairTone: '#18233B', glasses: true, browHeavy: false },
    farHand: '#31456B',
    sleeve: 'gold',
    pocket: rgba(PALETTE.goldDisplay, 0.9),
    build: 1,
    shoulderSlope: 1,
    // (UX-1 LEG SEPARATION) the trousers lift two value steps above the
    // desk front / wall band. The old #101A2C sat at ~1.15:1 on the
    // walnut front (#150F1B) and ~1.05:1 on the navy wall — the whole
    // lower body melted into one amorphous mass at the data rigs
    // (verified frames 124s / 212s / 408s of the first-upload cut).
    // #24335A keeps the navy family and clears ~2.2:1 against the desk
    // front and ~1.5:1 against the darkest wall band the data rigs stage
    // (h51Lock's #13273F) — the panel's round-2 pass still read the
    // #1D2B47 legs as one mass at 408s, so the family steps up one more
    // value; the knee caps and leg rims lift with it below.
    // (FRAME-AUDIT U3) #41547F is one further value step — the leg block
    // reads as cloth against BOTH the desk front and the wall.
    trousers: '#36486E',
  },
  skeptic: {
    // (B8) a full VALUE STEP below the Principal — the old skeptic coat
    // sat one shade off navy and the duo read as one man talking to his
    // mirror. Charcoal-slate, bulk build, square cut, steel tie.
    // (B30) the skeptic's cut drops below the wall too, rim to 0.8.
    // (UPG-2 / CASTING AT PLAYBACK SIZE) the duo must read at 320px:
    // the build steps to 1.22 (a visibly WIDER box next to the
    // Principal's 1.0), the shoulder bar squares (slope 0.34), and the
    // shirt ivory forearm is two steps brighter — rolled sleeves are
    // the Skeptic's thumbnail signature next to the Principal's cuffs.
    coat: ['#0A1220', '#131D33', '#0C1424'],
    coatRim: rgba(PALETTE.steel, 0.8),
    lapel: rgba(PALETTE.steel, 0.62),
    gild: { top: '#C3D2EC', mid: '#8BA1C6', bot: '#55688F', rim: '#DCE7F7' },
    limbRim: PALETTE.steel, limbRimAlpha: 0.55,
    headRim: rgba(PALETTE.steel, 0.72),
    face: { hair: 'flat', hairTone: '#26344F', glasses: false, browHeavy: true },
    farHand: '#22304C',
    sleeve: 'rolled',
    pocket: rgba(PALETTE.steel, 0.85),
    build: 1.22,
    shoulderSlope: 0.34,
    tie: '#B7C6E2',
    trousers: '#222E48', // (UX-1) lifted off the desk front
  },
  heir: {
    // (UPG-2 / CASTING AT PLAYBACK SIZE) the Heir is no longer a soft
    // clone of the Principal: the coat reads as a WAISTCOAT over a warm
    // shirt — brighter mid-stop, ivory-gold shirt sleeves (sleeve stays
    // 'gold' but the forearm tone warms two steps above the Principal's
    // metal), a visible brass tie, and the young full fringe. Three
    // reads at 320px: glasses+cane (Principal), beard+rolled sleeves
    // (Skeptic), fringe+waistcoat (Heir).
    coat: ['#3A4C70', '#586C93', '#45577E'],
    coatRim: rgba('#F2D99A', 0.8),
    lapel: rgba('#EBD9AE', 0.7),
    gild: { top: '#F2E3BC', mid: '#D9C08A', bot: '#A98F55', rim: '#F8EDCF' },
    limbRim: '#D9C08A', limbRimAlpha: 0.5,
    headRim: rgba('#F2D99A', 0.72),
    face: { hair: 'full', hairTone: '#2A2334', glasses: false, browHeavy: false },
    farHand: '#3A4C6E',
    sleeve: 'gold',
    pocket: rgba('#EBD9AE', 0.85),
    build: 1.04,
    shoulderSlope: 0.9,
    tie: '#C8AE74',
    trousers: '#31415F', // (UX-1) lifted off the desk front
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
      ctx.lineWidth = Math.max(2.0, w1 * 0.15);
      ctx.beginPath();
      ctx.moveTo(x1 + nx * (w1 * 0.82) - 1.8, y1 + ny * (w1 * 0.82) - 1.6);
      ctx.lineTo(x2 + nx * (w2 * 0.82) - 1.8, y2 + ny * (w2 * 0.82) - 1.6);
      ctx.stroke();
    }
  } else {
    // the gilded limb (near arms): the variant's metal over ink.
    // A plain `tone` paints a flat material (the Skeptic's rolled sleeve).
    const gildC = gild ?? { top: '#E3C06C', mid: '#CBA551', bot: '#A8842F', rim: '#F6E0A8' }; // (FRAME-AUDIT U3/FLAW-02) the fallback bottom stop lifts off the dark bronze — every un-gilded limb is one continuous metal
    ctx.fillStyle = rgba(PALETTE.shadow, 0.5);
    path(1.08, 0, 0, 2.2, 3);
    ctx.fill();
    // (U2 / F-22 / F-40) THE METAL ANSWERS THE KEY. The old gradient ran
    // start-to-end ALONG the limb — the same 3 stops vertical everywhere,
    // contradicting the declared upper-left key the lighting system
    // sells. The gradient now runs ACROSS the limb, from the side facing
    // the key (the lit champagne top) to the shade side (the bronze bot):
    // one material, lit from the room's own light story.
    const keyDot = nx * -0.55 + ny * -0.835;   // the limb normal vs the upper-left key
    const ls = keyDot >= 0 ? 1 : -1;           // which side faces the light
    // (U2 / F-22 round 2) THE TERMINAL MUST READ. A ±0.9·w gradient span
    // on a ~10px limb was a two-pixel wash — flat gold at playback. The
    // span doubles (±1.6·w) and the stops carry real separation (champagne
    // → mid → deep bronze), so the lit/shade sides read on the frame.
    const g = ctx.createLinearGradient(
      x1 + nx * w1 * 1.6 * ls, y1 + ny * w1 * 1.6 * ls - 5,
      x1 - nx * w1 * 1.6 * ls, y1 - ny * w1 * 1.6 * ls + 7
    );
    if (tone) {
      g.addColorStop(0, tone);
      g.addColorStop(1, hexMix(tone, '#0E1830', 0.42));
    } else {
      g.addColorStop(0, gildC.top);
      g.addColorStop(0.45, gildC.mid);
      g.addColorStop(1, gildC.bot);
    }
    ctx.fillStyle = g;
    path(1, 0, 0);
    ctx.fill();
    if (rim && !tone) {
      // (U2 / F-22) THE RIM RIDES THE KEY SIDE. The old rim offset was a
      // fixed screen vector — the lamp story ignored. The highlight line
      // now rides the limb's lit side (the keyDot sign), where the
      // gradient's champagne stop sits: one light, one material story.
      // (F-RD1) THE RIM IS BRIGHTER THAN THE LIMB IT RIDES. A champagne
      // line at 0.82 of the half-width sat on the gradient's own champagne
      // stop — measured as a 0px bright run on the host arm. The rim now
      // runs at the limb's edge in near-white champagne, 2.6px minimum.
      ctx.strokeStyle = rgba('#FFF6DC', 0.92);
      ctx.lineWidth = Math.max(2.6, w1 * 0.16);
      ctx.beginPath();
      ctx.moveTo(x1 + nx * (w1 * 0.97) * ls - 1.4 * ls, y1 + ny * (w1 * 0.97) * ls - 1.2);
      ctx.lineTo(x2 + nx * (w2 * 0.97) * ls - 1.4 * ls, y2 + ny * (w2 * 0.97) * ls - 1.2);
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
    ctx.lineWidth = Math.max(2, r * 0.2);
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
  // (U1b) THE LENS, not the wedge. The old quad bridged the two segment
  // normals with straight facets — every bend read as a folding-ruler
  // plate. The lens is two arcs spanned between the limb directions
  // around the joint: the bend now SWELLS like a knuckle (outer radius
  // full blend, inner radius 0.58) instead of faceting. Edge-on it
  // collapses to the limb width; bent it rounds — the anatomical read.
  // (UX-9 / F17b THE KNUCKLE CAP) the lens's outer radius ran at 0.92 of
  // the segment blend — at sharp bends (the ring grip's 118-degree elbow)
  // it swelled past the limb silhouette and read as a second elbow /
  // mid-arm kink (audit F1, F17: "the elbow kinks mid-arm where the
  // joint bridge swells"). 0.74 keeps the seam covered and the bend
  // rounded while the bulge stays INSIDE the limb envelope.
  const r = ((w1 + w2) / 2) * 0.74;
  const aA = Math.atan2(ay - jy, ax - jx);
  const aB = Math.atan2(by - jy, bx - jx);
  let dA = aB - aA;
  while (dA > Math.PI) dA -= Math.PI * 2;
  while (dA < -Math.PI) dA += Math.PI * 2;
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.arc(jx, jy, r, aA, aB, dA < 0);
  ctx.arc(jx, jy, r * 0.50, aB, aA, dA >= 0);
  ctx.closePath();
  ctx.fill();
}

/**
 * (P0.1) THE ELBOW LAW — one bend rule for the whole rig, enforced
 * where the arm is solved: the elbow hangs BELOW the shoulder→hand
 * line (the forearm RISES to the hand), and the elbow's own bend caps
 * at 130°. A pose that solves with the elbow crowning the reach — the
 * crane arm the audit caught on frames 03/07/08/09/12/14/18/26/39/43 —
 * is mirrored back under the line before it can paint.
 */
function elbowUnderHandLine(
  sx: number, sy: number, ex: number, ey: number, hx: number, hy: number
): boolean {
  const dx = hx - sx;
  const dy = hy - sy;
  // a near-vertical reach has no meaningful "below the line" — pass it
  if (Math.abs(dx) < 6) return true;
  const lineY = sy + (dy / dx) * (ex - sx);
  return ey >= lineY - 0.5;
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

// (P0.1) the runtime arm ledger — drawStickmanV3 reports each staged
// figure's shoulder/elbow/hand as a side effect of drawing, so the
// elbow-law sweep (tools/elbow-sweep.mjs) can REJECT any rendered frame
// where the elbow leaves the underside of the hand line on a present
// pose. Keyed by figureTag.
export const figureArmRegistry = new Map<string, {
  sx: number; sy: number; ex: number; ey: number; hx: number; hy: number;
  scale: number;
}>();

// (F-17 / RG-2) REACH TELEMETRY — THE CLAMP IS NO LONGER SILENT. The old
// reach clamp parked the hand at max extension with no record — exactly
// how the handshake shipped broken for four "panel-verified" rounds. Every
// clamped contact/pointAt lands here: {figure, target, px short, beat ms}.
// The probe (tools/probe-clasp-audit.cjs) and any ESTATE_REACH_LOG render
// read it, so a contact beyond reach is VISIBLE in QA output, not silent.
export const figureReachClamps: {
  tag: string; tx: number; ty: number; deficit: number; kind: string;
}[] = [];
function reportReachClamp(tag: string, tx: number, ty: number, deficit: number, kind: string): void {
  figureReachClamps.push({ tag, tx: Math.round(tx), ty: Math.round(ty), deficit: Math.round(deficit), kind });
  if (process.env.ESTATE_REACH_LOG) {
    console.warn(`[reach] ${tag} ${kind} target (${Math.round(tx)},${Math.round(ty)}) clamped ${Math.round(deficit)}px short`);
  }
}

// ── hand glyphs ─────────────────────────────────────────────────────────────
/**
 * drawHand (P0.2) — THE HAND, BUILT OFF THE WRIST. The old mitt was a
 * free-floating ellipse on an absolute 14.5px floor with a 2.4/rig
 * compensation — a balloon that ignored the arm it hung on (and, at the
 * last pass, a shrunken nub smaller than the forearm's end). The new
 * construction:
 *
 *   · the palm is a TRAPEZOID MITT whose width is wrist × 1.15 —
 *     wrist-derived, no absolute floor, and capped by the forearm's own
 *     width so the hand can never exceed the arm it hangs on;
 *   · two short finger lines notch the knuckle edge;
 *   · a thumb nub rides the near edge;
 *   · the point wedge caps at 0.8 × headRX — a finger, never a spike.
 *
 * Local frame: the wrist sits at (0, 0), the hand extends along −y
 * (the fingers lead), rotated by the arm's own terminal angle.
 */
// (U1a) the per-hand morph ledger — the last glyph each keyed hand drew
// and when it changed. A glyph swap used to be an affine POP (the point
// wedge / finger lines appeared at full size in one frame); with the
// ledger the new glyph's distinctive parts grow in over 140ms.
const handMorphRegistry = new Map<string, { glyph: string; changedAt: number }>();

function drawHand(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, scale: number,
  glyph: string, angleDeg: number, near: boolean,
  variant: FigureVariant = 'principal',
  wristW = 4.4 * scale,     // (P0.2) the forearm's terminal HALF-width
  capW = 5.2 * scale,       // (P0.2) the forearm's widest HALF-width
  morphKey?: string,        // (U1a) the per-hand ledger key
  morphT?: number           // (U1a) the frame's absolute ms
): void {
  const spec = VARIANTS[variant];
  // (U1a) the morph clock: 0 the frame the glyph changes, 1 after 140ms.
  let morphK = 1;
  if (morphKey && morphT !== undefined) {
    const prev = handMorphRegistry.get(morphKey);
    if (!prev || prev.glyph !== glyph) handMorphRegistry.set(morphKey, { glyph, changedAt: morphT });
    const changedAt = handMorphRegistry.get(morphKey)!.changedAt;
    morphK = easeOutCubic(clamp01((morphT - changedAt) / 140));
  }
  // the glyph's distinctive parts (wedge / finger lines / thumb) grow
  // in with the morph instead of popping — the palm stays continuous.
  const ms = 0.3 + 0.7 * morphK;
  // the mitt's half-width: wrist × 1.15, never wider than the forearm
  // (UPGRADE-R7 / FIX-F11 round-4) THE SMALL-RIG HAND READ. Three panel
  // rounds proved the report's letter (palm step-down 0.86→0.80 with
  // scaled cues) draws no readable pixels at the data rigs — the whole
  // mitt is 12–14px wide there, so ANY uniformly-scaled geometry melts
  // into a rod tip. The fix achieves the report's intent ("the hand
  // reads as a hand at every staging distance") with a small-rig hand
  // EXAGGERATION: the palm FLARES 1.25× past the wrist (a palm is wider
  // than its wrist — the block read dies), the palm goes stubby (1.02×
  // its width, not 1.22×), and the thumb rides the flared edge and pokes
  // ~4px past it. Design choice recorded: the P0.2 "never wider than the
  // forearm" law stays for the host rig; at data rigs the rod-tip failure
  // dominates, so the flare wins.
  const mwBase = Math.min(wristW * 1.15, capW * 0.98);
  const smallRig = scale < 2.9;
  // (U2 / F-08 round 2) THE HAND CARRIES AT EVERY RIG. Two size rounds
  // still left the panel reading a nub at data rigs — the mitt's own
  // SIZE was the ceiling (34px at rig 2.7 ≈ 17px at 480p). The flare
  // goes 1.5 → 1.9 and the palm lengthens to 1.22 of its width: the
  // mitt clears ~44px at the data rigs, the thumb separates by a full
  // notch, and the knuckle cues survive the transcode.
  const palmK = smallRig ? 1.9 : 1.12;
  const mw = mwBase * palmK;
  // the palm's length rides the mitt (anatomically ~1.2× its width)
  const palmLen = mw * (smallRig ? 1.22 : 1.28);
  const far = !near;
  // (FIX-F) THE FAR HAND KEEPS ITS OWN METAL. The old far hand drew in a
  // flat navy-family tone (#31456B class) — on the coat and the wall it
  // sat at ~1.3:1 and vanished at playback size, so staged figures read
  // ONE-ARMED across the film's holds. The far hand is now the variant's
  // own gild two value steps down (bronze shadow of the near metal) plus
  // a stronger silhouette rim: the same limb in shade, never a second
  // material, and never invisible.
  // (S8/U2-MATERIAL) THE FAR HAND IS THE SAME SPECIES IN SHADE. The old
  // mix (42%/62% toward ink) plus the #060B14 ink edge made the far palm
  // a dark nub on every data rig — "the two hands do not read as the same
  // species". The far palm now takes the variant's own gild two value
  // steps down (the shade law the far limb already follows) and warms its
  // edge into the bronze family like the small-rig near hand: one material,
  // lit and shaded — never a second, darker species.
  const palmTop = far ? hexMix(spec.gild.top, '#0E1830', 0.22) : spec.gild.top;
  const palmBot = far ? hexMix(spec.gild.top, '#060B14', 0.42) : spec.gild.bot;
  const edge = far ? rgba(spec.gild.rim, 0.40) : rgba('#7A5D1E', 0.85);
  // (FRAME-AUDIT FLAW-R1 / U3) THE SMALL-RIG HAND KEEPS ITS METAL. The
  // near hand's ink edge was the dark navy ink (#141F36 @0.9) at every
  // scale — at data rigs the outline swamped the gold fill and the hand
  // read as a dark mitt on the ivory cards. At small rigs the edge warms
  // into the hand's own bronze family (the gild bot mixed toward ink):
  // the palm reads as gold with a bronze edge — one material, no mitt.
  const inkEdge = far
    ? rgba(hexMix(spec.gild.bot, '#141F36', 0.45), 0.8)
    : smallRig
      ? rgba(hexMix(spec.gild.bot, '#141F36', 0.30), 0.55)   // (U3a) was 0.45 mix @ 0.85 alpha — the near-black edge swamped the palm's metal and the hand read as a dark mitten on the data (240s/416s/610s/688s zooms)
      : rgba('#141F36', 0.9);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleDeg * D2R);
  // (F-4) THE FOLDED HAND KEEPS ITS OWN EDGE. In the counsel pose both
  // hands fold at chest height directly over the lapel V — the dark
  // near-hand ink edge (#141F36 @0.9) over the dark coat read as ONE
  // merged mass at data rigs, and the figure could look handless from
  // the front even with both hands drawn. The near palm now carries a
  // faint parchment rim UNDER its ink edge (the same hairline the far
  // hand's finger creases use): on the coat it separates the hand from
  // the lapel; on documents it reads as paper light and stays quiet.
  if (!far) {
    ctx.strokeStyle = rgba('#F2EBDB', 0.42);
    ctx.lineWidth = Math.max(2.0, mw * 0.26);
    ctx.beginPath();
    ctx.ellipse(mw * 0.06, mw * 0.10, mw * 1.28, palmLen * 1.16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // the ink under-shadow — tight, hugging the new mitt
  ctx.fillStyle = rgba(PALETTE.shadow, 0.4);
  ctx.beginPath();
  ctx.ellipse(mw * 0.08, mw * 0.16, mw * 1.06, palmLen * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  // the palm gradient
  const g = ctx.createLinearGradient(0, -palmLen, 0, palmLen * 0.5);
  g.addColorStop(0, palmTop);
  g.addColorStop(1, palmBot);
  // THE TRAPEZOID MITT — narrow at the wrist, flaring to the knuckles,
  // the knuckle edge softly convex (the ridge that holds the fingers)
  const palmPath = (): void => {
    ctx.beginPath();
    ctx.moveTo(-wristW * 0.86, palmLen * 0.30);
    ctx.quadraticCurveTo(-wristW * 0.95, -palmLen * 0.18, -mw, -palmLen * 0.78);
    ctx.quadraticCurveTo(0, -palmLen * 1.04, mw, -palmLen * 0.78);
    ctx.quadraticCurveTo(wristW * 0.98, -palmLen * 0.1, wristW * 0.86, palmLen * 0.30);
    ctx.quadraticCurveTo(0, palmLen * 0.52, -wristW * 0.86, palmLen * 0.30);
    ctx.closePath();
  };
  // the thumb nub — the second mass that kills the balloon read; its tip
  // clears the palm's near edge so it reads as a thumb, not a bump
  // (UPGRADE-R7 round-3 / FIX-F11) THE CUES KEEP THEIR WEIGHT. The palm
  // steps down at data rigs (palmK 0.80) but the thumb holds the FULL
  // mitt's geometry (mwBase): it starts inside the narrower palm and
  // PROTRUDES well past its edge — the silhouette reads as a hand with a
  // thumb, not as a uniformly scaled-down block. (The panel measured the
  // uniformly-scaled thumb as invisible at 8x.)
  const thumbBase = mw * 1.3;
  const thumb = (): void => {
    ctx.beginPath();
    ctx.moveTo(thumbBase * 0.28, -palmLen * 0.28);
    ctx.quadraticCurveTo(thumbBase * (0.28 + 0.66 * ms), -palmLen * (0.28 + 0.24 * ms), thumbBase * (0.28 + 0.72 * ms), -palmLen * (0.28 + 0.62 * ms));
    ctx.quadraticCurveTo(thumbBase * 1.06, -palmLen * 1.06, thumbBase * 0.80, -palmLen * 1.0);
    ctx.quadraticCurveTo(thumbBase * 0.40, -palmLen * 0.70, thumbBase * 0.20, -palmLen * 0.14);
    ctx.closePath();
    ctx.fillStyle = palmTop;
    ctx.fill();
    ctx.strokeStyle = inkEdge;
    ctx.lineWidth = Math.max(1.3, thumbBase * 0.14);
    ctx.stroke();
  };
  // the point/index wedge — a tapered finger capped at 0.8 × headRX
  const pointWedge = (): void => {
    const tip = Math.min(palmLen * 1.05, 0.8 * RIG.headRX * scale) * ms;
    ctx.beginPath();
    ctx.moveTo(-mw * 0.16, -palmLen * 0.72);
    ctx.lineTo(mw * 0.02, -palmLen * 0.78 - tip);
    ctx.lineTo(mw * 0.22, -palmLen * 0.70);
    ctx.closePath();
    ctx.fillStyle = palmTop;
    ctx.fill();
    // (U3b) THE FINGER GETS ITS OWN SILHOUETTE RIM. The wedge's only
    // edge was the shared ink edge — at data rigs the dark line ate the
    // wedge and a pointing hand read as a shapeless nub. A bright
    // gild-rim stroke ahead of the ink edge keeps the finger a FINGER.
    ctx.strokeStyle = rgba(spec.gild.rim, 0.9);
    ctx.lineWidth = Math.max(1.6, mw * 0.2);
    ctx.stroke();
    ctx.strokeStyle = inkEdge;
    ctx.lineWidth = Math.max(1, mw * 0.13);
    ctx.stroke();
  };
  // (A5 FIX) THE FINGER LINES ARE WEIGHTED OFF THE MITT, not floored at
  // 1px — at data rigs (2.6-2.8) mw falls to 12-14px and the old
  // max(1, mw*0.11) lines (~1.4px) sank under the ink edge weight: the
  // near hand read as a mitten pressed on the data. Fingers now draw at
  // SILHOUETTE weight — max(2.4, mw*0.22) ≈ 3px at the data rigs, long
  // enough to break the mitt's outline — and the line tone INVERTS on the
  // dark far hand (dark-on-dark was the second way the fingers vanished):
  // near hands crease in ink, far hands catch a parchment hairline.
  const fingerLines = (depth = 1): void => {
    ctx.strokeStyle = far ? rgba('#EFE3C8', 0.42) : rgba('#141F36', 0.78);
    ctx.lineWidth = Math.max(2.8, mw * 0.22);
    ctx.lineCap = 'round';
    // (UPGRADE-R7 round-2) the creases lengthen a step at data rigs — the
    // two short creases must BREAK the mitt's outline to kill the block
    // read at 480p, not decorate it
    const fl = palmLen * (scale < 2.9 ? 0.74 : 0.62) * depth * ms;
    ctx.beginPath();
    ctx.moveTo(-mw * 0.36, -palmLen * 0.92);
    ctx.quadraticCurveTo(-mw * 0.40, -palmLen * 0.92 + fl * 0.5, -mw * 0.34, -palmLen * 0.92 + fl);
    ctx.moveTo(mw * 0.30, -palmLen * 0.98);
    ctx.quadraticCurveTo(mw * 0.26, -palmLen * 0.98 + fl * 0.5, mw * 0.32, -palmLen * 0.98 + fl);
    ctx.stroke();
  };
  // the knuckle relief — one facet so the mass isn't a flat board
  // (UPGRADE-R7 round-2 / FIX-F11) at data rigs the single stroke left the
  // knuckle edge a smooth ruler-end: a second facet offsets the arc so
  // the knuckle ridge reads as TWO knuckle masses, the block read dies.
  const knuckleRelief = (): void => {
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(1, mw * 0.16);
    ctx.beginPath();
    ctx.arc(-mw * 0.2, -palmLen * 0.24, mw * 0.52, Math.PI * (near ? 0.72 : 1.22), Math.PI * (near ? 1.42 : 1.92));
    ctx.stroke();
    if (scale < 2.9) {
      ctx.strokeStyle = near ? rgba('#141F36', 0.55) : rgba(spec.gild.rim, 0.3);
      ctx.lineWidth = Math.max(1.6, mw * 0.15);
      ctx.beginPath();
      ctx.arc(mw * 0.14, -palmLen * 0.16, mw * 0.44, Math.PI * (near ? 0.78 : 1.28), Math.PI * (near ? 1.5 : 2.0));
      ctx.stroke();
    }
  };
  const mittFill = (): void => {
    palmPath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = inkEdge;
    ctx.lineWidth = Math.max(1, mw * 0.12);
    ctx.stroke();
  };
  if (glyph === 'point') {
    pointWedge();
    thumb();
    mittFill();
    knuckleRelief();
  } else if (glyph === 'palm') {
    thumb();
    mittFill();
    fingerLines();
    knuckleRelief();
  } else if (glyph === 'curl') {
    // (P3.2) THE RELAXED HALF-CURL — the walk's hand glyph. The fist
    // hung at the side like a hammer; a walker's hand is a relaxed
    // curl: the palm with the finger creases pulled deeper and a curl
    // arc at the knuckle edge, nothing clenched.
    thumb();
    mittFill();
    fingerLines(1.15);
    knuckleRelief();
    ctx.strokeStyle = far ? rgba('#0A1220', 0.7) : rgba('#6E541B', 0.75);
    ctx.lineWidth = mw * 0.14;
    ctx.beginPath();
    ctx.arc(0, -palmLen * 0.38, mw * 0.52, Math.PI * 0.35, Math.PI * 1.05);
    ctx.stroke();
  } else if (glyph === 'pinch') {
    pointWedge();
    thumb();
    mittFill();
    knuckleRelief();
  } else if (glyph === 'count1' || glyph === 'count2' || glyph === 'count3') {
    if (glyph === 'count1') pointWedge();
    else {
      thumb();
      fingerLines(glyph === 'count3' ? 1.15 : 0.85);
    }
    mittFill();
    knuckleRelief();
  } else {
    thumb();
    mittFill();
    knuckleRelief();
    if (glyph === 'fist') {
      ctx.strokeStyle = far ? rgba('#0A1220', 0.9) : rgba('#6E541B', 0.9);
      ctx.lineWidth = mw * 0.15;
      ctx.beginPath();
      ctx.arc(0, -palmLen * 0.34, mw * 0.5, Math.PI * 0.15, Math.PI * 0.95);
      ctx.stroke();
    }
  }
  // the far hand's faint rim — enough to read the form in the dark
  // (FIX-F) raised 0.22 → 0.36 with the new palm tone: the silhouette
  // survives 480p bitrate.
  // (P2.2b) THE GRIP HAND READS. When the far hand owns the cane head,
  // its rim rises a full step — the hand wrapped on the gold knob must
  // survive the navy coat at 480p, or the cane reads free-planted again.
  if (far) {
    const gripRim = glyph === 'grip' ? 0.78 : 0.36;
    ctx.strokeStyle = rgba(spec.gild.rim, gripRim);
    ctx.lineWidth = Math.max(glyph === 'grip' ? 1.6 : 1, mw * (glyph === 'grip' ? 0.2 : 0.14));
    ctx.beginPath();
    ctx.arc(0, -palmLen * 0.3, mw * 0.84, Math.PI * 1.05, Math.PI * 1.65);
    ctx.stroke();
  }
  // the watch — the near wrist only, the estate's hardware
  if (near) {
    ctx.strokeStyle = spec.gild.top;
    ctx.lineWidth = wristW * 0.34;
    ctx.beginPath();
    ctx.arc(0, wristW * 1.02, wristW * 0.62, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.fillStyle = spec.gild.rim;
    ctx.beginPath();
    ctx.arc(0, wristW * 0.86, wristW * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // (UPGRADE-R8 / FIX-F14 round-4) THE FAR WRIST WEARS A WATCH STRAP.
    // Round 3's gold strap melted into the gold arm and the cuff
    // hairlines (the panel's 12x passes dissolved every candidate). The
    // strap now reads by CONTRAST: dark leather ink across the gold arm,
    // wider than the limb on both sides, with the gold bezel dot — a
    // watch, not a highlight.
    ctx.strokeStyle = rgba('#1A2438', 0.9);
    ctx.lineWidth = wristW * 0.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-wristW * 1.7, wristW * 0.95);
    ctx.lineTo(wristW * 1.7, wristW * 1.08);
    ctx.stroke();
    ctx.strokeStyle = rgba(spec.gild.rim, 0.75);
    ctx.lineWidth = Math.max(1.4, wristW * 0.14);
    ctx.beginPath();
    ctx.moveTo(-wristW * 1.7, wristW * 0.86);
    ctx.lineTo(wristW * 1.7, wristW * 0.99);
    ctx.stroke();
    ctx.fillStyle = rgba(spec.gild.rim, 0.85);
    ctx.beginPath();
    ctx.arc(wristW * 0.55, wristW * 0.99, Math.max(2, wristW * 0.2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * cuffHairlines (P1.2) — the tailored cuff: two short lines across the
 * sleeve's end, perpendicular to the forearm, just before the hand —
 * the coat cuff's edge and the shirt hint beneath it. The mark that
 * says the sleeve was CONSTRUCTED, at both wrists.
 */
function cuffHairlines(
  ctx: CanvasRenderingContext2D,
  scale: number,
  ex: number, ey: number, hx: number, hy: number,
  wHalf: number, inkTone: string, rimTone: string
): void {
  const dx = hx - ex;
  const dy = hy - ey;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const cx0 = hx - ux * 2.1 * scale;
  const cy0 = hy - uy * 2.1 * scale;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, 1.25 * scale);
  ctx.strokeStyle = inkTone;
  ctx.beginPath();
  ctx.moveTo(cx0 + nx * wHalf, cy0 + ny * wHalf);
  ctx.lineTo(cx0 - nx * wHalf, cy0 - ny * wHalf);
  ctx.stroke();
  ctx.lineWidth = Math.max(0.8, 0.95 * scale);
  ctx.strokeStyle = rimTone;
  ctx.beginPath();
  ctx.moveTo(cx0 + nx * wHalf * 0.88 - ux * 1.7 * scale, cy0 + ny * wHalf * 0.88 - uy * 1.7 * scale);
  ctx.lineTo(cx0 - nx * wHalf * 0.88 - ux * 1.7 * scale, cy0 - ny * wHalf * 0.88 - uy * 1.7 * scale);
  ctx.stroke();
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
          sway?: number; register?: 'neutral' | 'wry' | 'warm' | 'grave' }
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
  // (A3 FIX) the wedge now TUCKS UNDER the collar chevron at ry*1.84 —
  // the old 1.45 stop left a navy slit between jaw-shadow and collar at
  // every medium/close rig (the head floated off the torso).
  // (D20/U2-PROPORTION) THE TUCK HOLDS AT THE LEAN-IN. At leanIn + flip
  // the head disc shifts toward the collar and the wedge's 0.42 base
  // width left a thin dark slit between jaw shadow and chevron on the
  // listener — the film's most human beat read slightly decapitated. The
  // wedge widens one step at the base and drops 0.06ry deeper under the
  // collar: the throat stays sealed at every tilt the pose bank holds.
  const neckGrad = ctx.createLinearGradient(0, ry * 0.5, 0, ry * 1.86);
  neckGrad.addColorStop(0, '#E2D3B2');   // in the jaw's shadow
  neckGrad.addColorStop(0.55, '#EFE3C8');
  neckGrad.addColorStop(1, '#D9CBA8');
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.30, ry * 0.42);
  ctx.lineTo(rx * 0.30, ry * 0.42);
  ctx.lineTo(rx * 0.50, ry * 1.92);
  ctx.lineTo(-rx * 0.50, ry * 1.92);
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
  ctx.lineWidth = Math.max(2, rx * 0.06);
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
  // (UPGRADE-R8 / FIX-F14) THE HAT-BAND MARK — the one-cost, always-on
  // silhouette law at thumbnail scale: a thin gold band across the hair
  // crest reads as the estate's signature at 120px, where the face's
  // hardware dies. Dormant at the film's staged rigs (≥ 2.6) by design —
  // it exists for small-rig contexts (thumbnails, miniatures).
  // (UPGRADE-R10 / F-3) THE MARK SURVIVES THUMBNAILS. The old gate was
  // scale <= 2.0 — a rig no scene stages — so every thumbnail render got
  // a generic suited figure with glasses. The gate now also answers the
  // harness's thumbnail mode (__ESTATE_THUMB__, set by
  // tools/frame-dump.mjs --thumb), and the band draws AFTER the hair
  // mass (it used to sit under the hair fill, which painted over it —
  // the mark was invisible even at the small rigs it was gated for).
  const hair = spec.face.hair;
  const hairSway = opts.sway ?? 0;
  if (hair === 'swept') {
    // (B5) the Principal's hair is no longer a swim cap: the crest
    // carries VOLUME above the skull line, a side part sweeps back off
    // the forehead, a sideburn anchors the ear and a nape lock breaks the
    // skull line at the back — the head reads as groomed estate counsel.
    // (VFX-REVIEW FIX-H3 / F-10) THE NOTCHED CAP IS GONE. The old crest
    // ended at 0.9rx and the front hairline dove in through a control
    // point that put a hard STEP in the silhouette — at 1080p the groom
    // read as a notched swim-cap. The crest quadratic now extends to
    // 1.14rx (volume clearly breaking the skull line on BOTH axes) and
    // the front hairline sweeps in one smooth curve — no step, a real
    // haircut silhouette at every rig the film stages.
    ctx.save();
    ctx.translate(hairSway * 0.4, 0);
    ctx.fillStyle = rgba(spec.face.hairTone, 0.96);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.99, -ry * 0.02);
    // the back — down into the nape lock
    ctx.quadraticCurveTo(-rx * 1.1, ry * 0.16, -rx * 0.97, ry * 0.3);
    ctx.quadraticCurveTo(-rx * 0.88, ry * 0.36, -rx * 0.84, ry * 0.18);
    // up the back of the skull, over a crest that breaks the skull line
    ctx.quadraticCurveTo(-rx * 1.06, -ry * 0.84, -rx * 0.3, -ry * 1.12);
    ctx.quadraticCurveTo(rx * 0.62, -ry * 1.3, rx * 1.14, -ry * 0.44);
    // the front hairline — one smooth sweep, the notch step dropped
    ctx.quadraticCurveTo(rx * 1.0, -ry * 0.18, rx * 0.52, -ry * 0.4);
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
    // (L4) THE SHEEN STAYS IN THE HAIR MASS: the old sweep ran crest to
    // hairline edge and detached as a bright scratch at small rigs. The
    // arc insets inside the silhouette and loses alpha below rig 2.4.
    ctx.strokeStyle = rgba(spec.gild.rim, scale < 2.9 ? 0.14 : 0.3);
    ctx.lineWidth = Math.max(1, rx * 0.055);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.58, -ry * 0.5);
    ctx.quadraticCurveTo(-rx * 0.05, -ry * 0.92, rx * 0.5, -ry * 0.62);
    ctx.stroke();
    // (UX-10 / U2 THE CREST RIM AT DATA RIGS — the report's optional
    // next step) the hair silhouette dies to a dark cap at thumbnail
    // scale and in 480p compressions of the data rigs. A 0.5-alpha rim
    // traced along the crest's own top curve keeps the groomed read
    // surviving every scale the film stages (rig >= 2.6) and the thumb.
    if (scale >= 2.6 || (globalThis as any).__ESTATE_THUMB__ === true) {
      ctx.strokeStyle = rgba(spec.gild.rim, 0.5);
      ctx.lineWidth = Math.max(1.4, rx * 0.07);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.9, -ry * 0.18);
      ctx.quadraticCurveTo(-rx * 0.96, -ry * 0.72, -rx * 0.3, -ry * 1.04);
      ctx.quadraticCurveTo(rx * 0.62, -ry * 1.24, rx * 1.1, -ry * 0.42);
      ctx.stroke();
    }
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
    // (F-06 / CA-1) THE CREST RIM — the flat hair's top edge carries the
    // same rim the Principal's crest has: at 480p the hair mass no longer
    // merges with the coat below the jaw (the "dark blob" read). The rim
    // is the steel rim tone — one hairline, inside the silhouette.
    ctx.strokeStyle = rgba(spec.gild.rim, 0.42);
    ctx.lineWidth = Math.max(1.4, rx * 0.07);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.94, -ry * 0.52);
    ctx.lineTo(-rx * 0.9, -ry * 0.92);
    ctx.lineTo(rx * 0.82, -ry * 0.88);
    ctx.lineTo(rx * 0.76, -ry * 0.54);
    ctx.stroke();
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
  // (UPGRADE-R10 / F-3) THE BAND RIDES THE HAIR, NOT UNDER IT — the
  // silhouette mark draws after the hair mass so it is actually visible
  // on every rig the gate admits.
  // (UPG-F26) THE MARK IS ALWAYS ON. The band was dormant at the film's
  // staged rigs, so the thumbnail character and the film character
  // differed by their one brand mark. The gate now admits every rig: the
  // gold crest band reads in-film exactly as it does on the packaging.
  // (P2.2c) THE GATE IS GONE — THE MARK IS ALWAYS ON. The old condition
  // still skipped the 2.0–2.6 rig band ("a rig no scene stages" — except
  // the film's own duo rigs sit exactly there), so the Principal carried
  // no mark in part of the film. The band now draws at every rig: the
  // silhouette hook reads at thumbnail size AND at every staged hold.
  {
    ctx.strokeStyle = rgba(spec.gild.rim, 0.6);
    ctx.lineWidth = Math.max(1.6, ry * 0.1);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.82, -ry * 0.5);
    ctx.quadraticCurveTo(0, -ry * 0.82, rx * 0.82, -ry * 0.5);
    ctx.stroke();
  }

  // ── the face (ink on ivory) ──
  const ink = rgba('#101A30', 0.94);
  const eyeY = -ry * 0.02;
  const eyeGap = rx * 0.42;
  const blink = pose.blinkT ?? blinkAt(t, opts.talk > 0 ? 3 : 0);
  const eyeOpen = 1 - clamp01(blink);
  // brows (B9: the travel range is doubled — expression must survive scale)
  // (P0.3) the brow line weight rises 20% — the expression registers at
  // thumbnail size without redrawing the face.
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(2.3, rx * (spec.face.browHeavy ? 0.204 : 0.156) * featureK);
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
    // (P0.3) THE PUPILS RIDE CENTER — the old lookDX × 0.12 shift put
    // the iris at the almond's inner corner (the startled cross-eyed
    // read). At ×0.06 the gaze stays centered with a whisper of intent.
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(ex + rx * 0.03 + (opts.lookDX ?? 0) * rx * 0.06, eyeY + eh * 0.12 + (opts.lookDY ?? 0) * ry * 0.06, Math.max(2.1, rx * 0.078 * featureK), 0, Math.PI * 2);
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
    // (CD-2) THE ALMONDS RENDER SYMMETRIC. The right eye's hard-coded
    // 1.08 width scale put one lid permanently lower — off-model at the
    // duo rig (464.0s zoom), the film's only two-character scene. Acting
    // asymmetry belongs to the pose (eyeL/eyeR), never to the draw.
    almond(-eyeGap, eyeOpen * (0.9 * pose.eyeL), 1);
    almond(eyeGap, eyeOpen * (0.9 * pose.eyeR), 1);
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
  // (VFX-REVIEW FIX-H1 / F-10) THE GLASSES STEP OFF THE FACE'S THROAT.
  // The old 0.32rx lenses on 0.42rx centers put the frames' outer span at
  // ~74% of the skull width and their rims at the brow's own weight — at
  // 1080p the face read as a pair of spectacles with a person behind them
  // (the report's mascot tell). The lenses drop to 0.24rx on the SAME
  // centers (the eyes stay the anchor), the rims thin one weight step and
  // the bridge keeps its curve: the glasses read as hardware on the face,
  // the brows and eyes carry the expression — the After Skool law.
  if (spec.face.glasses) {
    const lensR = rx * 0.24 * featureK;
    ctx.strokeStyle = rgba('#101A30', 0.88);
    ctx.lineWidth = Math.max(1.5, rx * 0.062 * featureK);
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
    // (P0.3) THE TEMPLES END AT THE EAR ARC — x = ±rx × 0.80, angled
    // down to the ear line at half the old weight. The old strokes ran
    // to ±0.94rx at eye height and, stacked over the two full-height rim
    // arcs and the hair edge, read as headphone wires running past the
    // jaw. They land ON the ear hints like real spectacles.
    ctx.lineWidth = Math.max(1.5, rx * 0.055);
    ctx.beginPath();
    ctx.moveTo(-eyeGap - lensR * 0.92, eyeY - ry * 0.02);
    ctx.lineTo(-rx * 0.80, ry * 0.1);
    ctx.moveTo(eyeGap + lensR * 0.92, eyeY - ry * 0.02);
    ctx.lineTo(rx * 0.80, ry * 0.1);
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
    // (VFX-REVIEW FIX-H2 / F-10) THE CLOSED TWO-LINE SMILE. The resting
    // mouth was one wide quadratic grin spanning half the face — at 1080p
    // it read as a bared-teeth smile arc and the "tailored estate counsel"
    // read as a cartoon mascot. The resting mouth is a CLOSED smile:
    // a short lip line over a shallow smile curve (two strokes, a third
    // of the old width) — the mouth is quiet, the smile lives in the
    // cheeks/brows, exactly how the premium stick-man brands keep
    // expression out of the mouth.
    // (CD-1 / U8) THE SMILE LADDER — THE FACE PERFORMS IN CALM HOLDS.
    // The resting curve was ONE fixed depth (pose.smile of the blended
    // base) — every calm hold wore the same grin, the mascot risk the
    // film keeps fixing. The depth now blends the pose's own smile with
    // the beat's register key (neutral 0.10 / wry 0.22 / warm 0.34 /
    // grave -0.08): a grave chapter reads grave, a warm close reads warm,
    // and no two registers rest on the same mouth.
    // (CD-1 / U8) the ladder blends the pose's own smile with the beat's
    // register key — the resting mouth varies by chapter register.
    const smileLadder = { neutral: 0.10, wry: 0.22, warm: 0.34, grave: -0.08 };
    const registerKey = opts.register ?? 'neutral';
    const smileK = 0.5 + (pose.smile * 0.55 + smileLadder[registerKey] * 0.45) * 1.6; // subtle depth, still scrub-safe
    ctx.beginPath();
    // the upper lip line — nearly level, short
    ctx.moveTo(-rx * 0.13, mouthY - ry * 0.015);
    ctx.quadraticCurveTo(rx * 0.02, mouthY - ry * 0.045, rx * 0.15, mouthY - ry * 0.01);
    // the lower smile curve — shallow, closed against the lip line
    ctx.moveTo(-rx * 0.11, mouthY + ry * 0.005);
    ctx.quadraticCurveTo(rx * 0.02, mouthY + ry * (0.045 + smileK * 0.05), rx * 0.13, mouthY + ry * 0.008);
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
    // (P0.3) the fill alpha settles at 0.6 — the mouth reads as speech
    // without the gasp-black hole.
    ctx.fillStyle = rgba('#2A1E28', 0.6);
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
 * drawTrouserCuff (VFX-REVIEW FIX-K2 / F-22) — the trouser hem seats over
 * the ankle before the shoe draws: the shin's tapered end lands inside the
 * cuff, the shoe's collar inside the cuff. The hem-to-shoe junction shows
 * no gaps at any rig or stride angle, and the cuff's own edge keeps the
 * trouser mass reading as tailoring to the last line.
 */
function drawTrouserCuff(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, scale: number,
  tone: string
): void {
  ctx.save();
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.ellipse(x, y - 3.2 * scale, 5.4 * scale, 4.6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  // the cuff's hem line — the tailored break above the shoe
  ctx.strokeStyle = rgba('#060B14', 0.55);
  ctx.lineWidth = Math.max(1.1, 1.5 * scale);
  ctx.beginPath();
  ctx.ellipse(x, y - 1.6 * scale, 5.0 * scale, 3.4 * scale, 0, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();
  ctx.restore();
}

/*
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
  // (U2 / F-19) THE FOOT HAS VOLUME AND LANDS ON THE GROUND. The old
  // shoe was two flat ellipses — at playback size a thin crescent with
  // a gold rim, weight never landing in it. The rebuild: a flat sole
  // slab whose BOTTOM EDGE sits on the ground line (contact), a tall
  // toe lobe (0.34L) and a heel lobe (0.30L) that read as a last, not
  // a sliver. The gold accents stay — quiet, on a shoe that now has
  // mass for them to live on.
  // the sole — a flat slab, its bottom edge ON the ground
  ctx.fillStyle = '#0A1220';
  {
    const hx0 = -L * 0.44 * dirSign, hx1 = L * 0.78 * dirSign;
    ctx.beginPath();
    ctx.moveTo(hx0, L * 0.20);
    ctx.lineTo(hx1, L * 0.20);
    ctx.quadraticCurveTo(hx1 + L * 0.14 * dirSign, L * 0.02, hx1, -L * 0.10);
    ctx.lineTo(hx0, -L * 0.10);
    ctx.quadraticCurveTo(hx0 - L * 0.14 * dirSign, L * 0.02, hx0, L * 0.20);
    ctx.closePath();
    ctx.fill();
  }
  // the ink body — toe lobe (tall)
  ctx.fillStyle = '#111C32';
  ctx.beginPath();
  ctx.ellipse(L * 0.42 * dirSign, -L * 0.24, L * 0.5, L * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // the heel lobe — separated by the notch
  ctx.beginPath();
  ctx.ellipse(-L * 0.26 * dirSign, -L * 0.20, L * 0.32, L * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
  // the heel notch — the read of a real shoe
  ctx.strokeStyle = rgba('#060B14', 0.9);
  ctx.lineWidth = Math.max(1.2, L * 0.1);
  ctx.beginPath();
  ctx.moveTo(-L * 0.02 * dirSign, -L * 0.42);
  ctx.lineTo(-L * 0.02 * dirSign, L * 0.10);
  ctx.stroke();
  // the arch shear between heel and toe
  ctx.beginPath();
  ctx.moveTo(-L * 0.02 * dirSign, L * 0.08);
  ctx.lineTo(L * 0.16 * dirSign, -L * 0.06);
  ctx.stroke();
  // (U15) the gold reflected rim — the standing-in-lamplight cue: the
  // floor's warm bounce along the sole's bottom edge (~3px at data rigs)
  ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
  ctx.lineWidth = Math.max(2.4, L * 0.14);
  ctx.beginPath();
  ctx.ellipse(L * 0.3 * dirSign, L * 0.06, L * 0.72, L * 0.16, 0, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();
  // the gold cap
  ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
  ctx.lineWidth = Math.max(1.2, L * 0.09);
  ctx.beginPath();
  ctx.arc(L * 0.68 * dirSign, -L * 0.24, L * 0.2, -Math.PI * 0.5, Math.PI * 0.6);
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
  // the cast shadow — the upper-left key throws a soft wedge to the right
  const cs = ctx.createLinearGradient(cx + skew * 0.3, groundY, cx + skew * 0.3 + 120 * scale, groundY);
  cs.addColorStop(0, rgba('#02050B', alpha * 0.55));
  cs.addColorStop(1, rgba('#02050B', 0));
  ctx.fillStyle = cs;
  ctx.beginPath();
  ctx.ellipse(cx + skew * 0.3 + 46 * scale, groundY + ry * 0.3, 78 * scale, ry * 0.55, 0, 0, Math.PI * 2);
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
  /** (F-AN3) 0..1 weight of the stride pose at a walk's arrival (see the arrival blend) */
  walkWeight?: number;
  /** (F-ED2) an INTENTIONAL entrance from off-screen: while walking, the
   *  crop guard lets the figure start beyond the frame edge. */
  edgeEntry?: boolean;
  parallax?: boolean;
  parallaxAmt?: number;
  shadowSkew?: number;
  smear?: number;
  variant?: 'principal' | 'heir' | 'skeptic';
  subject?: boolean;
  figureTag?: string;
  subjectGroup?: string;
  /** (U3) allow a scene to opt its figure OUT of the draw-time content
   *  nudge — used only where the staging is deliberate and verified
   *  (wiringGap's man-in-the-gap stands between two registered plates by
   *  design; the nudge's shortest-exit would walk him onto a panel). */
  noNudge?: boolean;
  contact?: { x?: number; y?: number; dock?: 'chin'; hand?: string; bend?: 1 | -1; shadow?: boolean; easeAt?: number; closeBend?: boolean };
  /** (P0.6) force the desk-footwell compositing (default: auto — on
   *  whenever the ground sits below the desk's gold edge). */
  deskStage?: boolean;
  pointAt?: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm'; bend?: 1 | -1; strength?: number; enforce?: boolean };
  /** (F-RG1) how far the contact / pointAt override has taken the near
   *  arm: 0 = the pose's own hand, 1 = the IK target. Scenes that switch a
   *  target on at a time threshold or a glyph change ramp this over
   *  ~280ms so the hand travels to the object instead of snapping. */
  engageK?: number;
  sit?: boolean;
  /** ms since the figure landed (walk arrival) — drives the body land-squash (B5) */
  landAt?: number;
  /** (U8 / CD-1) THE FACE'S REGISTER — the resting mouth reads the
   *  beat's own register from the smile ladder (neutral/wry/warm/grave)
   *  instead of one fixed closed grin in calm holds. */
  register?: 'neutral' | 'wry' | 'warm' | 'grave';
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

// ── (U3 / CD-1 / CM-2) FACE LIFE — the rig's performing-face layer ──────────
// The review's verdict on the signature character: "a strong wardrobe
// identity on a static face — no blink, no mouth life". Three systems,
// all keyed to clocks the engine already owns, hung off the figureTag
// so every staged figure inherits them with zero scene changes:
// (a) BLINK SCHEDULER — 140ms closure, pseudo-random 2.4-5.6s apart
//     (the report's exact band) via the existing hash01;
// (b) BROW RAISE keyed to the karaoke word strikes the caption system
//     computes — the same word-boundary clock the film already trusts;
// (c) TWO-SHAPE MOUTH — the rig's own closed-line/viseme-ellipse pair
//     gains a strike floor: a stressed syllable opens the mouth even
//     between the measured viseme windows.
// faceStrike() stays exported as the external trigger API (the caption
// loop can call it); the rig derives strikes from its own word clock so
// multi-figure scenes never double-fire.
export const faceLife = new Map<string, { nextBlink: number; blinkT: number; brow: number; mouth: number }>();

export function faceStrike(id: string, energy = 1): void {
  const s = faceLife.get(id); if (!s) return;
  s.brow = Math.min(1, s.brow + 0.5 * energy);
  s.mouth = Math.min(1, 0.65 * energy);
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
  const alpha = o.alpha ?? 1;
  if (alpha <= 0.004) return;
  // (P0.6) the footwell snapshot — captured at the TOP of the figure
  // draw: the band's pixels right now (backdrop, halos, scene content)
  // are what the desk law will restore over the staged legs.
  snapshotDeskBand(ctx, ctx.canvas.width, ctx.canvas.height);
  // (U4b / F-28 / F-30 / F-31) THE FIGURE CASTS. Every subject figure
  // carries the wall-shadow pass — a soft smear on the wall BEHIND him,
  // offset along the key vector (upper-left key → lower-right shadow).
  // Drawn before the body so the silhouette paints over its own shadow;
  // gated to subject figures so background ghosts never cast.
  if (o.subject && (o.shadow ?? 0) > 0.05) {
    figureWallShadow(ctx, cx0, groundY0, scale, o.alpha ?? 1);
  }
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
  // (F-AN3) the stride's weight: 1 while walking, ramping at a walk's open and close (see the arrival blend)
  const walkW = walk ? clamp01(o.walkWeight ?? 1) : 0;
  // (VFX-REVIEW FIX-E) THE STRIDE OWNS ALL OF THE BODY. The 0.9 blend
  // leaked 10% of the scene pose into the walk — on beats where the
  // scene pose carried a raised arm, the walker crossed the type column
  // with a semi-raised arm and the hand landed on the copy (measured:
  // the "Two warnings." host walk at 64.2s). The stride now blends 100%
  // while live; the scene pose returns the frame the stride ends.
  // (F-AN3) THE ARRIVAL BLEND. A scene may hand back the stride's weight:
  // 1 = the walk owns the body, 0 = the standing pose. Scenes ramp it over
  // ~300ms at the walk's end so the arm swing and the lean settle into the
  // stance instead of switching poses in one frame (the hook's 84px hand jump).
  let pose = walk ? blendPose(o.pose, walk, clamp01(o.walkWeight ?? 1)) : o.pose;
  if (walk) {
    // (P3.1 THE GAIT LEAN CLAMP) the audit's 25° mid-stride pitch came
    // from the SCENE's arrival pose leaking through the 0.9 walk blend
    // and the arrival window — not from walkPoseAt's 4° lean. While the
    // stride owns the body, the lean clamps to ±8°: the walker tips into
    // his direction of travel, never lurches. The arrival pose's own
    // lean returns the frame the stride ends (blendPose hands it back).
    pose = { ...pose, lean: clamp(pose.lean, -8, 8) };
    if (scale < 2.9) {
      // (P3.2 ARMS THAT COUNTER-SWING VISIBLY) at the data rigs the 22°
      // swing is ~15px of pixel travel — under the perceptual floor, so
      // walkers read arms-pinned. The swing amplitude rises to 30° at
      // every staged rig (walkPoseAt's rest angle 12° is the pivot): the
      // silhouette changes arm-over-arm at 480p, half of what makes a
      // walk read.
      const swingK = 30 / 22;
      pose = {
        ...pose,
        rAU: 12 + ((pose.rAU as number) - 12) * swingK,
        lAU: 12 + ((pose.lAU as number) - 12) * swingK,
      };
    }
  }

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
  // ── (C6) the crop guard — ALWAYS ON, inside the rig, WALKS INCLUDED.
  // (FIG-08) the guard used to gate on `if (!walk)`: walk-ins entered with
  // the coat or hand clipped by the frame edge for ~0.5–1s — half-cropped
  // bodies at a cut read as compositing errors. The FRAME-EDGE clamp now
  // runs for walking figures too (the stride is clamped to the designed
  // lane); the CONTENT nudge below still waits for the settle (a routed
  // walk crossing content is the film's own staging law, UPG-9).
  {
    const leanRad0 = (pose.lean) * D2R;
    const torsoHalf = 34 * scale
      + Math.abs(Math.sin(leanRad0)) * RIG.spineLen * scale
      + RIG.headRX * scale * 2.2;
    const gestureHalf = (RIG.upperArm + RIG.lowerArm + RIG.shoulderX) * scale + 22;
    const camS = camState.scale || 1;
    const camDx = camState.dx || 0;
    const frameW = 1920; // (R-B) the guard's math is authored in design space - canvas.width leaked screen px into it and shifted figures at any non-1920 canvas (288 guard violations at 720p)
    // screen_x = camS * x + camDx  (the director's transform about center)
    // flip=true faces LEFT: the gesture arm swings left of the center-line
    // (FIG-08) a WALK keeps its own envelope — the coat's mass plus the
    // stride swing — NOT the settled gesture arm's reach: the leave beat's
    // 0.88W stop (UX-22) must keep landing where it lands. The clamp holds
    // the FULL drawn walking body inside the frame at every phase, so an
    // entrance opens mid-stride INSIDE the designed lane instead of
    // sliding in half-cropped.
    const strideHalf = walk ? 11 * scale : 0;
    const walkBodyHalf = walk ? torsoHalf * 0.62 + strideHalf : 0;
    // (F-AN1) THE FRAME LAW IS IN DESIGN SPACE. The clamp used to follow the
    // camera (pan + zoom), so at every group seam — where the camera resets
    // its pan — a standing figure slid up to 190px with it. The frame the
    // figure must stay inside is the design frame; the camera's ±70px pan
    // never pushes a lawfully staged figure out of the picture.
    // (F-AN1) THE FRAME LAW. The bounds follow the camera so a figure at the
    // right column stays inside the PICTURE when the camera pans/zooms; the
    // walking halves let a walk-in enter from the frame edge.
    // (F-AN3) the halves cross-fade with the stride's weight: a walk that
    // opened or closed inside the clamp used to slide the figure ~190px in
    // one frame (the walking body is narrower than the standing gesture)
    const walkMix = walk ? walkW : 0;
    const maxHalf = (o.flip ? torsoHalf : gestureHalf) * (1 - walkMix) + walkBodyHalf * walkMix;
    // (round-3 review) the standing Principal's cane hangs ~100px left of
    // his torso: the crop guard reserves that lane too, or the cane and the
    // far arm ran off the left edge under a scene's own insert zoom
    const caneLaneHalf = variant === 'principal' ? (30 * scale + 10) * 0.5 * (1 - walkMix) : 0; // half the cane's lane: the full lane pushed the presenter's presenting hand onto the case rows
    const minHalf = ((o.flip ? gestureHalf : torsoHalf) * (1 - walkMix) + walkBodyHalf * walkMix) + caneLaneHalf;
    const cxMax = (frameW - 22 - camDx) / camS - maxHalf;
    const cxMin = o.edgeEntry && walk
      ? -walkBodyHalf * 2 // (F-ED2) the hook enters from off-screen: the first frames show him stepping into the picture
      : (22 - camDx) / camS + minHalf;
    if (cxMax > cxMin) cx0 = clamp(cx0, cxMin, cxMax);

    // ── (U3) THE LAYOUT ENGINE — the collision guard resolves at draw
    // time. Every scene registers its live content rects before the figure
    // draws; if the presenter's TORSO ENVELOPE would cover one deeper than
    // the touch pad, the center-line steps out of the plate band (the same
    // clamp machinery as the frame edge, now against the content
    // registry). The hand may still land ON an edge — the nudge moves the
    // BODY, not the gesture.
    if (o.subject && !o.noNudge && !walk && !(globalThis as Record<string, unknown>).__ESTATE_NUDGE_EXEMPT__) {
      const camS3 = camState.scale || 1;
      const camDx3 = camState.dx || 0;
      // (P1.1 THE HONEST BODY BOX) the old test measured the TORSO only
      // (0.72 × torsoHalf) — feet, coat hem and the planted cane all
      // escaped it, which is exactly how contrastColumns put legs on the
      // card rows and constitutionDoc put a coat over the parchment

      // (guard-logged 92px). The envelope now measures the FULL standing
      // figure: the coat hem sways ±hipX·1.6 at the hem line, the
      // Principal's cane claims its 30·scale lane on its own side, and
      // the body box clears the plate by the touch pad on both edges.
      const hemHalf3 = RIG.hipX * 1.6 * scale + 10;
      const bodyHalf3 = Math.max(torsoHalf, hemHalf3);
      // the cane's lane: caneSide = -flipS (flip=false → cane LEFT)
      const caneLane = variant === 'principal' ? 30 * scale + 10 : 0;
      const caneLeft3 = caneLane > 0 && !o.flip;
      const caneRight3 = caneLane > 0 && !!o.flip;
      for (const c of liveContentRects()) {
        // map the content rect into the rig's local (design) space — an
        // 8px pad (the touch pad's own allowance, A8); the old 26px pad
        // plus an 0.8 torso factor over-inflated the exclusion zones and
        // walked figures INTO other furniture (the wealthRiver cascade)
        const gx0 = (c.x - 8 - camDx3) / camS3;
        const gx1 = (c.x + c.w + 8 - camDx3) / camS3;
        const gy0 = (c.y - 8) / camS3;
        const gy1 = (c.y + c.h + 8) / camS3;
        // only plates the torso actually vertically overlaps. The crest
        // estimate uses the rig's TRUE standing chain (pelvis allowance
        // ≤ 96 + spine 64 + the 0.92 skull ≈ 188 units — the poses'
        // bent-knee auto-plant never reaches the nominal 234), so a
        // figure staged UNDER a tall band (wealthRiver's junction banker
        // under the hero numeral) is not falsely charged with covering it.
        const headTop = groundY0 - 192 * scale;
        if (headTop > gy1 || groundY0 < gy0) continue;
        const clearL = bodyHalf3 + (caneLeft3 ? caneLane : 0);
        const clearR = bodyHalf3 + (caneRight3 ? caneLane : 0);
        if (cx0 + clearR > gx0 && cx0 - clearL < gx1) {
          // step out of the plate on the side the figure CAME FROM — the
          // shortest exit that keeps him inside the frame clamp above
          const exitLeft = gx0 - clearR - 8;
          const exitRight = gx1 + clearL + 8;
          cx0 = Math.abs(cx0 - exitLeft) <= Math.abs(exitRight - cx0) ? exitLeft : exitRight;

          if (cxMax > cxMin) cx0 = clamp(cx0, cxMin, cxMax);
        }
      }
    }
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
  // (P2.2) THE HEEL-FIRST TOE ROLL — the landing foot is SEEN taking the
  // floor: the toe rides a −14° heel strike (heel down, toe up) and
  // rolls to +6° weight-bearing over the first 120ms after touch, on
  // the leading (near-side) foot. Weight must be seen to be believed.
  const toeRollDeg = o.landAt !== undefined && o.landAt >= 0 && o.landAt < 120
    ? -14 + 20 * clamp01(o.landAt / 120)
    : null;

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
  // (F-AN3) the stride-only terms fade with the arrival weight so the
  // switch from the stride pose to the standing pose has no residue
  const walkSwing = Math.sin((o.walkPhase ?? 0) * Math.PI * 2) * walkW;

  // ── skeleton solve ──────────────────────────────────────────────────────
  // Convention (matching the pose library): limbs measured from vertical-
  // down at their root; + = forward (+x). Knee/elbow bend adds forward.
  const flipS = o.flip ? -1 : 1;
  // (P0.6) the desk law gate — computed early so the floor shadow can
  // answer it: a figure staged in the desk footwell casts NO floor
  // shadow (the desk's own contact shadow band at the gold edge takes
  // over; a floor ellipse would poke out around the footwell plane).
  const deskStageLaw = o.deskStage ?? (groundY0 > ctx.canvas.height * 0.66 + 24);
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
  // (CM-2 / U3) THE WORD-STRIKE BODY ACCENT. The captions strike words
  // exactly on the audio; the figure's body now lands on the same clock:
  // a ~2px forward lean into the figure's own facing on each stressed
  // word boundary (accentPulse is the caption system's own strike
  // envelope). The hand is no longer mid-hold while the voice stresses
  // the number it points at — the body ticks with the voice.
  if (acc > 0 && !walk) {
    pose = { ...pose, lean: pose.lean + 1.2 * acc * flipS };
  }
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
  // (U4b / RG-2) THE WALK BOB — weight, not cartoon. The review measured
  // the walk-in with the pelvis at constant height ("marionette walk").
  // A 4px sinusoidal pelvis bob at the stride frequency, phased a
  // quarter-cycle after the stride — the report's exact law — plus a
  // 1.5° torso lean riding the stride (below, leanRad): the walk gains
  // vertical weight without breaking the film's slow-silk gait law.
  // (U4b ITER) FULL SINUSOID AT THE WALK FREQUENCY. The report's prose
  // says "a 4px sinusoidal pelvis bob at the walk frequency"; its sketch's
  // max(0, sin) half-wave lands the lift in the walk's entry/exit slivers
  // under this engine's distance-derived phase (walkIn eases the ground
  // curve), leaving the visible mid-stride flat — the flaw the review
  // measured. The bob is the full sinusoid (up AND down = weight, no
  // marionette rail), amplitude tuned so the RENDERED lift is the review's
  // own 3-5px band at the film's staged rigs (1.6px at rig scale 1 ×
  // rig 2.8 ≈ 4.5px on screen). The stride lean below rides the same law.
  const walkBob = walk ? 1.6 * Math.sin(((o.walkPhase ?? 0) + 0.25) * Math.PI * 2) * walkW : 0;
  const pelvisY = py - pelvisAllowance * scale - walkBob * scale;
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
  let legL = legSolve(hipLX, hipLY, pose.lLU, pose.lLL, pose.lLift);
  let legR = legSolve(hipRX, hipRY, pose.rLU, pose.rLL, pose.rLift);
  // PLANTED FEET: outside the walk the breath/accent root motion moves the
  // pelvis, never the shoes — each leg re-solves (2-bone IK) to the ankle
  // position it has at rootY = 0, so the knees flex with the breath.
  if (!walk) {
    // the standing dip is capped: the word-strike root drop (6.4px) plus
    // the breath reached 11.5px = a 32px crouch at rig 2.8, which read as a
    // squat; the knees now flex at most ~8px on screen (weight, not squat)
    pose = { ...pose, rootY: Math.max(-4, Math.min(pose.rootY, 2.8)) };
    const rootShift = pose.rootY * scale;
    const plant = (hx: number, hy: number, lu: number, ll: number, liftPx: number, tiltOff: number) => {
      // the planted ankle is PINNED TO THE FLOOR: its height is the ground line
      // (minus the pose's own lift), its x is the hip's x plus the leg's
      // horizontal offset — the pelvis may breathe, lean or tilt above it, the
      // shoe stays put (the ankle used to follow the pelvis: 41-51px of drift)
      const off = legSolve(hx, 0, lu, ll, 0);              // no lift while standing: the shoe stays on the floor
      const L1 = RIG.upperLeg * scale, L2 = RIG.lowerLeg * scale;
      const rest = { kx: 0, ky: 0, ax: off.ax, ay: groundY0 };
      // unreachable from this hip? slide the ankle x toward the hip (the shoe
      // stays ON the floor) instead of letting the leg fall short above it
      const d0 = Math.hypot(rest.ax - hx, rest.ay - hy);
      if (d0 > L1 + L2 - 0.5) rest.ax = hx + (rest.ax - hx) * ((L1 + L2 - 0.5) / d0);
      const d = Math.min(Math.hypot(rest.ax - hx, rest.ay - hy), L1 + L2 - 0.5);
      const ux = (rest.ax - hx) / Math.max(1, Math.hypot(rest.ax - hx, rest.ay - hy));
      const uy = (rest.ay - hy) / Math.max(1, Math.hypot(rest.ax - hx, rest.ay - hy));
      const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0.01, L1 * L1 - a * a));
      // the knee bends toward the facing side (flipS)
      let kx = hx + ux * a + uy * h, ky = hy + uy * a - ux * h;
      if ((kx - hx) * flipS < 0) { kx = hx + ux * a - uy * h; ky = hy + uy * a + ux * h; }
      const upperDeg = Math.atan2((kx - hx) / flipS, ky - hy) / D2R;
      const kneeDeg = Math.atan2((rest.ax - kx) / flipS, rest.ay - ky) / D2R - upperDeg;
      return legSolve(hx, hy, upperDeg, kneeDeg, 0);          // the target already carries the floor height
    };
    legL = plant(hipLX, hipLY, pose.lLU, pose.lLL, pose.lLift, pelvisTiltUsed * 0.12 * scale);
    legR = plant(hipRX, hipRY, pose.rLU, pose.rLL, pose.rLift, -pelvisTiltUsed * 0.12 * scale);
  }
  // the spine — pelvis → neck, leaning by `lean`
  // (U4b / RG-2) the stride adds its 1.5° lean over the base pose —
  // weight leaning into the gait, on the report's exact formula.
  // (F-AN2) THE LEAN LAW IS ABSOLUTE: outside the walk the spine never passes ±10° — the base pose, the word-strike accent and the reach shift all stack inside this cap (the c1-bars plank lean measured 25°+).
  const leanRad = (walk ? pose.lean + 1.5 * Math.sin((o.walkPhase ?? 0) * Math.PI * 2) * walkW : clamp(pose.lean, -10, 10)) * D2R;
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
      tx = o.contact.dock === 'chin' ? null : (o.contact.x ?? null);
      ty = o.contact.dock === 'chin' ? null : (o.contact.y ?? null);
    } else if (o.pointAt) {
      tx = clamp(neckX, o.pointAt.x, o.pointAt.x + o.pointAt.w);
      // (P3.2) the lean measures to the TOUCH HEIGHT, not the neck's own
      // line: a low target (the card edge, the numeral band) adds the
      // vertical run to the reach, and the old neck-height clamp hid it —
      // the torso never leaned and the fingertip parked short. The touch
      // height anticipates where a present hand rides (~60·scale below
      // the neck), clamped into the target band.
      ty = clamp(neckY + 60 * scale, o.pointAt.y, o.pointAt.y + o.pointAt.h);
    }
    if (tx !== null && ty !== null) {
      const dx0 = tx - neckX;
      const dy0 = ty - neckY;
      const dist0 = Math.max(1, Math.hypot(dx0, dy0));
      const excess = dist0 - armReach * 0.94;
      if (excess > 0) {
        const shift = Math.min(excess * 0.85, RIG.spineLen * scale * 0.14); // lean cap ~8deg (no plank lean)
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
  // (QA) rig telemetry for the offline metrics harness — only when ESTATE_DEBUG_RIG is set
  if (process.env.ESTATE_DEBUG_RIG) (globalThis as any).__ESTATE_RIG = { leanDeg: leanRad / D2R, neckX, neckY, pelvisX, pelvisY, footLX: legL.ax, footLY: legL.ay, footRX: legR.ax, footRY: legR.ay, walk: !!walk, px };
  if (process.env.ESTATE_DEBUG_RIG) {
    (globalThis as any).__ESTATE_RIG = { ...((globalThis as any).__ESTATE_RIG ?? {}), pAU: o.flip ? pose.lAU : pose.rAU, pAL: o.flip ? pose.lAL : pose.rAL, pLean: pose.lean, inLean: o.pose.lean, walkW, walkPhase: o.walkPhase, pHand: o.flip ? pose.lHand : pose.rHand, figure: o.figureTag ?? 'fig', contact: !!(o.contact ?? o.pointAt) };
  }
  if (process.env.ESTATE_DEBUG_RIG && o.pointAt) (globalThis as any).__ESTATE_HAND = { ...(globalThis as any).__ESTATE_HAND, point: o.pointAt };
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
  // (R5) the feature floor protects the FACE, never the skull: the
  // feature frame may grow 12% at small rigs, the skull stays adult.
  const faceTotal = (o.faceScale ?? 1)
    * (scale < 2.4 ? Math.max(1.0, Math.min(1.12, 1.9 / scale)) : 1);
  // (P0.4) THE ADULT SKULL — at rig ≥ 2.4 (every rig the film stages)
  // the head runs at 0.92 of the design scale (H8: the audit's 0.85 left
  // the silhouette a wardrobe — the skull rises one step while the
  // shoulder line narrows, so the proportion rhythm reads tailored),
  // REPLACING the face-floor inflation. Below 2.4 the old damped floor
  // still protects the identity at the walk-in distances.
  const skullScale = scale < 2.4 ? Math.min(1.02, 1 + (faceTotal - 1) * 0.22) : 0.92;
  // (UPG-6b / FIG-05 FEATURE FLOOR AT DATA RIGS) the 0.92-skull arithmetic
  // erased the expression exactly where he spends most screen time: at rig
  // 2.6–2.8 the whole face was ~55px tall at 1080p and the face-pop read as
  // a blur. The feature frame gains a 1.12 boost at every rig below 2.9 —
  // glasses, eyes and brows survive the data rigs; the skull stays adult.
  const featureScale = scale < 2.4
    ? Math.max(1, faceTotal / skullScale)
    : Math.max(1, (o.faceScale ?? 1) * (scale < 2.9 ? 1.12 : 1));
  // (B9 FIX + P0.4) the head hangs on a VISIBLE NECK: the jaw underside is
  // pinned above the collar line at every rig and face scale — the
  // throat, its cast shadow and the shirt collar live in that band.
  // (P0.4) the band gains 2 design px of neck-wedge height so the
  // smaller 0.92 skull keeps its tailored throat.
  const headY = neckY - (2.2 + 6.2 + RIG.headRY * skullScale * 0.96) * scale;

  const armSolve = (
    sx: number, sy: number, upperDeg: number, elbowDeg: number
  ): { ex: number; ey: number; hx: number; hy: number; handA: number } => {
    // (P0.1) THE ELBOW LAW — cap the bend at 130°, then enforce the one
    // bend rule: the elbow stays BELOW the shoulder→hand line. For the
    // pose library's convention a violated reach (the crane arm) mirrors
    // its bend sign so the forearm RISES to the hand; the 130° cap keeps
    // the mirrored reach inside a human elbow's range.
    const bend = clamp(elbowDeg, -130, 130);
    // (U4a / RG-1) THE MINIMUM-BEND CLAMP — a staged reach may extend,
    // never rod-straight: the elbow's interior angle caps at 165°
    // (|bend| ≥ 15°). The review caught the cold-open reach and the 28%
    // point rendering as a single straight gold rod — the classic
    // stiff-limb tell, exactly at the figure-touches-data moments.
    const bendC = Math.abs(bend) < 15 ? (bend >= 0 ? 15 : -15) : bend;
    const solve = (bd: number) => {
      const a = upperDeg * D2R;
      const ex2 = sx + Math.sin(a) * RIG.upperArm * scale * flipS;
      const ey2 = sy + Math.cos(a) * RIG.upperArm * scale;
      const b = (upperDeg + bd) * D2R;
      const hx2 = ex2 + Math.sin(b) * RIG.lowerArm * scale * flipS;
      const hy2 = ey2 + Math.cos(b) * RIG.lowerArm * scale;
      return { ex: ex2, ey: ey2, hx: hx2, hy: hy2, handA: upperDeg + bd };
    };
    const first = solve(bendC);
    // (F-AN3 / F-RG1) THE MIRROR IS FOR RAISED REACHES ONLY. On a hanging
    // or swinging arm (upper arm within 45° of vertical) the shoulder→hand
    // line is near-vertical and the under-line test flips between frames,
    // so the solve alternated between the pose's bend and its mirror — the
    // hand teleported ~60-90px mid-stride (hook entrance, 0.13s). Below
    // the raised band the pose's own bend always stands.
    if (Math.abs(upperDeg) <= 45 || elbowUnderHandLine(sx, sy, first.ex, first.ey, first.hx, first.hy)) {
      return first;
    }
    // the crane mirror — flip the bend sign for the raised reach
    const mirrored = solve(-bendC);
    return elbowUnderHandLine(sx, sy, mirrored.ex, mirrored.ey, mirrored.hx, mirrored.hy)
      ? mirrored : first;
  };

  // the near-arm IK override (contact / pointAt)
  const nearShoulder = o.flip ? shoulderLX : shoulderRX;
  const nearShoulderY = o.flip ? shoulderLY : shoulderRY;
  let nearArm = armSolve(
    nearShoulder, nearShoulderY,
    o.flip ? pose.lAU : pose.rAU, o.flip ? pose.lAL : pose.rAL
  );
  let contactTarget: { x?: number; y?: number; dock?: 'chin'; hand?: string; bend?: 1 | -1; closeBend?: boolean } | null =
    o.contact ?? (o.pointAt && !o.pointAt.enforce ? clearancePoint(o.pointAt, nearArm) : null);

  // (FRAME-AUDIT U6) PARKED-HAND MICRO-LIFE. A contact that resolves and
  // then sits on one coordinate for 20-30s turns the hold into a still —
  // the audit measured the planted hand frozen on the failureBars plate,
  // the audit card edge and the h51 key for entire beats. When a contact
  // resolves and the figure is NOT walking, the hand gains life: a ~3s
  // orbit (±2.2px·scale) on a 0.9s clock, a slow breathing lift on a 2.1s
  // clock, and the planted hand RE-GRIPS every ~6s (the count glyph ticks
  // in — a banker resting a hand re-grips; a statue doesn't). The orbit
  // rides the IK like any other contact, so the arm stays honest.
  if (contactTarget && !o.walkPhase) {
    const lifeT = o.beatT ?? 0;
    const orb = Math.sin(lifeT / 900) * 2.2 * scale;
    const breathe = Math.sin(lifeT / 2100) * 1.4 * scale;
    // (U2 / F-30) THE PLANTED HAND WORKS. The parked hand's only life was
    // a ±2.2px orbit — a touch that never manipulates (the report: "the
    // figure touches data but never pushes, pulls, taps or grips
    // through"). A deterministic 2.8s TAP now rides the orbit: the palm
    // presses ~5px INTO the target on a cubic pulse and releases — the
    // touch reads as emphasis on the datum it rests on, visible at data
    // rigs and honest to the IK (the press rides the same solved wrist).
    const tapPh = (lifeT / 2800) % 1;
    const tap = Math.pow(Math.max(0, Math.sin(tapPh * Math.PI)), 3) * (tapPh < 0.5 ? 5.2 : 0) * scale;
    contactTarget = { ...contactTarget, x: (contactTarget.x ?? 0) + orb, y: (contactTarget.y ?? 0) + breathe + tap };
    const ph6 = Math.floor(lifeT / 6000) % 3;
    contactTarget.hand = ph6 === 1 ? 'count1' : contactTarget.hand;
  }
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
    // (P0.1) THE BEND CAP IN IK — a contact target closer than the 130°
    // -bend reach folds the elbow past human range (the harness caught
    // bends of 162° on the presenter's desk rests). The hand parks at
    // the cap's own distance along the SAME direction: the finger stays
    // on the object's face, the elbow stays human.
    // (U9-FINAL) THE CHIN DOCK IS SOLVED BY THE RIG ITSELF. The report's
    // registry read cannot work for the FIRST figure a frame draws — the
    // registry is per-frame by design (cleared before the scenes draw,
    // audit B15) and the host draws before anything populates it. The
    // rig already computes the TRUE drawn head (headX/headY) before the
    // contact solve, so a contact with dock:'chin' resolves the jaw
    // seat (0.7r out, 0.9r down, mirrored on flip) from the same values
    // the head will draw at — exact by construction, no timing gap. The
    // jaw sits INSIDE the 130° cap's minimum reach, so the dock carries
    // closeBend (the one human gesture that needs a fully closed
    // elbow); the elbow-under-hand-line and crane-clamp laws still own
    // the shape.
    const capBendRad = 130 * D2R;
    const minReach = Math.sqrt(
      RIG.upperArm * RIG.upperArm + RIG.lowerArm * RIG.lowerArm
      - 2 * RIG.upperArm * RIG.lowerArm * Math.cos(Math.PI - capBendRad)
    ) * scale;
    let tgtX = contactTarget.x ?? 0;
    let tgtY = contactTarget.y ?? 0;
    if ((contactTarget as { dock?: string }).dock === 'chin') {
      const chinR = RIG.headRY * scale * skullScale;
      // the seat ON the jawline: just under the chin, near side — the
      // hand CUPS the jaw (the audit's "hand to chin weighing"), the
      // elbow folds tight below it (closeBend + pure IK below).
      tgtX = headX + (o.flip ? -1 : 1) * chinR * 0.62;
      tgtY = headY + chinR * 1.02;
    }
    const d0x = tgtX - nearShoulder;
    const d0y = tgtY - nearShoulderY;
    const d0 = Math.hypot(d0x, d0y);
    if (d0 < minReach && !(contactTarget as { closeBend?: boolean }).closeBend) {
      const k = d0 > 0.5 ? minReach / d0 : 1;
      tgtX = nearShoulder + d0x * k;
      tgtY = nearShoulderY + d0y * k;
    }
    // (P3.2) THE REACH CLAMP — the arm may never be drawn longer than it
    // is. The old solve placed the HAND at the target even when the
    // target sat far beyond the arm's arc, and the forearm painted as a
    // stretched gold pole across the scene (the gapBars push drew a
    // 400px forearm). A target beyond the reach lands the hand at MAX
    // EXTENSION on the same line — the touch reads as the arm fully
    // committed toward the object, never as a teleport.
    const maxReach = (RIG.upperArm + RIG.lowerArm) * scale * 0.985;
    const dFar = Math.hypot(tgtX - nearShoulder, tgtY - nearShoulderY);
    if (dFar > maxReach) {
      // (F-17) the clamp reports FIRST — the un-clamped target is the
      // staging fact QA needs to see.
      reportReachClamp(o.figureTag ?? 'figure', tgtX, tgtY, dFar - maxReach, 'reach');
      const kFar = maxReach / dFar;
      tgtX = nearShoulder + (tgtX - nearShoulder) * kFar;
      tgtY = nearShoulderY + (tgtY - nearShoulderY) * kFar;
    }
    const j = solveIK(nearShoulder, nearShoulderY, tgtX, tgtY, RIG.upperArm * scale, RIG.lowerArm * scale, -flipS);
    // (P0.1) the IK elbow answers to the same law: if the solved joint
    // ever crowns the reach, the bend sign flips and re-solves.
    const j2 = elbowUnderHandLine(nearShoulder, nearShoulderY, j.jx, j.jy, tgtX, tgtY)
      ? j
      : solveIK(nearShoulder, nearShoulderY, tgtX, tgtY, RIG.upperArm * scale, RIG.lowerArm * scale, flipS);
    let jf = elbowUnderHandLine(nearShoulder, nearShoulderY, j2.jx, j2.jy, tgtX, tgtY) ? j2 : j;
    // (FIX-F7) THE CRANE CLAMP — on high close targets BOTH IK signs can
    // crown the shoulder→hand line (the audit's remaining 1504s reach);
    // the law wins by projection: the elbow drops to 5px UNDER the line,
    // the hand stays exactly on its target, the bone distortion hides
    // under the sleeve widths. No drawn reach may crown.
    if (!elbowUnderHandLine(nearShoulder, nearShoulderY, jf.jx, jf.jy, tgtX, tgtY)) {
      const dxL = tgtX - nearShoulder;
      if (Math.abs(dxL) >= 6) {
        const lineYat = nearShoulderY + ((tgtY - nearShoulderY) / dxL) * (jf.jx - nearShoulder);
        jf = { ...jf, jy: Math.max(jf.jy, lineYat + 5) };
      }
    }
    // (U4a / RG-1) THE 165° INTERIOR CLAMP ON SOLVED REACHES. The IK path
    // lands the hand at max extension (0.985 of the bone sum — an interior
    // angle past 167°): the rod-straight reach the review flagged on the
    // 28% point and the ring touch. When the solved elbow straightens
    // past 165°, the hand pulls 6% toward the shoulder along the reach
    // and the elbow re-solves ONCE with the shortened reach — the touch
    // keeps its target lane and the joint stays a joint.
    {
      const v1x = nearShoulder - jf.jx, v1y = nearShoulderY - jf.jy;
      const v2x = tgtX - jf.jx, v2y = tgtY - jf.jy;
      const vDot = v1x * v2x + v1y * v2y;
      const interiorDeg = Math.acos(clamp(vDot / Math.max(1e-3, Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y)), -1, 1)) * 180 / Math.PI;
      if (interiorDeg > 165) {
        // (F-17) the 165° clamp also reports — a straight-arm reach is a
        // staging fact the QA sweep must see.
        reportReachClamp(o.figureTag ?? 'figure', tgtX, tgtY, (1 - 0.94) * Math.hypot(tgtX - nearShoulder, tgtY - nearShoulderY), 'stiff-arm');
        tgtX = nearShoulder + (tgtX - nearShoulder) * 0.94;
        tgtY = nearShoulderY + (tgtY - nearShoulderY) * 0.94;
        const j4 = solveIK(nearShoulder, nearShoulderY, tgtX, tgtY, RIG.upperArm * scale, RIG.lowerArm * scale, -flipS);
        jf = elbowUnderHandLine(nearShoulder, nearShoulderY, j4.jx, j4.jy, tgtX, tgtY)
          ? j4
          : solveIK(nearShoulder, nearShoulderY, tgtX, tgtY, RIG.upperArm * scale, RIG.lowerArm * scale, flipS);
      }
    }
    // (R2) the elbow a body would choose: blend the pose elbow toward IK
    // — EXCEPT the chin dock, whose fully-closed fold IS the human solve
    // (the weigh pose's FK elbow sits high beside the temple; blending
    // toward it drew the forearm as one straight rod. Pure IK folds the
    // elbow under the jaw and the pose reads).
    const fkPose = armSolve(nearShoulder, nearShoulderY,
      o.flip ? pose.lAU : pose.rAU, o.flip ? pose.lAL : pose.rAL);
    const jNat = (contactTarget as { closeBend?: boolean }).closeBend
      ? jf
      : naturalIK(nearShoulder, nearShoulderY, fkPose.ex, fkPose.ey, jf, tgtX, tgtY,
          (RIG.upperArm + RIG.lowerArm) * scale, flipS);
    nearArm = {
      ex: jNat.jx, ey: jNat.jy,
      hx: tgtX, hy: tgtY,
      handA: Math.atan2(tgtX - nearShoulder, -(tgtY - nearShoulderY)) / D2R * flipS,
    };
    // (F-RG1) THE HAND TRAVELS TO ITS TARGET. A target that switches on
    // (a time threshold, a pose whose hand glyph just turned to a palm)
    // used to teleport the hand from the pose's own seat to the IK solve —
    // a 50-200px one-frame jump. The scene supplies the engagement ramp;
    // the arm interpolates pose → IK along it (bone lengths flex slightly
    // under the sleeve, as the elbow blend already does).
    const engageK = clamp01(o.engageK ?? 1);
    if (engageK < 1) {
      nearArm = {
        ex: lerp(fkPose.ex, nearArm.ex, engageK), ey: lerp(fkPose.ey, nearArm.ey, engageK),
        hx: lerp(fkPose.hx, nearArm.hx, engageK), hy: lerp(fkPose.hy, nearArm.hy, engageK),
        handA: lerp(fkPose.handA, nearArm.handA, engageK),
      };
    }
    if (process.env.ESTATE_DEBUG_RIG) (globalThis as any).__ESTATE_IK = { tgtX, tgtY, nearShoulder, nearShoulderY, j, jf, jNat, fkPose, d0, contactTarget, engageK };
  }

  // ── draw order: far limbs → torso → near limbs → head ───────────────────
  ctx.save();
  ctx.globalAlpha = alpha;

  // the far arm (B6): rim-lit at 0.3 alpha like the far leg — the far
  // limbs must survive the silhouette, or both figures read one-armed.
  // (P2.2b) THE WRIST-GRIP LAW. The far arm is never a contact/pointAt
  // target, so it is the hand that owns the cane. When the far arm sits
  // at rest (hanging or folded-low — not a raised gesture), the rig
  // seats it ON the cane head: the arm angles relax to a hanging grip
  // and the hand glyph switches to 'grip' — the banker's stance, one
  // hand folded, one on the gold head. The free-planted cane branch is
  // gone (see the casting block below).
  const farAU0 = o.flip ? pose.rAU : pose.lAU;
  const farAL0 = o.flip ? pose.rAL : pose.lAL;
  // (F-AN3) the grip RETURNS with the arrival weight: the far arm and the
  // cane's seat cross-fade from the carried draw to the hip grip while the
  // stride's weight falls (0.7 → 0.3), never in one frame
  const caneGripK = variant === 'principal' && (farAU0 + farAL0) < 100 ? clamp01((0.7 - walkW) / 0.4) : 0;
  const caneGrip = caneGripK >= 1;
  const farArm = armSolve(
    o.flip ? shoulderRX : shoulderLX, o.flip ? shoulderRY : shoulderLY,
    5 + (farAU0 - 5) * (1 - caneGripK), 7 + (farAL0 - 7) * (1 - caneGripK)
  );
  // (U15) THE GROUNDING — groundShadowV3 in EVERY scene (the old cut
  // skipped it entirely: figures floated with no floor relationship).
  // Drawn under the figure at the feet midpoint with the lean skew, the
  // shadow alpha raised 0.5 → 0.55 so the contact reads at mobile bitrate.
  // (P0.6) EXCEPT in the desk footwell — the banker behind his desk
  // casts no floor shadow onto the walnut in front of him.
  if ((o.shadow ?? 0) > 0 && !deskStageLaw) {
    const shadowA = (o.shadow ?? 0.5) * 1.1;
    groundShadowV3(ctx, (legL.ax + legR.ax) / 2, groundY0, scale, Math.min(0.62, shadowA), pose.lean * 3.2);
  }
  // (A4 FIX) the far rim rises 0.42 -> 0.6 and the far ink lifts one step
  // (#22314E -> #2A3B5E): on the navy walls at data rigs the old rim
  // read as nothing and every staged figure read one-armed.
  // (FIX-F8) ONE MATERIAL PER FIGURE. The far rim used spec.limbRim —
  // a SECOND metal (steel on a gold figure, pale gold on a steel one):
  // the duo stage carried one gold limb and one steel limb, and the rim
  // band over the coat read as a seatbelt sash. The far limb now rims
  // in the figure's OWN gild at shade alpha — same material, dark side.
  // (FIX-F13) THE ELBOW VALUE BREAK. The far arm inked at #2A3B5E (a
  // NAVY family tone) while the near forearm gilds bright gold: when the
  // near arm crossed the torso the two segments fused into ONE arm with
  // a material change at the elbow (dark upper handing off to a gold
  // forearm). The far ink is now the figure's OWN metal two value steps
  // down (bronze shadow of spec.gild.bot) — the crossing reads as the
  // same limb in shade, never as a second material.
  // (FIG-04 / FAR-LIMB FLOOR) the far arm inked two steps toward the wall
  // (#0A1220 at 0.62 mix) — a ~3px dark stroke on the navy wall; many holds
  // read one-armed and the duo listener showed a nub hand. The ink lifts
  // to a 0.46 mix (the same metal in shade, still darker than the near
  // limb) and the rim rises 0.5 → 0.7: the far limb survives the
  // silhouette at every data rig without breaking FIX-F13's one-material
  // law.
  const FAR_INK = hexMix(spec.gild.bot, '#0A1220', 0.46);
  const farRim = { rim: true, rimTone: spec.gild.rim, rimAlpha: 0.7 };
  taperStroke(ctx, o.flip ? shoulderRX : shoulderLX, o.flip ? shoulderRY : shoulderLY, farArm.ex, farArm.ey, 4.0 * scale, 3.4 * scale, { ink: true, tone: FAR_INK, ...farRim });
  taperStroke(ctx, farArm.ex, farArm.ey, farArm.hx, farArm.hy, 3.4 * scale, 2.9 * scale, { ink: true, tone: FAR_INK, ...farRim });
  // (B4) the far elbow cap + (U11d) the normal bridge
  jointCap(ctx, farArm.ex, farArm.ey, 3.0 * scale, FAR_INK);
  jointBridge(ctx, farArm.ex, farArm.ey, o.flip ? shoulderRX : shoulderLX, o.flip ? shoulderRY : shoulderLY, farArm.hx, farArm.hy, 3.4 * scale, 2.9 * scale, FAR_INK);
  // (P0.2) the far hand takes the far forearm's OWN terminal widths —
  // wrist 4.2·scale, forearm cap 4.8·scale — the mitt is built off them.
  // (P1.2) the far cuff hairlines ride in just before the hand.
  cuffHairlines(ctx, scale, farArm.ex, farArm.ey, farArm.hx, farArm.hy, 3.2 * scale, rgba('#060B14', 0.72), rgba(spec.gild.rim, 0.32));
  // (P2.2b) the far hand GRIPS the cane head whenever the Principal
  // stands — the cane draws from this wrist (see the casting block), so
  // the glyph must read the grip, never a loose rest
  const farGlyph = caneGripK >= 0.5 ? 'grip' : (o.flip ? pose.rHand : pose.lHand);
  drawHand(ctx, farArm.hx, farArm.hy, scale, farGlyph, farArm.handA, false, variant, 3.2 * scale, 3.6 * scale, (o.figureTag ?? 'fig') + ':far', t);
  bbTouch(farArm.hx, farArm.hy, 10);

  // the far leg
  const farLeg = o.flip ? legR : legL;
  const nearLeg = o.flip ? legL : legR;
  const farLift = o.flip ? pose.rLift : pose.lLift;
  // (U11b) the pelvis mass — the trouser block BEHIND both legs, from
  // hipX±14·scale spanning ~18·scale below the hip line: the hollow
  // crotch between the two thigh strokes fills with trouser, not with
  // the room
  // (VFX-REVIEW FIX-K2 / F-22) THE TROUSER MASS TAPERS AT THE HEM. The
  // block flared through a bulging bottom curve (±12.4 at 24·scale deep)
  // BELOW the coat's tailored hem — at thumbnail scale the mass read as
  // an A-line skirt (the review: "the trouser mass tapers at the hem — no
  // A-line skirt read"). The block now runs a tailored fall of its own:
  // ±14 at the hip line narrowing to ±9.6 at the hem, inside the two
  // thigh strokes' width — the banker's trouser line, legs below.
  ctx.fillStyle = spec.trousers;
  ctx.beginPath();
  ctx.moveTo(pelvisX - 14 * scale * bulk, pelvisY - 5 * scale);
  ctx.lineTo(pelvisX + 14 * scale * bulk, pelvisY - 5 * scale);
  ctx.lineTo(pelvisX + 9.6 * scale, pelvisY + 18 * scale);
  ctx.lineTo(pelvisX - 9.6 * scale, pelvisY + 18 * scale);
  ctx.closePath();
  ctx.fill();
  // (FIX-R1) THE TWO LEGS MUST BE THE SAME SPECIES. The far leg drew at
  // 10.2/8.4/7.0 against the near leg's 10.8/8.8/7.4 — with the yoke mass
  // merged into the near side, the far thigh read as a bent WIRE beside a
  // slab (duo frames: one leg half the other's width). The far leg now
  // draws within 0.6px of the near spec, and both legs drop the full-length
  // 0.62-alpha gold rim to a ~0.34 edge — the leg keeps its material read
  // without the gold PIPING that ran hip to shoe.
  // (FRAME-AUDIT U3) the far leg's rim rises 0.34 → 0.50 — the far leg
  // keeps its material read AND survives the silhouette at data rigs.
  // (VFX-REVIEW FIX-E3) THE FAR LEG WEARS THE TROUSERS TOO. The far leg
  // drew in the generic ink default (#1B2A44) while the near leg took the
  // trousers mix — two different materials on one pelvis, fusing into a
  // slab at data rigs. The far leg now takes the trousers tone one value
  // step deeper (cloth in shade, same species).
  const legFarTone = hexMix(spec.trousers, '#0A1424', 0.30);
  taperStroke(ctx, o.flip ? hipRX : hipLX, o.flip ? hipRY : hipLY, farLeg.kx, farLeg.ky, 11.4 * scale, 9.4 * scale, { ink: true, tone: legFarTone, rim: true, rimAlpha: 0.50 });
  taperStroke(ctx, farLeg.kx, farLeg.ky, farLeg.ax, farLeg.ay, 9.4 * scale, 7.9 * scale, { ink: true, tone: legFarTone, rimAlpha: 0.46 });
  // (B4) the knee cap — the bend reads as a joint, not a notch
  // (U11d) + the normal bridge across the two segment normals
  // (FIX-R2) the cap shrinks a step — at rig 2.7+ the 7.6 disc read as a
  // robot pad bolted onto the thigh.
  // (FRAME-AUDIT U3) the cap ink lifts with the trousers — #44598C seats
  // as cloth on the #41547F leg family.
  jointCap(ctx, farLeg.kx, farLeg.ky, Math.min(4.4 * scale, 9.4 * scale * 0.5), hexMix(FAR_INK, spec.trousers, 0.35));
  jointBridge(ctx, farLeg.kx, farLeg.ky, o.flip ? hipRX : hipLX, o.flip ? hipRY : hipLY, farLeg.ax, farLeg.ay, 9.4 * scale, 7.9 * scale, hexMix(FAR_INK, spec.trousers, 0.35));
  // (VFX-REVIEW FIX-K2 / F-22) THE HEM-TO-SHOE JUNCTION SHOWS NO GAPS —
  // the trouser cuff seats over the ankle before the shoe draws: the
  // shin's tapered end lands INSIDE the cuff, the shoe's collar inside
  // the cuff. No air between hem and shoe at any rig or stride angle.
  drawTrouserCuff(ctx, farLeg.ax, farLeg.ay, scale, legFarTone);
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
  const hemY = pelvisY - 2 * scale + Math.abs(hemLagFull) * 0.1;
  // (FIG-02 / THE TAILORED FALL) the hem control sat at ±17·scale·bulk —
  // the coat flared out from the hip like a cassock skirt, wider than the
  // waist above it. The fall now runs straight from the chest to the hip
  // (control ±13.6·scale·bulk) with the hem a hair NARROWER than the mid
  // torso: the tailored break at the hip, trousers below — the banker's
  // line, not a robe.
  const hemW = 9.4 * scale * (0.9 + 0.1 * bulk) + Math.abs(hemLagFull) * 0.28;
  // (UPGRADE-R8 / FIX-F14) THE SILHOUETTE LAW — at thumbnail rigs (≤ 2.0)
  // the coat widens 6% about the figure's centerline: the tailored mass
  // must survive 120px, where a slim coat collapses back into a stick.
  const coatK = scale <= 2.0 ? 1.06 : 1;
  ctx.save();
  if (coatK !== 1) {
    ctx.translate(pelvisX, 0);
    ctx.scale(coatK, 1);
    ctx.translate(-pelvisX, 0);
  }
  ctx.beginPath();
  ctx.moveTo(pelvisX - hemW + hemLagFull * 0.7, hemY);
  ctx.quadraticCurveTo(
    pelvisX - (13.6 + pose.shoulderDrop * 0.22) * scale * bulk,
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
  ctx.quadraticCurveTo(pelvisX + 13.6 * scale * bulk + hemSwayX * 0.5, torsoMidY, pelvisX + hemW + hemLagFull * 0.7, hemY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // (F-12 / F-14 / LD-1) THE COAT GETS CLOTH. The torso ran ONE linear
  // gradient top-to-bottom — vector-flat next to the genuinely modelled
  // gilded arms (mixed fidelity inside one figure). Two soft fold
  // shadows and one fold light break the gradient into tailored wool;
  // static in geometry (scrub-safe), keyed to rig ≥ 2.2 so thumbnail
  // rigs stay clean.
  if (scale >= 2.2) {
    ctx.save();
    ctx.lineCap = 'round';
    const foldDefs: { u: number; tone: string; wK: number; aK: number }[] = [
      { u: -0.38, tone: '#05080F', wK: 0.30, aK: 0.13 },   // the chest break
      { u: 0.12, tone: spec.gild.rim, wK: 0.16, aK: 0.11 }, // the fold light
      { u: 0.46, tone: '#05080F', wK: 0.26, aK: 0.12 },   // the hip break
    ];
    for (let fi = 0; fi < foldDefs.length; fi++) {
      const fd = foldDefs[fi];
      const fx = pelvisX + fd.u * 13.6 * scale * bulk + hemLagFull * 0.12;
      const topY = mix(neckY, pelvisY, 0.26 + fi * 0.09);
      const botY = hemY - 4 * scale;
      ctx.strokeStyle = rgba(fd.tone, fd.aK);
      ctx.lineWidth = fd.wK * scale * 1.35;
      ctx.beginPath();
      ctx.moveTo(fx, topY);
      ctx.quadraticCurveTo(fx + (fi - 1) * 2.2 * scale, mix(topY, botY, 0.55), fx + hemLagFull * 0.18, botY);
      ctx.stroke();
    }
    ctx.restore();
  }
  // (U11c) the deltoid caps — one material-matched round per shoulder.
  // (B8 FIX) THE CAP IS THE SLEEVE HEAD: anchored ON the shoulder point,
  // biased INTO the coat (up-spine), sized to swallow the arm root. The
  // old −0.6/+0.8·scale offset let the disc drift off the coat edge and
  // read as a dark ball floating beside the shoulder (frame 13 crop).
  // A coat-tone gradient seats it in the garment; the lamp rim rides
  // the top like before.
  // (FRAME-AUDIT U3 / FLAW-08) THE BOLTS COME OFF. The 5.2·scale disc at
  // the host rig drew ~1.4× face size — two round dark "shoulder bolts".
  // The cap drops to 4.2·scale (sleeve-head, not armor pad) and, with the
  // coat's lifted value family, the gradient seats it in the garment.
  // (R3) the sleeve head sits INSIDE the coat silhouette - anchored on the
  // shoulder point, biased up-spine, radius <= 0.42 of the shoulder half.
  const capR = Math.min(3.4 * scale * (0.9 + 0.1 * bulk), RIG.shoulderX * scale * 0.42);
  const capLX = shoulderLX + 2.2 * scale;
  const capLY = shoulderLY - 1.4 * scale;
  const capRX = shoulderRX - 2.2 * scale;
  const capRY2 = shoulderRY - 1.4 * scale;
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
  // (P1.2) THE UNDER-ARM SHADOW WEDGE — the dark wedge tucked into each
  // armpit where the sleeve meets the body: the fourth tailoring mark
  // that makes flat vector cloth read as constructed garment.
  ctx.fillStyle = rgba('#04070E', 0.34);
  ctx.beginPath();
  ctx.moveTo(capLX - capR * 0.4, capLY + capR * 0.7);
  ctx.quadraticCurveTo(capLX - capR * 1.15, capLY + capR * 2.5, capLX - capR * 0.55, capLY + capR * 3.4);
  ctx.quadraticCurveTo(capLX + capR * 0.3, capLY + capR * 2.2, capLX + capR * 0.75, capLY + capR * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(capRX + capR * 0.4, capRY2 + capR * 0.7);
  ctx.quadraticCurveTo(capRX + capR * 1.15, capRY2 + capR * 2.5, capRX + capR * 0.55, capRY2 + capR * 3.4);
  ctx.quadraticCurveTo(capRX - capR * 0.3, capRY2 + capR * 2.2, capRX - capR * 0.75, capRY2 + capR * 0.55);
  ctx.closePath();
  ctx.fill();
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
  // (H7) the audit's re-render showed the read STILL lost in the
  // shadow-side half: the rim rises to 0.62 alpha and a 2.0·scale width
  // — the torso now carries its own edge light at every bitrate.
  ctx.strokeStyle = rgba('#8FA6C9', 0.7);
  ctx.lineWidth = Math.max(1.5, 2.1 * scale);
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
  // (P0.5) THE LAPEL IS A FILLED NOTCH SHAPE, not two open stripes. Each
  // side is a filled quad — the outer edge sweeps from the shoulder with
  // the roll's bow, the inner edge returns parallel — and the two quads
  // MEET in a V at the button stance. The notch breaks the outer edge a
  // third of the way down as a real notch (a small wedge cut into the
  // fill); the gold line rides only the outer edge; the closure seam
  // finishes the front below the V. Flat vector cloth now reads as
  // tailoring, not suspenders.
  const stanceY = pelvisY - 24 * scale;
  const stanceX = 2.4 * scale;
  const lapelRX0 = shoulderRX - 7 * scale;
  const lapelRY0 = shoulderRY + 6 * scale;
  const lapelLX0 = shoulderLX + 7 * scale;
  const lapelLY0 = shoulderLY + 6 * scale;
  const lapelInX = 5.2 * scale;   // the inner edge's inset from the outer
  // (UPGRADE-R7) THE SUSPENDER READ — the lapel fill mixed 34% toward
  // black, so the two lapel quads read as dark BRACES over a lighter
  // shirt band. At 16% the fold reads as the coat's own collar roll
  // (same material, one value step) — a tailored coat, not suspenders.
  const lapelFill = hexMix(spec.coat[1], '#050A14', 0.16);
  const lapelOuter = (topX: number, topY: number, vX: number, vY: number, bow: number): void => {
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(vX + bow, mix(topY, vY, 0.42), vX, vY);
    ctx.lineTo(vX - Math.sign(bow) * lapelInX * 0.55, vY - 2.2 * scale);
    ctx.quadraticCurveTo(vX + bow * 0.62 - Math.sign(bow) * lapelInX * 0.5, mix(topY, vY, 0.44), topX - Math.sign(bow) * lapelInX, topY + 2.6 * scale);
    ctx.closePath();
    ctx.fillStyle = lapelFill;
    ctx.fill();
    // the gold edge rides the OUTER sweep only
    ctx.strokeStyle = spec.lapel;
    // (U2 / F-17) THE GOLD EDGE IS A HAIRLINE AT EVERY RIG. The old
    // width scaled with the rig (1.8·scale ≈ 4.9px at 2.7) — two broad
    // gold bands across the chest at data rigs, the "strapped, not
    // tailored" read. Tailoring keeps one hairline: the stroke clamps
    // at 2.4px screen width no matter how big the rig grows.
    ctx.lineWidth = Math.max(1.0, Math.min(2.4, 0.9 * scale));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(vX + bow, mix(topY, vY, 0.42), vX, vY);
    ctx.stroke();
  };
  lapelOuter(lapelRX0, lapelRY0, pelvisX + stanceX, stanceY, 10.5 * scale);
  lapelOuter(lapelLX0, lapelLY0, pelvisX - stanceX, stanceY, -10.5 * scale);
  // the notch — a small wedge cut into each outer edge, a third down
  {
    const cut = (topX: number, topY: number, vX: number, vY: number, bow: number): void => {
      const nX = mix(topX, vX, 0.38) + bow * 0.34;
      const nY = mix(topY, vY, 0.38);
      ctx.fillStyle = hexMix(lapelFill, '#02060C', 0.5);
      ctx.beginPath();
      ctx.moveTo(nX, nY);
      ctx.lineTo(nX + Math.sign(bow) * 3.4 * scale, nY + 2.2 * scale);
      ctx.lineTo(nX - Math.sign(bow) * 1.6 * scale, nY + 4.4 * scale);
      ctx.closePath();
      ctx.fill();
    };
    cut(lapelRX0, lapelRY0, pelvisX + stanceX, stanceY, 10.5 * scale);
    cut(lapelLX0, lapelLY0, pelvisX - stanceX, stanceY, -10.5 * scale);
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
  // (P2.2c) THE LAPEL PIN — the second signature mark that survives
  // scale. The hat-band crest reads above rig 2.0, but a thumbnail pass
  // needs hardware, not hairlines: a gold pin seats ON the near lapel's
  // notch line at every rig ≥ 2.4 (the staged floor), one mass with a
  // rim glint — the ownable detail the market channels give their
  // recurring character.
  if (scale >= 2.4) {
    const pinX = lapelLX0 + 3.1 * scale;
    const pinY = lapelLY0 + 7.2 * scale;
    ctx.fillStyle = spec.gild.top;
    ctx.beginPath();
    ctx.arc(pinX, pinY, 2.3 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(spec.gild.rim, 0.85);
    ctx.lineWidth = Math.max(0.9, 1.0 * scale);
    ctx.beginPath();
    ctx.arc(pinX, pinY, 2.3 * scale, Math.PI * 1.1, Math.PI * 1.8);
    ctx.stroke();
  }
  // (P0.5) THE POCKET SQUARE IS ANCHORED. The chest pocket hairline is
  // drawn FIRST (the welt slit plus its metal rim), then the folded
  // square seats ON it at 60% of the pocket's width, tilt clamped to
  // 8° — a silk fold rising out of a real welt, not a sticker floating
  // on the sternum.
  // (UPGRADE-R8 / FIX-F14) THE SILK ANSWERS THE ROOM. The flutter rode
  // the speech accent clock only — silent on data beats where the figure
  // is not speaking. The cadence clock (the room's own 3.6s breathing
  // weight shift) now drives a second, softer term, so the silk is
  // alive in every hold, speaking or not.
  const pocketCad = cadenceWeightShift(t);
  // (R4) THE BREAST POCKET LIVES ON THE CHEST, viewer's RIGHT (the wearer's
  // left), under the lapel's outer sweep - not centered on the sternum.
  const pocketX = midX + 10.2 * scale * cL + 3.4 * scale;
  const pocketY = midY + 16 * scale * sL + 2.2 * scale;
  const pocketHalfW = 4.8 * scale;
  // the welt slit
  ctx.fillStyle = rgba('#0D1626', 0.92);
  ctx.beginPath();
  ctx.moveTo(pocketX - pocketHalfW, pocketY);
  ctx.lineTo(pocketX + pocketHalfW, pocketY);
  ctx.lineTo(pocketX + pocketHalfW * 0.82, pocketY + 2.4 * scale);
  ctx.lineTo(pocketX - pocketHalfW * 0.82, pocketY + 2.4 * scale);
  ctx.closePath();
  ctx.fill();
  // the welt's metal rim — the chest pocket hairline
  ctx.strokeStyle = rgba(spec.gild.rim, 0.4);
  ctx.lineWidth = Math.max(0.9, 1.1 * scale);
  ctx.beginPath();
  ctx.moveTo(pocketX - pocketHalfW, pocketY);
  ctx.lineTo(pocketX + pocketHalfW, pocketY);
  ctx.stroke();
  // the folded square — seated on the welt, tilt clamped to a tailored 8°
  ctx.save();
  ctx.translate(pocketX, pocketY);
  // (L6 / U12 / F-38 round 2) THE SILK MUST BE SEEN. The square at 0.6 of
  // a ~14px pocket was a 9px sliver under the lapel — "budget spent on
  // nothing". The square widens to 0.78 of the pocket width, rides a
  // taller fold, and the flutter amplitudes rise (accent 0.22 tilt, 7px
  // lift): the fold reads at playback size and moves with the room.
  ctx.rotate(clamp(hemLagFull * 0.014 + acc * 0.22 * flipS + pocketCad * 0.08 * flipS, -8 * D2R, 8 * D2R));
  const sqW = pocketHalfW * 0.78;
  ctx.fillStyle = spec.pocket;
  ctx.beginPath();
  ctx.moveTo(-sqW * 0.95, 0.3 * scale);
  ctx.lineTo(-sqW * 0.38, -sqW * 1.3 - acc * 7 - pocketCad * 4.6);
  ctx.lineTo(sqW * 0.1, -sqW * 0.32);
  ctx.lineTo(sqW * 0.58, -sqW * 1.14 - acc * 7 - pocketCad * 4.6);
  ctx.lineTo(sqW * 0.95, 0.3 * scale);
  ctx.closePath();
  ctx.fill();
  // the fold's ink edge — the silk reads against the coat
  ctx.strokeStyle = rgba('#141F36', 0.55);
  ctx.lineWidth = Math.max(1, 1.1 * scale);
  ctx.stroke();
  ctx.restore();
  // ── the trouser yoke (B2): the pelvis block that joins both thighs —
  // the tailored seat. The old coat hem ended above two sticks springing
  // from hipX±12 and the background read through between them — an open
  // compass, not trousers.
  ctx.fillStyle = spec.trousers;
  ctx.beginPath();
  // (FIX-R3) THE YOKE JOINS THE THIGHS. The old yoke dipped to
  // pelvisY+33·scale with a crease to +26 — at rig 2.7+ that is a ~92px
  // dark V hanging into the thigh gap: the crotch read as a torn notch
  // between two disconnected posts. The dip seats at +22 and the crease
  // at +15, so the block merges into both thigh tops.
  ctx.moveTo(pelvisX - hemW * 0.96 + hemLagFull * 0.6, hemY - 0.5 * scale);
  ctx.lineTo(pelvisX + hemW * 0.96 + hemLagFull * 0.6, hemY - 0.5 * scale);
  ctx.quadraticCurveTo(pelvisX + 12.5 * scale, pelvisY + 16 * scale, pelvisX + 8.6 * scale, pelvisY + 22 * scale);
  ctx.quadraticCurveTo(pelvisX, pelvisY + 25 * scale, pelvisX - 8.6 * scale, pelvisY + 22 * scale);
  ctx.quadraticCurveTo(pelvisX - 12.5 * scale, pelvisY + 16 * scale, pelvisX - hemW * 0.96 + hemLagFull * 0.6, hemY - 0.5 * scale);
  ctx.closePath();
  ctx.fill();
  // the trouser crease — one tailored line down the seat
  ctx.strokeStyle = rgba('#0A1424', 0.5);
  ctx.lineWidth = Math.max(1.2, 1.6 * scale);
  ctx.beginPath();
  ctx.moveTo(pelvisX, pelvisY + 2 * scale);
  ctx.lineTo(pelvisX, pelvisY + 15 * scale);
  ctx.stroke();
  // (P1.2) THE HEM STEP — the coat's front opening meets the hem in a
  // 2px step at center: the read of a buttoned coat's finished hem, not
  // a tube.
  {
    const stepX = pelvisX + 2.6 * scale;
    ctx.strokeStyle = rgba('#0A1424', 0.75);
    ctx.lineWidth = Math.max(1.2, 2 * scale);
    ctx.beginPath();
    ctx.moveTo(stepX, hemY - 3.2 * scale);
    ctx.lineTo(stepX, hemY);
    ctx.lineTo(stepX - 2.6 * scale, hemY + 0.6 * scale);
    ctx.stroke();
  }
  // (H4) THE COAT READS AS A COAT OVER TROUSERS, NOT A PONCHO. Two
  // tailored marks: (a) the front opening — a dark seam from the button
  // stance down to the hem step, so the coat's front reads as an OPEN
  // panel over what is under it; (b) the trouser waist — a waistband
  // hairline where the yoke meets the hem, so the legs emerge from
  // TROUSERS with a waist, not from under a skirt flap.
  {
    ctx.strokeStyle = rgba('#060B14', 0.5);
    ctx.lineWidth = Math.max(1.0, 1.4 * scale);
    ctx.beginPath();
    ctx.moveTo(pelvisX + stanceX, stanceY);
    ctx.quadraticCurveTo(pelvisX + 3.0 * scale, pelvisY - 14 * scale, pelvisX + 2.6 * scale, hemY - 3.4 * scale);
    ctx.stroke();
    ctx.strokeStyle = rgba('#31456B', 0.85);
    ctx.lineWidth = Math.max(1.4, 2.2 * scale);
    ctx.beginPath();
    ctx.moveTo(pelvisX - hemW * 0.72 + hemLagFull * 0.6, hemY + 2.2 * scale);
    ctx.lineTo(pelvisX + hemW * 0.72 + hemLagFull * 0.6, hemY + 2.2 * scale);
    ctx.stroke();
  }
  // ── (P1.1) THE CASTING ACCESSORIES — one silhouette hook per figure,
  // planted on the cadence clock the room already runs: the Principal's
  // gold-headed cane (his weight shifts onto it on cadenceWeightShift),
  // the Skeptic's ledger satchel, the Heir's document tube. The casting
  // reads at thumbnail size — customize the figure, own the frame.
  const cadence = cadenceWeightShift(t);
  if (variant === 'principal') {
    // (P2.2b) THE CANE HANGS FROM THE FAR WRIST — THE FREE-PLANTED
    // BRANCH IS GONE. The audit's most visible prop lie: a gold-headed
    // stick standing beside the man, touching nothing, on eleven scenes.
    // The cane now draws FROM the far hand's actual seat (the far arm is
    // never a contact/pointAt target, so the grip seat is always honest),
    // the shaft runs wrist → ground with the rest tilt, the gold head
    // seats under the palm's heel, and the far hand renders the GRIP
    // glyph. The prop obeys gravity by construction at every pose the
    // film stages — walk included: a carried cane's tip rides the stride.
    const caneSide = -flipS;
    // (VFX-REVIEW U-1) THE CANE NEVER POLES. The wrist-hung draw assumed
    // the far arm stays low; in every raised-far-arm pose (presentL,
    // openArms, shock, the gesture banks' reach variants) the shaft ran
    // from a SHOULDER-HEIGHT hand to the ground — a ~300px gold diagonal
    // that reads as a carried bat (pixel-verified on citeCollapse,
    // failureBars, contrastColumns, statCards, h51Lock). When the far arm
    // is up and the figure is standing, the cane plants at the hip
    // instead — head at wrist height beside the pelvis, shaft on the
    // ground with its own contact shadow, the "professor sets the cane
    // down and gestures" beat. The hanging grip (caneGrip) and the walk
    // carry keep the wrist draw verbatim.
    const gripK2 = walk ? caneGripK : 1; // standing figures keep the original two branches
    const planted = !caneGrip && !walk;
    const gripX = planted ? pelvisX + caneSide * 15 * scale : farArm.hx + (pelvisX + caneSide * 15 * scale - farArm.hx) * gripK2;
    const gripY = planted ? pelvisY : farArm.hy + (pelvisY - farArm.hy) * gripK2;
    if (process.env.ESTATE_DEBUG_RIG) (globalThis as any).__ESTATE_CANE = { caneGrip, planted, farHX: farArm.hx, farHY: farArm.hy, farAU0, farAL0, gripX, gripY, plantY: groundY0 };
    const plantY = groundY0;
    const leanCane = cadence * 0.030 * caneSide;
    const headX_c = gripX + leanCane * 40 * scale;
    const headY_c = planted ? gripY - 20 * scale : gripY + 5.5 * scale;   // the head under the palm's heel — a hand ON the knob
    // near-vertical shaft — the hanging grip keeps the stick against the
    // thigh line, a held cane, never a leaning pole
    const tipX = gripX + caneSide * 6 * scale + leanCane * 16 * scale;
    ctx.save();
    taperStroke(ctx, headX_c, headY_c, tipX, plantY, 1.9 * scale, 2.4 * scale, { ink: true, rim: true, rimTone: spec.gild.rim, rimAlpha: 0.4 });
    // the ferrule — the gold foot
    ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
    ctx.lineWidth = Math.max(1.2, 1.6 * scale);
    ctx.beginPath();
    ctx.arc(tipX, plantY - 2.6 * scale, 2.6 * scale, Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
    // THE GOLD HEAD — a hand wrapped around it (the knob pokes below the
    // drawn fist, the palm overlaps its top half)
    ctx.fillStyle = spec.gild.top;
    ctx.beginPath();
    ctx.arc(headX_c, headY_c, 2.8 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(spec.gild.rim, 0.8);
    ctx.lineWidth = Math.max(1, 1.1 * scale);
    ctx.beginPath();
    ctx.arc(headX_c, headY_c, 2.8 * scale, Math.PI * 0.2, Math.PI * 0.95);
    ctx.stroke();
    // the cane's contact shadow — it stands on the floor too
    ctx.fillStyle = rgba('#01040A', 0.3);
    ctx.beginPath();
    ctx.ellipse(tipX + 2 * scale, plantY + 1.5, 7 * scale, 2.2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    bbTouch(tipX - 8 * scale, plantY - 4, 8);
    ctx.restore();
  } else if (variant === 'skeptic') {
    // THE LEDGER SATCHEL — strap over the far shoulder, the box at the
    // near hip: the man who audits for a living carries the ledger.
    const strapFromX = o.flip ? shoulderRX : shoulderLX;
    const strapFromY = o.flip ? shoulderRY : shoulderLY;
    const boxX = pelvisX + flipS * 15 * scale;
    const boxY = pelvisY + 16 * scale;
    ctx.strokeStyle = '#191309';
    ctx.lineWidth = Math.max(1.6, 2.3 * scale);
    ctx.beginPath();
    ctx.moveTo(strapFromX, strapFromY + 2 * scale);
    ctx.quadraticCurveTo(pelvisX - flipS * 6 * scale, pelvisY - 14 * scale, boxX - flipS * 3 * scale, boxY - 6 * scale);
    ctx.stroke();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.35);
    ctx.lineWidth = Math.max(0.8, 1.0 * scale);
    ctx.beginPath();
    ctx.moveTo(strapFromX + flipS * 2.2 * scale, strapFromY + 3.4 * scale);
    ctx.quadraticCurveTo(pelvisX - flipS * 4 * scale, pelvisY - 12 * scale, boxX - flipS * 1.2 * scale, boxY - 4.6 * scale);
    ctx.stroke();
    // the box — flat leather with the brass clasp
    ctx.fillStyle = '#221A10';
    ctx.beginPath();
    ctx.moveTo(boxX - 8.5 * scale, boxY - 5 * scale);
    ctx.lineTo(boxX + 8.5 * scale, boxY - 6.5 * scale);
    ctx.lineTo(boxX + 9.5 * scale, boxY + 6.5 * scale);
    ctx.lineTo(boxX - 7.5 * scale, boxY + 8 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
    ctx.lineWidth = Math.max(0.9, 1.1 * scale);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.gold, 0.85);
    ctx.beginPath();
    ctx.arc(boxX - flipS * 3 * scale, boxY + 1 * scale, 1.7 * scale, 0, Math.PI * 2);
    ctx.fill();
    bbTouch(boxX - 10 * scale, boxY - 8 * scale, 8);
  } else {
    // THE DOCUMENT TUBE — slung at the far hip, gold caps: the heir
    // carries the estate's paperwork he has not read yet.
    const strapFromX = o.flip ? shoulderRX : shoulderLX;
    const strapFromY = o.flip ? shoulderRY : shoulderLY;
    const tubeX = pelvisX - flipS * 16 * scale;
    const tubeY = pelvisY + 14 * scale;
    ctx.strokeStyle = '#1A140D';
    ctx.lineWidth = Math.max(1.4, 2.0 * scale);
    ctx.beginPath();
    ctx.moveTo(strapFromX, strapFromY + 2 * scale);
    ctx.quadraticCurveTo(pelvisX - flipS * 2 * scale, pelvisY - 16 * scale, tubeX, tubeY - 9 * scale);
    ctx.stroke();
    ctx.save();
    ctx.translate(tubeX, tubeY);
    ctx.rotate((-18 * flipS) * D2R);
    const tg = ctx.createLinearGradient(-3 * scale, 0, 3 * scale, 0);
    tg.addColorStop(0, '#3A4C6E');
    tg.addColorStop(0.5, '#4E6488');
    tg.addColorStop(1, '#283852');
    ctx.fillStyle = tg;
    ctx.fillRect(-3.2 * scale, -11 * scale, 6.4 * scale, 22 * scale);
    ctx.fillStyle = spec.gild.top;
    ctx.fillRect(-3.6 * scale, -12.6 * scale, 7.2 * scale, 2.6 * scale);
    ctx.fillRect(-3.6 * scale, 9.6 * scale, 7.2 * scale, 2.6 * scale);
    ctx.strokeStyle = rgba(spec.gild.rim, 0.5);
    ctx.lineWidth = Math.max(0.8, 1.0 * scale);
    ctx.strokeRect(-3.2 * scale, -11 * scale, 6.4 * scale, 22 * scale);
    ctx.restore();
    bbTouch(tubeX - 8 * scale, tubeY - 14 * scale, 8);
  }
  bbTouch(pelvisX - 26 * scale, pelvisY - 6 * scale, 10);
  bbTouch(shoulderMidX + 26 * scale, shoulderMidY + 4 * scale, 10);

  // ── the near leg ───────────────────────────────────────────────────────
  // (FIX-R1) width parity with the far leg + the 0.36 leg rim — the old
  // full-length 0.62 gold edge read as PIPING down the whole leg.
  // (UX-1 LEG SEPARATION) the leg ink now carries a true tone so the
  // rim reads against it: the near thigh keeps a 0.5 lamp-side rim and
  // the calf 0.42 — at the data rigs (2.6-2.8) this is the difference
  // between two legs and a dark slab. The thigh tone steps with the
  // trousers; the calf a half step deeper.
  const legThighTone = hexMix(spec.trousers, '#0A1424', 0.10); // (UX-1b) the mix lightens — 0.22 pulled the lifted value back to ink
  const legCalfTone = hexMix(spec.trousers, '#0A1424', 0.22); // (UX-1b) the calf keeps a half step deeper
  taperStroke(ctx, o.flip ? hipLX : hipRX, o.flip ? hipLY : hipRY, nearLeg.kx, nearLeg.ky, 11.6 * scale, 9.4 * scale, { ink: true, tone: legThighTone, rim: true, rimAlpha: 0.5 });
  // (S7) THE INNER-LEG SEAM — the slab reads as TWO LEGS. The yoke + hem
  // + thigh masses merged below the 3:1 a silhouette needs (measured
  // 2.51:1 on the desk front, 2.01:1 on the wall): on walking and
  // weight-shift beats the lower half barely changed silhouette and the
  // figure read as "torso on a post". The seam is a dark taper down the
  // centerline (crotch → the ankle midpoint), in the same ink family the
  // cloth already shades with — a cloth fold, not a new material — and
  // it survives 480p where the old waistband hairline did not. Pure in
  // (geometry); drawn with the near leg so it sits over the yoke mass.
  {
    const seamTopX = pelvisX;
    const seamTopY = pelvisY + 20 * scale;
    const seamBotX = (nearLeg.ax + farLeg.ax) / 2;
    const seamBotY = (nearLeg.ay + farLeg.ay) / 2 - 6 * scale;
    // (VFX-REVIEW FIX-E2) THE SEAM CARRIES AT PLAYBACK SIZE. The old
    // 1.0→2.6-unit taper at a 10% tone step dissolved at 480p — the
    // lower body still read as one skirt slab (measured h51Lock 613.2s).
    // The seam widens to 1.8→3.4 units and deepens one tone step.
    taperStroke(ctx, seamTopX, seamTopY, seamBotX, seamBotY, 1.8 * scale, 3.4 * scale, { ink: true, tone: hexMix(spec.trousers, '#0A1424', 0.58), rim: false });
  }
  // (R3) the knee disc is CLOTH: <= half the calf's half-width, seated in
  // the thigh's own tone - never a lighter bolt pasted on the pant leg.
  const kneeR = Math.min(4.6 * scale, 9.4 * scale * 0.5);
  const kneeTone = hexMix(legThighTone, '#0A1424', 0.18);
  taperStroke(ctx, nearLeg.kx, nearLeg.ky, nearLeg.ax, nearLeg.ay, 9.4 * scale, 7.9 * scale, { ink: true, tone: legCalfTone, rim: true, rimAlpha: 0.42 });
  // (B4) the near knee cap + (U11d) the normal bridge. (FIX-R2) the cap
  // shrinks a step and its rim drops — the 8.0 disc with the gold arc
  // read as a sticker on the thigh; it now reads as a knee.
  // (UX-1) the knee cap tone lifts with the trousers so the joint reads
  // as a joint, not a faint circle in a dark mass.
  // (RG-2 / U8) THE RIM ARGUMENT IS REMOVED. The limbRim arc drew a gold
  // crescent floating mid-leg — a gold "smile" sticker on the trouser
  // (240.0s zoom) rather than anatomy. The cap is cloth, cloth-only.
  jointCap(ctx, nearLeg.kx, nearLeg.ky, kneeR, kneeTone);
  jointBridge(ctx, nearLeg.kx, nearLeg.ky, o.flip ? hipLX : hipRX, o.flip ? hipLY : hipRY, nearLeg.ax, nearLeg.ay, 9.4 * scale, 7.9 * scale, kneeTone);
  // (VFX-REVIEW FIX-K2 / F-22) the near leg's cuff closes the junction too
  drawTrouserCuff(ctx, nearLeg.ax, nearLeg.ay, scale, legCalfTone);
  // (P2.2) the near foot takes the heel-first toe roll through its
  // 120ms landing window, then hands back to the pose's own toe
  drawShoe(ctx, nearLeg.ax, nearLeg.ay, scale, toeRollDeg ?? (o.flip ? pose.lToe : pose.rToe), o.flip ? -1 : 1);
  bbTouch(nearLeg.ax, nearLeg.ay, 9);

  // ── (P0.6) THE DESK LAW — the presenter stands AT THE DESK'S FAR EDGE.
  // When the staging ground sits below the desk's gold edge (the
  // banker's footwell), the walnut plane REPAINTS over the legs and
  // shoes — the feet are hidden BY THE DESK, by design — and the arms
  // and hands that follow paint ON the plane. The pass clips to the
  // figure's own leg footprint, so no scene content is ever touched;
  // the plane is the band's own snapshot (see snapshotDeskBand).
  {
    const dH = ctx.canvas.height;
    // (C1 FIX, U1) THE FOOTWELL BLIT IS ISOLATED FROM THE WALK. The
    // leave-beat canvas death lived here: a WALKING figure's leg
    // footprint runs off the frame, the screen-space band (sx0, sx1)
    // exits the canvas and the node-canvas blit corrupts the context
    // for every frame after it. A walking figure's feet are not planted
    // behind the desk anyway — the pass skips while the stride is live,
    // and the band clamps to the canvas when it does run.
    if (deskStageLaw && !walk) {
      // the footprint includes the casting accessories (the cane plants
      // 30·scale out on the far side — its shaft and ferrule must sink
      // under the plane too, so the margin runs 22·scale)
      const legMinX = Math.min(legL.ax, legR.ax, hipLX, hipRX, pelvisX - 14 * scale * bulk) - 22 * scale;
      const legMaxX = Math.max(legL.ax, legR.ax, hipLX, hipRX, pelvisX + 14 * scale * bulk) + 22 * scale;
      // the plane is architecture, not figure: it paints at FULL alpha
      // even when the figure fades (a 0.9 listener's legs must not
      // ghost through the walnut). The snapshot lives in SCREEN space
      // (captured post-restore in drawChapterRoom), so the blit runs
      // under an identity transform and the leg footprint maps through
      // the camera's own matrix — pixel-true at any push or drift.
      const m = ctx.getTransform();
      const sx0 = Math.max(0, m.a * legMinX + m.e);
      const sx1 = Math.min(ctx.canvas.width, m.a * legMaxX + m.e);
      if (sx1 > sx0) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        drawDeskFootwell(ctx, ctx.canvas.width, dH, sx0, sx1, t);
        ctx.restore();
      }
    }
  }

  // ── the near arm (gilded) ────────────────────────────────────────────────
  // the accent smear — a translucent ghost of the arm on word strikes
  // (B7: acc/followAge are hoisted above the torso — the coat's settle
  // and the arm's strike share one clock)
  // (B29) THE SMEAR IS ON SCREEN: the old ghost drew at 0.24 alpha in a
  // cool steel tone against navy — at YouTube bitrates it vanished, and
  // the film's one fast-motion cue was wasted. The trail is a warm
  // parchment tone (it separates from BOTH the navy wall and the coat),
  // two ghosts deep along the motion arc at 0.50/0.35 alpha — the deep
  // ghost raised to the audit's P2.3 target so the trail survives 480p.
  // (R1) the trail is MOTION, not decoration: only during the accent's
    // rise window (the first 150ms of a strike) - afterwards the ghost
    // bands sat beside a parked arm and read as a third limb.
    const strikeMoving = acc > 0.25 && followAge >= -40 && followAge < 150;
    if (o.smear && strikeMoving) {
    ctx.save();
    // (M9) THE TRAIL FOLLOWS THE MOTION. The old ghosts offset a FIXED
    // (−8, −2)/(−18, −3) px regardless of the gesture's direction — a
    // direction-locked smear reads as a double exposure the moment the
    // arm moves the other way. The strike extends along the forearm's
    // own axis, so the ghosts trail the NEGATIVE forearm direction: the
    // parchment now lags the actual motion on both sides of the frame.
    const mvx = nearArm.hx - nearArm.ex;
    const mvy = nearArm.hy - nearArm.ey;
    const mvLen = Math.max(1, Math.hypot(mvx, mvy));
    const ux9 = -mvx / mvLen;
    const uy9 = -mvy / mvLen;
    const gsx1 = nearShoulder, gsy1 = nearShoulderY;
    const gsx2 = nearArm.ex, gsy2 = nearArm.ey;
    const gsx3 = nearArm.hx, gsy3 = nearArm.hy;
    ctx.globalAlpha = alpha * 0.5 * acc;
    taperStroke(ctx, gsx1 + ux9 * 8, gsy1 + uy9 * 8 + 2, gsx2 + ux9 * 8, gsy2 + uy9 * 8 + 2, 7 * scale, 6 * scale, { tone: '#E3D2A8' });
    taperStroke(ctx, gsx2 + ux9 * 8, gsy2 + uy9 * 8 + 2, gsx3 + ux9 * 8, gsy3 + uy9 * 8 + 2, 6 * scale, 5 * scale, { tone: '#E3D2A8' });
    ctx.globalAlpha = alpha * 0.35 * acc;
    taperStroke(ctx, gsx1 + ux9 * 18, gsy1 + uy9 * 18 + 3, gsx2 + ux9 * 18, gsy2 + uy9 * 18 + 3, 6 * scale, 5 * scale, { tone: '#E3D2A8' });
    taperStroke(ctx, gsx2 + ux9 * 18, gsy2 + uy9 * 18 + 3, gsx3 + ux9 * 18, gsy3 + uy9 * 18 + 3, 5 * scale, 4 * scale, { tone: '#E3D2A8' });
    ctx.restore();
  }
  const nsx = nearShoulder;
  const nsy = nearShoulderY;
  // ── the strike stretch (3.3): on a word-onset strike the striking limb
  // extends along its own axis — squash and stretch ON the body, not
  // just on panels. Pure in (t, followAge).
  // (B26) NO MORE GLITCH POP: the stretch is one smooth sine pulse
  // across the window, scaled by the accent itself — the limb
  // ACCELERATES out of the strike and eases back, reading as force
  // through the arm instead of a one-frame error. Gated off on planted
  // hands (a push does not stretch).
  // (P2.3) TRUE SQUASH-AND-STRETCH: the stretch peak returns to 1.09
  // (the audit's own number) and a MATCHING 0.98 COMPRESSION lands two
  // frames (~70ms) after the peak — the limb shortens and thickens as
  // the force settles, so the gesture reads as acceleration with a
  // weight-bearing landing, not a glitch bounce.
  const strikeWin = !contactTarget && acc > 0.25;
  const strikeP = strikeWin && followAge < 260
    ? Math.sin(clamp01(followAge / 260) * Math.PI) * Math.min(1, acc + 0.15)
    : 0;
  const compP = strikeWin && followAge >= 200 && followAge < 430
    ? Math.sin(clamp01((followAge - 200) / 230) * Math.PI) * Math.min(1, acc)
    : 0;
  const fDx0 = nearArm.hx - nearArm.ex;
  const fDy0 = nearArm.hy - nearArm.ey;
  const fLen0 = Math.max(1, Math.hypot(fDx0, fDy0));
  // (P2.3) the stretch peaks at 1.09; the compression dips to 0.98
  const strikeEndX = nearArm.hx + (fDx0 / fLen0) * fLen0 * (0.09 * strikeP - 0.02 * compP);
  const strikeEndY = nearArm.hy + (fDy0 / fLen0) * fLen0 * (0.09 * strikeP - 0.02 * compP);
  // the near arm — the variant's gild; the Skeptic's rolled sleeve puts
  // the forearm in shirt ivory instead of metal (B4)
  const sleeveTone = spec.sleeve === 'rolled' ? '#EFE3C8' : undefined;
  // (FIG-03 / THE GILDED-LIMB SIGNATURE RETURNS) the UPG-F19 sleeve recast
  // demoted the near arm to coat ink with a gold hairline — at 480p the
  // arms read as dark sticks with gold mitts and the one material signature
  // separating this figure from every other suited stickman died. The near
  // arm draws in the variant's own metal again (one continuous gild from
  // shoulder to cuff, rim included); the Skeptic's rolled sleeve keeps its
  // shirt-ivory read as casting.
  taperStroke(ctx, nsx, nsy, nearArm.ex, nearArm.ey, 4.4 * scale, 3.6 * scale, sleeveTone ? { ink: false, tone: sleeveTone, rim: true } : { ink: false, gild: spec.gild, rim: true });
  // (U1c) THE SHOULDER ANCHOR — the deltoid cap RESEATS over the arm
  // root before the forearm draws: on X-fold reaches the root can never
  // detach from the torso (the 1568s comment-debate pose's floating
  // shoulder disc). Same coat-gradient construction as the U11c caps.
  {
    // (FRAME-AUDIT U3 / FLAW-08) the reseat cap matches the sleeve-head
    // radius law (4.2·scale, was 5.2).
    // (RG-4 / U8) THE CAP TIGHTENS ONE STEP: radius 0.34 of the shoulder
    // half (was 0.42) — the dark disc used to read as a bolt pasted on
    // the coat at the host rig (44.0s zoom); inside the coat silhouette
    // the tailored read it exists to sell survives.
    const nsCapR = Math.min(2.9 * scale * (0.9 + 0.1 * bulk), RIG.shoulderX * scale * 0.34);
    const nsCapG = ctx.createLinearGradient(0, nearShoulderY - nsCapR, 0, nearShoulderY + nsCapR);
    nsCapG.addColorStop(0, spec.coat[1]);
    nsCapG.addColorStop(1, spec.coat[0]);
    ctx.fillStyle = nsCapG;
    ctx.beginPath();
    ctx.arc(nearShoulder, nearShoulderY - 0.4 * scale, nsCapR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(spec.gild.rim, 0.3);
    ctx.lineWidth = Math.max(1, nsCapR * 0.16);
    ctx.beginPath();
    ctx.arc(nearShoulder, nearShoulderY - 0.4 * scale, nsCapR * 0.66, Math.PI * 1.05, Math.PI * 1.55);
    ctx.stroke();
  }
  // (FIG-03) the forearm joins the gilded limb; the Skeptic's rolled
  // sleeve keeps its shirt-ivory read, now shaded like cloth.
  taperStroke(ctx, nearArm.ex, nearArm.ey, strikeEndX, strikeEndY, 3.7 * scale, 3.0 * scale * (1 + 0.05 * strikeP + 0.045 * compP), sleeveTone ? { ink: false, tone: sleeveTone, rim: true } : { ink: false, gild: spec.gild, rim: true });
  // (U4c / CD-2 / U3c) GOLD-ON-GOLD INSURANCE. On gold-dominant frames —
  // the 50.2% ring, the readiness ring, the wealth river — the reaching
  // arm, the arc and the hand knob share one champagne register and the
  // arm silhouette dissolves into the prop (416.0s zoom: the arm read as
  // a second river branch). (U3c) THE HAIRLINE THICKENS AND WARMS:
  // 1.2px @ 0.35 → max(2.2, 1.2·scale) @ 0.55 — the arm stays
  // silhouetted against the film's own gold at playback size, and a warm
  // contact halo (below, at the hand) separates the grip from the prop.
  ctx.strokeStyle = rgba(PALETTE.ink, 0.55);                  // (U3c) was 0.35
  ctx.lineWidth = Math.max(2.2, 1.2 * scale);                 // (U3c) was 1.2
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(nsx, nsy);
  ctx.quadraticCurveTo(nearArm.ex, nearArm.ey, strikeEndX, strikeEndY);
  ctx.stroke();
  // (B4) the near elbow cap — gilded, with the rim sliver
  // (U11d) + the normal bridge across the two segment normals
  // (UPG-F19 / R10a) the elbow cap and bridge join the sleeve material —
  // no more brass ball joint at the sleeve's seam.
  const sleeveMat = sleeveTone ?? spec.gild.mid; // (FIG-03) the elbow cap rejoins the limb's own metal
  jointCap(ctx, nearArm.ex, nearArm.ey, 3.5 * scale, sleeveMat, rgba(spec.gild.rim, 0.4));
  jointBridge(ctx, nearArm.ex, nearArm.ey, nsx, nsy, strikeEndX, strikeEndY, 3.9 * scale, 3.3 * scale, sleeveMat);

  // ── the wrist follow-through (B5 + B27): the hand is the last joint on
  // the whip — it lags the forearm, overshoots, and settles. Keyed to the
  // word-onset accent, pure in t; disabled while the hand is planted on
  // a contact/pointAt target (a pointing hand does not wobble).
  // (B27) THE WRIST SETTLES, IT DOES NOT WOBBLE: the lag runs 3px·scale
  // (P2.4's final amplitude) on a slower, softer spring (210ms, damping
  // 10 — an under-damped settle that overshoots the target exactly
  // TWICE before resting: life on a correct hand, jitter on a ball),
  // and the hand's angle answers at 5° not 9° — the hand arrives like a
  // wrist, not like a tethered ball.
  const follow = !contactTarget
    ? springTo(0, acc, Math.max(0, followAge), 210, 10)
    : 0;
  const fArmDx = nearArm.hx - nearArm.ex;
  const fArmDy = nearArm.hy - nearArm.ey;
  const fArmLen = Math.max(1, Math.hypot(fArmDx, fArmDy));
  const handX = nearArm.hx + (fArmDx / fArmLen) * follow * 3.0 * scale;
  const handY = nearArm.hy + (fArmDy / fArmLen) * follow * 3.0 * scale;
  const handA = nearArm.handA + follow * 5 * flipS;
  if (process.env.ESTATE_DEBUG_RIG && (globalThis as any).__ESTATE_RIG) (globalThis as any).__ESTATE_RIG = { ...(globalThis as any).__ESTATE_RIG, handX, handY, flipS };
  const nearHand = o.flip ? pose.lHand : pose.rHand;
  // (P0.2) the near hand takes the near forearm's terminal widths —
  // wrist 4.4·scale, forearm cap 5.2·scale. The hand can never exceed
  // the forearm: the width law is structural now, not tuned.
  // (P1.2) the near cuff hairlines — the coat cuff + the shirt hint.
  cuffHairlines(ctx, scale, nearArm.ex, nearArm.ey, handX, handY, 3.4 * scale, rgba('#141F36', 0.8), rgba(spec.gild.rim, 0.5));
  // (U3c) THE CONTACT HALO. A warm pool under the engaged hand separates
  // the grip from any gold prop it touches — the ring rim, the river's
  // lip, the bar tip — so the hand never melts into the hardware it is
  // holding. The halo rides the hand, not the prop.
  if (o.pointAt || contactTarget) {
    glowPool(ctx, handX, handY, 14 * scale, '#E3D2A8', 0.35);
  }
  drawHand(ctx, handX, handY, scale, o.contact?.hand ?? (o.pointAt && !o.pointAt.enforce ? o.pointAt.hand ?? nearHand : nearHand), handA, true, variant, 3.4 * scale, 3.9 * scale, (o.figureTag ?? 'fig') + ':near', t);
  bbTouch(handX, handY, 10);
  // (P1.3 / audit B13) THE CONTACT RIM — 'touching' is a lighting event.
  // Where the engaged hand meets its object: a 3px dark junction ellipse
  // plus a rim on the near hand 5% brighter than the hand's own metal —
  // the touch reads as physical contact, not hover or impalement.
  if (contactTarget) {
    ctx.save();
    ctx.fillStyle = rgba('#01040A', 0.42);
    ctx.beginPath();
    ctx.ellipse(handX, handY + 2.4 * scale, 7.2 * scale, 2.6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // (P1.3) the junction seam — a 3px dark stroke around the ellipse
    ctx.strokeStyle = rgba('#01040A', 0.55);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(handX, handY + 2.4 * scale, 7.2 * scale, 2.6 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    // (P1.3) the rim rides 5% brighter than the hand's own metal
    ctx.strokeStyle = hexMix(spec.gild.rim, '#FFFFFF', 0.05);
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.beginPath();
    ctx.arc(handX, handY + 2.2 * scale, 6.4 * scale, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.restore();
  }
  if (o.contact?.shadow && o.contact.x !== undefined && o.contact.y !== undefined) {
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
    // (D3/U12) THE DOCKED FOLDER IS SET DOWN, NOT FLOATING. The dock seat
    // hung the folder half its height ABOVE the ground line — the audit's
    // "small white card at the figure's feet with no visible grip". The
    // folder's foot now sits ON the ground with a contact shadow — an
    // object at rest on the stage, not a prop in the air.
    const dy = docHigh
      ? groundY0 - dh * 0.5 + 2 * scale
      : Math.max(docHand.hy - dh * 0.45, midY + 4 * scale);
    if (docHigh) {
      ctx.fillStyle = rgba(PALETTE.shadow, 0.35);
      ctx.beginPath();
      ctx.ellipse(dx, groundY0 + 2, dw * 0.62, 4.6 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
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
  let talkEnv = talkFlag
    ? (o.wordTimes && o.wordTimes.length
        ? talkAt(o.beatT ?? t, o.wordTimes, o.wordTexts)
        : 0.38)
    : 0;
  const viseme = o.beatT !== undefined && o.wordTexts && o.wordTimes
    ? visemeAt(o.beatT, o.wordTimes, o.wordTexts)
    : 'X';
  // ── (U3 / CD-1 / CM-2) FACE LIFE — the performing-face layer ──────────
  // Every figureTag gets the blink scheduler, the strike-keyed brow and
  // the strike-keyed mouth floor. Zero scene changes: the state hangs
  // off the tag, the clocks are the rig's own. The blink clock runs on
  // FILM time (frameContext) — the rig's own t is beat-local and would
  // reset the schedule at every beat boundary.
  if (o.figureTag) {
    const filmNow = frameContext().t;
    let fl = faceLife.get(o.figureTag);
    if (!fl) {
      fl = { nextBlink: filmNow + 1800 + hash01(seed * 977 + 31) * 3800, blinkT: -1, brow: 0, mouth: 0 };
      faceLife.set(o.figureTag, fl);
    }
    if (filmNow >= fl.nextBlink) { fl.blinkT = filmNow; fl.nextBlink = filmNow + 2400 + hash01(filmNow * 0.017 + seed) * 3200; }
    if (talkFlag && o.wordTimes && o.wordTimes.length && o.beatT !== undefined) {
      faceStrike(o.figureTag, accentPulse(o.beatT, o.wordTimes));
    }
    fl.brow = Math.max(0, fl.brow - 0.02);
    fl.mouth = Math.max(0, fl.mouth - 0.12);
    const blinkP = fl.blinkT >= 0 ? 1 - easeOutCubic(clamp01((filmNow - fl.blinkT) / 140)) : 0;
    if (blinkP > 0) pose = { ...pose, blinkT: blinkP };       // (U3a) the 140ms lid closure
    if (fl.brow > 0) pose = { ...pose, browRaise: Math.max(pose.browRaise ?? 0, Math.min(1, fl.brow)) }; // (U3b) the strike brow
    if (fl.mouth > 0.12) talkEnv = Math.max(talkEnv, 0.12 * fl.mouth); // (F-AN4) the strike mouth stays under 0.1 — the mouth closes between words
  }
  if (process.env.ESTATE_DEBUG_RIG) (globalThis as any).__ESTATE_MOUTH = { open: +talkEnv.toFixed(3), viseme, speaking: talkFlag };
  const lookTarget = contactTarget
    ? { x: contactTarget.x, y: contactTarget.y }
    : o.pointAt
      ? { x: o.pointAt.x + o.pointAt.w / 2, y: o.pointAt.y + o.pointAt.h / 2 }
      : null;
  let lookDeg = 0;
  let lookDX = 0;
  let lookDY = 0;
  let faceDir = o.flip ? -1 : 1;
  if (lookTarget && lookTarget.x !== undefined && lookTarget.y !== undefined) {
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
    // (P0.4) the FEATURE frame rides the adult skull: the features keep
    // the design size relative to the 0.85 skull (featureK = 1 at rest),
    // and grow only with the reaction push (o.faceScale).
    faceScale: featureScale * skullScale,
    skullScale,
    variant,
    lookDeg, lookDX, lookDY, faceDir,
    sway: hemLagFull * 0.05 + acc * 0.5,
    register: o.register, // (U8/CD-1) the beat's face register — the smile ladder keys on it
  });
  // (audit B15) report the TRUE drawn head to the scene-level anchors
  if (o.figureTag) {
    figureHeadRegistry.set(o.figureTag, {
      x: headX,
      y: headY,
      r: RIG.headRY * scale * skullScale,
    });
    // (P0.1) the runtime arm ledger — the sweep reads the NEAR arm's
    // solved shoulder/elbow/hand per frame and rejects any crane.
    figureArmRegistry.set(o.figureTag, {
      sx: nearShoulder, sy: nearShoulderY,
      ex: nearArm.ex, ey: nearArm.ey,
      hx: handX, hy: handY,
      scale,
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
  // may never cover the data. The WALK phase is exempt from the SEGMENT
  // law (a routed walk-in crosses content BEHIND it by design — the
  // statCards row paints over him — staging, not occlusion), but
  // (UPG-9c / OCCLUSION LAW FOR WALKS) a walking figure still registers
  // its HEAD zone: no walk can ever cover a hero object's center with
  // the one part of the body a viewer tracks.
  if (o.subject && o.walkPhase && bb.x1 > bb.x0) {
    // (UPG-9c / THE VISIBLE-COVER LAW) the walk head registers ONLY when
    // the figure paints ON TOP of the scene (the late/interaction draw) —
    // that is the cover the law exists to prevent. A walk leg drawn BEHIND
    // the document (UPG-9a's statCards depth law: the plate paints over
    // him) is depth-correct staging, not occlusion — the scene sets
    // __ESTATE_FIG_ON_TOP__ around its draw call.
    const onTop = (globalThis as Record<string, unknown>).__ESTATE_FIG_ON_TOP__ !== false;
    if (onTop) {
      registerFigureZone(`${sceneKey}:walk-head`, headX - RIG.headRX * scale * skullScale * 1.3, headY - RIG.headRY * scale * skullScale * 1.3, RIG.headRX * scale * skullScale * 2.6, RIG.headRY * scale * skullScale * 2.6);
    }
  }
  if (o.subject && !o.walkPhase && bb.x1 > bb.x0) {
    const seg = (id: string, ax: number, ay: number, bx2: number, by2: number, w: number): void =>
      registerFigureSegment(`${sceneKey}:${id}`, ax, ay, bx2, by2, w);
    // the head + the torso spine
    registerFigureZone(`${sceneKey}:head`, headX - RIG.headRX * scale * skullScale * 1.3, headY - RIG.headRY * scale * skullScale * 1.3, RIG.headRX * scale * skullScale * 2.6, RIG.headRY * scale * skullScale * 2.6);
    // (FRAME-AUDIT BUG-3) the torso capsule models the COAT's ink width
    // (±15·scale around the spine), not a 44·scale corridor — the old
    // capsule charged the figure for empty air beside the coat and
    // flagged honest stands beside a document's left margin.
    seg('torso', pelvisX, pelvisY, neckX, neckY, 30 * scale);
    // the arms — shoulder → elbow → hand
    seg('armN', nearShoulder, nearShoulderY, nearArm.ex, nearArm.ey, 11 * scale);
    // (P3.1 pad law) the HAND segment carries the hand's own ink width —
    // the 3–8px contact pad the audit grants a touch. The old 10·scale
    // (r = 26px at the data rigs) failed every legitimate edge touch.
    seg('armN', nearArm.ex, nearArm.ey, handX, handY, Math.min(8.8 * scale, 18));
    const farShoulderX2 = o.flip ? shoulderRX : shoulderLX;
    const farShoulderY2 = o.flip ? shoulderRY : shoulderLY;
    seg('armF', farShoulderX2, farShoulderY2, farArm.ex, farArm.ey, 11 * scale);
    seg('armF', farArm.ex, farArm.ey, farArm.hx, farArm.hy, Math.min(8.8 * scale, 18));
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
  // (U8 / S-09) THE INTENT PUBLISHES WITH THE ENVELOPE. A figure with a
  // live pointAt/contact declares the rect it is PRESENTING — the guard's
  // figure-vs-content sweep grants the 34px intent pad on that rect only,
  // so the honest "present the number" gesture passes while genuine
  // walk-overs keep failing.
  if (o.subject) {
    const env = 30 * scale;
    const liveTarget = o.pointAt
      ? { x: o.pointAt.x, y: o.pointAt.y, w: o.pointAt.w, h: o.pointAt.h }
      : o.contact && o.contact.x !== undefined && o.contact.y !== undefined
        ? { x: o.contact.x - 34, y: o.contact.y - 34, w: 68, h: 68 }
        : null;
    if (liveTarget) registerGuardIntent(liveTarget, 34);
    registerFigureArea(
      sceneKey, o.figureTag ?? 'subject',
      bb.x0 - env, bb.y0 - env,
      (bb.x1 - bb.x0) + 2 * env, (bb.y1 - bb.y0) + 2 * env,
      ctx.canvas.width, ctx.canvas.height,
      o.subjectGroup
    );
  }
}

/**
 * (R2) naturalIK - the elbow that a body would actually choose.
 * Raw IK pins the elbow under the shoulder-hand line even when the target
 * is INSIDE the arm's relaxed envelope: every card-edge touch drew as a
 * deep M. Inside 0.78 of max reach the FK pose elbow is the natural one -
 * blend 85% FK / 15% IK, then re-apply the elbow law. Scrub-safe.
 */
function naturalIK(
  sx: number, sy: number,
  exFk: number, eyFk: number,
  ik: { jx: number; jy: number },
  tx: number, ty: number,
  reach: number,
  flipS: number
): { jx: number; jy: number } {
  const d = Math.hypot(tx - sx, ty - sy);
  if (d > reach * 0.78) return ik;
  const k = 0.85;
  let jx = exFk * k + ik.jx * (1 - k);
  let jy = eyFk * k + ik.jy * (1 - k);
  // (RG) THE PROJECTION ONLY APPLIES INSIDE THE REACH'S OWN SPAN. With the
  // hand almost straight under the shoulder (dx ≥ 6 but tiny) the
  // shoulder→hand line is near-vertical: extrapolating it to an elbow 60px
  // to the side landed 740px BELOW the shoulder and the upper arm painted as
  // one gold rod through the legs and the desk (c1-collapse). The elbow is
  // only "under the line" where the line exists — between shoulder and hand;
  // outside that span the blended elbow stands on its own bone lengths.
  const inSpan = jx > Math.min(sx, tx) - 4 && jx < Math.max(sx, tx) + 4;
  if (inSpan && Math.abs(tx - sx) >= 6) {
    const lineY = sy + ((ty - sy) / (tx - sx)) * (jx - sx);
    if (jy < lineY - 0.5) jy = Math.min(lineY + 5, sy + reach * 0.55);
  }
  // and no blended elbow may ever leave the upper arm's own length
  if (Math.hypot(jx - sx, jy - sy) > reach * 0.56) return ik;
  return { jx, jy };
}

/** The pointAt contact rule (A8): the hand lands ON the target — 3–8px
 *  of pad so the finger pad reads as touching the edge at YouTube scale.
 *  The old 40–60px park made every advertised interaction read as hovering.
 */
function clearancePoint(
  p: { x: number; y: number; w: number; h: number },
  arm: { hx: number; hy: number }
): { x: number; y: number } {
  // (P2.2a) THE TOUCH GAP — the fingertip lands ~10px OFF the object's
  // edge (screen-constant): the touch reads, the target's stroke stays
  // clean. The old 3–8px pad let the drawn mitt kiss or overlap the
  // very stroke it presented (the 50.2% ring, the tail curve endpoint).
  const pad = 10 + hash01(p.x * 0.13 + p.y) * 4;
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
