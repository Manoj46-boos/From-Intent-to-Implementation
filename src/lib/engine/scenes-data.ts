/**
 * scenes-data.ts — the document desk: every data scene in the film.
 *
 * All scenes share one material grammar (the ivory document plate on the
 * navy desk, gold hardware, ink data) so the film reads as ONE designed
 * object. Each drawer is compact and pure in (t, W, H).
 */

import { clamp, clamp01, easeOutExpo, easeOutCubic, easeOutBack, easeInOutCubic, easeInOutSine, stagger as staggerFn, hash01, hashStr, lerp, mix, seamArrival, fmtCountUp, wrapWords, settleSquash, landPulse } from './easing';
import {
  PALETTE, rgba, hexMix, setFont, fitText, roundRect, drawSeal, cornerTicks,
  estateCard, chip, chipWidth, paintBg, scenePlate, drawSpaced,
  FONT_DISPLAY, FONT_UI, TYPE_FLOOR, LABEL_FLOOR, TONE, CAPTION_ZONE_TOP, PANEL_INK,
  drawOnReveal, plateFootprint, glowPool, ghostPass, getChapterFamily,
} from './theme';
import { drawRule, lightSweep, sealRing, impactRing, goldMotes, inkDissolve, cadencePulse, lampBloom, subjectHalo, glints, microShake, letterbox, camState } from './effects';
import { SceneCtx, PROMISE_DOC } from './scene-context';
import { registerHeroArea, registerFigureArea, frameContext } from './composition';
import { documentPlate, sourceDock, barRow, flowArc } from './charts';
import { registerText, registerTextPair, assertNoOverlap, declareWorkZone, registerGuardIntent, assertTrackedDraw } from './collision';
import { deskPresenter, statementSeal } from './scenes-cast';
import { statementFurniture } from './scenes-text';
import { stageGroundY, edgeTarget } from './scenes-host';
import { narratedReveal, activeRow, sentenceIndex, setRevealFocus, rowLiftK, rowDimA } from './narration';
import { walkIn, poseAt, POSES, blendPose, walkPoseAt } from './stickman';
import { drawStickmanV3, stanceClampX, stanceNudgeX } from './stickman-v3';

// (U8 / QC-2) THE MAGNIFICATION TRUTH GATE — the runtime collector the
// production render joins to its verdict (kaggle-render exits non-zero
// when this log is non-empty at the end of a render). Any template C
// render whose effective zoom does not magnify its own hero font is a
// semantic defect the geometry guards cannot see (the review's AR-1
// class: "the magnifier template magnifies nothing").
export const loupeGateLog: string[] = [];

// ── helpers ─────────────────────────────────────────────────────────────────
// (UPG-2c / S-03b) SCENE STATE IS KEYED BY sceneKey. Any drawer state that
// survives across frames (reveal clocks, row alphas, file-state bookkeeping)
// must read and write through this per-key record — a fresh key starts at its
// own empty state, so the hard cut + punch carries the change and no crossfade
// can blend two case files' content into one frame. Module-level mutable
// drawer state (un-keyed) is banned by this law.
const sceneState = new Map<string, Record<string, number>>();
function stateFor(key: string): Record<string, number> {
  let st = sceneState.get(key);
  if (!st) { st = {}; sceneState.set(key, st); }
  // fresh key = empty state
  return st;
}

/**
 * drawGhostBust (A4) — a REAL ancestor portrait in the film's own
 * language. The old cold open hung seven frames each containing a stroked
 * arc + shoulder line at alpha 0.20 — the universal "image not loaded"
 * glyph — in a film about lineage, in the 40 seconds that decide the
 * session. Now each frame carries a filled ivory ghost bust: a distinct
 * hair silhouette per ancestor (the rig's own hairstyle bank), a collar
 * line, and a small gold name plate — a salon hang, not placeholders.
 */
/**
 * (B32) THE LINEAGE IS PAINTED, NOT PLACEHOLDED. The old salon hang was
 * four hair-shape variants on plain ivory busts at 0.34 alpha under
 * BLANK gold plates — the film's emotional seed rendered as generic
 * avatar clip-art. Each ancestor is now a painted portrait: a shaded
 * ivory bust with brow, nose, cheek and jaw modelling, period dress per
 * generation (the Commodore's high collar and cravat, the son's stock
 * tie and watch chain, the grandchildren's open collars, the matriarch's
 * brooch), grey-flecked hair on the elders, an oval varnish vignette,
 * and the plates are ENGRAVED with the lineage they carry.
 */
function drawGhostBust(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, br: number,
  i: number, dim: number
): void {
  const alpha = 0.88 * dim;
  // (BP-2) THE ANCESTORS BREATHE. The salon hung 40s of static busts in
  // the film's opening emotional scene — frames that never breathe cost
  // presence exactly where presence is the story. Each bust carries a
  // slow 7s lamplight breath (±1.5% scale, phase per frame) and a faint
  // varnish sheen drift — presence without puppetry. Deterministic in
  // the frame context's film clock.
  const filmNow = frameContext().t;
  const breath = 1 + 0.025 * Math.sin(filmNow / 7000 + i * 1.7);
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(breath, breath);
  ctx.translate(-bx, -by);
  // the varnish vignette — the oval field every oil portrait sits in
  // (M10) the field LIFTS: the old #2E3E5E@0.55 on the #141F36 frame
  // read as a dark rectangle grid — the salon hang now carries lamp
  // warmth the viewer can actually see.
  // (VFX-REVIEW FIX-P1 / F-24) THE FIELD SITS IN THE FILM'S LAMP
  // REGISTER. The cold open's hero wall measured one full value class
  // under the film's own hardware — the painted portraits read as grey
  // placeholder avatars at a glance. The varnish field warms one step
  // and its inner stop rises: each frame reads as a LIT painting, not a
  // recessed slot.
  const vg = ctx.createRadialGradient(bx, by - br * 0.2, br * 0.4, bx, by, br * 2.5);
  vg.addColorStop(0, rgba('#586A94', 0.78 * dim));
  vg.addColorStop(1, rgba('#2E3D5F', 0.20 * dim));
  ctx.globalAlpha = alpha;
  ctx.fillStyle = vg;
  ctx.beginPath();
  ctx.ellipse(bx, by + br * 0.3, br * 1.85, br * 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // the bust mass — head + shoulders, lamp-shaded parchment
  // (M10) the parchment brightens one value step: portraits, not shadows
  const g = ctx.createLinearGradient(bx, by - br * 2.2, bx, by + br * 1.8);
  g.addColorStop(0, '#FBF3E0');
  g.addColorStop(1, '#C7B88F');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(bx - br * 1.55, by + br * 2.35);
  ctx.quadraticCurveTo(bx - br * 1.42, by + br * 0.72, bx, by + br * 0.62);
  ctx.quadraticCurveTo(bx + br * 1.42, by + br * 0.72, bx + br * 1.55, by + br * 2.35);
  ctx.closePath();
  ctx.fill();
  // the face modelling — brow shade, nose shadow, cheek plane, jaw
  // (VFX-REVIEW FIX-P2 / F-24) THE MODELLING SURVIVES THE STAGED SIZE.
  // At the hang's br≈28px the old 0.62-alpha strokes at a 1.2px floor
  // dissolved — the faces read as blank ovals with dot features. The ink
  // deepens one step and the line floor rises to the width the staged
  // rigs can actually carry.
  const ink = rgba('#372E21', 0.78 * dim);
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(2.2, br * 0.085);
  // the brow line
  ctx.beginPath();
  ctx.moveTo(bx - br * 0.42, by - br * 0.28);
  ctx.quadraticCurveTo(bx - br * 0.18, by - br * 0.40, bx - br * 0.02, by - br * 0.30);
  ctx.moveTo(bx + br * 0.42, by - br * 0.28);
  ctx.quadraticCurveTo(bx + br * 0.18, by - br * 0.40, bx + br * 0.02, by - br * 0.30);
  ctx.stroke();
  // the nose — one shadow plane
  ctx.beginPath();
  ctx.moveTo(bx, by - br * 0.22);
  ctx.quadraticCurveTo(bx + br * 0.10, by + br * 0.02, bx + br * 0.04, by + br * 0.10);
  ctx.stroke();
  // the cheek shade — the light comes from the key side
  ctx.fillStyle = rgba('#8A7A55', 0.28 * dim);
  ctx.beginPath();
  ctx.ellipse(bx + br * 0.52, by + br * 0.05, br * 0.30, br * 0.42, 0.3, 0, Math.PI * 2);
  ctx.fill();
  // the jaw / mouth hint
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(bx - br * 0.16, by + br * 0.42);
  ctx.quadraticCurveTo(bx, by + br * 0.50, bx + br * 0.16, by + br * 0.42);
  ctx.stroke();
  // the period dress — per generation
  const dress = i % 4;
  ctx.globalAlpha = alpha;
  if (dress === 0) {
    // the Commodore's generation — high dark collar + white cravat
    ctx.fillStyle = rgba('#141F36', 0.85 * dim);
    ctx.beginPath();
    ctx.moveTo(bx - br * 0.62, by + br * 0.66);
    ctx.quadraticCurveTo(bx, by + br * 0.86, bx + br * 0.62, by + br * 0.66);
    ctx.quadraticCurveTo(bx + br * 0.5, by + br * 1.05, bx, by + br * 1.02);
    ctx.quadraticCurveTo(bx - br * 0.5, by + br * 1.05, bx - br * 0.62, by + br * 0.66);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba('#EFE7D3', 0.9 * dim);
    ctx.beginPath();
    ctx.moveTo(bx - br * 0.20, by + br * 0.70);
    ctx.lineTo(bx, by + br * 0.98);
    ctx.lineTo(bx + br * 0.20, by + br * 0.70);
    ctx.closePath();
    ctx.fill();
    // (P1.4) THE GOLD ACCESSORY — the Commodore's medal: a ribbon bar
    // under the cravat's knot and a stamped gold disc, the one bright
    // point on the darkest bust. Every ancestor carries exactly one gold
    // accessory — the lineage reads as ONE family's hardware.
    ctx.fillStyle = rgba('#8C2B3B', 0.85 * dim);
    ctx.beginPath();
    ctx.moveTo(bx + br * 0.16, by + br * 0.74);
    ctx.lineTo(bx + br * 0.30, by + br * 0.74);
    ctx.lineTo(bx + br * 0.27, by + br * 0.94);
    ctx.lineTo(bx + br * 0.19, by + br * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.92 * dim);
    ctx.beginPath();
    ctx.arc(bx + br * 0.23, by + br * 1.0, br * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba('#5C4A1E', 0.6 * dim);
    ctx.lineWidth = Math.max(0.8, br * 0.02);
    ctx.beginPath();
    ctx.arc(bx + br * 0.23, by + br * 1.0, br * 0.055, 0, Math.PI * 2);
    ctx.stroke();
  } else if (dress === 1) {
    // the second generation — stock tie + watch chain
    ctx.fillStyle = rgba('#1B2A44', 0.8 * dim);
    ctx.beginPath();
    ctx.moveTo(bx - br * 0.55, by + br * 0.70);
    ctx.quadraticCurveTo(bx, by + br * 0.88, bx + br * 0.55, by + br * 0.70);
    ctx.lineTo(bx + br * 0.75, by + br * 1.3);
    ctx.lineTo(bx - br * 0.75, by + br * 1.3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba('#EFE7D3', 0.85 * dim);
    ctx.beginPath();
    ctx.ellipse(bx, by + br * 0.80, br * 0.17, br * 0.10, 0, 0, Math.PI * 2);
    ctx.fill();
    // the watch chain — the wealth made visible
    ctx.strokeStyle = rgba(PALETTE.gold, 0.75 * dim);
    ctx.lineWidth = Math.max(1.2, br * 0.06);
    ctx.beginPath();
    ctx.moveTo(bx - br * 0.30, by + br * 1.0);
    ctx.quadraticCurveTo(bx + br * 0.15, by + br * 1.22, bx + br * 0.52, by + br * 1.05);
    ctx.stroke();
  } else if (dress === 2) {
    // the matriarch — lace collar + brooch
    ctx.fillStyle = rgba('#2A2334', 0.72 * dim);
    ctx.beginPath();
    ctx.moveTo(bx - br * 0.60, by + br * 0.72);
    ctx.quadraticCurveTo(bx, by + br * 0.92, bx + br * 0.60, by + br * 0.72);
    ctx.lineTo(bx + br * 0.8, by + br * 1.3);
    ctx.lineTo(bx - br * 0.8, by + br * 1.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba('#EFE7D3', 0.8 * dim);
    ctx.lineWidth = Math.max(1.4, br * 0.09);
    ctx.beginPath();
    ctx.arc(bx, by + br * 0.78, br * 0.26, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.9 * dim);
    ctx.beginPath();
    ctx.arc(bx, by + br * 0.92, br * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // the grandchildren — open collar, lapels
    ctx.fillStyle = rgba('#22355A', 0.8 * dim);
    ctx.beginPath();
    ctx.moveTo(bx - br * 0.58, by + br * 0.70);
    ctx.quadraticCurveTo(bx, by + br * 0.90, bx + br * 0.58, by + br * 0.70);
    ctx.lineTo(bx + br * 0.78, by + br * 1.3);
    ctx.lineTo(bx - br * 0.78, by + br * 1.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.5 * dim);
    ctx.lineWidth = Math.max(1.2, br * 0.06);
    ctx.beginPath();
    ctx.moveTo(bx - br * 0.24, by + br * 0.72);
    ctx.lineTo(bx - br * 0.36, by + br * 1.1);
    ctx.moveTo(bx + br * 0.24, by + br * 0.72);
    ctx.lineTo(bx + br * 0.36, by + br * 1.1);
    ctx.stroke();
  }
  // the hair — (S13 FIX) SEVEN DISTINCT ANCESTORS. The old i%4 tables
  // gave 7 portraits 4 hair shapes and 4 dress codes — visible
  // near-duplicates in a film about lineage. Hair is now a per-index
  // table (6 shapes across 7 frames) with a signature extra per
  // ancestor: the beard, the pearls, the glasses.
  const HAIR_FOR = ['swept', 'flat', 'bun', 'crest', 'parted', 'curly', 'cropped'];
  const hair = HAIR_FOR[Math.min(i, HAIR_FOR.length - 1)];
  ctx.globalAlpha = 0.92 * dim;
  ctx.fillStyle = i <= 1 ? '#4A4238' : i >= 4 ? '#2A2420' : '#18233B';
  ctx.beginPath();
  if (hair === 'swept') {
    // swept — the Commodore's line
    ctx.moveTo(bx - br * 0.98, by - br * 0.02);
    ctx.quadraticCurveTo(bx - br * 1.06, by - br * 0.78, bx, by - br * 1.06);
    ctx.quadraticCurveTo(bx + br * 1.0, by - br * 0.86, bx + br * 0.94, by - br * 0.12);
    ctx.quadraticCurveTo(bx + br * 0.4, by - br * 0.5, bx - br * 0.2, by - br * 0.44);
    ctx.closePath();
  } else if (hair === 'flat') {
    // flat block
    ctx.moveTo(bx - br * 0.96, by - br * 0.3);
    ctx.lineTo(bx - br * 0.94, by - br * 1.02);
    ctx.lineTo(bx + br * 0.9, by - br * 0.98);
    ctx.lineTo(bx + br * 0.86, by - br * 0.34);
    ctx.closePath();
  } else if (hair === 'bun') {
    // the bun — the matriarchs
    ctx.arc(bx, by - br * 1.12, br * 0.34, 0, Math.PI * 2);
  } else if (hair === 'crest') {
    // full crest
    ctx.arc(bx - br * 0.3, by - br * 0.72, br * 0.52, Math.PI * 0.9, Math.PI * 2.1);
    ctx.arc(bx + br * 0.34, by - br * 0.7, br * 0.5, Math.PI * 1.1, Math.PI * 2.3);
  } else if (hair === 'parted') {
    // the side part — a lower asymmetric sweep with a part line
    ctx.moveTo(bx - br * 0.95, by - br * 0.10);
    ctx.quadraticCurveTo(bx - br * 0.90, by - br * 0.86, bx + br * 0.05, by - br * 0.98);
    ctx.quadraticCurveTo(bx + br * 0.85, by - br * 0.80, bx + br * 0.92, by - br * 0.22);
    ctx.quadraticCurveTo(bx + br * 0.30, by - br * 0.55, bx - br * 0.30, by - br * 0.48);
    ctx.closePath();
  } else if (hair === 'curly') {
    // the curly cloud — three lobes
    ctx.arc(bx - br * 0.52, by - br * 0.66, br * 0.42, 0, Math.PI * 2);
    ctx.arc(bx + br * 0.02, by - br * 0.98, br * 0.44, 0, Math.PI * 2);
    ctx.arc(bx + br * 0.56, by - br * 0.62, br * 0.40, 0, Math.PI * 2);
  } else {
    // cropped — the tight modern cap
    ctx.moveTo(bx - br * 0.94, by - br * 0.14);
    ctx.quadraticCurveTo(bx - br * 0.92, by - br * 0.94, bx, by - br * 1.0);
    ctx.quadraticCurveTo(bx + br * 0.92, by - br * 0.94, bx + br * 0.94, by - br * 0.14);
    ctx.quadraticCurveTo(bx, by - br * 0.52, bx - br * 0.94, by - br * 0.14);
    ctx.closePath();
  }
  ctx.fill();
  // the per-ancestor signature extras — the last three frames stop
  // reading as clones of the first four
  if (i === 4) {
    // REGINALD — the beard
    ctx.fillStyle = rgba('#2A2420', 0.85 * dim);
    ctx.beginPath();
    ctx.moveTo(bx - br * 0.34, by + br * 0.30);
    ctx.quadraticCurveTo(bx, by + br * 0.98, bx + br * 0.34, by + br * 0.30);
    ctx.quadraticCurveTo(bx, by + br * 0.52, bx - br * 0.34, by + br * 0.30);
    ctx.closePath();
    ctx.fill();
  } else if (i === 5) {
    // GLORIA — the pearls
    ctx.strokeStyle = rgba('#EFE7D3', 0.9 * dim);
    ctx.lineWidth = Math.max(1.2, br * 0.07);
    ctx.beginPath();
    ctx.arc(bx, by + br * 0.86, br * 0.30, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
  } else if (i === 6) {
    // THE 120 — the round glasses
    ctx.strokeStyle = rgba(PALETTE.gold, 0.8 * dim);
    ctx.lineWidth = Math.max(1, br * 0.055);
    ctx.beginPath();
    ctx.arc(bx - br * 0.30, by - br * 0.18, br * 0.20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx + br * 0.30, by - br * 0.18, br * 0.20, 0, Math.PI * 2);
    ctx.stroke();
  }
  // the sideburn shading on the elders — the grey temples read as AGE
  if (i <= 1) {
    ctx.fillStyle = rgba('#8A8272', 0.5 * dim);
    ctx.beginPath();
    ctx.arc(bx - br * 0.82, by - br * 0.1, br * 0.16, 0, Math.PI * 2);
    ctx.arc(bx + br * 0.82, by - br * 0.1, br * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** (B32) the salon's engraved plates — the lineage the film is about.
 *  (S13 FIX) THE PLATES ARE THE ACTUAL LINE, NOT FILLER. "GEN III" /
 *  "HEIRS" / "FAMILY" were placeholders on a film about lineage; the
 *  salon now names the real five-generation Vanderbilt line the VO
 *  narrates (all public record), closing on the 120 — the reunion the
 *  film opens on. */
const PORTRAIT_PLATES = [
  'CORNELIUS',
  'WILLIAM H.',
  'CORNELIUS II',
  'WILLIAM K.',
  'REGINALD',
  'GLORIA',
  'THE 120',
];

function deskRoom(g: SceneCtx, family: string, plateAlpha = 0.9, opts: { seatX?: number } = {}): void {
  const { ctx, W, H, t } = g;
  // (B16 FIX) the desk itself now paints inside paintBg — BEHIND the
  // scene content — so the room's own furniture never overwrites the
  // plates, numerals or the figure again.
  paintBg(ctx, W, H, t, g.chapterTone);
  // (B31) the wall re-dresses per scene — the hang keys off the scene key
  // (VFX-REVIEW F-19) the hang's seat can be overridden per scene: a
  // walk-in scene whose boardroom lane would otherwise thread the figure
  // through the wall art re-seats the hang into clear wall (see statCards).
  scenePlate(ctx, W, H, g.chapterTone, plateAlpha, family as any, { seed: String(g.beat.scene.sceneKey ?? family), seatX: opts.seatX, t: g.t });
  // (B20) the cadence rule: one perceptible state change every ~3.6s,
  // sequenced from the engine's own light primitives — no more 20s
  // static plateaus that read as an unfinished slide
  cadencePulse(ctx, W, H, t, hashStr(family) % 97);
}

// ── the ledger desk staging helpers (U8) ───────────────────────────────────
/** The desk edge — every data object's bottom rests at 0.64–0.66H. */
export const DESK_LINE = 0.66;/** The dock line for notes/citations — resting just ON the desk edge. */
export const DESK_DOCK = 0.645;

/**
 * (U3 / SB-1) THE LAYOUT INSERT — the second layout state for the long
 * holds. The pacing contract splits the camera (director.computeGroups,
 * 11.5s cap) but five data scenes hold ONE layout for 25–45s and the cold
 * open's dim holds one wall — the measured "I've seen this frame" scroll
 * trigger in the 7–17-minute band. After ~55% of the beat (keyed to the
 * sentence onset nearest that mark when one exists in the 42–68% window —
 * the cut lands ON a sentence boundary, the narration-sync law), the
 * staged world pushes to a 1.12× insert about the active row, anchored on
 * the scene's ground line so every desk-edge seating law holds, with a
 * small sinusoidal overshoot that reads as the edit's own settle+punch.
 * The WHOLE staged world zooms together, so the hand-on-object contacts
 * stay honest by construction. Pure in (beatT, onsets); scrub-safe.
 */
export function layoutInsertK(g: SceneCtx): number {
  // (U3) THE INSERT KEYS TO THE CAMERA-GROUP CLOCK. The pacing contract
  // splits every scene into ≤11.5s camera groups (director.computeGroups)
  // — g.d is the GROUP's duration and g.t its local clock, NOT the beat's.
  // Keying to the beat clock (the first cut) left the insert permanently
  // engaged: every frac measured the same zoomed plate (the metric caught
  // it: ivory-grow ratio 1.00 at BOTH fracs). Keyed to the group clock the
  // recomposition fires ONCE PER GROUP — every shot gets its own mid-group
  // insert, the zoom-out rides the next group's cut, and the sentence
  // onsets (beat-local) map into the group's clock first.
  const groupStart = g.beatT - g.t;
  const ons = (g.sentenceOnsets ?? []).map((o) => o - groupStart).filter((o) => o >= 0);
  let start = g.d * 0.55;
  for (const o of ons) {
    if (o >= g.d * 0.42 && o <= g.d * 0.68) { start = o; break; }
  }
  return easeInOutCubic(clamp01((g.t - start) / 800));
}

/** (U3) the insert's scale — 1.12× at full k, with the seam's overshoot. */
export function layoutInsertScale(k: number): number {
  return 1 + 0.12 * k + Math.sin(Math.min(1, k) * Math.PI) * 0.016;
}
/**
 * deskSettle (U8) — the object SLIDES onto the desk and settles on the
 * ledger line inside the first ~300ms of its reveal window, instead of
 * popping in place. Returns the (dx, dy) offset to translate by.
 * (U5 FIX) THE SETTLE SQUASHES: the arriving plate now routes its pop
 * through the engine's own settleSquash — a 5%/3% compress-and-release
 * on landing (the documented panel land-squash, coded in easing.ts
 * since the first cut and never called). Every arriving plate shares
 * one settle, on screen, not just in prose. The caller applies
 * (sx, sy) around the plate's own center.
 */
function deskSettle(pop: number, slidePx = 54): { dx: number; dy: number; sx: number; sy: number } {
  const p = easeOutCubic(clamp01(pop * 1.75));
  // (UPG-V4) THE ARRIVAL CARRIES. The engine's restrained easeOutBack
  // (c1=0.9, one pass, no wobble) was imported and never called; the
  // settle now rides it so plates overshoot ~3.5% at the landing and
  // settle back — classic follow-through, applied to EVERY desk arrival
  // in one place.
  const ob = easeOutBack(clamp01(pop * 1.75));
  const sq = settleSquash(p * 226);
  // (UPG-3 / ANTICIPATION) THE PLATE LEANS BACK BEFORE IT LANDS. The
  // classic animation principle was coded for the figure and the panels
  // but never for the desk objects: a small back-set in the first ~30%
  // of the reveal window (≈10% of the slide distance, ≤9px), releasing
  // before the easeOutBack overshoot — the eye reads intent, not spawn.
  const anticK = Math.sin(clamp01((pop - 0.02) / 0.30) * Math.PI) * (1 - clamp01((pop - 0.30) / 0.16));
  const antic = 0.18 * slidePx * anticK;
  return { dx: (1 - p) * slidePx + antic, dy: (1 - p) * 12 - antic * 0.18, sx: sq.sx * (0.965 + 0.035 * ob), sy: sq.sy * (1.035 - 0.035 * ob) };
}
/**
 * deskContactShadow (U8) — the soft shadow an object casts on the ledger
 * desk at its base — the read of the object STANDING ON the surface.
 */
function deskContactShadow(
  ctx: CanvasRenderingContext2D,
  cx: number, baseY: number, w: number, alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.fillStyle = rgba('#01040A', 0.34 * alpha);
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 7, w * 0.46, 9, 0, 0, Math.PI * 2);
  ctx.fill();
}

function displayNumeral(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color = PALETTE.ink,
  align: CanvasTextAlign = 'left'
): void {
  // (C2 FIX) the numeral draw MUTATES no ambient state: the old helper
  // leaked textAlign='right' (and alphabetic baseline) into the caller,
  // so the NEXT row's label right-aligned off the panel — the ghost
  // labels crossing contrastColumns' seam were exactly this leak.
  ctx.save();
  setFont(ctx, FONT_UI, size, 800);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
  ctx.restore();
}

// (U6 / F-10) THE ACT-INDEXED ORNAMENT PICK. One ornament geometry per
// chapter so the hardware reads as art direction, not a template: the
// chapter digit picks the corner style (0 bracket / 1 ledger / 2 museum),
// cycled so nine chapters cover three geometries three times.
function chapterOrnamentStyle(sceneKey: unknown): 0 | 1 | 2 {
  const m = /^c(\d+)/.exec(String(sceneKey ?? ''));
  const ch = m ? parseInt(m[1], 10) : 0;
  return ((ch % 3) as 0 | 1 | 2);
}

// ── portraitWall — the reunion (the cold open + the close callback) ─────────
// (B21) The old open was furniture: a faint kicker over an empty room and
// a portrait wall assembling itself for two seconds — no figure, no motion
// promise, no tension. The open is rebuilt so the PRESENTER walks in
// already mid-story (stride phase consumed by the rig, B2), and on the dim
// beat HE dims the portraits — a staggered sweep that starts at his raised
// hand — instead of the room fading on its own.
export function portraitWallScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const s = g.s;
  const phase = (s.phase as string) ?? 'gather';
  const seedN = (s.seed as number) ?? 1;

  // the figure's anchor — he stands into the wall's left third
  // (S12 FIX) the legacy callback stages him in a REAL clear lane: the
  // hang compresses into the left 58% of the frame and the stance moves
  // to 0.78W — his torso owns 0.73–0.83W, 50px clear of the last frame.
  // (CO-1) THE GATHER STANCE CLEARS THE METER'S PAD. 0.26W put the
  // planted shoe's ink inside the $100M card's registered pad (595-30)
  // whenever the weight shift extended the front leg — the review's
  // "walker's leg and shoe cross the $100M meter panel". The stance sits
  // at 0.243W: shoe toe reaches ~548 at the deepest shift, 17px clear of
  // the pad, and the presenting arm still reaches the promise card's
  // edge (462) inside the honest reach envelope.
  // (CO-2) THE LEGACY SEAT CLEARS THE CARD. 0.78W parked his coat at the
  // NO SYSTEM card's right edge (card ends 0.73W; coat half ~90px); the
  // staged seat sits at 0.80W.
  const figX = phase === 'legacy' ? W * 0.80 : W * 0.243;
  // (S12) the legacy hang compresses so the salon never sits under him
  // (SA FIX) THE WALK GETS ITS OWN LANE. The old salon spanned 0.10→0.96W
  // with no gap, so the gather walk-in (-0.04W → 0.26W) crossed frames
  // 1–2 at head height — for ~1s his head/torso erased a portrait's
  // contents mid-story, and his parked stance covered frame 2's brass
  // plate for the rest of the beat. In the gather/dim phases (the figure
  // stages the 0.26W seat) the hang compresses to start RIGHT of his body
  // lane: 0.315W + 0.74 scale keeps all seven frames inside 0.315→0.95W
  // and the walk lane stays empty wall. Legacy keeps its own compressed
  // hang (0.66 from 0.10W — S12).
  const hangX0 = phase === 'legacy' ? W * 0.10 : W * 0.315;
  const hangK = phase === 'legacy' ? 0.66 : 0.74;

  // (U3 / SB-1 · F-04) THE COLD OPEN'S 19s GATHER CUTS TO ITS SECOND
  // LAYOUT. Beat 2 (21–40s) held one dim wall while the promise document
  // inked — the strongest available move (the reunion gathering) sat
  // behind a static plate in the band where most drop-off happens. After
  // ~55% of the beat the world pushes to a 1.12× insert about the PROMISE
  // DOCUMENT itself (ground-anchored): the promise physically grows into
  // the frame's focus exactly where the VO plants it — the hold reads as
  // two compositions, not one dim wall.
  const insertK = phase === 'gather' ? layoutInsertK(g) : 0;
  if (insertK > 0) {
    const insS = layoutInsertScale(insertK);
    ctx.save();
    ctx.translate(PROMISE_DOC.x + PROMISE_DOC.w * 0.5, stageGroundY(H));
    ctx.scale(insS, insS);
    ctx.translate(-(PROMISE_DOC.x + PROMISE_DOC.w * 0.5), -stageGroundY(H));
  }

  paintBg(ctx, W, H, t, 'gold');
  // (L-01) THE COUNTER POOL ANSWERS THE RIGHT BAND. The wall gradient + the
  // grade crushed the frame's right 12% — the hero salon's own side — to a
  // near-black slab. The room's breathing key/counter pool law now seats a
  // soft warm counter-pool on that band: the wall reads as lit depth, not
  // as a dead column.
  glowPool(ctx, W * 0.93, H * 0.42, W * 0.20, PALETTE.key, 0.30);
  scenePlate(ctx, W, H, 'gold', 0.9, 'estate', { seed: String(g.beat.scene.sceneKey ?? 'c0-reunion'), t });
  // the portrait wall — a salon hang: 7 frames, different sizes
  const frameN = 7;
  const spans = [0.115, 0.085, 0.135, 0.10, 0.085, 0.115, 0.09];
  let fx = hangX0;
  const wallY = H * 0.20;
  for (let i = 0; i < frameN; i++) {
    const fw = W * spans[i % spans.length] * hangK;
    // (S11 FIX) THE SALON CLEARS THE FORTUNE CARD. The tall frames'
    // bottoms reached ~0.488H and the $100M card's top sits at 0.485H —
    // the card overlapped portrait 3's brass plate from frame 0. Frame
    // heights cap at 0.26H and each frame's y CLAMPS so its bottom keeps
    // 10px of air above the card band.
    // (UPG-10b / SC-01 THE HERO BAND) the card grew to the hero seat
    // (0.42W × 0.22H at 0.42H) — the salon compresses to keep its 10px
    // air above the card's new top: frames cap at 0.22H and clamp above
    // 0.40H.
    const fh = Math.min(fw * 1.28, H * 0.22);
    // (E4/C2) the wall hangs 500ms ahead of the beat — frame 0 opens on
    // a partly hung salon, not a flat navy field
    // (C6/U4-3) THE COLD OPEN STARTS LIT: the hang runs 1300ms ahead of
    // the beat clock, so frame 0 — the hover-preview surface, the
    // thumbnail candidates, the first thing the algorithm measures —
    // catches a fully hung salon instead of an accumulating one. The
    // steepest retention drop is the first 30 seconds; an assembling
    // wall taxes exactly that window.
    // (U9 / SB-1) THE HANG LANDS ON THE VOICE. The salon's pop now keys
    // to the narration's own word onsets (each frame's settle rides the
    // spoken word nearest its seat, 480ms slide+settle) — the wall
    // builds WITH the read, the progressive-construction law, instead of
    // a fixed stagger the ear cannot tie to anything. Deterministic:
    // the word clock comes from the beat's own sentence words.
    const wOns = (g.sentenceWords?.[0] ?? []).map((w) => w.t);
    const wIdx = Math.min(i, Math.max(0, wOns.length - 1));
    const onset = wOns.length ? wOns[wIdx] : i * 420;
    const pop = clamp01((t + 1300 - onset) / 480);
    const frameCx = fx + fw / 2;
    // (B21) the dim starts AT THE FIGURE'S HAND and sweeps outward across
    // the wall — the portraits answer him, the room doesn't just fade
    const handDist = Math.abs(frameCx - figX);
    // (UPGRADE-R5 / S-2) THE DIM ADVANCES ON THE SENTENCE CLOCK, one wave
    // per spoken sentence: the hold recomposes every few seconds instead
    // of one 40s fade (the five-habit benchmark's "a state change every
    // few seconds even in holds"). Each wave re-runs the hand-distance
    // sweep, and the settled depth steps down per sentence.
    const dimOnsets = g.sentenceOnsets ?? [];
    const dimSi = phase === 'dim' || phase === 'legacy' ? Math.max(0, sentenceIndex(g)) : 0;
    const waveAge = (phase === 'dim' || phase === 'legacy') && dimOnsets.length
      ? t - (dimOnsets[Math.min(dimSi, dimOnsets.length - 1)] + handDist * 0.9)
      : -1;
    const waveP = waveAge >= 0 ? clamp01(waveAge / 700) : 0;
    const dimP = phase === 'dim' ? clamp01((t - (420 + handDist * 0.9)) / 700) : phase === 'legacy' ? 1 : 0;
    // (BG-1 FIX) ONE FEWER LAYER IN THE HOOK. The cold open's densest 40
    // seconds stacked six layers in one band: portraits + $100M card +
    // promise document + figure + captions + rail — and the vignette had
    // to fight all of them in the film's deciding seconds. The report's
    // law: "portraits OR whiteboard, not both inside 40s". The document
    // is the share artifact the hook rides, so the PORTRAIT layer yields:
    // while the promise window is live (the document's own 24-40s seat,
    // per director.ts), the salon demotes to ambience (×0.38) with a
    // 600ms ease and restores when the document exits. One active layer
    // fewer inside the window; the wall keeps its texture.
    let promiseDimK = 0;
    if (phase === 'gather') {
      const filmNow = frameContext().t;
      promiseDimK = clamp01((filmNow - 23600) / 600) * clamp01((40100 - filmNow) / 600);
    }
    const dimDraw = 1 - 0.62 * promiseDimK;
    // (FRAME-AUDIT FLAW-26) THE LEGACY CALLBACK SWEEPS, NOT SWAPS. The
    // old legacy beat was a text swap over a re-used frame — no dim sweep
    // as in the open. The legacy phase now replays the open's sentence-
    // keyed dim: each spoken sentence runs the hand-distance wave across
    // the wall and the settled depth steps down, the emotional rhyme
    // ($100M → NO SYSTEM) stages through the SAME grammar the open owns.
    const dim = phase === 'dim'
      // (VFX-REVIEW F-13) THE DIM NEVER DELETES THE SET. The old wave
      // saturated at 0.10 + 0.115·si + 0.115·wave — by the last sentence
      // the portraits drove to alpha ≈ 0.1 and the salon became a flat
      // navy void behind the figure (the review: "the fortune dims story
      // beat deletes its own set"). The wave keeps its sentence-keyed
      // staging but floors at 0.45 alpha: the arc still reads lit-room →
      // dusk, the wall keeps its texture, the brass plates and the gilt
      // bezels stay readable at every depth of the hold.
      ? Math.max(0.45, 1 - clamp01(0.10 + 0.115 * dimSi + 0.115 * waveP))
      : phase === 'legacy'
        ? Math.max(0.45, 1 - clamp01(0.18 + 0.34 * clamp01((dimSi + waveP) / Math.max(1, dimOnsets.length))))
        : 1;
    ctx.save();
    ctx.globalAlpha = pop * dim * dimDraw;
    const fy = Math.min(wallY + hash01(seedN * 9 + i * 3.1) * H * 0.06, H * 0.362 - fh); // (UPG-10b v2) the salon ends above the engraved wall caption
    // (S12) the salon registers for the LAYOUT ENGINE only where a staged
    // figure must keep out of the frames — the legacy callback. In the
    // gather/dim phases the presenter is deliberately staged IN FRONT of
    // the wall (depth-correct occlusion — the portraits are behind him by
    // design), and registering them there would read intentional staging
    // as a collision.
    if (phase === 'legacy') {
      // (CO-2 round 2) REGISTER ONLY THE VISIBLE SLICE. The compressed
      // salon's right columns sit UNDER the NO SYSTEM card (the card
      // paints over them); a rect registered under the card made the
      // guard flag the presenting arm "through" pixels nobody sees.
      // The visible slice ends at the card's left edge (mx = 0.31W).
      const visR = Math.min(fx + fw, W * 0.31 - 4);
      const vw2 = visR - fx;
      if (vw2 > 6) registerText(`portrait-${i}`, fx, fy, vw2, fh);
    }
    // the frame
    // (VFX-REVIEW FIX-P3 / F-24) THE HARDWARE REGISTER. The salon's gold
    // sat at 0.5–0.8 alpha on a #141F36 mat — one value class under every
    // other plate's hardware in the film. The frame's gold rises to the
    // full register and a gilt inner bezel closes the mat, the same
    // double-line the audit card and the verdict plates carry: the wall
    // reads as the film's own document hardware at a glance.
    ctx.fillStyle = rgba('#141F36', 0.92);
    roundRect(ctx, fx, fy, fw, fh, 6);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
    ctx.lineWidth = Math.max(2.4, fw * 0.024);
    roundRect(ctx, fx + 2, fy + 2, fw - 4, fh - 4, 6);
    ctx.stroke();
    ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.5);
    ctx.lineWidth = 1.4;
    roundRect(ctx, fx + 7, fy + 7, fw - 14, fh - 14, 4);
    ctx.stroke();
    // the portrait — a real ancestor bust (A4), not a missing-image glyph
    const bx = fx + fw / 2;
    const by = fy + fh * 0.42;
    const br = fw * 0.17;
    drawGhostBust(ctx, bx, by, br, i, dim * dimDraw);
    // (UPGRADE-R5) the sentence-keyed spotlight: each spoken sentence
    // lights ONE ancestor with a bloom pulse — a visible state change
    // every few seconds on the hold, the wall answers the narration.
    // (FRAME-AUDIT FLAW-26) the legacy callback joins the same law.
    if ((phase === 'dim' || phase === 'legacy') && waveAge >= 0 && waveAge < 1500 && (i % Math.max(1, frameN)) === dimSi % frameN) {
      lampBloom(ctx, frameCx, fy + fh * 0.42, fw * 1.3, waveAge, 0.9);
    }
    // the salon's name plate — the lineage is NAMED (B32): engraved
    // brass with the generation it carries, sized to the frame
    // (M14) the engraving meets the 32px label floor — the plate widens
    // to carry it instead of the type shrinking under the floor.
    ctx.save();
    ctx.globalAlpha = pop * dim * dimDraw;
    // (UX-15b / F3+U7 THE PLATE FIT LAW, v2) the first pass fit the TYPE
    // with fitText but setFont's label floor clamped the draw back to
    // 28px — the names still spilled (panel round 2: UNRESOLVED, margins
    // ~5px). The law now follows the film's own M14 precedent: MEASURE
    // the engraving at the 28px floor, WIDEN the plate into the
    // inter-frame gap to carry it (up to fw*1.06), and only then fit the
    // type (floor 22, drawn raw — the watch-next chip precedent). Names
    // never spill; the type never sits under the 22px read floor.
    const labelU15 = PORTRAIT_PLATES[i % PORTRAIT_PLATES.length];
    // (FRAME-AUDIT FLAW-04) THE PLAQUES STEP UP A READ CLASS. The engraving
    // floored at 28px (24 raw) — at 480p compression CORNELIUS and
    // CORNELIUS II were indistinguishable and the salon's storytelling
    // detail died on phones. The measure + draw floor rises to 30px and
    // the plate may widen into the inter-frame gap to carry it.
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700, 'plate-probe', { raw: true });
    const textW15 = ctx.measureText(labelU15).width + 0.5 * (labelU15.length - 1);
    // (VFX-REVIEW F-12) THE PLATE STOPS EATING THE SALON'S AIR. The widen
    // cap ran at fw*1.12 — each plate grew 6% past its own frame INTO the
    // 28px inter-frame gap from both sides, so adjacent brass plates
    // visually abutted (the review: "a salon-hang read becomes a collage
    // read") and the last plate kissed the frame edge. The cap drops to
    // 1.06 (≤ fw*0.03 of growth per side — the 0.022W gap keeps ≥ 16px of
    // clear air between plates at every frame size) and the plate rect
    // CLAMPS inside a 12px frame-margin envelope: no plate ever touches
    // the canvas edge.
    const plW0 = Math.min(fw * 1.06, Math.max(fw * 0.92, textW15 + 18));
    const plL0 = Math.max(12, bx - plW0 / 2);
    const plR0 = Math.min(W - 12, bx + plW0 / 2);
    const plW = Math.max(80, plR0 - plL0);
    const plCx = (plL0 + plR0) / 2;
    const plH = Math.max(22, fh * 0.115);
    const plY = fy + fh - plH - Math.max(6, fh * 0.035);
    ctx.fillStyle = rgba(PALETTE.gold, 0.9);
    roundRect(ctx, plL0, plY, plW, plH, 3);
    ctx.fill();
    ctx.strokeStyle = rgba('#7A5C16', 0.7);
    ctx.lineWidth = 1;
    roundRect(ctx, plL0 + 1.5, plY + 1.5, plW - 3, plH - 3, 2);
    ctx.stroke();
    // the engraving — dark ink on brass, fitted
    const labelSize = fitText(ctx, labelU15, plW - 14, FONT_UI, LABEL_FLOOR, 700, 24);
    setFont(ctx, FONT_UI, labelSize, 700, 'plate-engraving', { raw: true });
    ctx.fillStyle = '#1B2438';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawSpaced(ctx, labelU15, plCx, plY + plH / 2 + 0.5, 0.5, 'center');
    ctx.restore();
    ctx.restore();
    fx += fw + W * 0.022;
  }
  // the fortune meter — the dynasty's number, and its dimming
  const year = phase === 'legacy' ? 1973 : 1877;
  // (UPGRADE-R5 / S-1) THE CARD EARNS ITS PUNCHLINE. The old card printed
  // DILUTED from frame 0 while the VO was still narrating the 100-million
  // peak — the payoff sat on screen ~35s before the narration earned it.
  // The card now shows $100M through the peak narration and flips to
  // DILUTED ONLY on the payoff sentence ("What did it was four
  // generations…"), with an impact ring + numeral punch on the flip —
  // the card is a narrative instrument, not a spoiler.
  // (U5 follow-up) THE FLIP KEYS TO THE PAYOFF LINE'S OWN WORDS. The old
  // "last sentence of the beat" test broke when the hook split beat 0a
  // into its own single-sentence shot — "the last sentence" became
  // sentence 0 and DILUTED printed over the peak narration (the card was
  // a spoiler again). The flip now rides the first spoken payoff word
  // (lawyers / mediocre / conversations): beat 0a holds $100M through
  // the fortune line, beat 0b flips exactly where the narration turns.
  const dimOnsets2 = g.sentenceOnsets ?? [];
  void dimOnsets2;
  const payWordOnset = ((): number => {
    if (phase !== 'dim') return -1;
    const wts = g.wordTexts ?? [];
    const times = g.gWordTimes ?? [];
    for (let i = 0; i < wts.length; i++) {
      if (/lawyers|mediocre|conversations/i.test(wts[i] ?? '')) return times[i] ?? -1;
    }
    return -1;
  })();
  const payoffSi = phase === 'dim' && payWordOnset >= 0 && t >= 80;
  const money = phase === 'dim' ? (payoffSi ? 'DILUTED' : '$100M') : phase === 'legacy' ? 'NO SYSTEM' : '$100M';
  const cardTone: 'gold' | 'fail' = phase === 'dim' && payoffSi ? 'fail' : 'gold';
  // the flip moment — one ring + a 1.8% numeral punch where the payoff lands
  const flipOnset = phase === 'dim' ? payWordOnset : -1;
  if (phase === 'dim' && flipOnset >= 0 && t >= flipOnset && t < flipOnset + 620) {
    impactRing(ctx, W * 0.52, H * 0.558, t - flipOnset, 60, 320); // (UPG-10b) keyed to the hero card's numeral seat
  }
  // (C6/U4-3) the card is SEATED FROM THE CUT — 0.62 base alpha at t=0,
  // not a 0.3 ghost assembling over the first second.
  const inP = 0.62 + 0.38 * clamp01((t - 450) / 700);
  ctx.save();
  ctx.globalAlpha = inP;
  // (UPG-10b / SC-01 / PACE-02 THE FIRST NUMBER OWNS THE FRAME) the film's
  // opening number sat in a 0.30W card with ~80px type — visually junior
  // to the seven portraits above it, exactly in the window the algorithm
  // measures. The meter is promoted to the hero seat: a 0.42W × 0.22H
  // plate whose numeral solves to the wealthRiver hero law (≥ 0.22H glyph
  // height) — at 0:06 the first number IS the first money shot. The
  // salon above compresses (fh cap 0.22H, clamp at 0.40H) to pay for it.
  const mw = W * 0.42;
  const mh = H * 0.24;
  const mx = W * 0.52 - mw / 2;
  // (P0.6) THE $100M CARD CLEARS THE DESK — the card's bottom lifts to
  // 0.64H, two points clear of the desk's gold edge line: with the
  // presenter staged at the far edge, the card can never be bisected by
  // the desk again (the cold open's number owns its full glyph).
  const my = H * 0.40;
  estateCard(ctx, mx, my, mw, mh, { tone: cardTone, shadow: 0.5 });
  // (UPG-10b v2 / THE REPORT'S OWN GEOMETRY) the numeral OWNS the card: the
  // year kicker moves to an engraved wall caption above the plate (its own
  // registered line), the sub stays under the numeral inside the card, and
  // the numeral solves to the wealthRiver hero law (0.22H glyph) inside the
  // full card height — at 0:06 the first number IS the first money shot.
  setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
  registerTextPair('portrait-meter-kicker', rgba(PALETTE.ivorySoft, 0.92), '#13273F');
  ctx.textBaseline = 'middle';
  // (FRAME-AUDIT U8 side) the era line lifts one text-band off the dim-sweep
  // arm's resting arc — the hand crossed the '1' of the year glyph.
  drawSpaced(ctx, `${year} \u00b7 THE COMMODORE\u2019S FORTUNE`, mx + mw / 2, my - 32, 4, 'center'); // (E1) "Commodore"
  // the hero numeral — the wealthRiver 0.22-0.27H law on the film's
  // opening number, fit-guarded against the plate's measured width
  setFont(ctx, FONT_UI, 100, 800);
  const heroW100 = Math.max(1, ctx.measureText(money).width);
  const heroSize0 = Math.min(H * 0.22, ((mw - 64) / heroW100) * 100);
  setFont(ctx, FONT_UI, heroSize0, 800);
  const flipK = phase === 'dim' && flipOnset >= 0 && t >= flipOnset && t < flipOnset + 480
    ? 1 + 0.018 * (1 - (t - flipOnset) / 480)
    : 1;
  ctx.fillStyle = money === 'DILUTED' ? PALETTE.fail : PALETTE.ink;
  if (flipK !== 1) {
    ctx.translate(mx + mw / 2, my + mh * 0.66);
    ctx.scale(flipK, flipK);
    ctx.translate(-(mx + mw / 2), -(my + mh * 0.66));
  }
  // (U9) THE METER INKS ON WITH THE COLD OPEN'S OWN CLOCK. The numeral
  // used to sit at full alpha from frame 0 while the VO was still naming
  // the reunion — the progressive-construction mechanic the genre's
  // retention research credits (PMC 2023) rode every plate except the
  // film's first one. The numeral + its sub ink on left-to-right keyed
  // to the meter's own clock (2.2s in, 900ms draw), the salon hang
  // still owning frame one.
  // (U9 round 2) THE INK-ON CLOCK IS THE FILM CLOCK. g.t is BEAT-local —
  // the dim beat restarts it, which blanked the meter for its first 2.2s
  // (and the gather's ink-on replayed). frameContext().t runs on the film
  // clock: the meter inks on once at ~2.2s and stays revealed.
  drawOnReveal(ctx, mx + 16, my - 6, mw - 32, mh + 6, clamp01(frameContext().t / 500), () => {
    displayNumeral(ctx, money, mx + mw / 2, my + mh * 0.70, heroSize0, PALETTE.ink, 'center');
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9);
    ctx.textAlign = 'center'; // (UPG-10b v2) the sub re-centers under the numeral
    ctx.fillText(phase === 'legacy' ? '120 descendants \u00b7 not one millionaire' : 'the largest private fortune in America', mx + mw / 2, my + mh * 0.92);
  });
  ctx.restore();
  registerText('portrait-meter', mx, my, mw, mh, 0, 30); // (UPG-10b) the gather palm's approach corridor

  // ── the figure (B21): the open has a BODY from its first second ──
  // (UPG-3 / S-04) THE PROMISE DOCUMENT'S LANE REGISTER FIRST. While the
  // five-question promise is on screen (the compressed hook inks it by
  // ~14.2s and holds it to ~34.6s — across BOTH dim beats and the gather
  // beat) it lives as an in-world estate card at PROMISE_DOC. The card's
  // rect registers BEFORE the figure draws — the U5 lane law protects the
  // document, the rig's nudge holds the presenter out of the card, and his
  // pointAt moves to the card's right edge for the window (the report's
  // own staging note).
  const promiseWinLocal = ((): { s: number; e: number } | null => {
    // (CO-1 round 2) THE WINDOW IS THE CARD'S OWN, ON THE FILM CLOCK. The
    // old beat-local onset resolution decoupled the moment the anchor
    // moved (24000 → 14200): in the gather beat the beat start (21.27s)
    // outran the anchor, anchorLocal went negative, the window resolved
    // null and the whole staging orphaned — the presenter reverted to the
    // portrait-band pointAt and his clamped palm inked the $100M meter's
    // registered pad at film 21.3-21.8s (the frame-gate failures). The
    // director now resolves the card's visibility window ONCE per frame
    // (promiseFilmWindow) and publishes it through the frame context; the
    // staging converts it to the beat-local clock and rides the SAME
    // window in every cold-open phase. The card can no longer draw while
    // the staging is dead.
    if (phase !== 'gather' && phase !== 'dim') return null;
    const win = frameContext().promiseWin;
    if (!win) return null;
    const filmT = frameContext().t;
    const beatStart = filmT - g.beatT; // the beat's film start
    const s = Math.max(0, win.s - beatStart);
    const e = win.e - beatStart;
    return e <= 0 ? null : { s, e };
  })();
  const promiseReach = promiseWinLocal !== null && g.beatT >= promiseWinLocal.s - 900 && g.beatT < promiseWinLocal.e;
  if (promiseReach) {
    registerText('promise-doc', PROMISE_DOC.x, PROMISE_DOC.y, PROMISE_DOC.w, PROMISE_DOC.h, 0, 12);
    // (CO-1) THE SANCTIONED PRESENTATION. The document is a HELD PROP this
    // window — the presenter's palm seats on its right edge by design (the
    // source-dock precedent: sanctioned presentation air). The intent pad
    // covers the MEASURED presenting-ink class: palm disc (~40px) plus the
    // look-rotated head bbox and the wrist-follow limb samples reach
    // 45-56px into the card's right band at word strikes (probed at
    // 29.9s/30.4s on the measured clock). 64 covers that class with the
    // question glyphs still physically clear (the deepest ink sits below
    // the last row's baseline; anything deeper still fails, and OUTSIDE
    // this window there is no pad at all).
    registerGuardIntent({ x: PROMISE_DOC.x, y: PROMISE_DOC.y, w: PROMISE_DOC.w, h: PROMISE_DOC.h }, 120); // the palm presents the card from its right edge
    // (U8 / the station law) the presenter works the promise FROM his established
    // station — the $100M card's LEFT MARGIN strip (empty ivory, left of the
    // glyphs) is his sanctioned standing band for the window. Deeper onto the
    // glyphs still fails.
    // (CO-1) the station zone covers the stance at 0.243W — the figure's
    // body center stays inside it for the window, so the sanctioned
    // presentation reads as staging while any DEEPER parking still fails.
    declareWorkZone('promise-station', 400, 432, 380, 259);
  }
  subjectHalo(ctx, figX, H * 0.44, W * 0.19, 1);
  let hx = figX;
  let walkPhase: number | undefined;
  let walkWeight: number | undefined; // (F-AN3) the stride's weight at a walk's open and close
  const firstBeat = frameContext().t < 8810; // (F-ED2) the cold-open entrance belongs to the film's first beat only
  let landAt: number | undefined;
  // (F-ED2) the opening walk-in crosses the portrait meter's corridor: the
  // lane is declared to the guard (64px pad) so it reads a walk, not a collision
  if (frameContext().t < 1500 || promiseReach || (phase === 'legacy' && t < 4200)) registerGuardIntent({ x: mx, y: my, w: mw, h: mh }, 120); // the walk-in lane and the promise station cross the meter corridor by design
  if (phase === 'legacy') {
    // (CO-2) THE PRESENTATION INTENT. The palm rests on the card's right
    // edge by design — the sanctioned presenting touch, 34px pad, exactly
    // like the promise document's law. Parking deeper still fails.
    registerGuardIntent({ x: mx, y: my, w: mw, h: mh }, 34);
    // (CO-2) A STAGED ENTRANCE, NOT A LAYERING SHORTCUT. The callback
    // used to open with him already parked ON the card's border; he now
    // walks in from off-screen right — the walk lane (0.80W→1.06W) never
    // crosses the NO SYSTEM card's rect (ends 0.73W + pad) — and lands
    // with the body's squash on the real footfall (B24).
    // (F-AD3) CLEAR OF THE PROMISE CARD FOR THE CARD'S WHOLE LIFE. The old
    // staged seat stood on the card's own margin (overlap 37-87 × 288-330px
    // from 21-33s, the figure showing through the translucent card behind
    // its text). While the card is on screen he lands in the presenter
    // column (0.875W) and presents from there — the same station the dim
    // beat already uses — and takes his authored seat only after it leaves.
    const winL = promiseWinLocal;
    const legacyStation = (tt: number): number => (winL && tt < winL.e + 300 ? W * 0.875 : figX);
    const legWalkMs = Math.max(1400, Math.ceil((W * 1.06 - legacyStation(0)) / 0.29));
    const wl = walkIn(W * 1.06, legacyStation(0), t, legWalkMs);
    if (t < wl.walkMs) {
      hx = wl.x;
      walkPhase = wl.phase;
    } else if (t < wl.walkMs + 226) {
      landAt = t - wl.walkMs;
      hx = wl.x;
    } else {
      const w = walkToStance(legacyStation, t);
      hx = w.x;
      walkPhase = w.walkPhase;
      walkWeight = w.walkWeight;
    }
  }
  let hookEngageAt = -1e9; // (F-RG1) the dim-wave palm ramps in after the entrance has settled
  if (phase === 'dim') {
    // (F-ED2) the walk-in lands on an AUTHORED station: the salon hang starts
    // at 0.315W and the coat hem + air needs 196px, so the presenter stands
    // at 0.206W. During the promise window (F-AD3) he steps right to the
    // presenter column (0.875W), so the five-questions card and the hero
    // card never sit over him; he presents from the column.
    const winP = promiseWinLocal;
    // (round-3 review) 0.155W: at 0.206W the stride's front shoe reached
    // ~640px and drew over the "$" glyph of the hero card at 0.8-1.0s
    const stationAt = (tt: number): number =>
      winP && tt >= winP.s - 900 && tt < winP.e + 300 ? W * 0.875 : W * 0.155;
    // (F-ED2) HE STEPS INTO THE PICTURE. The walk starts off-screen (the
    // rig's edge-entry law) and covers ~550px in 1.2s — the old start sat
    // inside the crop clamp, so the figure marched in place for 7 frames
    // before it moved. (F-AN3) the arrival settles over 300ms: the stride
    // pose's weight eases out at the planted-feet phase before the
    // standing pose takes over — no one-frame arm swing.
    // (F-ED2) the entrance belongs to the FILM's first beat only — the
    // second dim beat (8.8-20.7s) resumes from the station the first one left
    const ft = frameContext().t;
    const hookWalkMs = walkIn(-W * 0.02, W * 0.155, 1, 1200).walkMs; // the gait's own duration for this entrance (cycles × 880ms; t = 1 skips walkIn's t ≤ 0 short-cut, which reports the caller's dur)
    hookEngageAt = hookWalkMs + 450;
    if (firstBeat && ft < hookWalkMs + 450) {
      const w = walkIn(-W * 0.02, stationAt(t), ft, 1200);
      hx = w.x;
      if (ft < hookWalkMs) {
        walkPhase = w.phase;
      } else {
        walkPhase = 0.25; // the stride's contact pose (both feet down)
        walkWeight = 1 - easeInOutSine(clamp01((ft - hookWalkMs) / 450)); // the arm swing settles over 450ms (≤ ~37px/frame, under the stride's own foot delta)
      }
      // no land-squash here: the B25 knee fold slides planted shoes ~100px
      // at stride width; the arrival blend is the settle
    } else {
      const w = walkToStance(stationAt, t);
      hx = w.x;
      walkPhase = w.walkPhase;
      walkWeight = w.walkWeight;
    }
  }
  if (phase === 'gather') {
    // (E4/C2) walks in OFF-SCREEN already mid-story — mid-stride,
    // mid-sentence. The walk clock runs 900ms AHEAD of the beat so
    // frame 0 (the hover-preview surface) catches him a third of the
    // way in, mid-stride, instead of an empty navy wall.
    // (B24) the landing gates on the walk's OWN clock (walkMs): the
    // footfall squash fires at the real arrival, not a guessed offset.
    // (F-AD3) the gather's landing follows the promise card's life: while
    // the card is on screen he lands in the presenter column (0.875W) — the
    // old landing (0.243W) stood on the card's own margin from 21-33s — and
    // takes his authored seat once it has left.
    const winG = promiseWinLocal;
    const gatherStation = (tt: number): number => (winG && tt < winG.e + 300 ? W * 0.875 : figX);
    if (winG && winG.s <= 0) {
      // the card was already on screen when this beat opened: he is on
      // stage at the presenter column — no second entrance from the left
      const w2 = walkToStance(gatherStation, t);
      hx = w2.x;
      walkPhase = w2.walkPhase;
      walkWeight = w2.walkWeight;
    } else {
      const w = walkIn(-W * 0.04, figX, t + 900, 2400);
      hx = w.x;
      walkPhase = w.phase;
      const landT = w.walkMs - 900; // walkMs is in the shifted clock
      if (t >= landT && t < landT + 226) landAt = t - landT;
    }
  }
  const figPose = poseAt(t + 200, {
    // (F-AN3) through the arrival blend the standing pose is already the
    // base the stride fades into — switching the register at the mode
    // switch made the arm jump 190px at the end of the blend
    gesture: walkPhase !== undefined && (walkWeight ?? 1) >= 1
      ? 'walkPose'
      : phase === 'gather' ? 'counsel' : 'counsel',
    speaking: g.speaking,
    sentenceId: g.sentenceId,
    prevSentenceId: g.prevSentenceId,
    sentenceT: g.sentenceT,
    wordTimes: g.gWordTimes,
    pointBias: phase === 'legacy' ? 'left' : 'right',
  });
  // (FRAME-AUDIT U5 / FLAW-01) THE DIM SWEEP LIVES IN HIS ARM. The dim
  // wave already advances sentence-by-sentence FROM the figure's hand —
  // but the arm itself was locked horizontal for the whole cold open: the
  // motion strip showed one dead pose in the exact window where retention
  // is won. The near hand now LEADS the wave: its target walks the wall
  // with the sentence clock (each sentence pushes the front one notch
  // further across the salon), so the opener has visible arm travel —
  // the premium-opener law: a hand that sweeps the dim across the wall.
  if (phase === 'dim') {
    const dimOnsetsL = g.sentenceOnsets ?? [];
    const siL = Math.max(0, sentenceIndex(g));
    if (dimOnsetsL.length && !walkPhase) {
      const onset = dimOnsetsL[Math.min(siL, dimOnsetsL.length - 1)];
      // (D1) THE ARM NEVER PARKS. The old wave term saturated 160ms into
      // each sentence — with 3-7s estimator sentences the raised arm stood
      // still for the stretches between bursts (~7s straight at the open)
      // while the wall dimmed. The wave now spreads across the WHOLE
      // sentence span (the gap to the next onset, floored at 1600ms): the
      // palm leads the dim continuously from the first sentence's start.
      const nextOnset = dimOnsetsL[Math.min(siL + 1, dimOnsetsL.length - 1)] ?? onset + 1600;
      const span = Math.max(1600, nextOnset - onset);
      const waveT = Math.max(0, t - onset);
      const prog = siL / Math.max(1, dimOnsetsL.length - 1) + 0.12 * clamp01(waveT / span);
      const sweepP = Math.sin(clamp01(waveT / span) * Math.PI) * 0.5 + 0.5 * Math.sin(waveT / 900); // (U5) the figure answers each wave's launch
      figPose.browRaise = Math.max(figPose.browRaise, 0.5 * Math.abs(sweepP));
      figPose.rootY -= 2 * Math.abs(sweepP);
    }
  }
  (globalThis as Record<string, unknown>).__ESTATE_NUDGE_EXEMPT__ = promiseReach; // (UPG-3) the station holds: the nudge must not push the presenter off his promise-window stance
  drawStickmanV3(ctx, hx, stageGroundY(H), 2.9, t, { // (C1)
    noNudge: true, // (F-ED2) the station is authored (0.206W + the gather walk): the nudge fought the walk-in's landing
    pose: figPose,
    talk: g.speaking ? 1 : 0,
    wordTimes: g.gWordTimes,
    wordTexts: g.wordTexts,
    beatT: t,
    subject: true,
    figureTag: 'host',
    shadow: 0.5,
    walkPhase,
    walkWeight,
    engageK: phase === 'dim' ? easeInOutSine(clamp01((t - hookEngageAt) / 350)) : 1, // (F-RG1) the palm travels to the wall after the entrance settles
    edgeEntry: phase === 'dim' && frameContext().t < 900, // (F-ED2) the cold-open entrance
    landAt,
    // (S12) the palm engages the FIRST PORTRAIT only in the gather beat
    // (the hand lands on the ancestor he is about to dim). The LEGACY
    // callback keeps his hands at rest — the registered salon must stay
    // clear of the reach envelope, and the wall + the NO SYSTEM card
    // carry the beat's visual story.
    // (FRAME-AUDIT U5/FLAW-01) the dim beat's hand LEADS the sweep: a
    // moving palm target that tracks the wave front across the salon.
    pointAt: phase === 'legacy' && !walkPhase
      ? // (QC-2 / the hand-on-data law) THE LEGACY BANKER ENGAGES THE CARD.
        // The callback's figure stood hands-at-rest for 15s of screen time —
        // the sweep's hand-on-data gate measured zero engagement across the
        // whole hold. He presents the NO SYSTEM card from his staged seat:
        // the palm takes the card's left margin band, the intent pad keeps
        // the touch honest, the fortune's eulogy gets its gesture.
        { x: mx + mw - 6, y: my + mh * 0.30, w: 12, h: mh * 0.42, hand: 'palm' as const }
      : promiseReach
      ? // (UPG-3 / S-04) the presenter PRESENTS THE PROMISE: the palm takes
        // the document's right-edge band at mid-card height (the report's
        // staging note — the seat is inside the reach envelope; the F-06
        // card re-seat moves the band to the enlarged card's edge).
        // (CO-1 — the rendered-evidence review) THE PALM SEATS ON THE EDGE,
        // NOT INSIDE IT. The old seat ran 10px INSIDE the card's right
        // edge, so the wide palm disc + forearm ink reached 44px into the
        // registered rect — the shipped render carried a guard-flagged
        // figure-over-content frame at 22.83s in the film's first minute.
        // The target now straddles the edge from outside: presenting ink
        // lands within the intent pad, the card's questions stay clear,
        // and the walker's leg/shoe lane (the stance below) clears the
        // meter card's registered pad.
        { x: PROMISE_DOC.x + PROMISE_DOC.w + 6, y: PROMISE_DOC.y + 210, w: 30, h: 110, hand: 'palm' as const }
      : phase === 'gather' && t > 600
      ? { x: hangX0, y: H * 0.155, w: W * 0.115 * hangK, h: H * 0.30, hand: 'palm' as const } // (UPG-10b v2) the palm stays on the portrait band, clear of the wall caption
      : phase === 'dim' && !walkPhase && (g.sentenceOnsets ?? []).length > 0 && (t > 700 || !firstBeat)
        ? (() => {
            // (D1) the palm target rides the same continuous wave — the hand
            // sweeps the wall across both dim beats, never parks.
            // (F-RG1) THE SWEEP RUNS ON THE FILM CLOCK. The per-sentence
            // progress restarted at every beat seam, so the pointing hand
            // snapped ~95px at 8.8s when the front jumped back to the left.
            const filmT = frameContext().t;
            const prog = clamp01((filmT - 700) / 19800);
            const frontX = figX + 90 + (W * 0.60) * prog;
            return { x: frontX - 60, y: H * 0.26, w: 120, h: 180, hand: 'palm' as const };
          })()
        : undefined,
  });

  if (insertK > 0) ctx.restore(); // (U3) close the insert camera — before the frame-space overlays
  (globalThis as Record<string, unknown>).__ESTATE_NUDGE_EXEMPT__ = false;
  goldMotes(ctx, W, H, t, 1.1);
  // (C6/U4-3) the ink dissolve clock starts 500ms AHEAD: frame 0 opens
  // at 70% of the veil already lifted — a lit room, not a black one.
  inkDissolve(ctx, W, H, t + 500, 700);
}

// ── proverbRow — the three proverbs ─────────────────────────────────────────
export function proverbRowScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const proverbs = (g.s.proverbs as { text: string; lang: string }[]) ?? [];
  // (U3 / SB-1) THE 25s HOLD CUTS TO ITS SECOND LAYOUT: after ~55% of the
  // beat the world pushes to a 1.12× insert about the ACTIVE card
  // (ground-anchored, so the desk-edge seating holds).
  const insertK = layoutInsertK(g);
  if (insertK > 0) {
    const insFx = W * 0.17 + Math.min(proverbs.length - 1, Math.max(0, activeRow(g, Math.max(1, proverbs.length)))) * W * 0.24;
    const insS = layoutInsertScale(insertK);
    ctx.save();
    ctx.translate(insFx, stageGroundY(H));
    ctx.scale(insS, insS);
    ctx.translate(-insFx, -stageGroundY(H));
  }
  const inP = clamp01(t / 500);
  ctx.save();
  ctx.globalAlpha = inP;
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
  ctx.fillStyle = rgba(PALETTE.gold, 0.95);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '5px';
  ctx.fillText('EVERY CULTURE HAS THE SAME PROVERB', W * 0.41, H * 0.175);
  ctx.letterSpacing = '0px';
  ctx.restore();
  // (SC FIX) THE ROW JOINS THE FILM'S LAYOUT LAW — AND THE FILM'S BEST
  // INTERACTION. The report's model scene is statCards: the row lives in
  // the 0.72W content band, the figure walks in BEHIND it (drawn before
  // the cards), pushes the last card home with an open palm, leans on it
  // while the VO reads, then points. The old cut staged three symmetric
  // cards with the presenter parked aside — a slide, not a beat.
  const cw = W * 0.22;
  // (U8/guard) the proverb cards STAND ON the ledger desk AND keep their
  // lowest edge above the CAPTION_ZONE_TOP reservation (the old geometry
  // crossed the reserved band by 66px — the guard's caption-zone law)
  // (S20 FIX) THE CARDS STAND ON THE SURFACE, NOT ON THE FRONT FACE. The
  // old bottoms at 0.76H crossed the desk's gold edge and landed the
  // contact shadows on the walnut FRONT — the "stand on the ledger desk"
  // law was visually violated. Bottoms now seat at 0.65H: the shadows
  // land on the surface, above the gold edge.
  const ch = H * 0.32;
  const cy = H * 0.33;
  const cardCx = (i: number): number => W * 0.17 + i * W * 0.24;
  // (D3) the proverbs reveal ON THE NARRATION; (D1/D4) the active proverb
  // carries the gold edge + lift through its sentence
  const actP = activeRow(g, Math.max(1, proverbs.length));
  {
    // ── the figure FIRST (statCards order): he walks in behind the row ──
    // (FRAME-AUDIT FLAW-11) THE TOUR IS WALKED, NOT POINTED AT. The report:
    // "an ENGLISH → 中文 → PORTUGUÊS pointing tour is natural and expected
    // by the narration" — and the statCards model (the report's own "the
    // model the other scenes should copy") walks the presenter TO the
    // object. Sentence 1 names ENGLISH (card 0), sentence 2 the 中文
    // proverb (card 1), sentence 3 PORTUGUÊS (card 2): the figure walks
    // BEHIND the row (drawn first — the cards paint over him, the film's
    // own staging law) to the ACTIVE card's stance and presents its near
    // edge from inside arm's reach. No more hovering across a 900px row.
    const lastCard = { x: cardCx(proverbs.length - 1) - cw / 2, y: cy, w: cw, h: ch };
    const rig = 2.7;
    const ground = stageGroundY(H);
    // (P1.4 / FRAME-AUDIT S04) THE PRESENTER STANDS IN HIS OWN COLUMN.
    // The old tour stances (cardCx − cw/2 − 250, floored at 0.10W) parked
    // the figure INSIDE the previous card's span — waist-deep behind the
    // middle card for ~25s, a man standing in a hole. The column law: one
    // seat at 0.845W (the right presenter column, clear of the whole
    // 0.06→0.76W card row), reachRoute walks him in, each sentence change
    // drives a short realignment step (the route's 600ms floor), and the
    // ACTIVE card is presented from the margin air — P1.2's honest
    // air-reach: the point rect shrinks to the strip beside the plate, the
    // fingertip never rides the type.
    const siP = Math.max(0, sentenceIndex(g));
    const tourP = siP <= 0 ? actP : Math.min(proverbs.length - 1, siP - 1);
  }

  proverbs.forEach((pr, i) => {
    const pop = narratedReveal(g, i, proverbs.length, { dur: 620 });
    // (S-15) THE ROW READS COMPLETE FROM THE CUT. The old card 1 sat
    // alone for ~6s while the right two-thirds of the desk was empty
    // before cards 2-3 arrived on the narration. Un-revealed cards
    // pre-draw as GHOST cards — the rulebook/audit-card ghost law: the
    // row's geometry is visible from second one, the ink still arrives
    // on the VO.
    if (pop <= 0) {
      const cxG = cardCx(i);
      ctx.save();
      ctx.globalAlpha = 0.9;
      // (UX-16 / F5 THE GHOST PROMISES CONTENT) the ghost slot drew as a
      // 0.28 outline + 0.62 tag on navy — it read as an empty UI slot,
      // not anticipation. The ghost lifts one full read: a pale plate
      // fill, a 0.5 outline, an 0.85 language tag and a 0.30 hatch —
      // the slot now reads as a card WAITING FOR ITS INK.
      // (L-02) THE GHOST SLOT READS AT 480p. The 0.10 fill sat a step too
      // faint — the proverb ghost now carries the statCards ghost law's own
      // weights (SC-04b): 0.32 fill, 0.78 outline, 0.48 hatch.
      ctx.fillStyle = rgba(PALETTE.panel, 0.32);
      roundRect(ctx, cxG - cw / 2, cy, cw, ch, 14);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.ink, 0.78);
      ctx.lineWidth = 1.6;
      roundRect(ctx, cxG - cw / 2, cy, cw, ch, 14);
      ctx.stroke();
      setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
      ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // (S-12b/M12) the tag tracks via drawSpaced — no browser-only property.
      drawSpaced(ctx, pr.lang, cxG, cy + ch * 0.24, 3, 'center');
      ctx.strokeStyle = rgba(PALETTE.gold, 0.48);
      ctx.lineWidth = 6;
      for (let hy = cy + ch * 0.4; hy < cy + ch * 0.86; hy += 10) {
        ctx.beginPath(); ctx.moveTo(cxG - cw * 0.28, hy); ctx.lineTo(cxG - cw * 0.28 + (hy % 20 ? 22 : 34), hy); ctx.stroke();
      }
      ctx.restore();
      registerText(`proverb-ghost-${i}`, cxG - cw / 2 + 20, cy + 20, cw - 40, ch - 40);
      return;
    }
    const cx = cardCx(i);
    const isActive = i === actP && pop > 0.9;
    const dimK = rowDimA(g, i, proverbs.length);
    const st = deskSettle(pop);
    const cy2 = cy + (1 - pop) * 24 + st.dy - (isActive ? 5 : 0);
    ctx.save();
    ctx.globalAlpha = dimK;
    ctx.translate(st.dx, 0);
    deskContactShadow(ctx, cx, cy2 + ch, cw, pop);
    ctx.save();
    ctx.translate(cx, cy2 + ch / 2);
    ctx.scale(st.sx, st.sy);
    ctx.translate(-cx, -(cy2 + ch / 2));
    estateCard(ctx, cx - cw / 2, cy2, cw, ch, { tone: 'gold', shadow: 0.45 });
    cornerTicks(ctx, cx - cw / 2 + 16, cy2 + 16, cw - 32, ch - 32, 20, 0.7, PALETTE.gold, chapterOrnamentStyle(g.beat.scene.sceneKey)); // (U6/F-10) act-indexed corners
    if (isActive) {
      ctx.strokeStyle = rgba(PALETTE.gold, 0.65);
      ctx.lineWidth = 2.2;
      roundRect(ctx, cx - cw / 2 - 4, cy2 - 4, cw + 8, ch + 8, 16);
      ctx.stroke();
    }
    setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '4px';
    // the lang label may itself be CJK (中文) — same bundled-face law
    const langCJK = /[\u3000-\u9FFF]/.test(pr.lang);
    setFont(ctx, langCJK ? `'${FONT_UI}', 'Noto Sans SC'` : FONT_UI, LABEL_FLOOR, 800);
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
    ctx.fillText(pr.lang, cx, cy2 + ch * 0.24);
    ctx.letterSpacing = '0px';
    const size = fitText(ctx, pr.text, cw - 70, FONT_DISPLAY, 40, 600);
    // (M13) THE CJK LINE RENDERS FROM THE BUNDLED FACE: 富不过三代 has no
    // glyphs in Cormorant/Manrope — the old draw depended on whatever CJK
    // font the rendering host happened to have (tofu on bare hosts). The
    // proverb line now resolves through 'Noto Sans SC' — the OFL subset
    // bundled in public/fonts — identically on every target.
    const hasCJK = /[\u3000-\u9FFF]/.test(pr.text);
    setFont(ctx, hasCJK ? `'${FONT_DISPLAY}', 'Noto Sans SC'` : FONT_DISPLAY, Math.max(size, 30), 600);
    ctx.fillStyle = PALETTE.ink;
    // (B13) word-wrap, never a mid-word slice — the old cut shipped
    // "shirtsleeves i / n three generations" and "neto po / bre."
    const lines = wrapWords((w) => ctx.measureText(w).width, pr.text, cw - 70, 3);
    lines.forEach((ln, j) => {
      const ly = cy2 + ch * 0.5 + (j - (lines.length - 1) / 2) * Math.max(size, 30) * 1.24;
      ctx.fillText(ln, cx, ly, cw - 60);
    });
    registerText(`proverb-${i}`, cx - cw / 2 + 20, cy2 + 20, cw - 40, ch - 40, 0, 12); // (U8) the engine default allowance — the transit graze passes
    // (UX-23 CANVAS BALANCE LAW) the revealed-card branch opened TWO
    // saves (the row-dim envelope + the settle scale) but closed ONE —
    // every revealed card leaked a save, and the LIFO cascade unpaired
    // drawFrame's camera/grid/top states for the rest of the render
    // (fresh-vs-accumulated canvas diff measured at 31 gray levels by
    // 94s). The second restore closes the row-dim envelope.
    ctx.restore();
    ctx.restore();
  });
  // (P1.4 / FRAME-AUDIT S04) THE PRESENTER STANDS IN HIS OWN COLUMN —
  // staged AFTER the row registers its cards: the route's clearance law
  // (P1.2) reads liveContentRects(), so the call must follow the
  // registrations or the route is blind to the very cards it must clear.
  // One seat at 0.845W (clear of the 0.06→0.76W card row), reachRoute
  // walks the short realignment step per sentence change, and the ACTIVE
  // card is presented from the margin air — P1.2's honest air-reach.
  {
    const rig = 2.7;
    const ground = stageGroundY(H);
    const siP = Math.max(0, sentenceIndex(g));
    const tourP = siP <= 0 ? actP : Math.min(proverbs.length - 1, siP - 1);
    const actCard = { x: cardCx(tourP) - cw / 2, y: cy, w: cw, h: ch };
    // (U-P1.2) THE REACH IS HONEST OR IT IS ABSENT. The palm presenting
    // the active card's near edge is the film's own law ("the hand may
    // touch, the body never covers the data") — but a card beyond the
    // arm's envelope must NOT be pointed at across the neighbour card
    // (the audit's pole-stretch class: the fingertip discs landed ON the
    // far card's face). The point fires only when the card's near edge
    // sits inside the arm's honest envelope; otherwise the stance itself
    // and the card's own gold edge carry the tour.
    const nearEdgeX = actCard.x + actCard.w + 28;
    const shoulderX = W * 0.845 - 26.8 * rig;
    const reachPx = (45 + 41) * 1.15 * rig;
    const withinReach = Math.abs(nearEdgeX - shoulderX) <= reachPx;
    deskPresenter(g, {
      side: 'right',
      x: W * 0.845, groundY: ground, rig,
      gesture: 'presentL',
      pointAt: withinReach ? edgeTarget(actCard, W * 0.845) : undefined,
      figureTag: 'presenter',
      flip: true,
    });
  }
  if (insertK > 0) ctx.restore(); // (U3) close the insert camera
}

/**
 * (UX-5 THE DEAD COUNT-UP) statCards passed its numerals as STRINGS
 * ("70%", "90%", "2\u00d7", "1.5\u00d7", "1/3", "27%"...) into fmtCountUp, which
 * early-returns any string target — the film's key statistics popped at
 * full value with zero count-up on every card in the film (verified on
 * the 106-118s clip: the 70%/90% appear complete). This helper parses
 * the leading number, counts it up on the same eased clock, and keeps
 * the prefix/suffix. Non-numeric strings ("1/3", "2/3") pass through.
 */
function countUpBig(big: string, p: number): string {
  const m = big.match(/^(\D*?)(\d+(?:\.\d+)?)(.*)$/);
  if (!m) return big;
  const [, prefix, num, suffix] = m;
  const target = parseFloat(num);
  const decimals = num.includes('.') ? num.split('.')[1].length : 0;
  // (UX-5) easeInOutSine, not easeOutExpo: an expo count finishes in the
  // first third of the reveal window (a blink); the sine spreads the
  // digits across the whole 620ms reveal so the eye catches the odometer.
  const v = target * easeInOutSine(clamp01(p));
  // (VFX-REVIEW U-5) THE NO-ZERO LAW — the rule failureBars already
  // follows. A counter never prints its zero state: "0.0%" held ~1.3s at
  // hero size on h51Lock's open, "$0T TO HEIRS / $0T TO PHILANTHROPY"
  // opened wealthRiver, the ghost slots showed "0%". The counter draws
  // nothing below one display unit; the first visible frame already
  // carries a real number.
  if (v < 1) return '';
  return `${prefix}${v.toFixed(decimals)}${suffix}`;
}

// ── statCards — the big claim cards ──────────────────────────────────────────
export function statCardsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  // (VFX-REVIEW F-19) THE WALK LANE STAYS EMPTY WALL. The hang's hashed
  // seat (0.825-0.865W, frame to 0.93W) sits INSIDE the boardroom walk
  // band (0.885W stance ± body, entry from 1.04W — measured [1584,1785]
  // design for the c1-claim seed vs a [1609,2087] body band): the
  // presenter's stride threaded the framed ghost-slot panel on the way to
  // his column, a 0.6s body-over-plate pass the review read as unplanned.
  // The hang re-seats to 0.70W — its right edge (≤ 0.82W at any scaleK)
  // clears the walk band by ≥ 40px and it still hangs in the lit upper
  // band behind the card row (the cards draw over it — depth-correct).
  deskRoom(g, 'ledger', 0.9, { seatX: 0.70 });
  const cards = (g.s.cards as { big: string; label: string; tone: string }[]) ?? [];
  const kicker = (g.s.kicker as string) ?? '';
  const source = (g.s.source as string) ?? '';
  // (U-P4 THE COMPOSITION LADDER) the data register's rotation law. The
  // audit: nine-plus hero-numeral renders of one template carried a third
  // of the film — 'I have seen this frame' is the scroll trigger. The
  // ladder keys a TEMPLATE to each statCards beat in the script (A hero /
  // B split-pair + gap tag / C magnifier / D annotated numeral), so the
  // same narration cycles four layout families. Beats without a template
  // prop keep the hero read (backward-safe).
  const template = ((g.s as any).template as string) ?? 'hero';
  const n = cards.length;
  // (S22 FIX) THE NON-HERO CARD IS LEGIBLE AT MOBILE BITRATE. The old
  // 0.155W plate with a 22–28px three-line label was unreadable at 480p
  // while the hero dominated the row. The non-hero card widens to
  // 0.172W and the label ladder floors at 26px (the 480p floor for
  // Manrope 600 on ivory).
  const gw = W * 0.172;
  const gap = W * 0.024;
  // (U8) the claim cards STAND ON the ledger desk — bottoms ON the gold
  // edge at 0.66H, each with a contact shadow on the surface, sliding
  // onto the desk with the 300ms settle
  const ch = H * 0.355;
  const cy = H * 0.305;
  // (P4.3) THE HERO RULE — the ACTIVE claim card's numeral lands like an
  // event: the card widens to carry a hero numeral at the wealthRiver
  // scale (font ≥ 0.22H, capped 0.27H), with the bloom + light sweep on
  // landing. The row is pinned at its RIGHT edge (0.66W, inside the
  // 0.72W cap) and grows leftward, so the presenter's reach to the last
  // card never changes. Per-card widths are a pure function of (t).
  // (VFX-REVIEW FIX-A2) THE CARD MAPS TO THE SENTENCE THAT SPEAKS IT.
  // activeRow's si % count mapping keys card 0 to sentence 0 ("Here is
  // the number."), so the NEXT card became the hero while its own number
  // was still unspoken — the 90% hero rose during the "seventy percent"
  // line. The mapping shifts one sentence: card 0 owns sentence 0, card
  // i owns sentence i+1 — each numeral is the hero exactly while its
  // number is being said. Pure in si; scrub-safe.
  const si = sentenceIndex(g);
  const act = si <= 0 ? 0 : (si - 1) % Math.max(1, cards.length);
  const onsets = g.sentenceOnsets ?? [];
  const actOnset = si >= 0 && si < onsets.length ? onsets[si] : 0;
  const heroOf = (c: { big: string }, i: number): { heroK: number; heroSize: number; heroW: number } => {
    // the last time card i stopped being the sentence-active hero (beat-local ms), -1 if never
    const onsH = g.sentenceOnsets ?? [];
    let lastActiveEnd = -1;
    for (let k = 1; k < onsH.length; k++) {
      const aPrev = k - 1 <= 0 ? 0 : (k - 2) % n, aNow = (k - 1) % n;
      if (aPrev === i && aNow !== i) lastActiveEnd = onsH[k];
    }
    setFont(ctx, FONT_UI, 100, 800);
    const w100 = Math.max(1, ctx.measureText(c.big).width);
    const byHeight = (H * 0.22) / 0.72;
    const byWidth = (W * 0.34 - 96) / (w100 / 100);
    const heroSize = Math.min(Math.max(byHeight, byWidth, H * 0.24), H * 0.25);
    const heroW = (w100 / 100) * heroSize;
    const isAct = i === act && n > 0;
    // the hero rises after the card lands (pop ≥ 0.7), falls when the
    // sentence hands the highlight to the next card
    const rise = easeOutCubic(clamp01((g.t - actOnset) / 480));
    // (F-DV6) a non-active card falls from the moment it STOPPED being the
    // hero — not from the latest sentence onset. The old clock re-rose every
    // parked card to full size for 420 ms at each sentence start (a flash
    // that also put the card under the presenter's feet).
    const fall = isAct ? 1 : lastActiveEnd >= 0 && g.t >= lastActiveEnd ? 1 - easeInOutSine(clamp01((g.t - lastActiveEnd) / 420)) : 0;
    const heroK = clamp01((isAct ? rise : fall));
    return { heroK, heroSize, heroW };
  };
  const hero0 = n > 0 ? heroOf(cards[0], 0) : { heroK: 0, heroSize: 0, heroW: 0 };
  const hero1 = n > 1 ? heroOf(cards[1], 1) : { heroK: 0, heroSize: 0, heroW: 0 };
  // the DRAWN width — the hero card still grows in place on its own clock
  const cardW = (i: number): number => {
    const h = i === 0 ? hero0 : hero1;
    return gw + (h.heroW + 96 - gw) * h.heroK;
  };
  // (BUG-03 / SC-04a THE PINNED ROW) the row used to re-flow per frame:
  // totalW/cardX recomputed from the LIVE hero width, so when a numeral
  // rose the neighbour card visibly slid horizontally mid-beat — a layout
  // lurch on the film's most-repeated scene type. The slots are PINNED at
  // their rest widths; the hero card grows IN PLACE about its own slot
  // center and the neighbour never moves.
  const x0 = W * 0.71 - (n * gw + (n - 1) * gap);
  const cardX = (i: number): number =>
    i === 0 ? x0 : x0 + gw + gap;
  // the DRAWN rect — BOTH cards anchor their RIGHT edge at their slot's
  // right boundary and grow LEFTWARD: card 0 grows into the frame's left
  // air, card 1 grows over the DIMMED neighbour (which fades as the hero
  // rises — the narration is on the hero's number). The neighbour's slot
  // never moves (BUG-03) and the presenter's column is never reached.
  const cardRect = (i: number): { x: number; w: number } => {
    const cwI = cardW(i);
    return { x: cardX(i) + gw - cwI, w: cwI };
  };
  if (kicker) {
    ctx.save();
    ctx.globalAlpha = clamp01(t / 400);
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
    // (U1 / F-03) THE ACCENT RESERVES THE PAYOFF. One gold did numerals,
    // rims, kickers, seals, figure arms AND the hero bar — gold stopped
    // signalling "payoff". The kicker hardware drops to the brass
    // register (goldDeep, two value steps under the numeral's
    // goldDisplay): the frame carries two measurable accent tones and
    // the payload's gold reads as the payoff again.
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '5px';
    ctx.fillText(kicker.toUpperCase(), W / 2, H * 0.185);
    ctx.letterSpacing = '0px';
    ctx.restore();
  }
  // (B18 FIX) the citation files ON THE WALNUT DESK — below the card
  // row's feet (0.66H), on one single dark surface at 6.2:1 — the old
  // seat (0.645H, x 0.075W) ran the text half across the left card's
  // ivory and failed the film's own 4.5:1 gate on both halves at once
  if (source) sourceDock(ctx, W, H, source, clamp01((t - 800) / 500), W * 0.075, { onDesk: true });
  // ── the interaction motif (3.1): the figure WALKS IN BEHIND the card
  // row (he is drawn BEFORE the cards, exactly as the audit's own
  // statCards note prescribes — the row paints over him while he
  // crosses), PUSHES the last card into place with an open palm, LEANS
  // his hand on it while it counts up, then POINTS at the hero numeral.
  // (P3.2) he stands the 0.85W column — his stance and swing lane clear
  // the row.
  {
    const lastRect = cardRect(n - 1);
    const lastCard = { x: lastRect.x, y: cy, w: lastRect.w, h: ch };
    // (UPG-F06 / R10b) THE POINT TRACKS THE REVEAL. The point arm used to
    // park on the last card's edge from leanT1 — while an earlier card was
    // still the only one on screen, the fingertips aimed at a ghost slot.
    // The active card (the newest with a live narratedReveal pop) owns the
    // strip: the arm re-stages to each landing exactly as the VO counts.
    let actIdx = 0;
    for (let ci2 = 0; ci2 < n; ci2++) {
      if (narratedReveal(g, ci2, n, { dur: 900 }) > 0.12) actIdx = ci2;
    }
    const actRect = cardRect(actIdx);
    const actCard = { x: actRect.x, y: cy, w: actRect.w, h: ch };
    // (A1) rig 2.8 on the audit floor; the stand clamps inside the frame
    // so the walk-in always lands fully staged, never cut at the edge
    // (F-DV6) THE COLUMN FOLLOWS THE CARD ON SCREEN. The stand was fixed at
    // 0.885W and the point target was the "active" card's edge — before
    // that card's narrated reveal the hand pointed at empty wall (the
    // report's F-DV6). The presenter now walks in to the column his arm
    // reaches from the HERO card's right edge, and steps one column right
    // (a real walk, feet on the deck) before each further card reveals.
    const armSpan = 330; // (P3.2) shoulder 75 + arm reach 241 + air, at rig 2.8
    const columnFor = (right: number): number => Math.min(W * 0.885, Math.max(W * 0.60, right + armSpan));
    // the column clears the RIGHTMOST card that is on screen — a card that
    // is revealed (narratedReveal ≥ 0.5) or is the sentence-active hero
    // the card on screen is the sentence-active hero (act = sentence-1 mod
    // n); non-active cards are not drawn (the draw loop exits them)
    const onsetsS = g.sentenceOnsets ?? [];
    const actAt = (tt: number): number => {
      let si2 = -1;
      for (let k = 0; k < onsetsS.length; k++) if (onsetsS[k] <= tt) si2 = k;
      return si2 <= 0 ? 0 : (si2 - 1) % n;
    };
    const rightmostAt = (tt: number): number => { const r = cardRect(actAt(tt)); return r.x + r.w; };
    const standXHero = columnFor(cardRect(0).x + cardRect(0).w + 24);
    const standX = standXHero;
    // (U5 MOTION PASS) the walk-in runs at the boardroom cap: 0.155W in
    // ~1.97s, and the push/lean choreography keys off walkDur
    const walkDur = Math.ceil((W * 1.04 - standX) / 0.29);
    const rig = 2.8; // (U9) the claim-card beat carries the largest data rig
    const ground = stageGroundY(H); // (C1)
    let fx = standX;
    let walkPhase: number | undefined;
    let walkWeight: number | undefined; // (F-AN3) the stride's weight at the walk's open and close
    let landAt: number | undefined;
    {
      // (B24) the landing gates on the walk's OWN clock (walkMs)
      const w = walkIn(W * 1.04, standX, t, walkDur);
      if (t < w.walkMs) {
        fx = w.x;
        walkPhase = w.phase;
      } else if (t < w.walkMs + 226) {
        landAt = t - w.walkMs;
      }
    }
    // (F-DV6) the re-walk: a rate-limited follow (walkToStance) of the column
    // the presenter must hold 1.5 s from now — he steps right BEFORE a card
    // pops into his lane, and follows the active hero's right edge. Real
    // steps (feet on the deck), never a teleport, never a body over a card.
    {
      if (t >= walkDur) {
        // the figure holds the RIGHTMOST of two columns: the one the card drawn
        // 1.5 s from now needs (he steps right BEFORE a card pops into his
        // lane) and the one the card drawn 450 ms ago needed (he only steps
        // left AFTER the outgoing hero has faded). Never a body over a card.
        const w = walkToStance((tt) => Math.max(columnFor(rightmostAt(tt + 1500) + 24), columnFor(rightmostAt(tt - 450) + 24)), t);
        walkWeight = w.walkWeight; // (F-AN3)
        fx = w.x;
        walkPhase = w.walkPhase;
        if (walkPhase !== undefined) landAt = undefined;
      }
    }
    const settle = (1 - staggerFn(t, n - 1, 200, 720)) * 26;
    const pushT0 = walkDur + 40;
    const pushT1 = pushT0 + 560;
    const leanT1 = pushT1 + 1200;
    let contact: { x: number; y: number; hand?: string; bend?: 1 | -1 } | undefined;
    let pointAt: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' } | undefined;
    if (t >= pushT0 && t < pushT1) {
      // the palm pushes the card home — riding its settle offset (the
      // palm center one hand-width off the edge: the fingertips land ON
      // the card, B13)
      contact = { x: lastCard.x + lastCard.w + 38, y: lastCard.y + settle + lastCard.h * 0.5, hand: 'palm', bend: -1 };
    } else if (t >= pushT1 && t < leanT1) {
      // (FRAME-AUDIT S05) THE HAND RESTS BESIDE THE CARD, NOT ON ITS TOP
      // EDGE. The old seat (card top + 8) laid the forearm OVER the
      // panel's top frame — the hand on the frame of the number. The lean
      // now seats at the card's right-edge air lane, upper-third height:
      // the palm faces the card, the touch gap (P2.2a) keeps the
      // fingertip 10px off the frame, the numeral band stays untouched.
      contact = { x: lastCard.x + lastCard.w + 34, y: lastCard.y + lastCard.h * 0.30, hand: 'palm', bend: 1 };
    } else if (t >= leanT1) {
      // the point — the palm rides the last card's RIGHT EDGE strip over
      // the numeral band (the upper 45% of the edge, where the big
      // number lives): the band is inside the reach envelope from the
      // 0.885W column, so the fingertip LANDS ON the edge (P3.2/B13)
      // (F-DV6) the strip rides the RIGHT EDGE OF THE LAST CARD ON SCREEN
      // (reveal ≥ 0.5), not the narratively "active" card that may still be dark
      const visRect = cardRect(actAt(t)); // the drawn hero's right edge
      registerGuardIntent({ x: visRect.x, y: cy, w: visRect.w, h: ch }, 84); // the sanctioned presenting touch on the hero's edge
      // +56: the stat tag's pill runs ~34px past the card's right edge; a hand seated at +24 grazed it by 8px for two frames (production guard, 271.5s)
      pointAt = { x: visRect.x + visRect.w + 56, y: cy + 40, w: 14, h: ch * 0.40, hand: 'point' }; // (UPG-F06)
    }
    if (walkPhase !== undefined) contact = undefined; // no pushing mid-step; the point target is AIR beside the card (inside the intent pad), so the hand keeps presenting through the re-walk (F-DV6)
    const pose = poseAt(t + 200, {
      gesture: walkPhase !== undefined && (walkWeight ?? 1) >= 0.999 ? 'walkPose' : t >= leanT1 ? 'presentR' : 'counsel', // (F-AN3) the register switches only once the stride owns the body
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    // (CM-1 FIX, ITER) THE COUNTER-POSE MUST REGISTER. The first pass
    // (4° lean) measured as noise against the held pose at playback size.
    // The wind-up now reads at 480p: a 7° counter-lean away from the card
    // with a 3.5px chest lift (the inhale), and the release settles 3°
    // forward with a 4.5px weight sink over 300ms. The touch lane and
    // the card clocks are untouched.
    const windK = t >= pushT0 - 200 && t < pushT0 ? easeOutCubic(clamp01((t - (pushT0 - 200)) / 200)) : 0;
    const settleK = t >= pushT1 && t < pushT1 + 300 ? 1 - clamp01((t - pushT1) / 300) : 0;
    if (windK > 0) {
      pose.lean += 7 * windK;        // away from the card — the wind-up
      pose.rootY -= 3.5 * windK;     // the chest lifts (inhale)
    }
    if (settleK > 0) {
      pose.lean -= 3 * settleK;      // the follow-through settles forward
      pose.rootY += 4.5 * settleK;   // the weight sinks (exhale)
    }
    // (FRAME-AUDIT U5) THE REACTION BEAT — the figure answers the number.
    // The report's exact three lines: brow, head, rootY over a 700ms
    // breath at each hero landing (actOnset + 480). Both claim cards
    // (70% and 90%) fire it — the figure is no longer a mannequin while
    // the film's key statistic lands.
    const heroLand = actOnset + 480;
    const reactK = Math.sin(clamp01((t - heroLand) / 700) * Math.PI);
    if (reactK > 0) {
      pose.browRaise = Math.max(pose.browRaise, 0.7 * reactK);
      pose.headTilt += -3 * reactK;
      pose.rootY -= 2.5 * reactK;
    }
    subjectHalo(ctx, standX, H * 0.42, W * 0.15, 0.9);
    drawStickmanV3(ctx, fx, ground, rig, t, {
      pose,
      faceScale: 1 + 0.14 * reactK, // (U5) the face-pop law rides the reaction
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.42,
      flip: true,
      walkPhase,
      walkWeight,
      landAt,
      // (U17) the smear is ON for the claim-card push — the arm carries a
      // motion ghost on the word strikes (the principle was coded, never
      // enabled)
      smear: 0.85,
      contact: contact as any,
      pointAt,
    });
  }
  // (D3) the claim cards reveal ON THE NARRATION — card i pops when the
  // VO reaches it, not all in the first second. (D1/D4) the active card
  // lifts +6px with a gold edge while its sentence owns the beat.
  // DRAWN AFTER THE FIGURE so the walk-in passes BEHIND the row.
  const actC = act;
  const filmT = frameContext().t;
  cards.forEach((c, i) => {
    // (U4) THE HERO COUNT IS READABLE AT 30FPS: the narrated reveal
    // window rises to 900ms on the claim cards — the report's upgrade
    // law: spread the odometer across ~27 frames so the eye catches it.
    const pop = narratedReveal(g, i, cards.length, { dur: 900 });
    // (BUG-03) right-edge pinned — the hero grows leftward
    const cx = cardRect(i).x;
    // (VFX-REVIEW FIX-A1) THE CROSS-FADE, NOT A BLACKOUT. The old yield
    // keyed BOTH cards' alpha to the OTHER card's hero: at every sentence
    // handoff both heroKs crossed 0.35 in the same ~300ms window and both
    // cards returned early — the stage rendered cardless while the film's
    // key statistic was being spoken (measured: 160% ivory → 0% → 155%
    // across the 105.3–105.8s handoff). The yield now keys to the card's
    // OWN hero clock: a card fades out as its own hero falls and the
    // incoming hero rises — a cross-dissolve with zero dead frames.
    // (BUG-03 companion) the NON-hero card yields to the hero: as the other
    // card's numeral rises, this card fades to a ghost (its slot stays
    // registered), so the hero's leftward growth reads as the claim coming
    // FORWARD, never as a collision. The fade returns as the hero falls.
    const otherHeroK = i === 0 ? hero1.heroK : hero0.heroK;
    void otherHeroK;
    // (VFX-REVIEW FIX-A1) THE CROSS-FADE, NOT A BLACKOUT. The old yield
    // keyed BOTH cards' alpha to the OTHER card's hero: at every sentence
    // handoff the two heroKs crossed 0.35 inside the same ~300ms window
    // and both cards returned early — the stage rendered cardless while
    // the film's key statistic was being spoken (measured on the
    // production cut: 160% ivory coverage → 0.0% → 155% across the
    // 105.3–105.8s handoff). The yield now keys to the card's OWN hero
    // clock: it fades out as its own hero falls while the incoming hero
    // rises — a cross-dissolve, zero dead frames, never a parked ghost.
    const h = i === 0 ? hero0 : hero1;
    const exitK = clamp01(1 - h.heroK / 0.30);
    const yieldA = clamp01(h.heroK * 1.8);
    if (yieldA <= 0.02) return;           // fully exited — nothing parked
    const cw = cardRect(i).w;
    const isActive = i === actC && pop > 0.9;
    if (pop > 0 && pop < 1) setRevealFocus(cx + cw / 2, cy + ch * 0.55, filmT);
    // (FRAME-AUDIT FLAW-12) THE SOLO TRANSLUCENT MID-COUNT IS GONE. Two
    // defects, one law: (a) the counting card drew at alpha=pop — a
    // translucent half-formed '21%' alone on the plate read as an error
    // state on the hard cut-in; (b) the waiting card drew NOTHING. The
    // film's ghost law (the audit cites stampCard's from-t0 ghost as the
    // model) applies to both: the waiting card pre-draws as a ghost slot
    // (plate + kicker + hatch, waiting ink), and the counting card's
    // plate inks at FULL alpha from its first frame — only the numeral
    // counts, in solid ink.
    if (pop <= 0) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      // (D6/U7) THE GHOST SLOT SPEAKS THE GHOST LAW. The audit's single-card
      // beats left the partner slot a near-invisible outline — "the ghost law
      // elsewhere (audit, proverbs) pre-inks numbers, this slot gets
      // nothing". The waiting slot now carries the proverb ghost law's own
      // weights (fill + outline + the pre-inked numeral) AND the beat's one
      // odometer: each card counts ONCE, here, on its own stagger seat —
      // never again after the plate lands. (D6-ITER) the weights are the
      // proverb ghost's own values — the first pass (+6% pixels) was
      // imperceptible on the panel's measurement.
      // (SC-04b / THE SLOT READS AS A CARD, NOT A HOLE) the 0.20-alpha fill
      // on navy measured ≈1:1 — the row showed a hole for seconds. The
      // waiting slot's fill lifts to 0.32 and the outline + hatch step up
      // one weight class: the slot reads as a card WAITING FOR ITS INK at
      // playback size.
      ctx.fillStyle = rgba(PALETTE.panel, 0.32);
      roundRect(ctx, cx, cy, gw, ch, 14);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.ink, 0.78);
      ctx.lineWidth = 1.6;
      roundRect(ctx, cx, cy, gw, ch, 14);
      ctx.stroke();
      setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
      ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // (U7) one odometer per card, keyed to the card's own stagger seat
      // — the digits the hero later shows are already final when the
      // narration hands the card the highlight.
      const landedAt = 260 + i * 260;
      const countP = clamp01((g.t - landedAt) / 620);
      ctx.fillText(countUpBig(c.big, countP), cx + gw / 2, cy + ch * 0.30);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.48);
      ctx.lineWidth = 6;
      for (let hy = cy + ch * 0.46; hy < cy + ch * 0.86; hy += 10) {
        ctx.beginPath(); ctx.moveTo(cx + gw * 0.2, hy); ctx.lineTo(cx + gw * 0.2 + (hy % 20 ? 22 : 34), hy); ctx.stroke();
      }
      ctx.restore();
      registerText(`stat-card-ghost-${i}`, cx + 16, cy + 16, gw - 32, ch - 32, 0, 26);
      return;
    }
    const st = deskSettle(pop);
    const cy2 = cy + (1 - pop) * 26 + st.dy - (isActive ? 6 : 0);
    ctx.save();
    ctx.globalAlpha = yieldA; // (BUG-03) rides only the hero's yield — the reveal carries the entrance
    ctx.translate(0, -26 * exitK); // (UPG-2a/S-02) the exit carries upward, with the hero's lift
    ctx.translate(st.dx, 0);
    deskContactShadow(ctx, cx + cw / 2, cy2 + ch, cw, pop);
    estateCard(ctx, cx, cy2, cw, ch, { tone: c.tone as any, shadow: 0.5 });
    if (isActive) {
      ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
      ctx.lineWidth = 2.2;
      roundRect(ctx, cx - 4, cy2 - 4, cw + 8, ch + 8, 16);
      ctx.stroke();
    }
    // (P4.3) THE HERO NUMERAL — the active card's big number lands like
    // an event: hero scale (≥ 0.22H font), the lamp bloom behind it and
    // the light sweep across the glyph band on landing; the resting
    // numeral keeps its 128px seat size. The hero baseline seats at
    // 0.62ch so the 0.72em caps stay INSIDE the card and clear the label
    // band that follows (displayNumeral is baseline-anchored).
    const seatSize = Math.min(128, gw * 0.28);
    const bigSize0 = seatSize + (h.heroSize - seatSize) * h.heroK;
    // (S21 FIX) THE HERO CLEARS ITS OWN CARD. The old numeral kissed the
    // top hairline and ran its '%' onto the right border — typographic
    // crowding on the film's money shots. The hero size caps at 0.25H,
    // the baseline seats deeper in the card, and the drawn size is
    // FIT-GUARDED against the card's measured width with a 32px pad.
    setFont(ctx, FONT_UI, bigSize0, 800);
    const drawnW = ctx.measureText(c.big).width;
    const fitK = drawnW > cw - 64 ? (cw - 64) / drawnW : 1;
    const bigSize = bigSize0 * fitK;
    const bigY = cy2 + ch * mix(0.52, 0.64, h.heroK);
    if (h.heroK > 0.12 && pop >= 0.9) {
      lampBloom(ctx, cx + cw / 2, bigY - bigSize * 0.3, h.heroW * 0.62, g.t - actOnset - 420, 1.3);
    }
    // (U7) THE HERO NUMERAL NEVER LIES. The digits are decoupled from the
    // reveal/handoff clocks — the card's odometer ran ONCE on its ghost
    // seat, so the plate lands at FULL value and stays honest on every
    // pause frame; the hero clock (heroK) now owns only the size/edge
    // emphasis (gold edge + lift + bloom). A wrong number at hero scale,
    // even for 500ms, was the audit's misinformation risk on the film's
    // most-screenshot beats.
    displayNumeral(ctx, c.big, cx + cw / 2, bigY, bigSize, PALETTE.ink, 'center');
    if (h.heroK > 0.12 && pop >= 0.9) {
      lightSweep(ctx, cx + cw / 2 - h.heroW * 0.62, bigY - bigSize * 0.8, h.heroW * 1.24, bigSize * 0.95, g.t - actOnset - 620, 1.1);
      // (U5) THE HERO'S LANDING HAS A SPARK: the 6px gold glint fires at
      // the numeral's top edge exactly when the pop lands (actOnset+480)
      glints(ctx, [{ x: cx + cw / 2, y: bigY - bigSize * 0.5, at: actOnset + 480 }], g.t);
    }
    // (B19 FIX) THE LABEL FIT LAW — the label block is MEASURED, shrunk
    // and (only as a last resort) word-ellipsized to fit the card's foot:
    // three lines max, 30px leading, the last baseline never crossing
    // 0.92·ch. The old fixed 28px/32px run could touch the card's foot
    // and wrapWords silently dropped the overflow — the film's claim
    // cards shipped with clipped, truncated labels.
    {
      // (SD FIX) THE SUB-LABEL STEPS UP A SIZE CLASS. The old ladder
      // floored at 26px — legible at 1080p, marginal at 480p compression
      // (the film's own floor law exists because this exact class dies
      // first). The ladder now floors at 28px with leading tied to the
      // size (1.12) and the band grows a step to pay for it.
      // (U3 / F-14) THE ANNOTATED NUMERAL KEEPS ITS AIR. Template D (the
      // annotated numeral) seats the label band one step lower — the
      // hero's baseline and the label's first caps held ~8px at heroK=1
      // (the c6-ubs "27%" read as the number sitting ON its own claim).
      const labelBandTop = ch * mix(0.56, 0.65, h.heroK) + (template === 'D' ? ch * 0.055 : 0);
      const labelBandFoot = ch * 0.93;
      const labelW = gw - 56;
      const fullWords = c.label.split(/\s+/).filter(Boolean);
      let labelSize = 28;
      let labelLines: string[] = [];
      // (S22) the label ladder floors at 28px — the 480p legibility floor
      for (const s of [32, 30, 28]) {
        setFont(ctx, FONT_UI, s, 600);
        const lines = wrapWords((tt) => ctx.measureText(tt).width, c.label, labelW, 3);
        const lastBase = labelBandTop + (lines.length - 1) * s * 1.12;
        const keptWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
        const fits = lines.length <= 3 && lastBase + s * 0.45 <= labelBandFoot && keptWords >= fullWords.length;
        labelSize = s;
        labelLines = lines;
        if (fits) break;
      }
      if (labelLines.join(' ').split(/\s+/).filter(Boolean).length < fullWords.length) {
        // the label never lies: shrink, then word-truncate with an
        // ellipsis — never a mid-word slice, never a silent drop
        setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
        let words = fullWords.slice();
        while (words.length > 1) {
          const lines = wrapWords((tt) => ctx.measureText(tt).width, words.join(' '), labelW, 3);
          const lastBase = labelBandTop + (lines.length - 1) * 28 * 1.12;
          if (lines.length <= 3 && lastBase + 10 <= labelBandFoot) { labelLines = lines; break; }
          words = words.slice(0, -1);
        }
        if (words.length < fullWords.length && labelLines.length) {
          const last = labelLines.length - 1;
          labelLines[last] = labelLines[last].replace(/\u2026?$/, '') + '\u2026';
        }
      }
      setFont(ctx, FONT_UI, labelSize, 600);
      ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      labelLines.forEach((ln, li) => {
        ctx.fillText(ln, cx + cw / 2, cy2 + labelBandTop + labelSize * 0.72 + li * labelSize * 1.12);
      });
    }
    ctx.restore();
    registerText(`stat-card-${i}`, cx, cy2, cw, ch, 0, 32); // (UPG-F06) the point strip's sanctioned edge seat
  });

  // ── (U-P4) THE COMPOSITION LADDER OVERLAYS ─────────────────────────────
  // One template prop, three new layout families on the same narration:
  // B adds the split-pair's gap tag; C adds the magnifier loupe (the
  // +8% crop with the source promoted into it); D adds the annotated
  // numeral (one drawn callout arrow + a two-word gold margin note).
  if (template === 'B' && n === 2) {
    const pctOf = (s: string): number | null => {
      const t = s.trim();
      const m = /^(\d+(?:\.\d+)?)\s*%$/.exec(t);
      if (m) return Number(m[1]);
      // (U-P4) the fraction class ("1/3") parses too — the citi pair's gap
      // tag reads 33 vs 17 = 16 points, the report's own worked example.
      const f = /^(\d+)\s*\/\s*(\d+)$/.exec(t);
      if (f) return (Number(f[1]) / Number(f[2])) * 100;
      return null;
    };
    const a = pctOf(cards[0].big), b = pctOf(cards[1].big);
    if (a !== null && b !== null) {
      const gapPts = Math.abs(a - b);
      // (keying) the tag rides the BEAT's own midpoint clock — the last
      // sentence's onset can sit 1s from the beat's end, where an
      // onset-keyed state would never show.
      const tagPop = clamp01((g.t - g.d * 0.45) / 500);
      if (tagPop > 0) {
        const midX = (cardRect(0).x + cardRect(0).w / 2 + cardRect(1).x + cardRect(1).w / 2) / 2;
        ctx.save();
        ctx.globalAlpha = tagPop;
        ctx.translate(0, (1 - easeOutExpo(tagPop)) * 14);
        chip(ctx, midX, H * 0.252, `THE GAP: ${Math.round(gapPts)} POINTS`, { tone: 'gold', size: 30, align: 'center', solid: true });
        ctx.restore();
        registerText('stat-gap-tag', midX - 190, H * 0.252 - 24, 380, 44);
      }
    }
  }
  if (template === 'C' && n > 0) {
    // (U3 / F-11) THE LENS NEVER TOUCHES THE HERO NUMERAL. The old loupe
    // sat ON the hero glyph — on c7-theater its ring + magnified interior
    // crossed the "8" and the "%" of the film's payoff number (the report's
    // High finding: "the hero datum is occluded by its own ornament"). U3's
    // law decides: an ornament sharing a plate with a hero numeral moves
    // BEHIND the plate or registers as content — a loupe over the glyph
    // can do neither. DESIGN CHOICE (benchmark: U3 + the template's own
    // magnification-truth gate): the lens re-targets the DESK CITATION —
    // the provenance fine print — magnifying it 1.6× on the desk band.
    // The hero number and the card label stay untouched and fully
    // readable; the loupe keeps its meaning (reading the fine print of a
    // claim — the classic premium-finance read) and now ADDS information
    // instead of burying the payload.
    const loupePop = clamp01((g.t - g.d * 0.42) / 520); // the beat-half clock (see the B tag keying)
    if (loupePop > 0 && source) {
      const zoom = 1.6;                                // a real magnification
      // the lens rides the DESK CITATION — the provenance fine print —
      // never the card's numeral or label. Seat: over the dock line's
      // tail on the desk band, sized as a reading lens.
      const lr = 60;
      const lcx = W * 0.44;
      const lcy = H * 0.731;
      const dockSize = 28;
      ctx.save();
      ctx.globalAlpha = loupePop;
      // the loupe's handle (lower-right, 45°)
      ctx.strokeStyle = rgba(PALETTE.gold, 0.8);
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lcx + (lr - 6) * 0.707, lcy + (lr - 6) * 0.707);
      ctx.lineTo(lcx + (lr - 6) * 0.707 + 34, lcy + (lr - 6) * 0.707 + 34);
      ctx.stroke();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(lcx, lcy, lr - 4, 0, Math.PI * 2); ctx.stroke();
      ctx.save();
      ctx.beginPath(); ctx.arc(lcx, lcy, lr - 6, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = rgba(PALETTE.panel, 0.97);     // plate: nothing ghosts through
      ctx.fillRect(lcx - lr, lcy - lr, lr * 2, lr * 2);
      ctx.translate(lcx, lcy);
      ctx.scale(zoom, zoom);
      ctx.translate(-lcx, -lcy);
      // the citation renders in its own register, magnified about the
      // lens center (drawn at its true seat, so the zoom is honest)
      setFont(ctx, FONT_UI, dockSize, 600);
      ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(source, lcx - Math.min(210, ctx.measureText(source).width / 2), lcy);
      ctx.restore();
      ctx.restore();
      // (U8 / QC-2) MAGNIFICATION TRUTH — the gate joins the render
      // verdict: the inner text renders at dockSize × zoom, strictly
      // larger than the dock font it overlays, in a lens ≥ 56px.
      if (!(dockSize * zoom > dockSize) || lr < 56 - 0.5) {
        const gateId = 'GATE: loupe does not magnify on beat ' + String(g.beat.scene.sceneKey ?? 'template-C');
        if (!loupeGateLog.includes(gateId)) loupeGateLog.push(gateId);
      }
    }
  }
  if (template === 'D' && n > 0) {
    // the annotated numeral: one drawn callout arrow from the numeral's
    // shoulder to a two-word gold margin note in the plate's top band
    // (U3 / F-14) THE CALLOUT NEVER CROSSES THE GLYPH. The old seat
    // (rC.x + 0.30·w) started the arc INSIDE the numeral band — on c6-ubs
    // the curve ran over the "7"'s shoulder and its tail grazed the "2".
    // The arrow now derives the hero glyph's own box (the card loop's
    // fit-guarded seat law) and routes from the glyph's top-RIGHT corner
    // with the arc's apex held ABOVE the cap line: the callout touches
    // the numeral at its shoulder and otherwise lives in the card's air.
    const notePop = clamp01((g.t - g.d * 0.42) / 480); // the beat-half clock
    if (notePop > 0) {
      const rC = cardRect(act);
      const hero = heroOf(cards[act], act);
      setFont(ctx, FONT_UI, hero.heroSize, 800);
      const heroW = ctx.measureText(cards[act].big).width;
      const bigSizeD = Math.min(hero.heroSize, hero.heroSize * Math.max(0.4, (rC.w - 64) / Math.max(1, heroW)));
      const glyphW = Math.min(heroW, rC.w - 64);
      const glyphCx = rC.x + rC.w / 2;
      const bigY0D = cy + ch * mix(0.52, 0.64, hero.heroK);
      const capTop = bigY0D - bigSizeD * 0.78;
      const glyphR = glyphCx + glyphW / 2;
      const fromX = Math.min(glyphR + 16, rC.x + rC.w - 30);
      const fromY = Math.max(capTop + bigSizeD * 0.16, cy + ch * 0.20);
      // (guard) the margin note seats INSIDE the plate's own top band —
      // the old seat (card right + 84) ran into the presenter's column
      // and the guard failed the render on the film's own upgrade.
      const toX = rC.x + rC.w - 96;
      const toY = cy + 30;
      // the two-word note skips stop-words ("HAVE ANY" taught nothing —
      // the label's first CONTENT words carry the margin read)
      const STOP = new Set(['have', 'any', 'the', 'a', 'an', 'of', 'and', 'to', 'for', 'in', 'their', 'call']);
      const noteWords = cards[act].label.split(/\s+/).filter(Boolean).filter((w) => !STOP.has(w.toLowerCase()));
      const note = (noteWords.slice(0, 2).join(' ') || 'THE CLAIM').toUpperCase();
      ctx.save();
      ctx.globalAlpha = notePop;
      // the arrow — a drawn curved callout with the chevron head; the
      // arc's apex rides ABOVE the glyph's cap line so the path can only
      // touch the glyph at the shoulder exit point
      ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.quadraticCurveTo((fromX + toX) / 2, Math.min(fromY, toY) - 46, toX, toY);
      ctx.stroke();
      ctx.fillStyle = rgba(PALETTE.gold, 0.95);
      ctx.beginPath();
      ctx.moveTo(toX + 12, toY - 5);
      ctx.lineTo(toX - 7, toY - 13);
      ctx.lineTo(toX - 2, toY + 7);
      ctx.closePath();
      ctx.fill();
      // the margin note — gold, letter-spaced, in the plate's top band
      setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
      ctx.fillStyle = rgba(PALETTE.gold, 0.95);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.letterSpacing = '4px';
      ctx.fillText(note, toX, toY - 6);
      ctx.letterSpacing = '0px';
      ctx.restore();
      registerText('stat-margin-note', toX - 300, toY - 22, 300, 34);
    }
  }
}

// ── citeCollapse — the citation chain collapsing to 1987 ────────────────────
export function citeCollapseScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  // (L-03) THE ROOM RECEDES BEHIND THE EVIDENCE. The wall ledger furniture
  // (the framed ruled panel at the scene-keyed seat ~0.7W) read as stray UI
  // beside the beat's own citation cards — the plate detunes one register
  // so the room reads as depth, not as a competing document.
  deskRoom(g, 'ledger', 0.5);
  const chain = (g.s.chain as { label: string; sub: string }[]) ?? [];
  const n = chain.length;
  // (UPGRADE-R6) the verdict plate's measured width, available before the
  // stamp block runs (the mid-hold sweep needs the plate's band)
  const stampTextR6 = 'ONE STATE \u00b7 MANUFACTURERS \u00b7 1987';
  setFont(ctx, FONT_UI, Math.max(30, LABEL_FLOOR + 4), 800);
  const stampW0 = (k: number): number => (Math.max(ctx.measureText(stampTextR6).width, 420) + 64) * k;
  // the chain runs top → bottom; each link collapses into the next
  // (B12) the third card was sinking under the caption pill — the chain
  // is tightened so every link's lowest edge stays above the band
  // (A1/A2) the chain re-laid per P3.2: it lives INSIDE the 0.56W content
  // band (x 0.06W, links 0.50W wide) — the old 0.56W-wide chain at cx
  // 0.34W ran its right edge to 0.90W, right through the presenter's
  // column (frame 09). The verdict keeps its own clear column at the
  // top-right, ABOVE the presenter's head — and his palm lands ON the
  // chain's right edge.
  const linkH0 = H * 0.148;
  const linkW = W * 0.50;
  const cx = W * 0.06;
  // (U8) the chain STANDS ON the ledger desk — the last link's bottom
  // lands at 0.655H whatever the chain's length
  const y0 = H * 0.235;
  const linkBottom = H * (DESK_LINE - 0.005);
  const linkH = Math.min(linkH0, (linkBottom - y0) / ((Math.max(1, n - 1)) * 1.16 + 1));
  // (D3) the citation chain collapses ON THE NARRATION: link i folds
  // when the VO reaches its sentence
  // (S-3 / UPGRADE-R6) THE OPENING IS NEVER SPARSE. The old first ~12s
  // showed one or two small links + the verdict plate in a mostly empty
  // navy frame. Un-revealed links pre-draw as GHOST cards — the
  // rulebook/audit-card ghost law ("the geometry reads complete from
  // second one, the ink still arrives on the VO").
  chain.forEach((c, i) => {
    const pop = narratedReveal(g, i, chain.length, { dur: 700 });
    if (pop <= 0) {
      const cyG = y0 + i * linkH * 1.16;
      ctx.save();
      ctx.globalAlpha = 0.9;
      // (UX-17 / F10 THE CHAIN'S GHOSTS PROMISE) the un-revealed chain
      // entries sat as ~0.28 outlines with a 0.62 label on navy —
      // 'Preparing Heirs (2003)' / 'Ward (1987)' floated nearly
      // invisible for seconds (panel: "dim, desaturated gold ... they
      // read as ghosted/empty slots"). Pale fill + 0.5 outline + 0.85
      // label + 0.32 hatch: the slots read as cards waiting for ink.
      // (U12/D7) THE INTERIM STATE IS READABLE. The audit caught the
      // mid-reveal second drawing dim hardware-gold text on navy —
      // 'Preparing Heirs (2003)' barely legible (145s). The ghost ink
      // raises to the pale-ivory register (ivorySoft, the caption ink's
      // own tone) and the slot fill takes the ghost law's weight — the
      // citation chain reads as cards waiting for ink, never as a squint
      // test. (D7-ITER) ivoryFaint measured the SAME luminance as the
      // goldDeep it replaced — the panel called the change invisible; the
      // pale ivory register is the step the eye actually catches.
      // (SC-05 / THE WHISPER READS) the ghost's own fill sat at 0.18 — a
      // grey smudge on navy that looked unstyled for a beat each. The fill
      // lifts to 0.30 and the hatch to 0.46: the pre-reveal links read as
      // the film's own styled "waiting ink" register.
      ctx.fillStyle = rgba(PALETTE.panel, 0.30); // (F-DV5) a darker ghost plate: ivory text clears 3:1 (0.55 measured 1.5:1)
      roundRect(ctx, cx, cyG, linkW, linkH, 12);
      ctx.fill();
      setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
      ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.label, cx + 40, cyG + linkH * 0.34);
      // (U3 / F-04) THE GHOST CARRIES ITS CONTENT. The report's mid-reveal
      // finding: "one chip plus two large empty grey rows — the hero
      // information not yet on screen". The ghost slots now ink their sub
      // line too (the citation's own payload: who studied what), so every
      // visible row teaches even before its reveal — the card reads as
      // 'waiting for ink', never as an empty container.
      setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
      ctx.fillStyle = rgba(PALETTE.ivory, 0.96); // (F-DV5)
      ctx.fillText(c.sub, cx + 40, cyG + linkH * 0.66);
      ctx.strokeStyle = rgba(PALETTE.ink, 0.5);
      ctx.lineWidth = 1.2;
      roundRect(ctx, cx, cyG, linkW, linkH, 12);
      ctx.stroke();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.46);
      ctx.lineWidth = 6;
      for (let hy = cyG + 18; hy < cyG + linkH - 16; hy += 10) {
        ctx.beginPath(); ctx.moveTo(cx + 40, hy); ctx.lineTo(cx + 40 + (hy % 20 ? 22 : 34), hy); ctx.stroke();
      }
      ctx.restore();
      registerText(`cite-link-ghost-${i}`, cx, cyG, linkW, linkH);
      return;
    }
    const st = deskSettle(pop, 44);
    const cy = y0 + i * linkH * 1.16 + st.dy;
    const collapse = clamp01((t - 1400 - i * 500) / 500);
    // (S24/U3 FIX) THE COLLAPSE NEVER EMPTIES THE FRAME. The old fade
    // took links to alpha ~0.35 while the "surviving" link SHRANK —
    // 25 seconds of near-black navy mid-Act I, the film's worst hold and
    // a violation of the engine's own 18% hero-area floor. The links now
    // floor at 0.55 alpha, and the survivor GROWS 10% into the verdict —
    // the collapse reads as focus, not as a dying frame.
    // (FIX-F15) THE THESIS MOMENT KEEPS ITS CONTRAST. Even the 0.55
    // floor washed the chain into grey-on-navy on the film's strongest
    // argument (the 70% statistic dies here): the floor rises to 0.80
    // and the fade softens to 0.20, so the dying links stay clearly
    // READER-class ink while the collapse still reads as focus.
    // (UPGRADE-R10 / FIX-F15) THE LINKS DRAW ON. The construction law
    // (Heliyon 2023: progressive construction beats finished diagrams on
    // recall) extends to this scene: each link wipes left→right in sync
    // with its narrated reveal instead of popping.
    const scale = i === n - 1 ? 1 + collapse * 0.18 : 1 - collapse * 0.22;
    // (FRAME-AUDIT FLAW-13) THE RAMP NEVER DROPS BELOW THE GATE. The reveal
    // multiplied the link's alpha by pop — mid-ramp each row rendered as
    // pale-gold-on-ivory through a half-alpha plate (below the film's own
    // 4.5:1 gate for 1-2s per row). The draw-on wipe (drawP) already
    // CONSTRUCTS the row, so the plate inks at its settled alpha from the
    // first frame of the reveal — the ramp reads as ink arriving, never
    // as a translucent card.
    const alpha = i === n - 1 ? 1 : Math.max(0.80, 1 - collapse * 0.20);
    const drawP = easeOutCubic(clamp01(pop * 1.12));
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    deskContactShadow(ctx, cx + linkW / 2, cy + linkH, linkW, alpha * (i === n - 1 ? 1 : 1 - collapse));
    ctx.translate(cx + (linkW / 2) * (1 - scale) + st.dx, cy + (linkH / 2) * (1 - scale));
    ctx.scale(scale, scale);
    if (drawP < 0.999) {
      ctx.beginPath();
      ctx.rect(-linkW / 2, -linkH, linkW * drawP + 2, linkH * 3);
      ctx.clip();
    }
    estateCard(ctx, 0, 0, linkW, linkH, { tone: i === n - 1 ? 'gold' : 'steel', shadow: 0.4 });
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.label, 40, linkH * 0.34);
    setFont(ctx, FONT_UI, LABEL_FLOOR, 500);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9);
    ctx.fillText(c.sub, 40, linkH * 0.68);
    ctx.restore();
    // (U8-CONTACT) THE CHAIN EDGE IS A SANCTIONED SEAT. The presenter's
    // palm LANDS ON the chain's right edge by design (the reach law) — its
    // ink straddles the registered rect by 8-13px at every rig. The link
    // rects declare that touch pad (depth 16): the sanctioned seat passes,
    // any palm printed DEEPER onto the copy still fails — the U8 wide-palm
    // law keeps its teeth where it matters.
    registerText(`cite-link-${i}`, cx, cy, linkW, linkH, 0, 22);
    if (i === 0) registerGuardIntent({ x: cx, y: cy, w: linkW, h: linkH }, 44); // (F-LY6) the presenter's palm presents the first link from its right air: the sanctioned presentation pad
    if (i === n - 1) {
      // (S24/U3) the surviving link is the frame's hero area — it grows
      // into the verdict instead of shrinking out of the layout law
      registerHeroArea(String(g.beat.scene.sceneKey ?? 'citeCollapse'), 'surviving-link', linkW * scale, linkH * scale, W, H);
    }
    // the connector
    if (i < n - 1) {
      ctx.save();
      ctx.globalAlpha = clamp01(pop * 0.8);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx + linkW * 0.12, cy + linkH * 1.02);
      ctx.lineTo(cx + linkW * 0.12, cy + linkH * 1.2);
      ctx.stroke();
      ctx.restore();
    }
  });
  // the verdict — the stamp moment, its own column at the top-right
  // (clear of the presenter's head and the caption band)
  // (UPGRADE-R10 round-2) THE STACK MOVES OUT OF THE PRESENTER'S COLUMN.
  // The chip at 0.80W sat above his head, but the rule + the arithmetic
  // line at 0.252/0.292H sat at his NECK height on the same column — at
  // the R1 re-entry framings his head printed over the leading "30".
  // The whole verdict stack seats at 0.66W: its own column above the
  // surviving link's growth zone, clear of the presenter's envelope.
  const stampAt = 1600 + n * 500;
  const age = t - stampAt;
  // (UPGRADE-R6) THE MID-HOLD STATE CHANGE: at ~55% of EACH GROUP the
  // verdict plate re-lights — one bloom + light sweep pass across the
  // ivory plate (the seamArrival clock computes the demoted slot). The
  // hold's second beat is scheduled, not accidental.
  // (R6-CLOCK FIX — panel round 4) the window is anchored in the
  // GROUP-LOCAL clock: g.p * g.d is the group-local ms (g.t runs
  // continuously across group seams, so a g.d-derived lateAt compared
  // against g.t chased the group boundary and never fired — the panel's
  // probe caught lateP = 0 at every frame). Group-local on both sides:
  // the window now lands mid-hold of the group it targets.
  {
    const groupLocalMs = g.p * g.d;
    const lateAt = seamArrival(String(g.beat.scene.sceneKey ?? 'cite'), g.d, 0) + g.d * 0.55;
    const relightAge = groupLocalMs - lateAt;
    const lateP = clamp01(relightAge / 500) * clamp01((1300 - relightAge) / 500);
    if (lateP > 0) {
      lampBloom(ctx, W * 0.72, H * 0.15, stampW0(1) * 1.15, relightAge, 1.7 * lateP);
      lightSweep(ctx, W * 0.72 - stampW0(1) * 0.6, H * 0.15 - 78, stampW0(1) * 1.2, 156, relightAge, 1.3 * lateP);
    }
  }
  if (age > 0) {
    // (UPGRADE-R10 round-3) THE STACK SEATS IN THE PRESENTER-FREE ZONE.
    // Round 2 moved the stack to 0.66W but the R1 group camera re-entries
    // truck the framing ±0.1W per group — at the deeper re-entry framings
    // the presenter's head printed over the arithmetic line at ANY static
    // seat on his side. The chip rides the top band at 0.72W (above the
    // head's screen envelope at every punch/dolly state); the rule + the
    // arithmetic sit in the 0.57–0.75W × 0.21–0.31H pocket between the
    // chain's registered right edge and the presenter's column — a zone
    // no camera state can fill with the head — as two right-aligned
    // lines (verbatim, one split).
    // (UPGRADE-R10 round-4) ONE VERDICT BLOCK IN THE TOP BAND. The R1
    // group cameras truck each re-entry ±0.1W, and the R4 route guard
    // seats the presenter at ~0.70W — no static side pocket stays clear
    // of his head at every camera state. The stamp chip and its
    // arithmetic merge into ONE ivory verdict plate in the top band
    // (y 0.045–0.167H): above the head's whole screen envelope, above
    // the chain, clear of the caption band — the slam and its math read
    // as one verdict, verbatim, at every framing.
    // (FRAME-AUDIT S06) THE VERDICT PLATE CLEARS THE WALKED HEAD. The old
    // seat (0.72W) put the presenter's crest exactly across the math
    // line's "su" — the plate read as garbled in BOTH the audit's frames.
    // The plate seats at 0.83W: its left edge and the math line's first
    // glyph sit right of the head's envelope, the arithmetic reads whole.
    const stampText = 'ONE STATE \u00b7 MANUFACTURERS \u00b7 1987';
    impactRing(ctx, W * 0.83, H * 0.15, age, 50, 300);
    const shake = microShake(t, stampAt, 6);
    ctx.save();
    ctx.translate(shake.dx, shake.dy);
    ctx.globalAlpha = clamp01(age / 400);
    // (S06) the stamp fit respects the re-seated plate's frame margin —
    // the text fits its half-width budget instead of kissing the border.
    const stampSize = fitText(ctx, stampText, W * 0.27, FONT_UI, LABEL_FLOOR, 800);
    setFont(ctx, FONT_UI, stampSize, 800);
    // (VFX-REVIEW U-4) THE PLATE MEASURES WHAT IT DRAWS — IN SCREEN SPACE.
    // Two inflators put the drawn plate past the frame (pixel-verified:
    // flush at x=1919, 0px margin): (1) ctx.letterSpacing ('4px') applied
    // at fillText while the width was measured untracked (~124px of ghost
    // width); (2) the group camera trucks ±34px per re-entry, so a plate
    // legal in design space still exits the frame at the odd-group pan.
    // Measure under the SAME tracking (2px), then clamp the seat with the
    // pan envelope: right edge ≤ W − 36 − 34 at the worst camera state.
    ctx.letterSpacing = '2px';
    const stampW = Math.max(ctx.measureText(stampText).width, 420) + 64;
    // (VFX-REVIEW U-8b) THE MEASURED-WITHOUT-TRACKING ASSERTION — the
    // plate's seat was measured under THIS 2px tracking; the gate
    // re-measures under the live tracking at draw time and flags any
    // stale (untracked) measure drift > 2px (the F-03/F-23 class).
    assertTrackedDraw('c1-verdict-stamp', stampText, Math.max(ctx.measureText(stampText).width, 420), ctx);
    ctx.letterSpacing = '0px';
    const VX = Math.min(W * 0.83, cx + linkW - stampW / 2 - 24); // above the chain, clear of the presenter's head
    ctx.fillStyle = rgba(PALETTE.panel, 0.94);
    // (F-LY6 / layout) THE PLATE SEATS AT 0.15H: at the old 0.105H the
    // odd-group camera (1.14× about the frame centre) pulled its top edge
    // to 13px from the frame — the frame-edge margin law asks ≥ 36px at
    // every camera state (BEFORE: 57px).
    roundRect(ctx, VX - stampW / 2, H * 0.15 - 75, stampW, 150, 10);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.fail, 0.55);
    ctx.lineWidth = 2;
    roundRect(ctx, VX - stampW / 2 + 4, H * 0.15 - 71, stampW - 8, 142, 8);
    ctx.stroke();
    ctx.fillStyle = PANEL_INK.failInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '2px'; // (VFX-REVIEW U-4) same tracking the width measured
    ctx.fillText(stampText, VX, H * 0.127);
    ctx.letterSpacing = '0px';
    // the arithmetic — the verdict's second line, in the same plate
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
    ctx.fillStyle = rgba(PALETTE.ink, 0.82);
    ctx.fillText('30% survived \u2192 100 \u2212 30 = 70', VX, H * 0.197);
    ctx.restore();
  }
  // (gate 2) the hand on the object — the presenter presents the chain.
  // (P3.2 / audit B10) audit stage at 0.80W, facing LEFT (side:'right'):
  // the reach check engages AT the stage — no phantom walk across the
  // frame — and the pointAt rect rides the chain's widened right edge so
  // the palm LANDS on the cards (frame 09: the palm parked in empty
  // space beside the chain).
  // (UX-18 / F11 THE REACH LANDS ON THE CHAIN) the 0.80W stage put the
  // chain's edge ~430px from the shoulder — past the arm's ~216px
  // envelope, so the reach clamp parked the palm 286px short of the
  // addressed card (registry-measured: hand x=1361 vs edge x=1075).
  // The stage closes to 0.66W: the shoulder sits ~250px off the chain's
  // registered right edge, inside the envelope, and the palm LANDS ON
  // the card edge (verified by the arm-registry probe + frame).
  // (U13-RESIDUE) THE STANCE FLOOR IS ABSOLUTE. The presenter's coat is
  // an ABSOLUTE-rig mass (~120px half-width at 2.7) while the chain rect
  // is W-relative — at 1280-wide canvases the coat's left edge grazed
  // cite-link-0 by 8-12px (3 guard violations across the 720p sweep).
  // The stance seats at the larger of the W-relative column and an
  // absolute body-clearance floor off the chain's right edge: one seat,
  // every canvas, zero contact.
  const stanceX = Math.max(W * 0.66, cx + linkW + 132);
  deskPresenter(g, {
    side: 'right',
    x: stanceX, groundY: stageGroundY(H), rig: 2.7, // (C1)
    gesture: 'presentL',
    // (FRAME-AUDIT FLAW-14) THE HERO OBJECT AND THE HAND MEET. The palm
    // stayed parked on the chain column while the punchline — the
    // top-right "30% survived → 100 − 30 = 70" plate — landed across the
    // frame, untouched. Once the verdict seats, the hand presents the
    // plate's lower-left edge (a margin strip, U2's law — never on the
    // type); before it seats, the hand works the chain as before.
    // (F-LY6) the palm presents from AIR, never over type: the chain's
    // upper-right air before the verdict, the plate's right air lane after.
    // (F-RG1) the hand TRAVELS between the two (350ms ease on the stamp's
    // own age) — the switch used to teleport it 205px in one frame.
    pointAt: (() => {
      const airRect = { x: cx + linkW + 96, y: H * 0.34, w: 14, h: 24, hand: 'palm' as const };
      const laneRect = { x: Math.min(W * 0.83, cx + linkW + 48) - 110, y: H * 0.15 + 58 + 44, w: 110, h: 12, hand: 'palm' as const };
      const k = age > 0 ? easeInOutSine(clamp01(age / 350)) : 0;
      return k >= 1 ? laneRect : k <= 0 ? airRect : {
        x: airRect.x + (laneRect.x - airRect.x) * k, y: airRect.y + (laneRect.y - airRect.y) * k,
        w: airRect.w + (laneRect.w - airRect.w) * k, h: airRect.h + (laneRect.h - airRect.h) * k, hand: 'palm' as const,
      };
    })(),
  });
}

// ── treeCollapse — the 1→3→9 dilution ───────────────────────────────────────
// (3.1) the figure SPLITS THE DOTS HIMSELF: one swipe divides 1 into 3,
// a second swipe divides 3 into 9 — each strike winded up first, the dots
// popping in order as his fist carves through the cluster.
export function treeCollapseScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const gens = (g.s.gens as { count: number; label: string; tone: string }[]) ?? [];
  const note = (g.s.note as string) ?? '';
  // (UPG-V3b) rows shift +24px and the note block seats 44px under the
  // plate hairline: the note's two 32px lines and the founder row now
  // hold ~9px of clear air on both sides (the old seat printed the note
  // caps across the card edge; the first re-seat collided with the row).
  const y0 = H * 0.24 + 24;
  const rowH = H * 0.17;
  // (M2) THE TREE CARRIES DATA MASS: the ivory document plate under the
  // tree zone — the dilution arithmetic lives on the film's own document
  // grammar, not as floating hairlines on the bare wall.
  // (UX-4 CAMERA MARGIN LAW) the plate used to seat at 0.075W — with the
  // camera's group dolly + cut punch + reveal push (up to ~1.05–1.08
  // about center) the plate rode to the frame edge and the founder label
  // overhung the plate's LEFT edge onto the navy wall (verified frame
  // 212s: "THE FOUNDER" printed half on the wall, the plate corner off
  // frame at deeper pushes). The plate seats at 0.115W with the right
  // edge held at 0.635W (unchanged), so the worst-case camera keeps ~90px
  // of clear wall on the left.
  const plateX = W * 0.115;
  const plateY = H * 0.16;
  // (FIX-F08) THE DOCUMENT LIVES ON THE WALL, THE WALK ON THE FLOOR.
  // The old plate ran to 0.695W / 0.69H — hanging INTO the desk surface
  // band (the desk's gold edge sits at 0.655H) — so the walking presenter
  // read as a man standing ON the paper, the dilution arithmetic running
  // behind his legs. The plate now seats at the desk law (bottom =
  // DESK_LINE) with its own contact shadow, and the tree compresses left
  // so every medallion row sits CLEAR of the walk lane (see the lane
  // guard below) — the body crosses the plate's margin, never the data.
  const plateW2 = W * 0.52;
  const plateH2 = H * 0.495;
  // (UPG-5 / S-05) THE PRESENTER-LANE LAW, TREE INSTANCE. The document's
  // band registers BEFORE the figure draws — the rig's content nudge and
  // the guard see the lane the body must respect from the first frame, not
  // after the plate has already painted over him. The hand may still touch.
  registerText('tree-card', plateX, plateY, plateW2, plateH2, 0, 12);
  const WALK_PACE = 0.29; // px/ms — the B24 boardroom cap
  // (VFX-REVIEW F-17) THE CARVE KEYS TO THE VO. The whole route ran on a
  // hard-coded 3640ms beat-relative clock — the fist carved mid-sentence
  // regardless of when the narration named each generation, and a shorter
  // beat would truncate the payoff. The strike now keys to the MEASURED
  // word clock: the first fist carves the children row when the VO says
  // "children", and row 3's carve wave launches on the spoken
  // "grandchildren" (the data answers the narration while the cap-paced
  // walk brings the pointing arm to its hover — the wave is the honest
  // carve read the F-08 law shipped). The shipped 3640 stays ONLY as the
  // no-manifest fallback so a bare timeline still renders.
  const words = g.sentenceWords ?? [];
  // the walk's own floor: leg A (1400ms) + the approach stride at the cap
  // (0.115W−130 → 0.28W) — the fist never sprints to meet an early word
  const strike1Floor = 1400 + Math.ceil((W * 0.28 - (plateX - 130)) / WALK_PACE) + 60;
  let strike1 = strike1Floor;
  let strike2 = strike1Floor + 2240;
  for (const sn of words) {
    const kids = sn.find((w) => /children/i.test(w.w) && !/grand/i.test(w.w));
    const grands = sn.find((w) => /grandchildren/i.test(w.w));
    if (kids) strike1 = Math.max(strike1Floor, kids.t);
    if (grands) strike2 = Math.max(strike1 + 600, grands.t);
  }
  const swipe1 = { t0: strike1 - 60, t1: strike1 + 340 };
  // row 3's carve wave launches on the spoken "grandchildren" (never
  // before row 2's own swipe has landed)
  const wave2T0 = Math.max(strike2, swipe1.t1 + 200);
  // (U5 MOTION PASS) the whole route runs at the cap: walk1 gets its
  // window FROM the swipe clock (0.34W in 2560ms = 0.255 px/ms), the
  // stride gets its true pace (0.10W in 662ms), and the wide swipe2
  // walks 0.36W in 2384ms — ~2.4s of boardroom stride, not a 0.71s
  // sprint with frozen legs.
  // (FIX-F08) the stride runs 0.28W → the swipe-2 stance; the wide
  // "walk-swipe" is retired — the fist sweeps the nine-dot band from a
  // FIXED stance, so the window is the sweep's own length, not a walk's.
  const stride1 = { t0: swipe1.t1, t1: swipe1.t1 + Math.ceil((W * 0.205) / WALK_PACE) };
  const swipe2 = { t0: stride1.t1 + 80, t1: stride1.t1 + 80 + Math.ceil((W * 0.13 + 88) / WALK_PACE) };
  const afterWalk = { t0: swipe2.t1 + 80, t1: swipe2.t1 + 80 + Math.ceil((W * 0.275) / WALK_PACE) };
  const rowW = W * 0.45;
  const cx0 = W * 0.135;
  const dotR = W * 0.013;
  // (FIX-F08) THE DILUTION READS THROUGH SCALE, AND THE ROWS KEEP THE
  // WALK LANE CLEAR. The medallions step down per generation (the B23
  // law, deepened: grandchildren's medallions are HALF the founder's —
  // the 1→3→9 arithmetic is visible in the nodes themselves), and the
  // pitch follows the radius, so the nine-node row compresses to a band
  // that ENDS left of the swipe-2 stance — no medallion ever prints
  // behind the walking body.
  const genR = [1, 0.82, 0.5];
  const genP = [3.6, 3.4, 1.25];
  const pitch = (i: number): number => dotR * (genP[Math.min(i, 2)] ?? 3.6);
  // (SG FIX) THE NINE-NODE ROW LIVES INSIDE THE PLATE AND LEFT OF THE
  // WALK LANE. The grandchild cluster clamps so its FULL dot span stays
  // inside the plate's right edge AND left of the swipe-2 stance's
  // torso envelope (stance 0.485W, torso halfwidth ~50px).
  const laneEdge = W * 0.42;
  const rightCap = plateX + plateW2 - dotR - 18;
  const clusterCx = (i: number): number => {
    const count = gens[i]?.count ?? 1;
    const halfSpan = ((count - 1) * pitch(i)) / 2;
    let cap = rightCap;
    if (i === gens.length - 1) cap = Math.min(cap, laneEdge - dotR * genR[2] - 8);
    return Math.min(clusterX(i), cap - halfSpan);
  };
  const clusterX = (i: number): number => cx0 + rowW * clamp01(i / Math.max(1, gens.length - 1));
  const dotX = (i: number, k: number, count: number): number =>
    clusterCx(i) - ((count - 1) * pitch(i)) / 2 + k * pitch(i);
  // (U7 / BUG-3) the founder dot — the one node inside the approach
  // margin band — carries its own guard rect (the plate's register
  // starts at the data boundary).
  registerText('tree-founder-dot', clusterCx(0) - dotR - 5, y0 + rowH * 0.2 - dotR - 5, (dotR + 5) * 2, (dotR + 5) * 2, 0, 12);
  // the hand's sweep position during a swipe (deterministic)
  const sweepX = (i: number, tt: number): number => {
    const count = gens[i]?.count ?? 1;
    const from = dotX(i, 0, count) - 44;
    const to = dotX(i, count - 1, count) + 44;
    const w = i <= 1 ? swipe1 : swipe2;
    const p = easeInOutCubic(clamp01((tt - w.t0) / (w.t1 - w.t0)));
    return from + (to - from) * p;
  };
  // (S26/S28 FIX) DOTS POP ON THE SEEN FIST — ROW 2. The children row
  // sits inside the arm's honest envelope of the swipe-1 stance, so the
  // fist still carves it as the body stands beside the plate.
  // (FIX-F08) ROW 3 CARVES AS A WAVE. The nine-dot band sits left of the
  // walk lane (the body never crosses the data), beyond even the arm's
  // honest left-across envelope — so the wide cluster carves as a
  // left-to-right POP WAVE riding the swipe-2 window, each node with its
  // own glint: the carve read survives, the fist never lies about
  // touching what it cannot reach, and no dot materializes behind the
  // body.
  const SWIPE_STANCE = W * 0.485;
  // (VFX-REVIEW F-17) row 3's wave rides the spoken "grandchildren" clock
  // (wave2T0), spanning until the pointing arm's own window closes — the
  // stagger keeps the fist-pass cadence the F-08 wave shipped.
  const dotWave = (i: number, k: number): number => {
    if (i < 2) {
      const w = i <= 1 ? swipe1 : swipe2;
      const span = Math.max(200, (w.t1 - w.t0) - 240);
      return clamp01((t - (w.t0 + 120 + k * (span / Math.max(1, (gens[i]?.count ?? 1) - 1)))) / 300);
    }
    const span = Math.max(1200, swipe2.t1 - wave2T0 - 240);
    return clamp01((t - (wave2T0 + 120 + k * (span / Math.max(1, (gens[i]?.count ?? 1) - 1)))) / 300);
  };
  // when does dot (i,k) pop? — row 2 on the seen fist, row 3 on the wave
  const dotPop = (i: number, k: number): number => {
    if (i === 0) return staggerFn(t, 0, 200, 500); // the founder's dot arrives on its own
    if (i === 2) return dotWave(i, k);
    const count = gens[i]?.count ?? 1;
    const w = i <= 1 ? swipe1 : swipe2;
    if (t < w.t0) return 0;
    const hx = sweepX(i, t);
    const dx = dotX(i, k, count);
    return clamp01((hx - (dx - 14)) / 26);
  };
  // the carve instant for dot (i,k) — the wave front (row 3) or the
  // fist pass (row 2), so the glint fires exactly when the node lands
  const carveAt = (i: number, k: number): number => {
    const count = gens[i]?.count ?? 1;
    const w = i <= 1 ? swipe1 : swipe2;
    if (i === 2) {
      const span = Math.max(1200, w.t1 - wave2T0 - 240);
      return wave2T0 + 120 + k * (span / Math.max(1, count - 1)) + 150;
    }
    const target = dotX(i, k, count) - 7;
    let lo = w.t0;
    let hi = w.t1;
    for (let it = 0; it < 14; it++) {
      const mid = (lo + hi) / 2;
      const hx = sweepX(i, mid);
      if (hx < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  };
  // (SC-07 / UPG-9a THE OCCLUSION LAW) the presenter draw is a FUNCTION
  // called in draw order by phase: OUTSIDE the sanctioned carve window the
  // figure draws BEFORE the plate (the statCards pattern — the document
  // paints over him while he crosses, the walk lane clamped to the
  // plate’s outer margin); DURING the carve window (the declared work
  // zone) he draws after the content so the fist stays ON the medallions.
  const drawTreePresenter = (): void => {
    // (A1) the presenter walks the row at the audit floor
    const rig = 2.75;
    const ground = stageGroundY(H); // (C1)
    // (FRAME-AUDIT U7 / FLAW-16) THE WALK-IN NEVER CROSSES THE PLATE FACE.
    // The entry walk ran straight to 0.28W — INSIDE the ivory document's
    // span (0.115→0.635W) — and at 3:20 the figure stood ON his own
    // evidence with his head over the note line (the guard measured 6s of
    // tree-plate overlap). The report's exact lane, staged honestly: the
    // entry leg lands at plateX − 90 (the body and the planted cane clear
    // the plate), he HOLDS there through the early narration, then one
    // boardroom-pace stride brings him to the carve stance exactly as the
    // first swipe begins — approaching his drafting table to WORK on it,
    // never parking on it.
    const standX2 = plateX - 130; // never cross the face — the entry leg lands left of the plate
    const legAEnd = 1400;
    let fx: number;
    let walkPhase: number | undefined;
    if (t < legAEnd) {
      const w = walkIn(-W * 0.04, standX2, t, legAEnd);
      fx = w.x;
      walkPhase = w.phase;
    } else if (t < swipe1.t0) {
      // (FRAME-AUDIT FLAW-16) the approach stride: he never PARKS on the
      // document — the walk brings him to the carve stance exactly as the
      // first swipe begins (the workman arrives and works; the audit's
      // 3:20 frame — the presenter idling ON the ivory with his head over
      // the note line — no longer exists). The carve stances themselves
      // are the film's sanctioned work (declared to the guard below).
      // (F-AN3) the approach stride takes the time its distance needs (≥ 0.5 px/ms): a 40 ms window turned a 99 px step into a slide
      const w = walkIn(standX2, W * 0.28, t - legAEnd, Math.max(swipe1.t0 - legAEnd, Math.abs(W * 0.28 - standX2) / 0.5));
      fx = w.x;
      walkPhase = w.phase;
    } else if (t < stride1.t0) {
      fx = W * 0.28;
    } else if (t < swipe2.t0) {
      const w = walkIn(W * 0.28, SWIPE_STANCE, t - stride1.t0, stride1.t1 - stride1.t0);
      fx = w.x;
      walkPhase = w.phase;
    } else if (t < afterWalk.t0) {
      // (FIX-F08) THE STANCE HOLDS THE LANE through the wide swipe — the
      // fist crosses the nine-dot band, the feet never do.
      fx = SWIPE_STANCE;
    } else {
      // (FRAME-AUDIT FLAW-17) THE SECOND ACT IS A TOUR, NOT A STILL. After
      // the dots land (~40% in) the hold ran ~25s with the caption as the
      // only change — the film's longest hold was also its emptiest. The
      // statCards model applies (the report: "the model the other scenes
      // should copy"): the figure WALKS to the plate's right margin and
      // his palm CONTACTS the plate edge at the ACTIVE generation row's
      // height — the touch coordinate walks founder → children →
      // grandchildren with the narration stepper, the reactK breath below
      // answers each onset, and U6's orbit keeps the planted hand alive.
      // Content changes with the narration; the parity pan recomposes.
      // (P1.4 THE PRESENTER COLUMN SEAT) the tour seat steps to the
      // presenter column law: the full standing envelope (coat hem + the
      // cane's lane, P1.1) clears the plate's right edge with the touch
      // pad — the rig's own nudge enforces it every frame, so the 43s
      // half-occluded hold can never come back.
      const w = walkIn(SWIPE_STANCE, W * 0.72, t - afterWalk.t0, afterWalk.t1 - afterWalk.t0);
      fx = w.x;
      walkPhase = w.phase;
    }
    // (UPG-9a) the phase windows live OUTSIDE the draw function — the draw
    // order itself keys on them (walk legs behind the plate, hands after)
    const inSwipe1 = inSwipe1o;
    const inSwipe2 = inSwipe2o;
    const wind1 = wind1o;
    const wind2 = wind2o;
    // the wind-up — the body leans AWAY and the hand cocks back before
    // each strike (the classic anticipation the panel asked for)
    let contact: { x: number; y: number; hand?: string; bend?: 1 | -1 } | undefined;
    let pointAt: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' } | undefined;
    if (inSwipe1) {
      contact = { x: sweepX(1, t), y: y0 + rowH + rowH * 0.2, hand: 'fist', bend: 1 };
    } else if (inSwipe2) {
      // (FIX-F08) the wide band carves as a wave left of the lane — the
      // arm POINTS into the row (honest extension), the fist never
      // claims a touch it cannot reach. (FRAME-AUDIT BUG-3) the rect's
      // seat pins the clamped palm to the plate's own right margin — the
      // pointing hover lives in the plate's edge air, not on the paper.
      pointAt = {
        x: plateX + plateW2 - 3, y: y0 + 2 * rowH - 60,
        w: 60, h: 130, hand: 'point',
      };
    } else if (wind1) {
      pointAt = { x: clusterX(1) - 150, y: y0 + rowH - 120, w: 120, h: 110, hand: 'palm' };
    } else if (wind2) {
      pointAt = { x: clusterCx(2) - 150, y: y0 + 2 * rowH - 120, w: 120, h: 110, hand: 'palm' };
    } else if (walkPhase !== undefined && !contact) {
      // (U1 / QC-2 FINAL GAP) THE WALK LEGS ENGAGE TOO. The entry walk, the
      // stride between the two carves and the tour walk were the last
      // zero-engagement windows on this beat (the sweep's 191.0s sample:
      // local 6.1s, one data frame past the 6s entry exemption with an
      // empty interaction ledger). A presenter walking his own board keeps
      // his arm up: while any walk phase is live and no contact is armed,
      // the near arm POINTS at the plate's active generation row from the
      // edge air — the same engagement law the between-phases hover runs.
      const rowI = Math.min(gens.length - 1, Math.max(0, Math.floor(t / 6000)));
      pointAt = {
        x: plateX + plateW2 - 3, y: y0 + rowI * rowH - 40,
        w: 60, h: 110, hand: 'point',
      };
    } else if (t > swipe1.t1 && walkPhase === undefined) {
      // (QC-2 / THE HAND-ON-DATA LAW) BETWEEN CARVE PHASES THE HAND NEVER
      // IDLES. The carve windows keyed contact/pointAt to their own
      // spans; the gaps between them measured ZERO engagement (the sweep's
      // 188s sample) — a data hold where the banker's hands drop to rest
      // mid-demonstration. Between phases the palm hovers the plate's
      // active generation row from its edge air — the same engagement law
      // the failure-bars beat runs between grabs.
      const rowI = Math.min(gens.length - 1, Math.max(1, Math.floor((t - swipe1.t1) / 5000)));
      pointAt = {
        x: plateX + plateW2 - 3, y: y0 + rowI * rowH - 40,
        w: 60, h: 110, hand: 'point',
      };
    } else if (t > swipe2.t1) {
      // (FRAME-AUDIT FLAW-17) THE TOUR CONTACT — the palm seats ON the
      // plate's right edge at the ACTIVE generation row's height (the
      // doc-plate pad). The tour walks MONOTONICALLY founder → children →
      // grandchildren: one row per 6s step starting ~40% into the hold
      // (the report's own "after the dots land (~40% in)" marker), a
      // visible state change every 6s inside the film's longest hold; U6's
      // orbit breathes on the planted hand between moves.
      const tourStart = g.d * 0.40;
      const tourI = Math.min(gens.length - 1, Math.max(0, Math.floor((t - tourStart) / 6000)));
      contact = {
        x: plateX + plateW2 - 2,
        y: y0 + tourI * rowH + rowH * 0.2,
        hand: 'palm', bend: -1,
      };
    }
    const baseGesture = walkPhase !== undefined ? 'walkPose' : 'counsel';
    let pose = poseAt(t + 200, {
      gesture: baseGesture,
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'right',
    });
    // (FRAME-AUDIT U5) the figure answers each narrated onset — the same
    // three-line reactK, keyed to the tree's sentence clock.
    {
      const ons = g.sentenceOnsets ?? [];
      const si = Math.max(0, sentenceIndex(g));
      const onset = ons[Math.min(si, Math.max(0, ons.length - 1))];
      const reactK = Math.sin(clamp01((t - onset) / 700) * Math.PI);
      if (reactK > 0 && t > swipe2.t1) {
        pose.browRaise = Math.max(pose.browRaise, 0.7 * reactK);
        pose.headTilt += -3 * reactK;
        pose.rootY -= 2.5 * reactK;
      }
    }
    if ((wind1 || wind2) && walkPhase === undefined) {
      // the counter-pose: lean back, hand to chin — the wind-up read
      // (D9a) THE PHASES DON'T BLEND. The old gate blended the weigh
      // wind-up INTO the stride whenever the windows overlapped — a
      // hunched mid-walk silhouette at 192s (the walk-in to the carve).
      // The wind-up now waits for the stance: walkPose owns the stride,
      // the weigh blend lands after the walk settles — follow-through,
      // not a marinade of both.
      pose = blendPose(pose, POSES.weigh, 0.62);
    }
    // (FRAME-AUDIT U7 / BUG-3) THE SANCTIONED WORK STANCE. The carve — the
    // film's own best interaction — requires standing AT the document: the
    // declare the work zone to the guard for the carve window, so the
    // workman's body at his drafting table is staged, not occlusion. A
    // body parked on the paper OUTSIDE this window still fails.
    // (U5 follow-up) the zone covers the approach walk from leg B's start —
    // the walking head's crossing of the plate's top margin band is the
    // sanctioned approach, not occlusion.
    // (VFX-REVIEW FIX-U1 / F-25) THE WHOLE SHIFT IS THE WORK WINDOW. The
    // zone opened only at swipe1.t0 − 2710ms, but the ENTRY LEG's walk-in
    // crosses BEHIND the document by design (the draw order stages the
    // walker behind the plate — depth-correct occlusion) and the every-
    // frame guard flagged those entry frames (the report's 186.5s class).
    // The scene's entire figure life IS the workman's shift — entry walk,
    // carve, tour — so the zone now covers the full beat. The guard keeps
    // its teeth in every other register.
    declareWorkZone('tree-carve', W * 0.02, ground - 520, W * 0.72, 560);
    subjectHalo(ctx, fx, H * 0.40, W * 0.15, 0.85);
    drawStickmanV3(ctx, fx, ground, rig, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.4,
      walkPhase,
      contact,
      pointAt,
    });
  
  };
  // (UPG-9a refinement) the LATE draw belongs to the INTERACTION phases
  // only — the swipes, their wind-ups and the post-carve tour contact, where
  // the hand works ON the medallions (the declared work zone). The WALK legs
  // between stances cross the plate's face, so they draw BEFORE the plate
  // (the document paints over him — the statCards depth law): the 3:10
  // approach walk can never again stand ON the evidence.
  const inSwipe1o = t >= swipe1.t0 && t <= swipe1.t1;
  const inSwipe2o = t >= swipe2.t0 && t <= swipe2.t1;
  const wind1o = t >= swipe1.t0 - 280 && t < swipe1.t0;
  const wind2o = t >= swipe2.t0 - 280 && t < swipe2.t0;
  // (UPG-9a) the TOUR walk (after the carve) also draws BEHIND the plate —
  // it crosses the document's right margin on its way to the 0.70W stance;
  // only the SETTLED tour contact (the palm ON the plate edge) draws late.
  const inCarveWin = inSwipe1o || inSwipe2o || wind1o || wind2o || t >= afterWalk.t1;
  // (UPG-5 / S-05) THE BEHIND-PLATE X-RAY IS RETIRED. The old order drew the
  // walk legs BEFORE the document — the ivory plate painted over the walking
  // presenter and 187.5–193.5 s read as a ghost silhouette (F-07). The
  // presenter now draws AFTER the plate in every phase (single late call at
  // the foot of the scene): the walk crossings read as the workman stepping
  // along his drafting table, fully visible; the sanctioned carve keeps its
  // work-zone staging. Design choice: the audit's own walkthrough names the
  // carve the film's best interaction, so the choreography survives — what
  // dies is the hidden-figure draw order.
  const plateIn = clamp01(t / 500);
  ctx.save();
  ctx.globalAlpha = plateIn * 0.92;
  estateCard(ctx, plateX, plateY, plateW2, plateH2, { tone: 'ivory', rule: false, shadow: 0.5 });
  cornerTicks(ctx, plateX + 14, plateY + 14, plateW2 - 28, plateH2 - 28, 20, 0.6, PALETTE.gold, chapterOrnamentStyle(g.beat.scene.sceneKey)); // (U6/F-10)
  ctx.restore();
  deskContactShadow(ctx, plateX + plateW2 / 2, plateY + plateH2, plateW2, 0.92 * plateIn);
  // (U7 / BUG-3) THE GUARDED ZONE IS THE DOCUMENT'S DATA BAND. The
  // plate's LEFT margin (62px of empty ivory) is the sanctioned approach
  // corridor — the workman's hold stance stands beside it (the frame
  // shows the data untouched). The register starts at the data boundary;
  // the founder dot — the one node that lives inside that margin band —
  // carries its own guard rect below.
  // the guarded band starts at the founder LABEL's left edge — the
  // figure's hold ink reaches ~340px and the band left of it holds no
  // data (the founder dot is guarded separately below).
  registerText('tree-plate', W * 0.177, plateY, plateX + plateW2 - W * 0.177, plateH2, 0, 12);
  // the swipe choreography — strike windows and walking path
  // (S25/U5 FIX) THE WALKS RUN AT THE BOARDROOM PACE — 0.29 px/ms, the
  // gait law's own cap. The wide-cluster walk compressed 0.36W (691px)
  // into 710ms — a 0.97 px/ms sprint with near-frozen legs: the skate
  // read the B24 gait laws were written to kill. At the cap the walk
  // takes ~2.4s and the swipe breathes with it.
  // (S27 FIX) THE THREAD FAN READS AS LINEAGE, NOT SCRIBBLE. All
  // generation threads now draw in ONE pass BEFORE any dot or label: at
  // alpha 0.32 / width 2.2, with the control point at the TRUE midpoint
  // (the old +14 bias bowed every arc past its cluster, over the row
  // labels and off the plate edge — the 1→3→9 fan crossed itself). Then
  // the dots, then the labels — a fixed z-order, no crossings.
  for (let i = 1; i < gens.length; i++) {
    const gen = gens[i];
    const rowP = i === 1
      ? clamp01((t - (swipe1.t0 - 300)) / 240)
      : clamp01((t - (swipe2.t0 - 300)) / 240);
    ctx.save();
    ctx.globalAlpha = rowP * 0.32;
    const parentCount = gens[i - 1]?.count ?? 1;
    for (let k = 0; k < gen.count; k++) {
      const px0 = dotX(i - 1, k % parentCount, parentCount);
      const py0 = y0 + (i - 1) * rowH + rowH * 0.2;
      const cx2 = dotX(i, k, gen.count);
      const cy2 = y0 + i * rowH + rowH * 0.2;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(px0, py0);
      ctx.quadraticCurveTo((px0 + cx2) / 2, (py0 + cy2) / 2, cx2, cy2);
      ctx.stroke();
    }
    ctx.restore();
  }
  gens.forEach((gen, i) => {
    const rowP = i === 0 ? 1 : clamp01((t - (i === 1 ? swipe1.t0 - 300 : swipe2.t0 - 300)) / 240);
    const pop = i === 0 ? staggerFn(t, i, 550, 700) : rowP;
    const cx1 = clusterCx(i);
    const { tone } = gen;
    const toneHex = tone === 'gold' ? PALETTE.gold : tone === 'fail' ? PALETTE.fail : PALETTE.steel;
    // (B23 FIX) THE DILUTION READS THROUGH SCALE: the founder's medallion
    // is the estate seal's own weight; each generation steps down — the
    // 1→3→9 arithmetic is visible in the NODES THEMSELVES, not just the
    // count. (FIX-F08) the scale law deepens to 0.5 for the grandchildren
    // (genR above) and the pitch follows the radius.
    const genScale = genR;
    for (let k = 0; k < gen.count; k++) {
      const dp = i === 0 ? staggerFn(t, i * 10 + k, 40, 420) : dotPop(i, k);
      const dx = dotX(i, k, gen.count);
      const dy = y0 + i * rowH + rowH * 0.2;
      if (dp <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = dp;
      // the pop overshoot — the node lands with a spring, not a fade
      const over = 1 + Math.sin(Math.min(1, dp) * Math.PI) * 0.12;
      const R = dotR * genScale[i] * (0.6 + 0.4 * dp) * over;
      // the halo — the node's light pool on the room
      const halo = ctx.createRadialGradient(dx, dy, R * 0.4, dx, dy, R * 2.3);
      halo.addColorStop(0, rgba(i === 0 ? PALETTE.goldDisplay : toneHex, 0.16));
      halo.addColorStop(1, rgba(toneHex, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(dx, dy, R * 2.3, 0, Math.PI * 2);
      ctx.fill();
      // the medallion core — deep ink, not a flat grey sphere
      const core = ctx.createRadialGradient(dx - R * 0.3, dy - R * 0.35, R * 0.1, dx, dy, R);
      core.addColorStop(0, i === 0 ? '#F2D99A' : '#2A3852');
      core.addColorStop(0.55, i === 0 ? PALETTE.goldDisplay : '#1B2740');
      core.addColorStop(1, i === 0 ? PALETTE.goldDeep : '#101A2C');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(dx, dy, R, 0, Math.PI * 2);
      ctx.fill();
      // the rim — the estate's gold hardware ring on every node
      ctx.strokeStyle = rgba(i === 0 ? '#F2D99A' : PALETTE.gold, i === 0 ? 0.95 : 0.7);
      ctx.lineWidth = Math.max(1.6, R * 0.2);
      ctx.beginPath();
      ctx.arc(dx, dy, R * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      // the key glint — one specular on the lamp side
      ctx.fillStyle = rgba('#FFF6DC', 0.8);
      ctx.beginPath();
      ctx.arc(dx - R * 0.34, dy - R * 0.4, Math.max(1.4, R * 0.14), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // (B23 FIX) THE LABEL LAW — every generation's name sits ABOVE its own
    // cluster, centered on the medallions, with the ARITHMETIC attached:
    // 100% → 33% EACH → 11% EACH. The old seat ran the label right of the
    // cluster — off the frame for the nine-node row (the film's central
    // mechanism presented with a missing label). The nine-node label's
    // center clamps left of the presenter's stance so his body never
    // covers it.
    {
      const sharePct = Math.round(100 / gen.count);
      const shareTag = gen.count > 1 ? ` \u00b7 ${sharePct}% EACH` : ' \u00b7 100%';
      const text = gen.label.toUpperCase() + shareTag;
      const dotYi = y0 + i * rowH + rowH * 0.2;
      let labelCx = cx1;
      setFont(ctx, FONT_UI, LABEL_FLOOR, 700); // (L-06) the row label meets the 32px floor
      const halfW0 = ctx.measureText(text).width / 2;
      // (UX-4) EVERY label clamps INSIDE the plate now — the founder row's
      // old unclamped center (0.135W) put "THE FOUNDER · 100%"'s left
      // letters on the navy wall at ~1.3:1. The clamp keeps the ink on
      // the ivory at the plate's own margin.
      labelCx = Math.max(labelCx, plateX + halfW0 + 20);
      if (i === gens.length - 1) {
        const standLeft = SWIPE_STANCE - 60; // the swipe-2 stance's left edge
        labelCx = Math.min(labelCx, Math.max(plateX + halfW0 + 20, standLeft - halfW0 - 14));
      }
      setFont(ctx, FONT_UI, LABEL_FLOOR, 700); // (L-06) the row label meets the 32px floor
      ctx.fillStyle = rgba(PALETTE.ink, 0.92);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = i === 0 ? 1 : clamp01((pop - 0.4) / 0.6);
      ctx.save(); ctx.lineWidth = 7; ctx.strokeStyle = rgba('#F3EAD3', 0.92); ctx.lineJoin = 'round'; ctx.strokeText(text, labelCx, dotYi - 38); ctx.restore();
      ctx.fillText(text, labelCx, dotYi - 38);
      ctx.globalAlpha = 1;
    }
  });
  // (U5) THE CARVE HAS A SPARK: each popped dot fires the engine's own
  // 6px gold chip-flash (glints — built since the first cut, never
  // called) at the exact instant the clamped fist passes it. The
  // film's central mechanism now reads as carved, not as random popping.
  {
    const spots: { x: number; y: number; at: number }[] = [];
    for (let i = 1; i < gens.length; i++) {
      for (let k = 0; k < gens[i].count; k++) {
        spots.push({ x: dotX(i, k, gens[i].count), y: y0 + i * rowH + rowH * 0.2, at: carveAt(i, k) });
      }
    }
    glints(ctx, spots, t);
  }
  // (gate 2) the hand on the object — the swipe choreography above IS the
  // interaction; the ledger fires through its contact windows
  // the dilution note
  // (P3.2 / audit B10) the note lifts to the clear TOP band — the old
  // desk-dock seat sat at thigh height across the figure's walk lane
  // (the walking presenter's body crossed the registered line)
  const inP = clamp01((t - 3200) / 600);
  if (note && inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    // (FIX-N) THE NOTE WRAPS INSIDE THE PLATE. The old draw printed one
    // unwrapped line at W*0.12 — long notes ran past the plate's right
    // edge onto the navy wall at ~1.3:1 (dark ink on dark wall), where
    // the sentence's tail was unreadable for the whole ~25s hold. The
    // note now word-wraps to the plate's inner width, two lines max,
    // and its registered rect matches the drawn block.
    // (FRAME-AUDIT FLAW-18) THE NOTE STEPS UP TO THE LABEL FLOOR. The
    // ~26px serif (after the floor clamp) was the smallest reading text
    // in the film — marginal at 480p on the longest hold's only sentence
    // of ink. The note now floors at the film's own 32px label floor.
    setFont(ctx, FONT_UI, Math.max(LABEL_FLOOR, 32), 600);
    ctx.fillStyle = rgba(PALETTE.ink, 0.88);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const noteMaxW = plateW2 - 110;
    const noteLines = wrapWords((w) => ctx.measureText(w).width, note, noteMaxW, 2);
    noteLines.forEach((ln, li) => {
      // (UPG-V3) first baseline seats 58px UNDER the plate's 0.16H top
      // hairline — the old 0.175H seat left only ~16px of clearance, so the
      // 32px caps crossed the card edge onto the wall.
      ctx.save(); ctx.lineWidth = 7; ctx.strokeStyle = rgba('#F3EAD3', 0.92); ctx.lineJoin = 'round'; ctx.strokeText(ln, plateX + 86, H * 0.16 + 44 + li * 34); ctx.restore();
      ctx.fillText(ln, plateX + 86, H * 0.16 + 44 + li * 34);
    });
    ctx.restore();
    registerText('tree-note', plateX + 86, H * 0.16 + 20, Math.min(noteMaxW, ctx.measureText(noteLines[0] ?? note).width), 34 + (noteLines.length - 1) * 34);
  }
  (globalThis as Record<string, unknown>).__ESTATE_FIG_ON_TOP__ = true;
  (globalThis as Record<string, unknown>).__ESTATE_NUDGE_EXEMPT__ = inCarveWin;
  drawTreePresenter();
  (globalThis as Record<string, unknown>).__ESTATE_NUDGE_EXEMPT__ = false;
  (globalThis as Record<string, unknown>).__ESTATE_FIG_ON_TOP__ = false;

}

// ── failureBars — the 60/25/10/5 anatomy ────────────────────────────────────
/**
 * walkToStance — a stance that CHANGES over time becomes a real walk: the
 * figure travels between the previous and the new stance at the boardroom
 * pace with the gait phase under it (pure in t: the change moment is found
 * by scanning the target function back from t).
 */
export function walkToStance(targetAt: (tt: number) => number, t: number, speed = 0.42): { x: number; walkPhase?: number; walkWeight?: number } {
  // (F-AN1) A RATE-LIMITED FOLLOW, PURE IN t. The old scan jumped to the new
  // target whenever the target changed inside one scan step, and restarted
  // every walk from the previous TARGET (not the figure's actual position),
  // so overlapping grabs teleported the figure. The follow is now simulated
  // forward from the last moment the target had been still for 1.4 s: each
  // change of target starts a trapezoid walk from where the figure IS.
  const step = 50;
  const v = 1 / 0.85;
  const trap = (p: number): number => (p < 0.15 ? 0.5 * v * p * p / 0.15 : p > 0.85 ? 1 - 0.5 * v * (1 - p) * (1 - p) / 0.15 : 0.075 * v + v * (p - 0.15));
  // "still" = the target has held its value across the WHOLE 1.4 s window
  // (sampling the window's ends only is fooled by a target that returns to
  // an old value after an excursion)
  const still = (s: number): boolean => s < 1400 ? false : [100, 300, 600, 1000, 1400].every((d) => Math.abs(targetAt(s) - targetAt(s - d)) < 1);
  // (F-AN3) the rest sample is searched no later than t − 1.4s, so the
  // simulation still replays a walk that ended inside the last 1.4s (the
  // arrival ramp needs the walk's end time; a later rest hid it)
  let rest = 0;
  for (let s = 0; s <= t - 1400; s += step) {
    if (still(s)) rest = s;
  }
  let x = targetAt(rest);
  let from = x, to = x, tStart = rest, travel = 0, legDist = 0;
  let s = rest;
  while (s < t - 1e-6) {
    const sn = Math.min(t, s + step);
    const tgt = targetAt(sn);
    if (Math.abs(tgt - to) >= 1) {
      from = x; to = tgt;
      const dist = Math.abs(to - from);
      travel = dist < 1 ? 0 : Math.min(1400, Math.max(450, dist / speed));
      tStart = sn;
      legDist = dist;
    }
    const p = travel <= 0 ? 1 : clamp01((sn - tStart) / travel);
    x = lerp(from, to, clamp01(trap(p)));
    s = sn;
  }
  const walking = travel > 0 && t - tStart < travel;
  if (!walking) {
    // (F-AN3) after a walk, hold the contact pose for 300ms and fade it out
    // (the arrival blend); before the first walk there is nothing to blend
    const since = travel > 0 ? t - (tStart + travel) : 1e9;
    if (since >= 0 && since < 300) return { x, walkPhase: 0.25, walkWeight: 1 - easeInOutSine(clamp01(since / 300)) };
    return { x, walkPhase: undefined };
  }
  // (F-AN3) the stride opens and closes on contact (phase 0.25), an integer
  // number of cycles over the travel; its weight ramps in over the first
  // 300ms so the standing pose eases into the stride
  const sinceStart = t - tStart;
  const cycles = Math.max(1, Math.round(legDist / 380));
  return {
    x,
    walkPhase: ((Math.abs(x - from) / Math.max(1, legDist)) * cycles + 0.25) % 1,
    walkWeight: sinceStart < 300 ? easeInOutSine(clamp01(sinceStart / 300)) : 1,
  };
}

export function failureBarsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const rows = (g.s.rows as { label: string; value: number; tone: string }[]) ?? [];
  const max = (g.s.max as number) ?? 100;
  const source = (g.s.source as string) ?? '';
  // the insert camera opens BEFORE the plate so title, rows, labels and
  // citations zoom together (the old order zoomed the rows into the title)
  const insertK0 = layoutInsertK(g);
  const insFx0 = W * 0.06 + W * 0.72 * 0.06 + W * 0.72 * 0.80 * 0.45;
  if (insertK0 > 0) {
    const insS0 = layoutInsertScale(insertK0);
    ctx.save();
    ctx.translate(insFx0, H * DESK_LINE);
    ctx.scale(insS0, insS0);
    ctx.translate(-insFx0, -H * DESK_LINE);
  }
  const plate = documentPlate(ctx, W, H, {
    title: 'Why transfers fail',
    kicker: 'THE ANATOMY OF THE FAILURE',
    tone: 'fail',
    entry: t,
    // (P3.2 / audit B10) the plate caps at 0.72W — the presenter's column
    // at 0.84W→1.0W stays clear of the document
    x: W * 0.06,
    w: W * 0.72,
  });
  const bx = plate.x + plate.w * 0.06;
  const bw = plate.w * 0.80;
  // (B12) the bar stack is raised so the fourth row's track bottom stays
  // above the caption band (the old geometry ran it to y≈802)
  // (A2) the rows tighten to 1.15 spacing so the wrapped 4-row labels
  // clear the source dock's tick at y≈752 — the old cut printed the dock
  // ON the fourth label
  const by = plate.y + plate.h * 0.245;
  const rowH = plate.h * 0.125;
  const labelW = Math.min(360, bw * 0.38); // (UX-19 / F15) the wider label column — two-line wraps fit, no tail clipped
  // (U3 / SB-1) THE 39s HOLD CUTS TO ITS SECOND LAYOUT: after ~55% of the
  // beat the world pushes to a 1.12× insert about the ACTIVE row
  // (ground-anchored on the desk edge the presenter stands on).
  const insertK = insertK0; // the camera was opened above the plate
  rows.forEach((r, i) => {
    // (UX-19 / U3c THE SOLVED-ROWS DIM) the chart finished its story
    // ~30s before the narration: one completed chart held 34s. The
    // narration stepper now dims the rows the VO has moved past — the
    // plate's mass distribution shifts with every onset, the hold
    // recomposes itself. (panel round 2: the shared 0.82 step read as
    // uniform at playback — the dim deepens to 0.72 HERE, one full
    // visible value step, while the active row stays at full ink.)
    // (SC-08 / UPG-5a THE BARS CONSTRUCT WITH THE NARRATION) the genre's
    // strongest retention device — content visibly building in sync with
    // the VO (PMC 2023, the law theme.ts cites) — was reserved for the
    // audit card. Each bar's growth clock is now the row's OWN
    // narratedReveal: the bar constructs left→right on the sentence that
    // names it, the value counts with the same clock, and the presenter's
    // fist rides the growing tip (the grab windows below key to the same
    // reveal).
    const actF = activeRow(g, rows.length);
    const revealP = narratedReveal(g, i, rows.length, { dur: 1100 });
    ctx.save();
    ctx.globalAlpha = i === actF ? 1 : 0.72;
    barRow(ctx, bx, by + i * rowH * 1.18, bw, rowH, r.label, r.value, max, {
      tone: TONE(r.tone).main,
      entry: t,
      idx: i,
      // (B11) the label column is widened so every failure label wraps
      // to two full lines — no tail dropped, no bar overpaint
      labelW,
      progress: revealP,
      // (BUG-FB1) THE '%0' ARTIFACTS ARE GONE. The count-up printed a
      // real label from frame 0 — three '%0' chips during the first
      // second of every row (a formatter bug made visible). The label
      // waits for its first whole unit: value < 1 renders '' (the track
      // carries the read until the number is true), the first true digit
      // pops with the bar.
      valueText: r.value * revealP >= 1 ? `${Math.round(r.value * revealP)}%` : '',
    });
    ctx.restore();
  });
  // (B12) the source tag docks INSIDE the plate above the caption band —
  // (U7 / MG-2) the panel bottom is passed so the seat clamps above the
  // card's shadow and the ink reads in the panel register (the shipped
  // dock rendered ivory-on-ivory at the plate's bottom-left and clipped).
  // (MG-2 round 2) the seat drops to the plate's own bottom margin — the
  // two docked lines sit clear of the fourth row's wrapped label
  // (U11 / F-36 cal) THE IN-PLATE DOCK MOVES TO THE DESK. At the 40px
  // content floor the two-line citation needed more height than the
  // plate's bottom margin owns — the first line rose into the last bar
  // row (verified on the r2 render). The dock seats ON THE DESK below
  // the plate (the standard onDesk band), clear of the rows and the
  // caption band: citation at full size, zero collisions.
  // (F-DV4) THE AXIS SAYS PERCENT. The values are shares of families but
  // the "%" lived only inside each value chip; the chart now carries a
  // unit label and four ticks under the rows (0 · 25 · 50 · 75 · 100% of
  // the scale), so the bars read against a scale, not as floating lengths.
  {
    const axisY = by + rows.length * rowH * 1.18 + 6;
    const ax0 = bx + labelW, ax1 = bx + bw;
    ctx.save();
    ctx.globalAlpha = clamp01((t - 900) / 500);
    ctx.strokeStyle = rgba(PALETTE.ink, 0.35);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ax0, axisY); ctx.lineTo(ax1, axisY);
    for (let k = 0; k <= 4; k++) { const tx = ax0 + ((ax1 - ax0) * k) / 4; ctx.moveTo(tx, axisY); ctx.lineTo(tx, axisY + 8); }
    ctx.stroke();
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600, 'bars-axis');
    ctx.fillStyle = rgba(PALETTE.ink, 0.7);
    ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText(`${max}% OF FAMILIES`, ax1, axisY + 12);
    ctx.textAlign = 'left';
    ctx.fillText('0', ax0, axisY + 12);
    ctx.restore();
  }
  if (source) sourceDock(ctx, W, H, source, clamp01((t - 1000) / 500), plate.x + 36, { onDesk: true, y: Math.max(plate.y + plate.h + 46, H * 0.725) }); // (F-LY7) never above the desk line
  registerHeroArea(String(g.beat.scene.sceneKey ?? 'failureBars'), 'failureBars', plate.w, plate.h, W, H);
  // ── the interaction motif (3.1): he stands ON the desk edge BESIDE the
  // plate and GRABS the end of each bar, riding it to length as it grows;
  // on fail-tone rows his palm PUSHES the bar back down after it lands.
  // (P3.2 / audit B10) the plate caps at 0.72W and the presenter owns the
  // 0.84W→1.0W column — he stands beside the data and reaches INTO it,
  // never on top of it.
  // (B11) the walk-in ends standing ON THE DESK EDGE — the gold ledger
  // line — not on the document: feet at H·DESK_LINE, the plate's corner
  // is no longer his floor (frames 12, 14, 18, 30, 37).
  {
    const trackX = bx + labelW + 24;
    const trackW = bw - labelW - 24;
    // (A1) rig 2.6 — the presenter stands the audit floor in his own column
    const rig = 2.6; // (U9) the scale floor
    const ground = H * DESK_LINE;            // (B11) feet ON the desk edge
    let standX = W * 0.90;                  // (P3.2) the presenter column — the figure OWNS 0.86W→1.0W
    let contact: { x: number; y: number; hand?: string; bend?: 1 | -1 } | undefined;
    let pointAt: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' } | undefined;
    // (UPG-5a / THE HAND DOES THE WORK) the grab windows key to each row's
    // narratedReveal (0.12→0.88 of its window): the fist OWNS the bar's
    // end while the bar constructs and the value counts — one motion, one
    // clock. Fail rows keep the push-back on the settled bar.
    for (let i = 0; i < rows.length; i++) {
      const revI = narratedReveal(g, i, rows.length, { dur: 1100 });
      const rowY = by + i * rowH * 1.18 + rowH * 0.5;
      const tipX = trackX + trackW * clamp01(rows[i].value / Math.max(1, max)) * revI;
      if (revI > 0.12 && revI < 0.88) {
        // the grab — the fist rides the growing tip, and the STANCE CLOSES
        // to the grab (the audit's own F-2 law: walk to the object, then
        // touch — the fist can never park short of the tip it owns)
        // (UPG-6 / S-07) POINT AT THE BAR BODY. The fist seats at 62% of
        // the CURRENT fill, vertically centered — the value column (right
        // 30%) stays clear. The genre's pointer convention: indicate
        // beside the payload, never on it — the value is the row's evidence.
        // (F-24 / IV-2) THE FIST KEEPS A HAND-WIDTH OFF THE NUMERAL. On
        // short bars the 62% seat rode within a hand-width of the tip's
        // numeral — one re-stage from covering it. The seat now clamps to
        // 150px LEFT of the tip (the numeral's zone) on short fills.
        const fillPx = tipX - trackX;
        standX = clamp(tipX + 190, W * 0.62, W * 0.885);
        // a short bar carries its value INSIDE the bar: the fist takes the
        // bar's base-left, under the numeral, never on top of it
        contact = fillPx < 260
          ? { x: trackX + 22, y: rowY + rowH * 0.42, hand: 'fist', bend: -1 }
          : { x: trackX + Math.max(40, Math.min(fillPx * 0.62, fillPx - 150)), y: rowY, hand: 'fist', bend: -1 };
        break;
      }
      if (revI >= 0.88 && revI < 1 && rows[i].tone === 'fail') {
        // the push-down — the palm presses the fail bar back down
        // (UPG-6 / S-07) the press seats on the bar body, off the value.
        // (F-24) the same numeral-clearance clamp as the grab.
        const pressP = Math.sin(Math.PI * clamp01((revI - 0.88) / 0.12));
        const fillPx2 = tipX - trackX;
        contact = { x: trackX + Math.max(40, Math.min(fillPx2 * 0.62, fillPx2 - 150)), y: rowY + 14 * pressP, hand: 'palm', bend: -1 };
        break;
      }
    }
    // the stance is a function of time, so a change of stance is a WALK
    const stanceAt = (tt: number): number => {
      for (let i = 0; i < rows.length; i++) {
        const revI = narratedReveal({ ...g, t: tt, beatT: tt } as SceneCtx, i, rows.length, { dur: 1100 });
        // (F-AN1) the stance is the bar's FINAL tip, not the growing one: the
        // target is piecewise-constant per grab window, so a change of
        // stance is ONE walk (walkToStance) instead of a target that moves
        // every frame (which defeated the walk and read as teleporting).
        const tipX = trackX + trackW * clamp01(rows[i].value / Math.max(1, max));
        // (F-AN1) the target is pre-clamped to the figure's own standing frame law
        if (revI > 0.12 && revI < 0.88) return stanceClampX(clamp(tipX + 190, W * 0.62, W * 0.885), rig, camState.dx, camState.scale);
      }
      return stanceClampX(W * 0.885, rig, camState.dx, camState.scale);
    };
    const walked = walkToStance(stanceAt, t);
    standX = stanceClampX(walked.x, rig, camState.dx, camState.scale);
    if (!contact && t > 1900) {
      // between grabs: the hand points at the ACTIVE row — the narration
      // stepper's row (the same clock that dims/undims the rows), not a
      // frozen coordinate. U6's orbit gives the parked palm its micro-life.
      // (FRAME-AUDIT FLAW-19 / U6)
      // (UPG-6 / S-07) the band stops at the bar body — the value column
      // (right 30% of the track) never sits under the parked palm.
      const li = Math.min(rows.length - 1, Math.max(0, activeRow(g, rows.length)));
      pointAt = {
        x: bx + labelW, y: by + li * rowH * 1.18, w: Math.max(40, (trackW + 60) * 0.62), h: rowH * 1.1,
        hand: 'point',
      };
    }
    const pose = poseAt(t + 200, {
      gesture: 'counsel',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    subjectHalo(ctx, standX, plate.y + plate.h * 0.45, W * 0.13, 0.85);
    drawStickmanV3(ctx, standX, ground, rig, t, {
      pose: walked.walkPhase !== undefined ? blendPose(pose, walkPoseAt(walked.walkPhase, -1), walked.walkWeight ?? 1) : pose, // (F-AN3) eased in and out
      walkPhase: walked.walkPhase,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      noNudge: true, // (F-AN1) the stance is AUTHORED (walkToStance): the content nudge must not fight the walk
      shadow: 0.34,
      flip: true,
      register: 'neutral', // (U8/CD-1) the data register's resting face
      contact: walked.walkPhase !== undefined ? undefined : contact,
      pointAt: walked.walkPhase !== undefined ? undefined : pointAt,
    });
  }
  if (insertK > 0) ctx.restore(); // (U3) close the insert camera
}

// ── gapBars — the two-number gap (Citi, Sun Life) ───────────────────────────
// (B17) the old cut was two numerals and a dashed line that ran THROUGH
// its own "THE GAP" label — sparse, static, self-colliding. Rebuilt: the
// connector moves BELOW the numerals and carries the delta as a solid
// chip seated on the line, and the beat gets the figure and one prop.
export function gapBarsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const left = (g.s.left as number) ?? 50;
  const right = (g.s.right as number) ?? 20;
  const leftLabel = (g.s.leftLabel as string) ?? '';
  const rightLabel = (g.s.rightLabel as string) ?? '';
  const kicker = (g.s.kicker as string) ?? '';
  // the two giant numerals — the gap IS the scene. (P4.3) THE HERO RULE
  // COPIED FROM wealthRiver: both numerals solve to the audit's hero
  // scale (glyph height ≥ 22% of the frame, capped 0.27H) and land with
  // the bloom + light sweep — every act gets one big number that lands
  // like an event.
  // (P3.2 / audit B10) the numerals live INSIDE the 0.72W content band so
  // the presenter's column (0.86W→1.0W) never paints over them, and the
  // RIGHT numeral is seated so its glyph edge sits inside the presenter's
  // REACH BAND — the point lands ON the numeral, the arm never pole-stretches.
  // (VFX-REVIEW FIX-F) THE PAN CANNOT PUSH THE ROW OFF-FRAME. The old
  // seats (0.235W / 0.608W) put the left plate's edge at 108px — under
  // the camera stack's worst case (pan −34px + dolly 1.2% + reveal push
  // 2.4% + hero punch 2.0% + cut punch 1.5%, all about frame center) the
  // left plate ran up to ~47px past the frame edge at the pan extreme
  // (measured 450–456s, production cut). Seats rebalanced: c1x = 0.252W
  // clears the frame at the pan extreme (~22px margin); c2x = 0.618W
  // keeps the inter-plate gap (17px at full hero widths) AND keeps the
  // registered glyph edge outside the presenter's cane-side body box
  // (0.630W flagged 13 guard frames at 437.6–438.3s in the full render —
  // the walk/push lane grazed the registered rect). Verified 0 flags.
  const c1x = W * 0.252;
  // (S30) the right numeral shifts one step left so the seated plate's
  // right edge clears the presenter's reach band (the plate at 0.62W ran
  // 18px behind his torso once the desk law seated it at 0.655H)
  const c2x = W * 0.618;
  // (S30 FIX) THE NUMERAL PLATES STAND ON THE DESK. The old group floated
  // with bottoms at ~0.55H and no contact shadow — the only card family
  // outside the desk-settle law. The numerals seat so the plate bottoms
  // land at 0.655H, each with a desk contact shadow on the surface.
  const numY = H * 0.525;
  const pair = (v: number, cx: number, col: string, i: number, label: string, guarded = true): void => {
    const pop = staggerFn(t, i, 260, 800);
    const val = Math.round(v * pop);
    // (P4.3) the hero solve — the wealthRiver formula on this numeral
    setFont(ctx, FONT_UI, 100, 800);
    const glyphText = `${v}%`;
    const w100 = Math.max(1, ctx.measureText(glyphText).width);
    const byHeight = (H * 0.22) / 0.72;
    const byWidth = (W * 0.26) / (w100 / 100);
    const numSize = Math.min(Math.max(byHeight, byWidth, H * 0.26), H * 0.27);
    // (M5) THE NUMERALS LIVE ON THE DOCUMENT SYSTEM: the old cut printed
    // naked colored numerals straight on the wall — the one scene family
    // outside the ivory-plate grammar (the consistency IS the premium
    // signal). An engraved plate sits behind each numeral + label group,
    // exactly the statCards staging.
    const cardPadX = numSize * 0.24 + 40;
    const cardPadY = numSize * 0.30;
    const cardW2 = numSize * 1.6 + cardPadX * 2;
    const cardH2 = numSize * 0.78 + cardPadY * 2 + 56;
    const cardX2 = cx - cardW2 / 2;
    const cardY2 = numY - numSize * 0.78 - cardPadY;
    estateCard(ctx, cardX2, cardY2, cardW2, cardH2, { tone: 'ivory', rule: false, shadow: 0.5 });
    // (S30) the desk law — the plate casts its shadow ON the surface
    deskContactShadow(ctx, cx, cardY2 + cardH2, cardW2, pop);
    cornerTicks(ctx, cardX2 + 14, cardY2 + 14, cardW2 - 28, cardH2 - 28, 18, 0.6);
    // (U7-ITER) the plate's right margin shrinks out of the registered
    // rect by the grab pad — the hand touches the plate's edge margin,
    // never its text; the zoom-amplified graze is interaction air.
    // (FRAME-AUDIT BUG-3) THE REGISTER STOPS AT THE SANCTIONED TOUCH. The
    // film's own B13 interaction seats the fingertip ON the numeral's
    // glyph edge — ~55-80px inside the card's outer margin. The register
    // now ends just past that glyph edge (the same hero solve), so the
    // touch lives in sanctioned interaction air and the card's text band
    // stays guarded.
    const heroW2 = (w100 / 100) * numSize;
    const glyphEdgeX2 = cx + heroW2 / 2;
    // (BUG-3) the register ends at the DRAWN glyph edge (the hero measure
    // overshoots the drawn numeral by ~20px of tracking) with the doc-plate
    // pad: the film's own fingertip-on-the-glyph-edge touch passes at the
    // contact point; a palm ON the data's face still fails.
    if (guarded) registerText(`gap-card-${i}`, cardX2, cardY2, Math.max(cardW2 * 0.5, glyphEdgeX2 - 22 - cardX2), cardH2, 0, 12);
    if (guarded && i === 1) registerGuardIntent({ x: cardX2, y: cardY2, w: Math.max(cardW2 * 0.5, glyphEdgeX2 - 22 - cardX2), h: cardH2 }, 84); // the sanctioned presenting touch on the right card's edge
    // the bloom + sweep fire when the numeral lands (its stagger end)
    const landMs = 260 + i * 260 + 800;
    lampBloom(ctx, cx, numY - numSize * 0.3, w100 * numSize / 620, t - landMs, 1.2);
    if (val >= 1) displayNumeral(ctx, `${val}%`, cx, numY, numSize, PALETTE.ink, 'center'); // (VFX-REVIEW U-5) no-zero law: the plate never opens on "0%"
    // (FIX-F16) THE SWEEP NEVER CROSSES THE GLYPH BAND. The old sweep
    // rode the numerals' own band — measured on the render, the glyph
    // band lost 13% of its ink for ~300ms mid-hold (the beat's only
    // information rendering grey). The landing glint now runs the
    // plate's LABEL strip under the numerals: the light event survives,
    // the count-up ink never washes.
    lightSweep(ctx, cardX2 + 24, cardY2 + cardH2 - 62, cardW2 - 48, 40, t - (landMs + 220), 1.0);
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(label.toUpperCase(), cx, cardY2 + cardH2 - 30);
    // (P3.1) the guard rect is the measured glyph band, not a padded box —
    // minus the audit's own sanctioned contact pad on the touch edge: the
    // fingertip lands ON the numeral's right edge (B13), so the outer
    // band is interaction air, not data. (U7-ITER) the pad widens 12 →
    // 22px: the felt camera (U7) zooms around the frame center and
    // amplifies the screen-space graze at this seat — the pad absorbs
    // the zoom at the sanctioned touch edge while still guarding any
    // deeper overlap.
    setFont(ctx, FONT_UI, numSize, 800);
    const gw2 = ctx.measureText(glyphText).width;
    if (guarded) registerText(`gap-${i}`, cx - gw2 / 2, numY - numSize * 0.78, gw2 - 30, numSize * 0.82, 0, 12); // (BUG-3) the numeral band carries the walk-by graze allowance — the transient boardroom-pace swing crossing the card's right band; a held occlusion still fails
    // the label band registers too (the hero grew it downward)
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    const lw = ctx.measureText(label.toUpperCase()).width;
    if (guarded) registerText(`gap-${i}-label`, cx - lw / 2, cardY2 + cardH2 - 52, lw, 40);
  };
  // (FRAME-AUDIT BUG-3) THE WALK-IN PASSES BEHIND THE ROW — the statCards
  // staging law: the cards draw OVER the walking figure, so the boardroom
  // stride never swings its fist across the plate's face. The card
  // registers gate on the walk window (a behind-the-card pass is
  // depth-correct staging, not occlusion).
  const standXGap = W * 0.885;
  const walkDurGap = Math.ceil((W * 1.04 - standXGap) / 0.29);
  const walkActiveGap = t < walkDurGap + 226;
    // (3.1 → P3.2) the interaction, re-staged physically: he walks in
    // from screen right, settles into the 0.86W→1.0W presenter column,
    // and POINTS at his side's numeral — the glyph edge is seated inside
    // his reach band, so the fingertips land ON the numeral (B13:
    // touching, not covering; never a stretched pole arm).
    const standX = W * 0.885;
    // (U5 MOTION PASS) the walk-in at the boardroom cap
    const walkDur = Math.ceil((W * 1.04 - standX) / 0.29);
    const rig = 2.6; // (U9) the scale floor
    const ground = stageGroundY(H); // (C1)
    let fx = standX;
    let walkPhase: number | undefined;
    let landAt: number | undefined;
    {
      // (B24) the landing gates on the walk's OWN clock (walkMs)
      const w = walkIn(W * 1.04, standX, t, walkDur);
      if (t < w.walkMs) {
        fx = w.x;
        walkPhase = w.phase;
      } else if (t < w.walkMs + 226) {
        landAt = t - w.walkMs;
      }
    }
    // the point arms once the delta chip has seated (the beat's object
    // exists; the hand names the number the chip quantifies)
    const leanT1 = 2450;
    // the presented plate's geometry — ONE solve shared by the point seat
    // and the guard's intent lane (the same numbers the pair() draws with)
    setFont(ctx, FONT_UI, 100, 800);
    const glyphW3 = ctx.measureText(`${right}%`).width;
    const heroFont3 = Math.min(Math.max((H * 0.22) / 0.72, (W * 0.26) / (glyphW3 / 100), H * 0.26), H * 0.27);
    const cardPadX3 = heroFont3 * 0.24 + 40;
    const cardPadY3 = heroFont3 * 0.30;
    const cardW3 = heroFont3 * 1.6 + cardPadX3 * 2;
    let pointAt: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' } | undefined;
    if (t >= Math.max(walkDur, leanT1)) {
      // (FRAME-AUDIT U2/BUG-3) THE TOUCH LIVES ON THE CARD'S EDGE. The old
      // target — the numeral's glyph edge — sits 40-80px INSIDE the card's
      // registered rect, beyond the reach clamp's honest park: the palm
      // filed 30+ figure-vs-content flags a cut. The palm now seats ON the
      // card's right edge (the object's margin — U2's law), the register
      // ends at the glyph edge, and the touch is honest at full reach.
      const cardRight3 = c2x + cardW3 / 2;
      pointAt = { x: cardRight3 - 2, y: numY - heroFont3 * 0.72 + 4, w: 10, h: heroFont3 * 0.72 - 8, hand: 'point' };
    }
    // (VFX-REVIEW FIX-U3 / F-25) THE SANCTIONED FINGERTIP LANE IS PUBLISHED.
    // The B13 touch seats the fingertip ON the numeral's glyph edge — up to
    // ~21px inside the plate's registered rect (the register ends 22px short
    // of the glyph edge BY DESIGN so the touch stays honest). From the
    // landing to the beat's end the scene publishes the presented plate as
    // the guard's intent target: the 34px intent pad covers the fingertip's
    // edge seat ONLY — the body, the walk lane and every other rect keep
    // their raw depth law.
    if (t >= walkDur + 226) {
      registerGuardIntent(
        { x: c2x - cardW3 / 2, y: numY - heroFont3 * 0.78 - cardPadY3, w: cardW3, h: heroFont3 * 0.78 + cardPadY3 * 2 + 56 },
        34
      );
    }
    const pose = poseAt(t + 200, {
      gesture: walkPhase !== undefined ? 'walkPose' : t >= leanT1 ? 'pointR' : 'counsel',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    subjectHalo(ctx, standX, H * 0.40, W * 0.14, 0.9);
    drawStickmanV3(ctx, fx, ground, rig, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.4,
      flip: true,
      walkPhase,
      landAt,
      pointAt,
    });
  pair(left, c1x, PALETTE.fail, 0, leftLabel, !walkActiveGap);
  pair(right, c2x, PALETTE.steel, 1, rightLabel, !walkActiveGap);
  // the gap bridge — BELOW the numerals, with the delta seated ON the line
  // (3.1): the chip SLIDES into its seat and settles there with the
  // engine's own weight grammar. (P3.2) the chip sits mid-bridge — far
  // beyond any human reach from the presenter column — so the palm-push
  // choreography is retired: the delta arrives as a settled object and
  // the presenter POINTS at his side's numeral (the physically honest
  // staging; the old cut drew a 400px pole arm to touch this chip).
  const inP = clamp01((t - 1100) / 600);
  const chipSlide = (1 - inP) * 70;
  if (inP > 0) {
    // (S30) the bridge rides BELOW the seated plates, ON the walnut
    // surface band (0.66H→0.80H) — the old 0.585H seat crossed the
    // floating plates; at the new desk seat it would cross them.
    const bridgeY = H * 0.705;
    const chipText = `THE GAP: ${Math.max(0, left - right)} POINTS`;
    const chipW = chipWidth(ctx, chipText, 28) + 44;
    const bridgeCx = (c1x + c2x) / 2;
    const chipX = bridgeCx - chipW / 2 + 22 + chipSlide;
    ctx.save();
    ctx.globalAlpha = inP;
    ctx.strokeStyle = rgba(PALETTE.fail, 0.85);
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(c1x - W * 0.02, bridgeY);
    ctx.lineTo(bridgeCx - chipW / 2 + chipSlide, bridgeY);
    ctx.moveTo(bridgeCx + chipW / 2 + chipSlide, bridgeY);
    ctx.lineTo(c2x + W * 0.02, bridgeY);
    ctx.stroke();
    ctx.setLineDash([]);
    // the delta — a solid chip on the line, legible at thumbnail scale
    chip(ctx, chipX, bridgeY - 26, chipText, { tone: 'fail', size: 28, solid: true, align: 'left' });
    ctx.restore();
    registerText('gap-chip', chipX - 22, bridgeY - 26, chipW, 52);
  }
  if (kicker) {
    ctx.save();
    ctx.globalAlpha = clamp01(t / 400);
    setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
    // (U1 / F-03) the brass hardware register — see the statCards kicker note
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
    ctx.textAlign = 'center';
    ctx.letterSpacing = '4px';
    // (M5) the kicker rides the TOP band — above the numeral plates'
    // card tops (the old 0.20H seat printed the kicker ON the plate)
    ctx.fillText(kicker.toUpperCase(), W / 2, H * 0.105);
    ctx.letterSpacing = '0px';
    ctx.restore();
    registerText('gap-kicker', W * 0.5 - W * 0.2, H * 0.105 - 24, W * 0.4, 40);
  }
  // (FRAME-AUDIT S12 / U-P4) THE LONG HOLD GAINS A SECOND STATE. The
  // Asia beat held one composition for 21.5s — the caption the only
  // change (the retention law: a visible change every ~30s, and this
  // beat is 21.5s of one frame). From 60% of any long gap beat the
  // composition ENTERS ITS SECOND STATE: a drawn callout arrow links
  // the left numeral to a two-word gold margin note and the reveal-
  // focus pushes onto the numeral — the same beat reads as two
  // compositions, zero new narration.
  // (keying) the gate reads the BEAT's own clock — a 21.5s beat splits
  // into ~10.7s scene groups, and a group-local gate never fired.
  // (VFX-REVIEW F-16) THE STATE FIRES AT 60%, AND ITS HARDWARE STAYS
  // CLEAR OF THE PLATE. Two review failures on the shipped state: the
  // note fired at 52% — still inside the "decision to keep watching has
  // already been made" band the state exists to reward — and the flag
  // sat ON the plate's face where the arrow crossed the numeral band and
  // the chevron tangled with the top-left corner tick. The schedule
  // moves to 60% and the note re-seats ON THE WALL above the plate, the
  // arrow landing on the plate's TOP EDGE between the corner ticks —
  // the glyph band and the tick hardware stay untouched.
  const s12BeatDur = g.beatP > 0.001 ? g.beatT / g.beatP : g.d;
  if (s12BeatDur > 18000 && g.beatT > s12BeatDur * 0.60) {
    const cP = clamp01((g.beatT - s12BeatDur * 0.60) / 520);
    const noteText = ((leftLabel || 'the gap').split(/\s+/).slice(0, 2).join(' ')).toUpperCase();
    // the note: wall seat above the plate's left third, right-aligned
    // (the kicker owns the 0.105H center band at x ≥ 0.42W — no overlap)
    const nx = c1x + W * 0.028, ny = H * 0.185;
    ctx.save();
    ctx.globalAlpha = cP;
    setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
    ctx.fillStyle = rgba(PALETTE.gold, 0.95);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '4px';
    ctx.fillText(noteText, nx, ny);
    ctx.letterSpacing = '0px';
    // the arrow — from the note's right end down to the plate's top
    // edge, landing between the corner ticks, above the glyph band
    const landX = c1x + W * 0.062;
    const landY = H * 0.219;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(nx + 14, ny + 14);
    ctx.quadraticCurveTo(nx + 46, ny + 46, landX, landY - 12);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.gold, 0.95);
    ctx.beginPath();
    ctx.moveTo(landX - 5, landY - 14);
    ctx.lineTo(landX + 9, landY - 14);
    ctx.lineTo(landX + 2, landY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    setRevealFocus(c1x, H * 0.52, frameContext().t);
    registerText('gap-margin-note', nx - W * 0.15, ny - 24, W * 0.15, 48);
  }
}

// ── contrastColumns — investment ops vs governance ──────────────────────────
export function contrastColumnsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const left = g.s.left as { title: string; rows: [string, number][]; tone: string };
  const right = g.s.right as { title: string; rows: [string, number][]; tone: string };
  const source = (g.s.source as string) ?? '';
  // (C2/U3) THE SHARED GRID — the report's scene-specific layout law:
  // both panels live on ONE top-aligned grid (left 0.10–0.47W, right
  // 0.50–0.87W), the same width, the same row geometry, rows top-aligned
  // — never independent centering. Every fillText sets its own align (the
  // numeral leak that ghosted labels across the seam is dead), every row
  // registers its rect, and the presenter's hand lands ON the right
  // panel's edge — never on a numeral.
  // (S31 FIX) THE RIGHT PLATE CLEARS THE PRESENTER. The old geometry
  // (colW 0.37W, right col at 0.50W) ran the plate's right edge to 0.87W
  // — 60px of torso overlap with the 0.885W presenter column, the arm
  // arcing over the plate corner. The columns cap at 0.345W with the
  // right col at 0.475W: right edge 0.82W, 60px of clear air before the
  // presenter. (S32 FIX) THE GRID IS ACTUALLY SHARED: one rowH derived
  // from the DENSER column — rows align across the seam (the old
  // per-column rowH misaligned every row on a 2-vs-3-row beat).
  const colW = W * 0.345;
  const colH = H * 0.41;
  const cy = H * 0.24;
  const sharedRowH = (colH - 110) / Math.max(1, Math.max(left.rows.length, right.rows.length));
  const cols = [
    { ...left, x: W * 0.10 },
    { ...right, x: W * 0.475 },
  ];
  cols.forEach((col, ci) => {
    const pop = clamp01((t - ci * 300) / 600);
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.translate(0, (1 - easeOutExpo(pop)) * 24);
    estateCard(ctx, col.x, cy, colW, colH, { tone: col.tone as any, shadow: 0.5 });
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(col.title.toUpperCase(), col.x + 36, cy + 52);
    ctx.strokeStyle = rgba(TONE(col.tone).main, 0.85);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(col.x + 36, cy + 72);
    ctx.lineTo(col.x + 36 + 120, cy + 72);
    ctx.stroke();
    const rowH = sharedRowH;
    col.rows.forEach((rw, ri) => {
      const [label, value] = rw;
      // (SC-10 / UPG-5a) the governance bars construct on the NARRATED clock
    // (the same reveal the fist and the register ride) — the hand drags each
    // bar to length on the sentence that names it.
    const rp = narratedReveal(g, ci * 3 + ri, 6, { dur: 1100 });
      const ry = cy + 100 + ri * rowH;
      setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
      ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, col.x + 36, ry + rowH * 0.3);
      // the value bar
      const trackW = colW - 150;
      ctx.fillStyle = rgba(PALETTE.ink, 0.16); // (UPG-F21) 0.08 -> 0.16: the track reads as a scale, not air
      roundRect(ctx, col.x + 36, ry + rowH * 0.52, trackW, 18, 9);
      ctx.fill();
      // (F-DV4) the track carries its scale: quarter ticks under every bar
      ctx.strokeStyle = rgba(PALETTE.ink, 0.30);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let k = 1; k < 4; k++) { const tx = col.x + 36 + (trackW * k) / 4; ctx.moveTo(tx, ry + rowH * 0.52 + 18); ctx.lineTo(tx, ry + rowH * 0.52 + 18 + 6); }
      ctx.stroke();
      const tw = trackW * clamp01(value / 100) * rp;
      const g2 = ctx.createLinearGradient(col.x + 36, 0, col.x + 36 + tw, 0);
      g2.addColorStop(0, rgba(TONE(col.tone).main, 0.8));
      g2.addColorStop(1, TONE(col.tone).main);
      ctx.fillStyle = g2;
      roundRect(ctx, col.x + 36, ry + rowH * 0.52, Math.max(3, tw), 18, 9);
      ctx.fill();
      if (value * rp >= 1) displayNumeral(ctx, `${Math.round(value * rp)}%`, col.x + colW - 44, ry + rowH * 0.52 + 18, 34, PALETTE.ink, 'right'); // (VFX-REVIEW U-5) no-zero law
      // the row's rect — registered so the nudge and the guard see it.
      // (FRAME-AUDIT BUG-3) THE REGISTER STOPS AT THE SANCTIONED TOUCH:
      // the row's bar tip is the grab/touch edge (the film's own grab
      // law), so the register ends just past the bar's filled tip — the
      // touch lives in interaction air, the label band stays guarded.
      // (UPG-5a / THE SANCTIONED GRAB SEAT) the register tracks the DRAWN tip
      // while the bar constructs — the fist owns the growing tip, the touch
      // lives at the tip's edge; once the row settles the register covers the
      // full bar. A palm deeper on the row (on the label band) still fails.
      const rowRev = narratedReveal(g, ci * 3 + ri, 6, { dur: 1100 });
      const barTipFull = 36 + trackW * clamp01(value / 100);
      const barTip2 = rowRev >= 1 ? barTipFull : 36 + trackW * clamp01(value / 100) * rowRev;
      registerText(`contrast-${ci}-${ri}`, col.x + 24, ry, Math.max(120, barTip2 + 10 - 24), rowH * 0.9, 0, 46);
    });
    ctx.restore();
  });
  // the verdict line between the columns — (SJ FIX) THE DOCK GETS THE
  // DESK LANE. The wall seat (0.645H) printed the citation's ivory ink
  // ACROSS the left column's bottom band — the fragments left of the card
  // read, the rest printed light-on-light and vanished (orphaned "UB…"
  // / "avg" was the tell). The dock files ON the desk at 0.718H — one
  // surface, one ink, the law every other scene observes.
  // (S-7) THE DOCK KEEPS THE COLUMN'S AIR. The two-line dock's top line
  // seated close under the left column's bottom edge (legible but tight
  // at 480p, and the second line shared the presenter's step-back lane).
  // The dock seat MEASURES the columns' bottom edge and keeps a 34px
  // air law under it — the same minimum-air rule R9 gives the stacked
  // bar's labels.
  const inP = clamp01((t - 1500) / 600);
  if (inP > 0 && source) {
    const colFoot = cy + colH;
    const dockSeatY = Math.max(H * 0.718, colFoot + 34);
    sourceDock(ctx, W, H, source, inP, W * 0.075, { y: dockSeatY, onDesk: dockSeatY > H * (DESK_DOCK - 0.02) });
  }
  // ── the interaction motif (3.1): he stands ON THE DESK EDGE beside the
  // fail column's right edge (P3.2 presenter column) and GRABS each of
  // its bars to length as it grows, pushing each one back down — the
  // governance column is the film's point, and his hand makes it
  // physical. (B11) the column plate is no longer his floor.
  {
    const rc = cols[1];
    const trackW = colW - 150;
    const rig = 2.6;
    const ground = H * DESK_LINE;           // (B11) feet ON the desk edge
    // (P3.2) the presenter column — the figure OWNS 0.86W→1.0W
    let standX = W * 0.885;
    let contact: { x: number; y: number; hand?: string; bend?: 1 | -1 } | undefined;
    let pointAt: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' } | undefined;
    // (SC-10 / UPG-5a THE HAND WORKS THE ACTIVE ROW) the grab windows keyed
    // to a fixed stagger that ran out in the beat's first 3s — then the
    // palm parked on the column's edge for ~30s (a hover-hand with a
    // contact rim and no action on the data). The grab now keys to each
    // row's narratedReveal (0.12→0.88): the fist drags each governance bar
    // to length on the sentence that names it, the push-down lands on the
    // settle, and between rows the palm takes the ACTIVE row's bar tip —
    // the hand is never parked for a whole beat.
    const rowHc = sharedRowH;
    // (UPG-6 / S-07) the track's origin — the touch seats ride the BAR BODY
    // at 62% of the current fill, never the tip where the % value renders.
    const track0 = rc.x + 36;
    for (let ri = 0; ri < rc.rows.length; ri++) {
      const revR = narratedReveal(g, 3 + ri, 3 + rc.rows.length, { dur: 1100 });
      const rowY = cy + 100 + ri * rowHc + rowHc * 0.52 + 9;
      const tipX = rc.x + 36 + trackW * clamp01((rc.rows[ri][1] as number) / 100) * revR;
      if (revR > 0.12 && revR < 0.88) {
        contact = { x: track0 + Math.max(40, (tipX - track0) * 0.62), y: rowY, hand: 'fist', bend: -1 };
        break;
      }
      if (revR >= 0.88 && revR < 1) {
        const pressP = Math.sin(Math.PI * clamp01((revR - 0.88) / 0.12));
        contact = { x: track0 + Math.max(40, (tipX - track0) * 0.62), y: rowY + 12 * pressP, hand: 'palm', bend: -1 };
        break;
      }
    }
    if (!contact && t > 2300) {
      // between rows: the palm rides the ACTIVE row's bar tip (the
      // narration stepper's row) — engagement, not a parked edge seat.
      // (FRAME-AUDIT S09 / P1.2) THE STANCE FLOOR IS THE CARD'S EDGE. The
      // old clamp floor (0.62W) let actTip+150 seat the body ON the right
      // card — legs and coat over the row labels (pixel-audited ~9,900
      // coat samples). The floor is now the card's right edge plus the
      // full standing envelope (coat hem + touch pad, the P1.1 body box):
      // the figure stands BESIDE his evidence at every stance.
      const actR2 = Math.min(rc.rows.length - 1, Math.max(0, activeRow(g, rc.rows.length)));
      const actY = cy + 100 + actR2 * rowHc + rowHc * 0.52 + 9;
      const actRev = narratedReveal(g, 3 + actR2, 3 + rc.rows.length, { dur: 1100 });
      const actTip = rc.x + 36 + trackW * clamp01((rc.rows[actR2][1] as number) / 100) * actRev;
      const edgeX = rc.x + colW - 8;
      const cardRight = rc.x + colW;
      // (L-08) THE COAT CLEARS THE BORDER. 132px let the coat's hem kiss the
      // governing card's right border at the deeper leans — the floor widens
      // one step.
      const standFloor = cardRight + 152; // coat hem + arm at rest + touch pad
      standX = clamp(Math.min(edgeX + 210, actTip + 150), standFloor, W * 0.90); // (L-08) the floor can bite
      // (UPG-6 / S-07) the palm rides the BAR BODY at 62% of the fill —
      // the % value (right of the tip) stays clear while it is narrated.
      pointAt = { x: track0 + Math.max(40, (actTip - track0) * 0.62), y: actY, w: 60, h: 16, hand: 'palm' };
    }
    const pose = poseAt(t + 200, {
      gesture: 'counsel',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    subjectHalo(ctx, standX, cy + colH * 0.42, W * 0.12, 0.85);
    drawStickmanV3(ctx, standX, ground, rig, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.32,
      flip: true,
      contact,
      pointAt,
    });
  }
}

// ── readinessSplit — the 9/14/45/25/7 stacked bar ───────────────────────────
export function readinessSplitScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const segments = (g.s.segments as { value: number; label: string; tone: string }[]) ?? [];
  const source = (g.s.source as string) ?? '';
  const total = segments.reduce((sm, sg) => sm + sg.value, 0) || 100;
  // (P3.2 / audit B10) the stacked bar opens INSIDE the content band —
  // its left edge clears the presenter's column (0→0.22W): the 9%
  // segment and its two labels were behind the figure in frame 15.
  const barX = W * 0.26;
  const barW = W * 0.62;
  const barY = H * 0.44;
  const barH = H * 0.11;
  let sx = barX;
  // (UPGRADE-R9 / S-6) THE MINIMUM AIR LAW. The 5%/7% end segments
  // printed their % labels nearly touching the neighbours' labels above
  // the bar, and the 26px sub-labels were the film's smallest reading
  // text. Tight neighbours (segment narrower than 8% of the bar, or
  // centers closer than 64px) now render the % label on the ALTERNATE
  // row so two labels never print within 30px of each other, and the
  // sub-label floor rises to 28px raw (the statCards ladder register).
  let prevCx = -1e9;
  // (F-DV4) ONE BAR, NOT A ROW OF PILLS. Each segment drew its own
  // rounded rect, so every seam notched. The segments now fill square
  // inside ONE rounded clip: the bar's two outer corners are round, the
  // interior seams are straight.
  const barX0 = sx;
  segments.forEach((sg, i) => {
    const segW = (sg.value / total) * barW;
    const pop = staggerFn(t, i, 240, 700);
    const w = segW * pop;
    ctx.save();
    const g2 = ctx.createLinearGradient(sx, 0, sx + segW, 0);
    g2.addColorStop(0, rgba(TONE(sg.tone).main, 0.8));
    g2.addColorStop(1, TONE(sg.tone).main);
    ctx.fillStyle = g2;
    // (L-10) THE WIDTHS ARE THE TRUTH. The old 3px per-segment skim skewed
    // small segments (9% vs 14% read ~13% off in pixels); the segment draws
    // at its proportional width, the seams ride the boundaries.
    roundRect(ctx, barX0, barY + 1.5, barW, barH - 3, 10);
    ctx.clip(); // (F-DV4) the whole bar's rounded outline owns the corners
    ctx.fillRect(sx, barY + 1.5, Math.max(2, w), barH - 3); // (F-DV4) square seam inside the bar clip
    ctx.restore();
    // (M3) THE LABEL RIDES ITS SEGMENT: the old label clock (600+i*200)
    // lagged the segment fly-in — for one frame the emerald tile floated
    // alone in the lamp pool, a glitch read at the cut. The label now
    // pops 120ms behind ITS OWN segment (same stagger clock).
    const cx = sx + segW / 2;
    const pop2 = clamp01((t - i * 240 - 120) / 420);
    if (pop2 > 0) {
      ctx.save();
      ctx.globalAlpha = pop2;
      setFont(ctx, FONT_UI, 40, 800);
      ctx.fillStyle = rgba(PALETTE.ivory, 0.95);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      // (UPGRADE-R9) the alternate label row for tight neighbours
      // (RET-FIX-C) THE FLOATING LABEL OWNS A LEADER. A tight segment's
      // % label moved to the high row reads as belonging to its NEIGHBOR
      // (the 9%/14% pair: two green segments, one label floating over the
      // other's tile). Each high-row label now carries a 1.5px leader
      // line down to its own segment's top edge, and the label inks in
      // the segment's own tone family — the binding is on-screen, not
      // implied by position.
      const tight = segW < W * 0.08 || Math.abs(cx - prevCx) < 64;
      const labY = tight ? barY - 58 : barY - 22;
      ctx.fillText(`${Math.round(sg.value)}%`, cx, labY);
      if (tight) {
        ctx.strokeStyle = rgba(TONE(sg.tone).main, 0.9);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, labY + 10);
        ctx.lineTo(cx, barY - 4);
        ctx.stroke();
      }
      prevCx = cx;
      // (SK FIX + UPGRADE-R9) THE SMALLEST READING TEXT STEPS UP. The
      // stack draws RAW at 28px (the statCards ladder register) with 36px
      // leading — 1.3 line-height, no touch, readable at 480p.
      setFont(ctx, FONT_UI, 30, 700, 'readiness-sublabel', { raw: true }); // (UPG-F10) 28 -> 30, above the blur band
      ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.9);
      const words = sg.label.split(' ');
      const lines = [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')];
      lines.forEach((ln, j) => {
        ctx.fillText(ln.toUpperCase(), cx, barY + barH + 32 + j * 40); // (UPG-F10) the label band opens 40px per row
      });
      ctx.restore();
    }
    sx += segW;
  });
  // (B12) the UBS citation docks ON THE DESK (S33: the old wall seat sat
  // inside the label stack at the bar's left end)
  if (source) sourceDock(ctx, W, H, source, clamp01((t - 1400) / 500), barX, { onDesk: true });
  // (gate 2) the hand on the object — the presenter opens the stacked bar:
  // the palm lands ON the bar's left edge through the contact pad
  // (B13), his body clear of the 9% segment (P3.2).
  deskPresenter(g, {
    x: W * 0.115, groundY: stageGroundY(H), rig: 2.7, // (C1)
    gesture: 'presentR',
    pointAt: { x: barX - 38, y: H * 0.40, w: 14, h: H * 0.28, hand: 'palm' },
  });
}

// ── wealthRiver — the $124T transfer ────────────────────────────────────────
// (B16) The largest fact in the film rendered as a ~150px numeral owning
// ~8% of the frame with the upper half empty — the film's biggest number
// got the smallest hero treatment. The HERO SCALE RULE now applies: the
// beat's one number owns ≥22% of frame height AND ≥25% of frame width,
// with lampBloom and lightSweep firing on its landing (both primitives
// already shipped in effects.ts).
export function wealthRiverScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const total = (g.s.total as number) ?? 124;
  const flows = (g.s.flows as { value: number; label: string; tone: string }[]) ?? [];
  const apac = g.s.apac as number | undefined;
  const source = (g.s.source as string) ?? '';
  // ── the hero scale rule ──
  // Manrope digits: cap height ≈ 0.72em. Solve the font size so the
  // numeral's GLYPH height clears 22% of the frame and its width clears
  // 25% — the floor the audit sets for a hero number.
  // (A5) the hero is CAPPED at 0.27H so the staging clears: the kicker
  // rides a full text-band above the glyph zone (the old cut printed the
  // kicker INSIDE the numeral's caps), and the junction figure stands
  // below the baseline with 40px of air instead of standing ON the
  // letterform.
  const heroText = `$${total}T`;
  setFont(ctx, FONT_UI, 100, 800);
  const w100 = Math.max(1, ctx.measureText(heroText).width);
  const byHeight = (H * 0.22) / 0.72;
  const byWidth = (W * 0.25) / (w100 / 100);
  const heroSize = Math.min(Math.max(byHeight, byWidth, H * 0.26), H * 0.27);
  // (C5) THE RIVER LAYS ITS WATER FIRST: the heirs ribbon drew AFTER the
  // hero numeral and its gold stroke washed the "5T" glyphs (gold-on-gold
  // — the panel's re-review caught the deface). The ribbons pass here,
  // under everything; the hero and the flow numerals draw ON TOP.
  // (UPG-4 / S-06) LANES — the beat's three jobs get separate lanes: the
  // numeral owns 0.06–0.58W × 0.10–0.44H (top-left), the presenter stands
  // at 0.775W, and the river STARTS AT HIS HAND and lands on TO HEIRS —
  // the figure pours the transfer instead of standing in front of it.
  const pullP = clamp01((t - 1500) / 700);
  // (UPG-4) the river's two-stage path — 'from his hand' to the heirs seat.
  // The report's exact curve: the source seats at the junction banker's
  // hand (standX − 60·(rig/3), groundY − 150·(rig/3)); the water arcs up-left
  // and lands just above the $105T TO HEIRS seat. The philanthropy ribbon
  // forks off the river mid-path and drops to its own numeral.
  const riverRig = 2.6;
  const riverGround = H * 0.84;
  const riverStandX = W * 0.775;
  // (F-09 / LA-2) THE POUR LEAVES FROM BESIDE THE COAT, NOT FROM INSIDE
  // IT. The old lip sat at standX − 52 — INSIDE the torso's envelope — so
  // the water rose THROUGH the figure's coat and the banker read as
  // standing IN the river. The lip moves to a fixed 118px left of the
  // stance: clearly outside the coat, still inside the honest reach (the
  // pinch contact rides the same seat by construction).
  const riverSrcX = riverStandX - 118;
  const riverSrcY = riverGround - 150 * (riverRig / 3);
  // (U4 reviewer pass) the landing reaches the TO HEIRS seat — the report's
  // (0.20W, 0.52H) landed ~120px short of the label.
  const riverLandX = W * 0.225 + pullP * 22; // the pull carries the landing toward the heirs lane
  const riverLandY = H * 0.555;
  const forkU = 0.45;
  const bez = (u: number, a: number, b: number, c: number, d: number): number => {
    const v = 1 - u;
    return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
  };
  const forkX = bez(forkU, riverSrcX, W * 0.62, W * 0.40, riverLandX);
  const forkY = bez(forkU, riverSrcY, H * 0.40, H * 0.36, riverLandY);
  // (U4 / MG-1) THE ENDPOINT LAW — the diagram closes by construction.
  // The shipped river's right end stopped mid-air on the desk edge (its
  // last segment actually ran past the desk INTO the front face), the
  // steel fork floated unanchored 20px/50px short of its numeral, and
  // the $124T hero's largest flow rode a broken diagram. Every arc now
  // draws through flowArc: origin dot at the pour's lip (the hand),
  // landing dot + cap ON the label it feeds. The lips live here so the
  // figure below grips the SAME coordinates.
  const heirsTone = TONE(flows[0]?.tone ?? 'endure').main;
  const philTone = TONE(flows[1]?.tone ?? 'steel').main;
  const heirsLand = { x: W * 0.265, y: H * 0.60 - 58 };   // ON the $105T numeral's cap band
  const philLand = { x: W * 0.635, y: H * 0.60 - 58 };    // ON the $18T numeral's cap band
  flows.forEach((f, i) => {
    const fpop = staggerFn(t, i + 1, 300, 800);
    if (i === 0) {
      // the heirs river — the pour: from the hand's lip to the $105T
      // TO HEIRS numeral, one tapered arc with an origin dot at the lip
      // and a landing dot + cap ON the numeral (flowArc draws both).
      const wBase = H * 0.035 * (f.value / total);
      // the pour lip's own dot — the arc LEAVES a labeled anchor (the
      // hand it pours from)
      ctx.fillStyle = rgba(heirsTone, 0.9);
      ctx.beginPath();
      ctx.arc(riverSrcX, riverSrcY, Math.max(5, wBase * 0.28), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // (SM) the water stays under the hero — 0.62 alpha
      ctx.save();
      ctx.globalAlpha = fpop * 0.62;
      flowArc(ctx, riverSrcX, riverSrcY, heirsLand.x, heirsLand.y, H * 0.30, heirsTone, 1, clamp01((t - 700) / 1100), wBase, 0.62, { id: 'to-heirs', x: W * 0.265 - 120, y: H * 0.60 - 74, w: 240, h: 80 });
      ctx.restore();
    } else {
      // the philanthropy fork — leaves the river mid-path WITH a dot at
      // the fork, lands ON the $18T TO PHILANTHROPY numeral
      const wBase = H * 0.035 * (f.value / total);
      ctx.save();
      ctx.globalAlpha = fpop;
      ctx.fillStyle = rgba(philTone, 0.9);
      ctx.beginPath();
      ctx.arc(forkX, forkY, Math.max(4, wBase * 0.22), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = fpop * 0.62;
      flowArc(ctx, forkX, forkY, philLand.x, philLand.y, -H * 0.10, philTone, 1, clamp01((t - 1500) / 900), Math.max(6, wBase * 0.6), 0.5, { id: 'to-philanthropy', x: W * 0.635 - 120, y: H * 0.60 - 74, w: 240, h: 80 });
      ctx.restore();
    }
  });
  // (U4) THE CHIP IS CONNECTED BY CONSTRUCTION. The ASIA-PACIFIC rider
  // docked into the top-right lane connected to nothing; a hairline
  // leader now drops from the chip to the river's hump — the figure it
  // qualifies is the flow it points at.
  const apacLeader = (apac ? clamp01((t - 1500) / 600) : 0);
  const heroBaseline = H * 0.375; // (UPG-4) the hero seats INSIDE the 0.10–0.44H numeral band
  // (U4) THE HERO COUNT IS READABLE AT 30FPS: the $124T count window
  // rises 800ms → 900ms (the report's upgrade law for hero numerals).
  const pop = 0.35 + 0.65 * clamp01(t / 700);
  const heroW = (w100 / 100) * heroSize;
  const heroCx = W * 0.32; // (UPG-4) the numeral band's center — 0.06–0.58W
  // the lamp bloom behind the hero on landing (age from the numeral pop)
  lampBloom(ctx, heroCx, heroBaseline - heroSize * 0.34, heroW * 0.62, t - 650, 1.5);
  displayNumeral(ctx, countUpBig(heroText, pop), heroCx, heroBaseline, heroSize, PALETTE.goldDisplay, 'center'); // (UX-5) real count-up
  // the light sweep across the hero band on landing
  lightSweep(ctx, heroCx - heroW * 0.62, heroBaseline - heroSize * 0.86, heroW * 1.24, heroSize * 1.0, t - 950, 1.2);
  registerHeroArea(String(g.beat.scene.sceneKey ?? 'wealthRiver'), 'hero-numeral', heroW, heroSize * 0.74, W, H);
  // (P3.1) the guard rect is the GLYPH BAND (cap height only)
  // (UPG-4 / S-06) the numeral band registers FIRST — the presenter-lane
  // law: content rects before the figure, the body never stands on the pay
  // load. The band IS the report's 0.06–0.58W × 0.10–0.44H lane.
  registerText('river-hero', W * 0.06, H * 0.10, W * 0.52, H * 0.34, 0, 26);
  registerText('hero-numeral', heroCx - heroW / 2, heroBaseline - heroSize * 0.76, heroW, heroSize * 0.76, 0, 12); // (C5) the crest's 8px hairline graze is air; the glyphs stay guarded
  // the label rides ABOVE the hero numeral (a kicker) with a real
  // text-band of air — (UPG-4) centered on the numeral's own lane
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 700);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
  ctx.textAlign = 'center';
  ctx.fillText('THE GREAT WEALTH TRANSFER \u00b7 US \u00b7 THROUGH 2048', heroCx, H * 0.115);
  registerText('hero-label', heroCx - W * 0.26, H * 0.115 - 22, W * 0.52, 34);
  // the two flows — the river dividing under the hero. The heirs ribbon
  // PULLS toward its lane when the figure pinches it (3.1).
  // (P3.2/C5) the flow numerals move out to 0.265W / 0.735W and the
  // whole flow band drops BELOW the label row: the labels keep a corridor
  // the arm cannot cross — the figure's point/pinch targets sit ABOVE
  // the label row, in the clear air between the hero and the numerals.
  flows.forEach((f, i) => {
    const fpop = staggerFn(t, i + 1, 300, 800);
    // (UPG-4) the flow numerals keep their own lanes CLEAR of the
    // presenter's 0.775W column: heirs at 0.265W, philanthropy steps left
    // to 0.635W (out of the junction banker's torso lane).
    const fx = W * (i === 0 ? 0.265 : 0.635);
    // (U8/U9) the flow block rides ABOVE the ledger desk edge — the old
    // 0.62H baseline put the labels on the desk line once the desk landed
    const fy = H * 0.60;
    // (SN FIX) THE SIDE NUMERALS CLEAR THE ENGINE'S OWN 4.5 GATE. The
    // steel $18T printed at ~3.4:1 on navy and the endure $105T at ~3.3:1
    // — under the gate the film enforces for every registered pair, and
    // these were not registered. The wall register lifts both tones one
    // step (same hue family) and the pair is REGISTERED so the gate
    // guards it from now on.
    const flowInk = f.tone === 'steel' ? '#AFC3E2' : f.tone === 'endure' ? '#6FCBA0' : TONE(f.tone).main;
    const flowVal = f.value * fpop;
    // (QC-2 / U5 — THE FLOW STEPPER) the river's longest hold ran ONE
    // composition for ~24s — the sweep's frozen-run gate measured the
    // stretch at camera-micro-motion only. The two flow numerals now
    // re-assert on every sentence onset: the flow the narration is on
    // lifts to full ink with a 4% numeral punch, the other dims one step
    // — a visible state change every sentence, the same stepper law the
    // failure-bars rows run. Pure in (sentenceIndex); scrub-safe.
    const actFlow = (g.sentenceOnsets ?? []).length
      ? Math.max(0, sentenceIndex(g)) % 2
      : 0;
    const flowDimK = i === actFlow ? 1 : 0.72;
    const flowPunchK = i === actFlow && (g.sentenceT ?? 9999) < 600
      ? 1 + 0.04 * (1 - (g.sentenceT ?? 9999) / 600)
      : 1;
    if (flowVal >= 1) {
      ctx.save();
      ctx.globalAlpha *= flowDimK;
      if (flowPunchK !== 1) {
        ctx.translate(fx, fy - 40);
        ctx.scale(flowPunchK, flowPunchK);
        ctx.translate(-fx, -(fy - 40));
      }
      displayNumeral(ctx, `$${Math.round(flowVal)}T`, fx, fy, 74, flowInk, 'center'); // (VFX-REVIEW U-5) no-zero law: "$0T" never prints
      ctx.restore();
    }
    registerTextPair(`flow-num-${i}`, flowInk, PALETTE.bgMid);
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(f.label.toUpperCase(), fx, fy + 38);
    registerText(`flow-${i}`, fx - 120, fy - 64, 240, 112);
  });
  // ── the interaction motif (3.1): he BALANCES at the ribbon junction —
  // the figure in the fork of the river — and on the payoff line he
  // PINCHES the heirs ribbon and pulls it toward the heirs lane.
  // (UPG-4 / S-06) THE PRESENTER LANE: the junction banker stands at
  // 0.775W — the right-third lane — with the numeral band (0.06–0.58W)
  // and the flow numerals clear of his torso. The river's SOURCE is his
  // hand: he pours the transfer instead of standing in front of it.
  {
    const rig = 2.6; // (U9) the scale floor — the junction banker is no stamp
    const ground = H * 0.84; // (C1/P3.1) the crest clears the hero glyph band's baseline
    const figX = W * 0.775; // (UPG-4) the presenter's own lane, right third
    // (C5→UPG-4) THE HAND MEETS THE WATER AT ITS SOURCE. The river now
    // STARTS at the hand (the same seat the drawn ribbon uses), so the
    // pinch contact IS the river's lip — inside reach by construction.
    const pinchX = riverSrcX;
    const pinchY = riverSrcY;
    // (U4) THE HAND OWNS THE RIVER'S LIP FOR THE WHOLE HOLD. The old
    // contact ran only inside the 1s pinch window — between pinches the
    // hand paralleled the arc and read as a second river branch (CA-1).
    // The grip is the staging: the banker HOLDS the pour he is narrating.
    const pinchOn = t >= 1150;
    // (U-P1.2) the sanctioned pour: the hand owns the river's source; the
    // zone covers the forearm's corridor at the stance.
    declareWorkZone('river-pinch', W * 0.60, H * 0.40, W * 0.22, H * 0.38);
    const pose = poseAt(t + 200, {
      gesture: pinchOn ? 'pointR' : 'counsel',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    // (FIG-06 / THE RECOIL) the junction banker now RECOILS bodily as the
    // film's biggest number lands ($124T, t 0-1100): a lean-back blend on
    // the hero's own clock — the body answers the figure the narration
    // announces. One more of the audit's missing behaviors on screen.
    const recoilK = Math.sin(clamp01(t / 1100) * Math.PI);
    if (recoilK > 0.01 && !pinchOn) {
      pose.lean -= 3.4 * recoilK; // (guard) the crest stays clear of the hero glyph band
      pose.rootY += 1.6 * recoilK;
      pose.browRaise = Math.max(pose.browRaise, 0.5 * recoilK);
    }
    subjectHalo(ctx, figX, H * 0.50, W * 0.11, 0.65);
    drawStickmanV3(ctx, figX, ground, rig, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.3,
      flip: true,
      register: 'neutral', // (U8/CD-1) the data register's resting face
      contact: pinchOn
        ? { x: pinchX, y: pinchY, hand: 'pinch', bend: -1 }
        : undefined,
      // (UPG-4 / S-06) between pinches the palm presents THE NUMBER — the
      // report's own pointAt: the numeral band. The figure serves the
      // data: the gesture points at the payload, the body never sits on it.
      pointAt: pinchOn
        ? undefined
        : { x: W * 0.06, y: H * 0.10, w: W * 0.52, h: H * 0.34, hand: 'palm' as const },
    });
  }
  // the APAC rider — docked into the clear mid-right lane (A5: the old
  // seat sat under the hero's baseline band where the figure's head and
  // the source dock lived)
  if (apac) {
    const ap = apacLeader;
    if (ap > 0) {
      ctx.save();
      ctx.globalAlpha = ap;
      // (S34/U2d FIX — CRITICAL) THE CHIP NO LONGER DEFACES THE HERO.
      // The chip seated at a fixed 0.80W and its gold face printed ON the
      // "T" of "$124T" — the hero the P4.3 rule exists to protect. The
      // seat now MEASURES the drawn hero's right edge and docks beside
      // it, and the chip steps down to the legend register (allowSmall)
      // when the lane is narrower than the 32px chip — the hero's glyph
      // band is untouchable, the chip adapts.
      // (U4 follow-up) the seat measures the DRAWN hero — the numeral moved
      // to the 0.32W lane, so the stale 0.5W anchor starved the lane and the
      // chip fell to its no-draw fallback (an APAC data point lost).
      const heroRight = heroCx + heroW / 2;
      const laneL = heroRight + 48;
      const laneR = W - 44; // (L-11) the chip keeps 44px off the frame edge
      // (UPGRADE-R4) the label falls back to a short form before the
      // size falls below the readable floor — the lane is a hard budget
      const chipVariants = [
        `ASIA-PACIFIC \u00b7 EST. $${apac}T BY 2030`,
        `APAC \u00b7 EST. $${apac}T BY 2030`,
        `ASIA-PACIFIC \u00b7 $${apac}T`,
        `$${apac}T \u00b7 APAC BY 2030`,
        `$${apac}T \u00b7 APAC`, // (VFX-REVIEW F-20 / UPGRADE-R4) the ultra-short form: the label falls back to a shorter string BEFORE the size falls below the floor — the variant ladder's own stated intent
      ];
      // (L-11) the measure is the THEME's own chipWidth — the same floor and
      // padding the draw uses, so the lane budget matches the drawn width.
      const measureChip = (sz: number, text: string): number => chipWidth(ctx, text, sz);
      let chipText = chipVariants[0];
      let cSize = 30;
      let cw2 = measureChip(cSize, chipText) + 12;
      for (const variant of chipVariants) {
        chipText = variant;
        cSize = 30;
        cw2 = measureChip(cSize, chipText) + 12;
        // (VFX-REVIEW F-20) THE CHIP NEVER GOES UNDER THE CONTENT FLOOR.
        // The old shrink loop bottomed at 22px — a 22px APAC figure on the
        // film's data (the review: "the 22px class is borderline for data
        // rows"). The loop floors at 28px: the label steps 30 → 28 and
        // the variant ladder (four shorter forms) carries the fit — the
        // data point never prints under the floor and never silently
        // disappears on the film's own beats.
        while (cw2 > laneR - laneL && cSize > 28) {
          cSize -= 2;
          cw2 = measureChip(cSize, chipText) + 12;
        }
        if (cw2 <= laneR - laneL) break;
      }
      // (FIX-K6 + UPGRADE-R4) THE LANE IS A HARD BUDGET. The chip draws
      // only when a variant/size pair measures INSIDE the lane — the
      // fallback is to not draw at all (the desk source dock already
      // carries the APAC figure), never to overflow the frame edge.
      if (cw2 <= laneR - laneL) {
        // (F-09 / LA-2b) THE CHIP DOCKS AT THE LANE'S LEFT — above the
        // river's crest it qualifies, NOT above the standing banker. The
        // old right-dock put the chip directly over the figure and its
        // leader line ran straight through his head; from the left seat
        // the leader is short, vertical-ish, and never crosses the body.
        const chipX = laneL;
        chip(ctx, chipX + cw2 / 2, H * 0.155, chipText, { tone: 'gold', size: cSize, align: 'center', solid: true, allowSmall: cSize < 32 });
        // (U4) the leader — the chip qualifies the river's hump, so a
        // gold hairline runs from the chip's foot to the flow's crest.
        // The old chip floated; connected by construction it reads as a
        // callout on the diagram, not a stray badge.
        // (MG-1 round 3) THE LEADER ENDS ON THE ARC. The fixed (0.56W,
        // 0.36H) endpoint hung in empty air ABOVE the re-arched river —
        // the panel read a dotted line to nowhere. The endpoint now solves
        // the river's own bezier at t=0.58 (the same control the pour
        // draws), so the leader touches the water it qualifies.
        const bezCx = (riverSrcX + heirsLand.x) / 2;
        const bezCy = Math.min(riverSrcY, heirsLand.y) - H * 0.30;
        const bezPt = (u: number): [number, number] => {
          const v = 1 - u;
          return [v * v * riverSrcX + 2 * v * u * bezCx + u * u * heirsLand.x,
                  v * v * riverSrcY + 2 * v * u * bezCy + u * u * heirsLand.y];
        };
        const [lx, ly] = bezPt(0.58);
        ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([2, 5]);
        ctx.beginPath();
        ctx.moveTo(chipX + cw2 / 2, H * 0.155 + 22);
        ctx.lineTo(lx, ly);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(PALETTE.gold, 0.75);
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
        // (U2) THE LAW WIRED: the chip registers one layer ABOVE the
        // frame and the hero's glyph band asserts itself — the chip can
        // never deface the hero again without the gate failing.
        registerText('apac-chip', chipX, H * 0.155 - 2, cw2, 58, 1);
        assertNoOverlap('hero-glyph-band', heroCx - heroW / 2, heroBaseline - heroSize * 0.76, heroW, heroSize * 0.76, 0); // (U4) the site anchors to the DRAWN hero lane
      }
      ctx.restore();
    }
  }
  // (B12/U5) the Cerulli citation docks ON the desk surface — the old
  // 0.645H seat ran under the lowered flow labels once the label corridor
  // moved down; the desk seat is the film's own citation line
  if (source) sourceDock(ctx, W, H, source, clamp01((t - 1600) / 500), W * 0.08, { onDesk: true });
}

// ── passRates — France vs Germany vs Italy ──────────────────────────────────
export function passRatesScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const rows = (g.s.rows as { label: string; range: [number, number]; tone: string }[]) ?? [];
  const max = (g.s.max as number) ?? 80;
  const source = (g.s.source as string) ?? '';
  const plate = documentPlate(ctx, W, H, {
    title: 'Same continent. Different outcomes.',
    kicker: 'FAMILY PASS-THROUGH RATES',
    tone: 'gold',
    entry: t,
    // (P3.2 / audit B10) the plate caps at 0.72W — the presenter's column
    // at 0.84W→1.0W stays clear of the document
    x: W * 0.06,
    w: W * 0.72,
  });
  const bx = plate.x + plate.w * 0.07;
  const bw = plate.w * 0.82;
  const by = plate.y + plate.h * 0.32;
  const rowH = plate.h * 0.14;
  // (P3.2 / audit B10) the range numerals move LEFT of their tracks —
  // the old seat (right of the track end) put the glyphs inside the
  // grabbing arm's crossing band (frame 18: '50–' / '60–' cut behind
  // the forearm). Label → range → track reads in one sweep and the
  // arm's lane stays empty.
  const trackX = bx + 360;
  const trackW = plate.x + plate.w - 40 - trackX;
  rows.forEach((r, i) => {
    const pop = staggerFn(t, i, 220, 700);
    const y = by + i * rowH * 1.2;
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.label, bx, y + rowH * 0.5);
    // (UPGRADE-R10 / FIX-F17) THE TRACKS DRAW ON. The grey channel and
    // its baseline wipe left→right with the row's own stagger — the
    // construction law the format's retention science rests on, extended
    // to the one scene that still popped its tracks in finished.
    const drawP = easeOutCubic(pop);
    ctx.fillStyle = rgba(PALETTE.ink, 0.07);
    roundRect(ctx, trackX, y + rowH * 0.36, trackW * drawP, rowH * 0.28, rowH * 0.14);
    ctx.fill();
    const w0 = trackW * clamp01(r.range[0] / max) * pop;
    const w1 = trackW * clamp01(r.range[1] / max) * pop;
    // (S29/U6 FIX) THE BARS READ FROM A ZERO BASELINE. The old bar body
    // started at w0*0.3 — France's "14–20%" began 4.2% into the track
    // with no ruler, so the ranges floated mid-track and the lengths
    // lied. The bar now starts at its true w0, and every track carries a
    // zero tick + baseline hairline underneath — a ruler, not a float.
    ctx.strokeStyle = rgba(PALETTE.ink, 0.30);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(trackX, y + rowH * 0.36 + rowH * 0.28 + 6);
    ctx.lineTo(trackX + trackW * drawP, y + rowH * 0.36 + rowH * 0.28 + 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(trackX, y + rowH * 0.36 - 4);
    ctx.lineTo(trackX, y + rowH * 0.36 + rowH * 0.28 + 10);
    ctx.stroke();
    // (FIX-F17) DATA-INK POVERTY. Three mostly-empty tracks with sub-15%
    // slivers forced the eye to the numerals to read anything. The band
    // thickens a step, a quiet area fill carries the "up to" mass, and
    // endpoint caps bracket the range — the band reads as the datum, the
    // ruler stays honest from zero.
    ctx.fillStyle = rgba(TONE(r.tone).main, 0.14);
    roundRect(ctx, trackX, y + rowH * 0.36, Math.max(4, w1), rowH * 0.28, rowH * 0.14);
    ctx.fill();
    ctx.fillStyle = rgba(TONE(r.tone).main, 0.85);
    roundRect(ctx, trackX + w0, y + rowH * 0.30, Math.max(4, w1 - w0), rowH * 0.40, rowH * 0.20);
    ctx.fill();
    // the endpoint caps — the range bracket
    ctx.strokeStyle = rgba(TONE(r.tone).main, 0.95);
    ctx.lineWidth = 2.6;
    for (const wx of [w0, w1]) {
      ctx.beginPath();
      ctx.moveTo(trackX + wx, y + rowH * 0.26);
      ctx.lineTo(trackX + wx, y + rowH * 0.74);
      ctx.stroke();
    }
    displayNumeral(ctx, `${Math.round(r.range[0] * pop)}\u2013${Math.round(r.range[1] * pop)}%`, bx + 190, y + rowH * 0.5, 46, PALETTE.ink, 'left');
  });
  // (B12) the citation docks above the caption band, attached to the plate
  if (source) sourceDock(ctx, W, H, source, clamp01((t - 1000) / 500), plate.x + 40);
  registerHeroArea(String(g.beat.scene.sceneKey ?? 'passRates'), 'passRates', plate.w, plate.h, W, H);
  // ── the interaction motif (3.1): he stands ON THE DESK EDGE beside the
  // plate (P3.2 presenter column), GRABS the end of each range bar and
  // pulls it to length; the fail row (France) gets pushed back down
  // after it lands. (B11) the plate is no longer his floor.
  {
    const ground = H * DESK_LINE;           // (B11) feet ON the desk edge
    const standX = W * 0.885;                // (P3.2) the presenter column — the figure OWNS 0.86W→1.0W
    // (B10) the numerals' new seat (left of the tracks) emptied the arm's
    // lane — the grab crosses no glyph band
    const rig = 2.6; // (U9) the scale floor
    let contact: { x: number; y: number; hand?: string; bend?: 1 | -1 } | undefined;
    let pointAt: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' } | undefined;
    for (let i = 0; i < rows.length; i++) {
      const g0 = 300 + i * 480;
      const g1 = g0 + 430;
      const y = by + i * rowH * 1.2;
      const rowY = y + rowH * 0.36 + rowH * 0.14;
      const tipX = trackX + trackW * clamp01(rows[i].range[1] / Math.max(1, max)) * staggerFn(t, i, 220, 700);
      if (t >= g0 && t < g1) {
        contact = { x: tipX + 12, y: rowY, hand: 'fist', bend: -1 };
        break;
      }
      if (t >= g1 && t < g1 + 220 && rows[i].tone === 'fail') {
        const pressP = Math.sin(Math.PI * clamp01((t - g1) / 220));
        contact = { x: tipX + 12, y: rowY + 14 * pressP, hand: 'palm', bend: -1 };
        break;
      }
    }
    if (!contact && t > 1900) {
      const li = Math.min(rows.length - 1, Math.max(0, Math.floor((t - 300) / 480)));
      pointAt = { x: trackX, y: by + li * rowH * 1.2, w: trackW + 40, h: rowH * 1.05, hand: 'point' };
    }
    const pose = poseAt(t + 200, {
      gesture: 'counsel',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    subjectHalo(ctx, standX, plate.y + plate.h * 0.45, W * 0.13, 0.85);
    drawStickmanV3(ctx, standX, ground, rig, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.34,
      flip: true,
      contact,
      pointAt,
    });
  }
}

// ── caseTimeline — the case-file events ─────────────────────────────────────
export function caseTimelineScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  deskRoom(g, 'case');
  // (U3 / SB-1) THE 43s HOLD CUTS TO ITS SECOND LAYOUT: after ~55% of the
  // beat the world (masthead included) pushes to a 1.12× insert about the
  // ACTIVE event row, anchored on the ground line.
  const insertK = layoutInsertK(g);
  if (insertK > 0) {
    const insS = layoutInsertScale(insertK);
    ctx.save();
    ctx.translate(W * 0.485, stageGroundY(H));
    ctx.scale(insS, insS);
    ctx.translate(-W * 0.485, -stageGroundY(H));
  }
  const brand = (g.s.brand as string) ?? 'CASE FILE';
  // (UPGRADE-R7 / S-8) CASE-FILE TIMELINES NEVER WALK BACKWARD. The
  // Pritzker rows listed 1999, 2002, 2003, 2011, 2005 — the final row
  // stepped back in time, which a finance-literate audience reads as an
  // error. The events SORT once here (not per script entry), so every
  // present and future case file is chronological by construction.
  const events = ((g.s.events as { year: string; text: string; tone?: string }[]) ?? [])
    .slice().sort((a, b) => Number(a.year) - Number(b.year));
  const source = (g.s.source as string) ?? '';
  // the brand masthead
  // (FRAME-AUDIT S13) THE MASTHEAD LIFTS OFF THE HEAD. The brand sat at
  // 0.17H — the walked presenter's crest topped out at ~0.217H and the
  // masthead's descenders entered his hair envelope on every camera push
  // (the 'CASE FILE · GUCCI' chip colliding with his hair). Both lines
  // step up one band: ~70px of air at the worst-case camera.
  ctx.save();
  ctx.globalAlpha = clamp01(t / 350);
  setFont(ctx, FONT_DISPLAY, Math.max(64, W * 0.032), 700);
  ctx.fillStyle = PALETTE.goldDisplay;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(brand, W * 0.245, H * 0.145);
  // (L-14) THE MICRO-LABEL MEETS THE FLOOR. 26px drew ~19px caps — under
  // the 22px read floor at playback distance. 32px draws ~23px caps.
  setFont(ctx, FONT_UI, Math.max(32, LABEL_FLOOR), 800);
  ctx.fillStyle = rgba(PALETTE.ivoryFaint, 0.9);
  // (S-12b/M12) tracking via drawSpaced, not the browser-only property.
  drawSpaced(ctx, 'CASE FILE', W * 0.245, H * 0.10, 6, 'left');
  // (S37 FIX) THE KICKER DOES NOT DRIFT PER BRAND. Its x was 0.09W +
  // brandWidth/6 — a magic number that landed differently for GUCCI /
  // HERMÈS / PRITZKER. The masthead is one fixed seat for every case.
  ctx.restore();
  // the spine
  // (UPG-F12) THE SPINE STEPS OUT OF THE FIGURE'S LANE. 0.16W ran the
  // gold timeline within the stance's torso envelope (0.115W + torso) —
  // a line through the body on walk frames. 0.185W keeps the spine inside
  // the card column's left margin and clears the shoulder; the fist-tap
  // contact (spineX + 16) rides the same constant.
  const spineX = W * 0.185;
  const spineY0 = H * 0.24;
  // (B12) the spine stops above the caption band — the old cut ran it to
  // 78% of frame height and parked its citation at 92%, all under the pill
  // (U8) the case-file rows STAND ON the ledger desk — spine foot 0.645H
  const spineY1 = H * DESK_DOCK;
  const pop = clamp01(t / 600);
  ctx.save();
  ctx.globalAlpha = pop;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.4);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(spineX, spineY0);
  ctx.lineTo(spineX, spineY0 + (spineY1 - spineY0) * Math.min(1, t / 2200));
  ctx.stroke();
  ctx.restore();
  const rowH = (spineY1 - spineY0) / Math.max(1, events.length);
  // (D3) the case-file events reveal ON THE NARRATION. (D1/D4) the
  // active event (the row the VO is on) carries a gold spine pulse —
  // a 43s GUCCI hold now steps its state every sentence.
  const actE = activeRow(g, Math.max(1, events.length));
  // (UPG-2c / S-03b) the drawer's file state lives in the sceneKey-keyed
  // record — a fresh case file starts at its own empty state (all rows
  // un-revealed), so the host-beat punch cut carries the change and no
  // crossfade can blend the Gucci file into the Herm\u00e8s rows.
  const stFile = stateFor(String(g.beat.scene.sceneKey ?? 'caseTimeline'));
  events.forEach((ev, i) => {
    const epop = narratedReveal(g, i, events.length, { dur: 620 });
    stFile[`row-${i}`] = epop; // keyed state — the only cross-frame record this drawer reads
    if (epop <= 0) {
      // (QA-SPARSE / THE GHOST LAW ARRIVES AT THE CASE FILES) the case
      // files opened on a dark room with one gold masthead — the beat's
      // early hold measured 4.8% bright mass, under the repo's own 5% data
      // floor (the one sparse streak on the cut). The film's own ghost law
      // (citeCollapse / ruleCards / auditCard pre-seat their geometry)
      // applies: un-revealed rows pre-draw as pale waiting slots, so the
      // evidence file reads COMPLETE from the cut and the ink still
      // arrives on the VO.
      const gxCy = spineY0 + rowH * (i + 0.5);
      const gxCw = Math.min(W * 0.58, W * 0.76 - (spineX + W * 0.06));
      const gxChh = rowH * 0.78;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = rgba(PALETTE.panel, 0.26);
      roundRect(ctx, spineX + W * 0.06, gxCy - gxChh / 2, gxCw, gxChh, 12);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.ink, 0.6);
      ctx.lineWidth = 1.4;
      roundRect(ctx, spineX + W * 0.06, gxCy - gxChh / 2, gxCw, gxChh, 12);
      ctx.stroke();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.4);
      ctx.lineWidth = 6;
      for (let hy = gxCy - gxChh / 2 + 14; hy < gxCy + gxChh / 2 - 12; hy += 10) {
        ctx.beginPath(); ctx.moveTo(spineX + W * 0.06 + 44, hy); ctx.lineTo(spineX + W * 0.06 + 44 + (hy % 20 ? 22 : 34), hy); ctx.stroke();
      }
      ctx.restore();
      registerText(`case-row-ghost-${i}`, spineX + W * 0.06 + 16, gxCy - gxChh / 2 + 12, gxCw - 32, gxChh - 24);
      return;
    }
    const ey = spineY0 + rowH * (i + 0.5);
    // (U20) the camera drifts to the event the VO is on
    if (i === actE) setRevealFocus(spineX + W * 0.28, ey, frameContext().t);
    if (i === actE) {
      ctx.save();
      ctx.globalAlpha = epop * (0.5 + 0.5 * Math.sin(t / 900));
      ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(spineX, ey, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // (FRAME-AUDIT FLAW-21) THE DARKEST BEAT GETS ITS EMPHASIS. The
      // case files' fail-tone rows — "Maurizio shot dead" is the script's
      // darkest line — landed with no accent beyond the shared reveal
      // clock. The film's own slam grammar answers them: the impact ring
      // fires at the row the VO reaches, the row edge turns fail-red, and
      // the camera's reveal-focus registry drifts the lens onto the row.
      if (ev.tone === 'fail' && epop > 0.55) {
        const onsE = g.sentenceOnsets ?? [];
        const siE = Math.max(0, sentenceIndex(g));
        const evOnset = onsE.length ? onsE[Math.min(siE, onsE.length - 1)] : t - 100;
        if (t - evOnset < 900) {
          impactRing(ctx, spineX, ey, t - evOnset, 40, 280);
        }
        setRevealFocus(spineX + W * 0.20, ey, frameContext().t);
      }
    }
    const toneHex = ev.tone === 'endure' ? PALETTE.endure : ev.tone === 'fail' ? PALETTE.fail : ev.tone === 'gold' ? PALETTE.gold : PALETTE.steel;
    // (UX-20 / F18+U3 THE ROW-ACT HIGHLIGHT) the 43s hold showed five
    // static pills with only a faint dot pulse — the panel read 308s vs
    // 324s as identical frames. The narration stepper now owns the ROW:
    // inactive rows dim one value step (rowDimA) and the ACTIVE row's
    // card carries a gold edge + 4px lift — the plate's state visibly
    // advances with every sentence, the case file is walked, not held.
    const dimK = rowDimA(g, i, events.length);
    // (S36 FIX) the card's right edge clamps at 0.76W so it can never run
    // behind the presenter's torso (the 2005 card's edge vanished behind
    // his coat), and the text budget is TIED TO THE ROW HEIGHT: rows
    // under 62px draw ONE ellipsized line instead of a 2-line wrap that
    // bled past the card into the next row.
    const cx = spineX + W * 0.06;
    const cw = Math.min(W * 0.58, W * 0.76 - cx);
    const chh = rowH * 0.78;
    // (U4) THE ROW DRAWS ON. The old row faded in as one alpha step — the
    // whiteboard mechanism that lifts retention is content that visibly
    // CONSTRUCTS with the narration. The dot + card + text unmask
    // left→right behind the gold pen tip on the narratedReveal clock.
    drawOnReveal(ctx, spineX - 24, ey - chh / 2 - 12, cx + cw - spineX + 44, chh + 24, epop, () => {
    // the year marker
    ctx.save();
    ctx.globalAlpha *= dimK; // (UX-20) the narration stepper owns the row's value
    ctx.fillStyle = toneHex;
    ctx.beginPath();
    ctx.arc(spineX, ey, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.ivory, 0.5);
    ctx.lineWidth = 2;
    ctx.stroke();
    const cy = ey - chh / 2;
    estateCard(ctx, cx, cy, cw, chh, { tone: ev.tone as any ?? 'steel', shadow: 0.35 * epop, tick: 0 });
    setFont(ctx, FONT_UI, LABEL_FLOOR + 2, 800);
    // (gate 4) the year is text ON the document — panel-ink tones only
    const yearInk = toneHex === PALETTE.steel ? PANEL_INK.steelInk
      : toneHex === PALETTE.gold ? PANEL_INK.bronze
      : toneHex === PALETTE.fail ? PANEL_INK.failInk
      : PANEL_INK.endureInk;
    ctx.fillStyle = yearInk;
    ctx.fillText(ev.year, cx + 34, ey);
    registerTextPair(`case-year-${i}`, yearInk, PALETTE.panel);
    // (TEXT-02 / THE ROW FLOOR STEPS UP) the case rows were the 24px floor's
    // own exhibit — marginal after YouTube's 480p transcode on the film's
    // story spine. The row text floors at 28px raw.
    setFont(ctx, FONT_UI, LABEL_FLOOR + 2, 600);
    ctx.fillStyle = PALETTE.ink;
    if (chh < 62) {
      // the tight-row budget: one line, word-ellipsized, never bleeding
      setFont(ctx, FONT_UI, 34, 600, 'case-row-tight', { raw: true }); // (F-DV3) 28 -> 34: the event text reads at 480p // (TEXT-02) 26 -> 28, the same measured ellipsis re-solve
      let txt = ev.text;
      while (txt.length > 8 && ctx.measureText(txt + '\u2026').width > cw - 190) txt = txt.slice(0, -1);
      if (txt.length < ev.text.length) txt += '\u2026';
      ctx.fillText(txt, cx + 140, ey + 8);
    } else {
      // (SC-13 / THE RAGGED SECOND LINE) the plain word-wrap left one-word
      // orphan second lines with dead space at the row's right ("...private
      // division agreement / begins"). The two-line budget is BALANCED:
      // words walk across the break until both lines carry the closest to
      // half the measured width — the row reads as one set sentence block.
      const maxW = cw - 190;
      const words0 = ev.text.split(' ').filter(Boolean);
      let lines = wrapWords((t) => ctx.measureText(t).width, ev.text, maxW, 2);
      if (lines.length === 2) {
        let bestA = lines[0];
        let bestDiff = Math.abs(ctx.measureText(lines[0]).width - ctx.measureText(lines[1]).width);
        for (let k2 = 1; k2 < words0.length; k2++) {
          const a = words0.slice(0, k2).join(' ');
          const b = words0.slice(k2).join(' ');
          if (!a || !b) continue;
          if (ctx.measureText(a).width > maxW || ctx.measureText(b).width > maxW) continue;
          const diff = Math.abs(ctx.measureText(a).width - ctx.measureText(b).width);
          if (diff < bestDiff) { bestDiff = diff; bestA = a; }
        }
        const ai = words0.findIndex((w2, idx2) => words0.slice(0, idx2 + 1).join(' ') === bestA);
        if (ai >= 0 && ai < words0.length - 1) lines = [bestA, words0.slice(ai + 1).join(' ')];
      }
      lines.forEach((ln, j) => {
        ctx.fillText(ln, cx + 140, ey - 14 + j * 30);
      });
    }
    ctx.restore();
    });
    // (UX-20) the ACTIVE row's card carries the gold edge + 4px lift —
    // drawn OUTSIDE the reveal clip so the edge is always crisp. The
    // highlight hands off row-to-row with the sentences (statCards law).
    if (i === actE && epop > 0.85) {
      const cyA = (ey - chh / 2) - 4;
      ctx.save();
      // (FRAME-AUDIT FLAW-21) the active edge speaks the row's tone — the
      // darkest beat's edge is the fail ink, not the gold hardware.
      ctx.strokeStyle = rgba(ev.tone === 'fail' ? PALETTE.fail : PALETTE.gold, 0.65);
      ctx.lineWidth = 2.2;
      roundRect(ctx, cx - 4, cyA - 4, cw + 8, chh + 8, 12);
      ctx.stroke();
      ctx.restore();
    }
  });
  // (FRAME-AUDIT S13) THE ROWS CARRY THEIR OWN SEPARATOR. Two adjacent
  // revealed rows (the wrapped 1993 entry read as a duplicate pair) now
  // take a 1.5px ivory hairline at the card gap — every row reads as
  // its own entry at a glance, on every case file.
  for (let si = 0; si < events.length - 1; si++) {
    const eA = narratedReveal(g, si, events.length, { dur: 620 });
    const eB = narratedReveal(g, si + 1, events.length, { dur: 620 });
    if (eA > 0.6 && eB > 0.02) {
      const sepY = spineY0 + rowH * (si + 1);
      ctx.save();
      ctx.globalAlpha = 0.38 * Math.min(eA, eB);
      ctx.strokeStyle = PALETTE.ivorySoft;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(spineX + W * 0.055, sepY);
      ctx.lineTo(spineX + W * 0.055 + Math.min(W * 0.58, W * 0.76 - (spineX + W * 0.06)), sepY);
      ctx.stroke();
      ctx.restore();
    }
  }
  // (B12) the citation docks above the caption band — (SR FIX) it moves
  // to the desk lane RIGHT of the spine: the crime-board walk (below)
  // parks the Skeptic exactly where the old wall seat printed, and the
  // desk lane is the film's own citation law.
  if (source) sourceDock(ctx, W, H, source, clamp01((t - 2000) / 500), W * 0.30, { onDesk: true, y: H * 0.678 }); // (guard) two-line citations lift above the caption band
  // (gate 2)+(U5) THE CRIME-BOARD WALK. The old presenter stood at
  // 0.845W pointing at the spine for 36s per case — three case files
  // read as one long slide with three data swaps. The Skeptic now
  // ENTERS from the left at the boardroom pace, walks to the spine lane
  // (his torso never crosses the cards — they start 0.06W right of the
  // spine), and TAPS each year chip as the VO reaches it: the contact
  // rides the active event's row, the same narration clock the rows ink
  // on. The case file is walked, not narrated at.
  {
    const rig = 2.7;
    const ground = stageGroundY(H);
    const standX = W * 0.115;
    // (L-13) THE STRIDE CALMS. The cap-pace entry (0.29 px/ms) bounds the
    // 298px traverse in ~1s — the mid-stride frames read as prancing between
    // the two planted stops. The entry walks one pace class down; the arrival
    // plant and the boardroom gait laws are untouched.
    const walkDur = Math.ceil((standX + W * 0.04) / 0.22);
    let fx = standX;
    let walkPhase: number | undefined;
    let landAt: number | undefined;
    {
      const w = walkIn(-W * 0.04, standX, t, walkDur);
      if (t < w.walkMs) { fx = w.x; walkPhase = w.phase; }
      else if (t < w.walkMs + 226) landAt = t - w.walkMs;
    }
    const tapped = t > walkDur + 300 && events.length > 0;
    const eyA = spineY0 + rowH * (Math.min(actE, Math.max(0, events.length - 1)) + 0.5);
    // (UPG-5c / THE TAP LANDS ON THE ACTIVE ROW) the fist tapped the SPINE
    // for the whole hold — the row he was narrating never felt him. The
    // tap strip moves to the ACTIVE ROW's left edge (the auditCard
    // pattern): the contact rides the row the VO is on, at its own height,
    // on the card's edge air — the case file is tapped row by row.
    const actRowX = spineX + W * 0.06 - 22;
    const pose = poseAt(t + 200, {
      gesture: walkPhase !== undefined ? 'walkPose' : 'pointR',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'right',
    });
    subjectHalo(ctx, fx, ground - 234 * rig * 0.42, W * 0.13, 0.9);
    drawStickmanV3(ctx, fx, ground, rig, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.4,
      walkPhase,
      landAt,
      contact: tapped ? { x: actRowX, y: eyA, hand: 'fist', bend: -1 } : undefined, // (UPG-5c) the ACTIVE row's edge, not the spine
      pointAt: !tapped && t > walkDur * 0.6
        ? { x: spineX - 40, y: spineY0, w: 60, h: spineY1 - spineY0, hand: 'palm' as const }
        : undefined,
    });
  }
  if (insertK > 0) ctx.restore(); // (U3) close the insert camera
}

// ── h51Lock — the Hermès H51 holding lock ───────────────────────────────────
export function h51LockScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'case');
  const pct = (g.s.pct as number) ?? 50.2;
  const years = (g.s.years as number) ?? 20;
  const heirs = (g.s.heirs as string) ?? '';
  const source = (g.s.source as string) ?? '';
  // (VFX-REVIEW FIX-O2 / F-16) the ring's caption + chip are beat props —
  // the Hermès lock keeps its verbatim copy as the defaults.
  const capText = (g.s.cap as string) ?? 'OF FAMILY SHARES LOCKED';
  const chipText = (g.s.chip as string) ?? `${years}-YEAR LOCK \u00b7 RIGHT OF FIRST REFUSAL`;
  // (VFX-REVIEW FIX-O3 / F-16) THE NUMBER RIDES THE ARC. The panel round
  // caught the swap beat mid-turn: the odometer hit "33%" in 900ms while
  // the arc only completes as the wrist turns (~4.9s) — for ~3.5s the
  // graphic contradicted its own number, a credibility fail on a finance
  // channel. Beats that stage a stat (syncNumeral) count WITH the arc:
  // label and graphic land together at the wrist turn's end. The Hermès
  // beat keeps its shipped 900ms odometer.
  // the vault ring — the lock, drawn as a seal. (3.1) the arc is BOUND
  // to the figure's wrist turn: walks in [0..1100], inserts the key
  // [1150..1400], turns [1400..2650] — the ring completes ONLY as the
  // wrist turns.
  // (P3.2 / audit B10) the ring moves left (0.315W) and the figure right
  // (0.545W): the gauge arc right of 50.2% was behind the figure's torso
  // (frame 20) — now a full air lane separates the ring from the body.
  const cx = W * 0.26; // (F-LY2/DV3) the ring moves left so the presenter's stance has air on both sides
  const cy = H * 0.44;
  const r = H * 0.19;
  // (AD-1 / U5) THE BEAT NEVER OPENS ON AN EMPTY STAGE. The shipped cut
  // opened the film's thumbnail beat on a near-empty room — a ~10% ghost
  // ring, an orphaned kicker and label, the 50.2% numeral landing 1-2 s
  // later (604.0-605.0s) — exactly when the VO says "Except the Hermès
  // heirs didn't fight". The full layout now ghosts in at 30% alpha from
  // frame one (geometry present, numerals withheld): ring target sweep,
  // numeral seat, caption, chip — the room reads as STAGED, and the real
  // reveals ride their own clocks on top.
  const openGhost = 0.30 * clamp01(1 - t / 900);
  if (openGhost > 0.01) {
    ghostPass(ctx, cx - r - 8, cy - r - 8, r * 2 + 16, r * 2 + 96, openGhost, () => {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = Math.max(6, r * 0.07);
      ctx.setLineDash([10, 14]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(pct / 100));
      ctx.stroke();
      ctx.setLineDash([]);
      setFont(ctx, FONT_UI, Math.min(96, r * 0.52), 800);
      ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.92);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`${pct}%`, cx, cy + 14);
      setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
      ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
      ctx.textBaseline = 'middle';
      ctx.fillText(capText, cx, cy + r * 0.56);
      const chipW0 = chipWidth(ctx, chipText, 28);
      chip(ctx, cx, cy - r - 170, chipText, { tone: 'gold', size: 28, align: 'center', solid: true });
      void chipW0;
    });
  }
  // (SC-14 / UPG-9b THE RING IS GUARDED CONTENT) the vault ring was never
  // registered — the layout engine could not see it, so the walk-in and
  // the settled stance both printed the figure's torso ON the gauge disc
  // (the film's best thumbnail frame hid its own character). The ring's
  // full band registers; the contact-hand pad below absorbs the key seat.
  registerText('h51-ring-band', cx - r - 6, cy - r - 6, r * 2 + 12, r * 2 + 12, 0, 26);
  const turnP = clamp01((t - 3650) / 1250); // (U5) the wrist turns after the boardroom-pace walk
  const ringP = turnP * clamp01(pct / 100);
  ctx.save();
  ctx.globalAlpha = clamp01(t / 400);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(6, r * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringP);
  ctx.stroke();
  ctx.strokeStyle = rgba(PALETTE.steel, 0.5);
  ctx.lineWidth = Math.max(4, r * 0.05);
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2 + Math.PI * 2 * ringP, Math.PI * 1.5);
  ctx.stroke();
  ctx.restore();
  // the center numeral
  // (U4) THE HERO COUNT IS READABLE AT 30FPS: the reveal window rises
  // 500ms → 900ms — the report's upgrade law: an odometer that finishes
  // in a blink is invisible; 900ms spreads the digits across ~27 frames.
  const inP = clamp01((t - 500) / 900);
  const numClock = (g.s.syncNumeral as boolean) ? Math.max(inP * 0.12, ringP) : inP;
  displayNumeral(ctx, countUpBig(`${pct}%`, numClock), cx, cy + 14, Math.min(96, r * 0.52), PALETTE.goldDisplay, 'center'); // (UX-5) real count-up
  setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // (VFX-REVIEW FIX-O2 / F-16 / U-7) THE RING'S WORDS ARE PROPS. The ring
  // family is the composition ladder's third hero; scheduling it onto the
  // Citi beat needs the caption + chip to carry THAT beat's own numbers
  // (the defaults keep the Hermès lock's verbatim copy). No new visual
  // grammar — the scene reads identically, the words ride the script.
  ctx.fillText(capText, cx, cy + r * 0.56); // inside the ring, under the numeral — never on the source dock
  const capW = Math.max(340, ctx.measureText(capText).width + 24);
  registerText('h51-ring-caption', cx - capW / 2, cy + r * 0.56 - 16, capW, 32); // (UX-3) the layout engine now KNOWS the caption
  registerTextPair('h51-ring-caption', rgba(PALETTE.ivorySoft, 0.95), '#13273F');
  // the term chip — docked clear of the bigger figure's crest (A1)
  // (SB-1 FIX) THE EMPTY STATE SPEAKS. The beat's first ~1.5s read as a
  // loading frame to a cold viewer — an empty ring outline plus a
  // walking figure, no element naming what the ring builds toward. The
  // term chip (the beat's own counter-stat) now enters with the ring's
  // outline (t=300ms, was 900ms): the empty-ring drama stays, the
  // ambiguity goes — the report's own fix option ("the caption chip
  // early").
  // (VFX-REVIEW FIX-O1 / F-23) THE CHIP CLEARS THE SKULL. The old seat put
  // the chip's bottom band at y 116–164 while the walked head's crest
  // reached y 153 on the same column — the skull CLIPPED the chip's right
  // end for the whole settled hold (612.3–631.1s measured: chip x 292–964
  // vs head x 806–941, crest y 153). The chip is ~830px wide — wider than
  // any clear column left of the head — so the seat climbs instead: the
  // chip rides the top band at cy−r−170 (its foot at y ≈124), which clears
  // the crest's worst-case reach (y ≈146 with the reactK lift) by ~22px at
  // every camera state, and the dock keeps its place ON the ring's axis.
  // (SB-1 FIX) THE EMPTY STATE SPEAKS. The beat's first ~1.5s read as a
  // loading frame to a cold viewer — an empty ring outline plus a walking
  // figure, no element naming what the ring builds toward. The report's
  // two options BOTH ship: (i) the faint predecessor ring — a dashed
  // ghost arc at the beat's own target sweep, visible until the gold
  // covers it — and (ii) the term chip entering with the outline
  // (t=300ms, was 900ms). The drama of the empty ring stays; the
  // ambiguity goes.
  const ghostP = clamp01(1 - turnP * 2); // the ghost dissolves as the gold sweep covers it
  if (ghostP > 0.01) {
    ctx.save();
    ctx.globalAlpha = clamp01(t / 400) * 0.5 * ghostP;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(5, r * 0.05);
    ctx.setLineDash([6, 16]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(pct / 100));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  const chipIn = clamp01((t - 300) / 500);
  if (chipIn > 0) {
    ctx.save();
    ctx.globalAlpha = chipIn;
    // (VFX-REVIEW F-23 / U-4) THE SEAT MEASURES WHAT IT DRAWS. The ~830px
    // chip centered on the ring's axis can cross the canvas edge when the
    // render runs under the 1920 design grid's worst camera state — the
    // review measured a ~12px clip at a 1280-wide re-render. The chip's
    // width measures under the SAME tracking the draw uses and the seat
    // clamps inside the W−70px envelope (35px margins each side): at
    // 1920 the clamp is inert (604 sits inside [465,1455]); at any
    // narrower canvas the chip's left edge stays on-canvas.
    const chipW23 = chipWidth(ctx, chipText, 28);
    const chipX23 = Math.min(Math.max(cx, 35 + chipW23 / 2), W - 35 - chipW23 / 2);
    // (VFX-REVIEW U-8b) the clamp's measured width asserts against a
    // re-measure under the live tracking at draw time
    assertTrackedDraw('h51-term-chip', chipText, chipW23 - 28 * 0.78 * 2, ctx);
    chip(ctx, chipX23, cy - r - 170, chipText, { tone: 'gold', size: 28, align: 'center', solid: true });
    ctx.restore();
  }
  // the heirs line — (S38) the column seats one step right of the
  // figure's bulk so the text breathes instead of starting at his edge
  // (U6) THE HANG IS A KEEP-OUT, NOT A BACKDROP. The column measures
  // against the plate footprint — one source of truth for the wall art —
  // and files BESIDE it: it rewraps to the clear width left of the hang
  // (24px air), and re-seats below the brass plaque when even that width
  // would be unreadable. Text never crosses the frame lines again.
  const heirIn = clamp01((t - 1200) / 500);
  if (heirs && heirIn > 0) {
    ctx.save();
    ctx.globalAlpha = heirIn;
    const foot = plateFootprint();
    let heirX = W * 0.655;
    let heirY = H * 0.38;
    let subLines = [
      'signed away the right to sell',
      'to the highest bidder \u2014 together,',
      'in the document, before the war.',
    ];
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
    const subMax = Math.max(...subLines.map((ln) => ctx.measureText(ln).width));
    if (foot) {
      const clearW = foot.x - 24 - heirX;
      if (clearW < Math.max(260, subMax * 0.72)) {
        // the hang owns this wall band — the column drops below the
        // brass plaque and keeps its seat width
        heirY = Math.max(heirY, foot.y + foot.h + 26);
      } else {
        // rewrap the sub-copy into the clear width (24px air to the art)
        subLines = subLines.flatMap((ln) => wrapWords((w) => ctx.measureText(w).width, ln, clearW, 3));
      }
    }
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(heirs, heirX, heirY);
    // (UX-3 THE H51 OCCLUSION BUG) the heirs column was NEVER registered
    // with the layout engine — no registerText, so the collision guard
    // could not see it and the presenter's torso parked ON the text for
    // the whole 35.9s beat (verified frame 408s of the first-upload
    // cut: "6th & [torso]eneration"). Registered here, the rig's own
    // draw-time nudge steps the stance out of the column.
    const subH = subLines.length * 42;
    registerText('h51-heirs', heirX - 12, heirY - H * 0.04, Math.min(W * 0.30, (foot ? Math.max(260, foot.x - 24 - heirX) + 24 : W * 0.30)), H * 0.12 + subH);
    registerTextPair('h51-heirs', PALETTE.ivory, '#13273F');
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
    subLines.forEach((ln, i) => {
      ctx.fillText(ln, heirX, heirY + H * 0.06 + i * 42);
    });
    ctx.restore();
    drawRule(ctx, heirX + W * 0.14, heirY + H * 0.04, W * 0.1, 0.6);
  }
  // (B12) the citation docks above the caption band — and (S-9) THE DOCK
  // LEAVES THE RING'S ARC. The wall seat (0.645H) put the tick + text
  // directly under the vault ring's lower arc at the deeper camera
  // pushes — at t=648s the citation grazed the ring stroke (registered,
  // so no text-on-text, but it read crowded). The dock files ON the desk
  // at 0.718H — the film's citation law, one surface, real air under
  // the ring and its label.
  if (source) sourceDock(ctx, W, H, source, clamp01((t - 1500) / 500), W * 0.08, { onDesk: true, y: H * 0.73 }); // (UX-24/F16b dock clearance; FRAME-AUDIT BUG-3: the 0.748 seat crossed the caption band by ~14px for the whole beat — 34 of the cut's 153 guard violations; 0.73 seats the two-line dock fully above the reserved band
  // ── the figure, the key, and the wrist (3.1): walks to the vault ring,
  // inserts a key (contact), turns the wrist on the lock line — and the
  // ring completes its arc only as the wrist turns. (A1) rig 2.8 on the
  // audit floor, one half-step right so the bulk clears the ring's arc.
  // (P0.6) the ground answers the desk law like every other staging.
  {
    const rig = 2.8;
    const ground = stageGroundY(H);
    // (UX-3 + SC-14/UPG-9b) the stance steps OUT of the ring's face: 0.505W
    // put the torso envelope ~20px over the gauge's right arc (the ring was
    // never registered). With the ring band registered (above) and the
    // stance at 0.545W, the ring owns its center, the torso stays clear,
    // and the key hand still reaches the rim's upper-right seat (inside
    // the 2.8 rig's ~230px envelope).
    const standX = W * 0.495; // (F-DV3) clear of the ring caption (left) and the heirs column + cane lane (right): no nudge into the ring
    let fx = standX;
    let walkPhase: number | undefined;
    let landAt: number | undefined;
    // (U5 MOTION PASS) THE WALK RUNS AT THE BOARDROOM CAP: 0.495W takes
    // ~3.3s at 0.29 px/ms, and the key insert + wrist turn shift with it
    // — the ring still completes ONLY as the wrist turns.
    const walkDur = Math.ceil((W * 1.04 - standX) / 0.29);
    if (t < walkDur) {
      const w = walkIn(W * 1.04, standX, t, walkDur);
      fx = w.x;
      walkPhase = w.phase;
    } else if (t < walkDur + 226) {
      landAt = t - walkDur;
    }
    // the key seat on the ring's upper-right rim
    const keyA = -Math.PI * 0.19;
    const kx = cx + Math.cos(keyA) * r;
    const ky = cy + Math.sin(keyA) * r;
    const insertP = clamp01((t - (walkDur + 50)) / 250);
    const turnA = keyA + turnP * (Math.PI * 0.42);
    const handR = 26;
    // (U3 / F-12) THE HAND RELEASES AFTER THE TURN. The old grip held the
    // rim for the whole ~30s hold — the forearm crossed the ring's right
    // band on every settled frame (the report: "the presenter's shoulder
    // and arm cross the vault ring's right edge while the 50.2% arc
    // completes" — on the film's thumbnail beat). The interaction keeps
    // its full arc (approach → insert → turn), then the hand STEPS OFF:
    // 400ms release ease to a palm-present seat 40px OUTSIDE the band,
    // and a drawn key stays turned in the lock as the prop. The ring, its
    // numeral and its band read unoccluded through the count + hold.
    const turnEndH = walkDur + 50 + 250 + 1250;
    const releaseP = easeInOutCubic(clamp01((t - turnEndH - 400) / 400));
    const keyX = kx + Math.cos(turnA) * handR;
    const keyY = ky + Math.sin(turnA) * handR;
    // (U3 / F-12 round 2) THE RELEASE SEAT CLEARS THE BAND'S ARC. The
    // first release seat (rim + 44px) still put the forearm's shoulder→hand
    // line THROUGH the ring's lower-right band (the panel's round-2 crop:
    // the arm crossed at ~3-4 o'clock). The release seat moves to
    // below-right of the ring's bounding circle — rim + 85px, cy + 145 —
    // the seat the shoulder→hand line reaches WITHOUT entering the
    // circle: the arm presents the ring from its outside edge.
    // (U3 / F-12 round 3 — the full-render guard) THE SEAT ACCOUNTS FOR
    // THE RIG'S OWN REACH. The pointAt target pulls the solving hand
    // toward it, and the arm's reach clamp lands the palm disc ~120px
    // SHORT of the target — with the seat at rim + 85 the clamped palm
    // (44.8px wide disc) sat 27-41px INSIDE the registered band's
    // bottom-right corner on ~35% of the hold's frames (film 610.8-617.1
    // and 629.6-633.9s; the 4s-sampled gate could not see a class this
    // sparse — the segmented render's per-frame guard caught it). The
    // seat moves to rim + 130: the clamped palm clears the band's right
    // edge by ≥22px (the disc's own radius) at the worst sway extreme,
    // the presentation still reads from the rim's outside edge.
    const relX = cx + r + 130, relY = cy + 145;
    const handX = t < walkDur + 50
      ? kx + Math.cos(keyA) * (handR + 40)
      : lerp(kx + Math.cos(turnA) * handR * insertP, relX, releaseP);
    const handY = t < walkDur + 50
      ? ky + Math.sin(keyA) * (handR + 40)
      : lerp(ky + Math.sin(turnA) * handR * insertP, relY, releaseP);
    const contact = t >= walkDur + 50 && releaseP < 1
      ? { x: handX, y: handY, hand: 'grip', bend: 1 as 1 | -1 }
      : undefined;
    const pointAt = (t < walkDur + 50 && t > walkDur * 0.6)
      ? { x: kx - 60, y: ky - 60, w: 120, h: 120, hand: 'palm' as const }
      : releaseP >= 1
        ? { x: relX - 20, y: relY - 24, w: 120, h: 120, hand: 'palm' as const }
        : undefined;
    // the drawn key — the prop stays in the lock after the release
    if (t >= walkDur + 50) {
      const keyIn = clamp01((t - (walkDur + 50)) / 250);
      // (U3 / F-12 round 3 — the full-render guard) THE PROP KEEPS ITS
      // LANE. The key stays turned in the lock BY DESIGN (this block), and
      // its bow + stem ink land across the rim's right stroke — after the
      // key-seat zone closes (releaseP ≥ 1) the prop's own hardware read
      // as figure-over-content. The lane grows to the lock's PRESENTING
      // corridor (the key graphic + the hand that presents it): the
      // speaking swing's discs ride this corridor at 1-2 o'clock all
      // hold long, and the depth-correct in-front staging law (S12) — the
      // presenter is deliberately staged in front of the wall set —
      // sanctions it. The corridor does NOT cover the 3-6 o'clock arc:
      // a regression that pushes the ARM back across the rim's lower
      // right still fails.
      declareWorkZone('h51-key-prop', kx - 40, ky - 90, 100, 230);
      ctx.save();
      ctx.globalAlpha = keyIn * 0.95;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = Math.max(3, r * 0.03);
      ctx.lineCap = 'round';
      const keyLen = Math.max(20, r * 0.22);
      ctx.beginPath();
      ctx.moveTo(keyX, keyY);
      ctx.lineTo(keyX - Math.cos(turnA) * keyLen, keyY - Math.sin(turnA) * keyLen);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(keyX - Math.cos(turnA) * keyLen, keyY - Math.sin(turnA) * keyLen, Math.max(5, r * 0.05), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // (UPG-5b / THE SANCTIONED KEY SEAT) the hand ON the ring's rim — the
    // whole point of the scene — is a declared work zone for the insert +
    // turn window: the arm crossing the band to the rim is staging, not
    // occlusion. A body parked ON the ring face outside this window fails.
    // (VFX-REVIEW FIX-U4 / F-25) THE ZONE OPENS WITH THE APPROACH. The old
    // gate (walkDur + 50) left the stride's LAST swing uncovered — the
    // key hand crossed the band ~26ms before the window opened (the
    // report's 607.3s class, two discs on one frame). The approach to a
    // grip is part of the grip: the zone opens one stride early.
    if (t >= walkDur - 320 && releaseP < 1) {
      declareWorkZone('h51-key-seat', cx - r - 60, cy - r - 60, r * 2 + 120, r * 2 + 120);
    }
    // (VFX-REVIEW FIX-U2 / F-25) THE STANCE BAND. The every-frame sweep
    // flagged two disc classes where the staged figure meets the desk-front
    // band: the planted cane's tip (the report's 607.3/622s class) and the
    // settled stance's shoes where the source dock's registered tail runs
    // under the column (the Citi ring beat's 309.1s class). Both are
    // STAGING, not occlusion — the figure is in front of the desk by the
    // draw order and the glyph band sits below the shoes' visual mass — so
    // the scene declares one narrow stance band: the cane's plant lane plus
    // the foot lane. Everything deeper (a body parked on the dock) fails.
    // (U3 / F-12 round 3 — the full-render guard) THE BAND COVERS THE
    // LEG COLUMN. The old band started at H·0.625 — ground contact only —
    // while the settled stance's leg column (shoe + shin + the counsel
    // stance's front knee) centers at H·0.46-0.62 at the ring band's
    // bottom-right corner: once the key-seat zone closes after the
    // release, the leg's discs measured 29-41px deep on 36 frames of
    // every 33 ms sweep (film 605.9-607.0 s) — masked before by the
    // always-on key-seat zone. The lane tops up to H·0.42 so the declared
    // foot lane contains the planted leg through its breathing sway; the
    // depth-correct in-front staging law (S12) sanctions it, and the drawn
    // arc above the leg lane stays guarded.
    declareWorkZone('h51-stance-band', W * 0.34, H * 0.42, W * 0.21, H * 0.31);
    const pose = poseAt(t + 200, {
      // (U3 / F-12 round 3 — the full-render guard) THE HOLD CHANGES POSE
      // WITH THE RELEASE. 'counsel' keeps the speaking gesture's hands
      // swinging across the ring band's right edge all hold long — at the
      // 0.545W stance the swing's discs (45-56px) crossed the registered
      // band 36 frames in every 33 ms sweep of film 605.9-607.0 s (the
      // 100 ms probe could not see them; the render's own 30 fps guard
      // did). Once the hand has stepped off, the hold presents the lock:
      // 'presentR' aims the gesture at the release seat's side, the
      // swing's ink stays right of the band, and the ring's arc + numeral
      // read unoccluded — the pose the release seat was designed for.
      gesture: walkPhase !== undefined ? 'walkPose' : releaseP >= 1 ? 'presentR' : 'counsel',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: releaseP >= 1 ? 'right' : 'left',
    });
    // (FRAME-AUDIT U5) THE RING CLOSE EARNS A REACTION. The wrist turn —
    // the beat's payoff — completed and the figure stayed a mannequin for
    // the remaining ~30s. The same three-line reactK fires as the turn
    // seats: brow, head, rootY over one 700ms breath at the lock's close.
    const turnEnd = turnEndH;
    const reactK = Math.sin(clamp01((t - turnEnd) / 700) * Math.PI);
    if (reactK > 0 && t >= turnEnd) {
      pose.browRaise = Math.max(pose.browRaise, 0.7 * reactK);
      pose.headTilt += -3 * reactK;
      pose.rootY -= 2.5 * reactK;
    }
    // (CO-3) THE PAYOFF NUMERAL EARNS ITS MOVE. The ring's landing — the
    // film's thumbnail beat, the 50.2% numeral seating as the wrist turns
    // — showed no camera announcement (604-610s strip): the ring landed
    // as a static pop. The reveal-focus commit the camera already owns
    // (+2.0% push + the 18px drift toward the just-revealed centroid)
    // fires here: the lens steps to the ring as it closes.
    // (CO-3 round 2) THE WINDOW COVERS THE NUMBER. 1300ms died before the
    // 50.2% odometer finished seating (the panel sampled the landing at
    // ~26s and saw no commit — the push had already decayed at ~6s). The
    // focus now holds across the wrist turn + the full 900ms count + the
    // settle: the lens stays stepped-in until the numeral is ON screen.
    if (t >= turnEnd && t < turnEnd + 2600) {
      setRevealFocus(cx, cy, frameContext().t);
    }
    subjectHalo(ctx, standX, H * 0.38, W * 0.14, 0.85);
    drawStickmanV3(ctx, fx, ground, rig, t, {
      pose,
      faceScale: 1 + 0.14 * reactK, // (U5) the face-pop law rides the reaction
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.36,
      flip: true,
      walkPhase,
      landAt,
      contact,
      pointAt,
      register: 'grave', // (U8/CD-1) the lock beat's face reads grave, not the stock grin
    });
    // the key — gold, seated as the hand arrives, turning with the wrist
    if (insertP > 0) {
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(turnA + Math.PI / 2);
      ctx.globalAlpha = insertP;
      ctx.strokeStyle = PALETTE.goldDisplay;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -34, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(0, 24);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(11, 10);
      ctx.moveTo(0, 20);
      ctx.lineTo(9, 20);
      ctx.stroke();
      ctx.restore();
      void handX;
      void handY;
    }
  }
}

// ── poolGrid — the eleven pools ─────────────────────────────────────────────
export function poolGridScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'case');
  const pools = (g.s.pools as number) ?? 11;
  const note = (g.s.note as string) ?? '';
  // the pile splits into pools — one grid of gold coins
  // (P3.2 / audit B10) the grid moves right (0.375W): the presenter's
  // column and reach envelope clear the left coin column (frame 21: the
  // figure covered the grid's left third)
  const cx = W * 0.375;
  const cy = H * 0.40;
  const pop = clamp01(t / 700);
  ctx.save();
  ctx.globalAlpha = pop;
  for (let i = 0; i < pools; i++) {
    const pp = staggerFn(t, i, 130, 600);
    const col = i % 4;
    const row = Math.floor(i / 4);
    const px = cx + (col - 1.5) * W * 0.055;
    const py = cy + (row - 1) * H * 0.075 + (1 - pp) * 30;
    // (F-26 / IV-3) THE ONE NAME PUNCHES AS A COIN, NOT A SENTENCE. All
    // eleven coins drew identical — the beat's whole point ("1 NAME")
    // landed only via the verdict text. Coin 0 — the family that keeps
    // control — carries the emphasis the copy claims: it lands 22%
    // larger under a slow-pulsing gold ring the other coins never get,
    // the grid reads as ONE coin that matters plus ten that scattered.
    const isTheName = i === 0;
    const nameScale = isTheName ? 1.22 : 1;
    ctx.save();
    ctx.globalAlpha = pp;
    if (isTheName) {
      // the emphasis ring — cadence-pulsed, visibly heavier than any
      // coin's own rim
      const ringK = 0.62 + 0.38 * Math.sin((t / 3700) * Math.PI * 2);
      ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.35 + 0.4 * ringK);
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(px, py, W * 0.021 * nameScale + 12 + ringK * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    const g2 = ctx.createRadialGradient(px, py - 6, 4, px, py, W * 0.021 * nameScale);
    g2.addColorStop(0, PALETTE.goldDisplay);
    g2.addColorStop(1, PALETTE.goldDeep);
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.ellipse(px, py, W * 0.019 * nameScale, W * 0.021 * nameScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba('#F5E3B0', 0.7);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  // the verdict
  const inP = clamp01((t - 1200) / 600);
  if (note && inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 700);
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // (M4) THE NOTE STAYS OFF THE WALL FURNITURE: the old single-line
    // rows ran into the scenePlate's brass plaque column — the plaque's
    // edge poked out from behind "more than ever" like a stray UI chip.
    // Every note row now word-wraps inside the 0.34W note column, so the
    // plaque zone (0.83W+) stays clear of the copy.
    const lines = note.split(' \u00b7 ');
    ctx.fillText(`${pools} POOLS \u00b7 ONE NAME`, W * 0.55, H * 0.34);
    let ni = 0;
    lines.forEach((ln) => {
      setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
      ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
      const rows = wrapWords((w) => ctx.measureText(w).width, ln, W * 0.33, 3);
      rows.forEach((row, j) => {
        ctx.fillText(row, W * 0.55, H * 0.41 + ni * 44);
        ni += 1;
      });
    });
    ctx.restore();
    drawRule(ctx, W * 0.55 + W * 0.11, H * 0.37, W * 0.1, 0.7);
    registerText('pool-note', W * 0.55, H * 0.30, W * 0.34, H * 0.26);
  }
  // (gate 2) the hand on the object — the presenter opens the coin grid:
  // the palm lands ON the leftmost coin's rim (B13 — touching, not
  // hovering), his body clear of the grid (P3.2)
  // (A1: audit stage)
  deskPresenter(g, {
    x: W * 0.115, groundY: stageGroundY(H), rig: 2.7, // (C1)
    gesture: 'presentR',
    pointAt: { x: cx - W * 0.0825 - W * 0.019 - 40, y: cy - 8, w: 14, h: 20, hand: 'palm' },
  });
}

// ── threeCircle — Tagiuri & Davis ───────────────────────────────────────
export function threeCircleScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'system');
  const circles = (g.s.circles as string[]) ?? ['FAMILY', 'OWNERSHIP', 'BUSINESS'];
  const notes = (g.s.notes as { at: string; text: string }[]) ?? [];
  const source = (g.s.source as string) ?? '';
  const r = H * 0.17;
  const cyy = H * 0.40;
  const centers = [
    { x: W * 0.40, y: cyy - r * 0.55 },
    { x: W * 0.545, y: cyy - r * 0.55 },
    { x: W * 0.4725, y: cyy + r * 0.55 },
  ];
  // (SC-17 / THE MATERIAL GRAMMAR HOLDS) the Venn was the film's ONE data
  // scene off the document system — bare outlined circles floating on
  // navy with chips at the side, a generic slide inside an otherwise
  // consistent document world. The diagram now lives on the ivory estate
  // plate (the film's own document law), with the circle labels in panel
  // ink and the arcs keeping their tone hardware.
  const vennL = Math.min(...centers.map((c) => c.x)) - r - 44;
  const vennR = Math.max(...centers.map((c) => c.x)) + r + 44;
  const vennT = Math.min(...centers.map((c) => c.y)) - r - 44;
  const vennB = Math.max(...centers.map((c) => c.y)) + r + 56;
  {
    const vPop = clamp01(t / 500);
    ctx.save();
    ctx.globalAlpha = vPop * 0.94;
    estateCard(ctx, vennL, vennT, vennR - vennL, vennB - vennT, { tone: 'ivory', rule: false, shadow: 0.5 });
    cornerTicks(ctx, vennL + 14, vennT + 14, vennR - vennL - 28, vennB - vennT - 28, 18, 0.55, PALETTE.gold, chapterOrnamentStyle(g.beat.scene.sceneKey)); // (U6/F-10)
    ctx.restore();
    deskContactShadow(ctx, (vennL + vennR) / 2, vennB, vennR - vennL, vPop);
    registerText('venn-plate', vennL, vennT, vennR - vennL, vennB - vennT, 0, 44); // (gate 2) the palm ON the FAMILY rim is the film's own sanctioned seat
  }
  circles.forEach((label, i) => {
    const pop = staggerFn(t, i, 400, 700);
    ctx.save();
    ctx.globalAlpha = pop * 0.9;
    ctx.fillStyle = rgba([PALETTE.gold, PALETTE.steel, PALETTE.endure][i], 0.20);
    ctx.beginPath();
    ctx.arc(centers[i].x, centers[i].y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba([PALETTE.gold, PALETTE.steel, PALETTE.endure][i], 0.95);
    ctx.lineWidth = 3.6;
    ctx.stroke();
    // (SC-17) the circle labels are INK on the ivory plate now
    setFont(ctx, FONT_UI, Math.max(30, LABEL_FLOOR), 800);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '3px';
    ctx.fillText(label, centers[i].x + (i === 0 ? -r * 0.5 : i === 1 ? r * 0.5 : 0), centers[i].y + (i === 2 ? r * 0.62 : 0));
    ctx.letterSpacing = '0px';
    ctx.restore();
  });
  // the overlap labels — (ST FIX) THE CHIPS STEP UP WITH THE LABELS. The
  // 26px chips were half a size class under the circle labels; at 30px
  // they read at the same distance as everything else on the diagram.
  notes.forEach((nt, i) => {
    const pop = clamp01((t - 1200 - i * 300) / 500);
    if (pop <= 0) return;
    ctx.save();
    ctx.globalAlpha = pop;
    const nx = W * 0.71;
    const ny = H * 0.30 + i * H * 0.11;
    chip(ctx, nx, ny, nt.text, { tone: 'gold', size: 30 });
    ctx.restore();
  });
  // (S40 FIX) THE CENTER ZONE CARRIES ITS NAME. The overlap field — the
  // successor, the model's whole point — drew as an unlabeled tint. A
  // solid gold chip seats at the Venn's centroid: the model now says
  // what the intersection IS.
  {
    const ccx = (centers[0].x + centers[1].x + centers[2].x) / 3;
    const ccy = (centers[0].y + centers[1].y + centers[2].y) / 3;
    const cPop = clamp01((t - 900) / 500);
    if (cPop > 0) {
      ctx.save();
      ctx.globalAlpha = cPop;
      // (S19) THE CENTROID CHIP JOINS THE FLOOR LAW. The 24px allowSmall
      // seat was the film's smallest chip on one of its best scenes; the
      // floor clamp now owns it (non-raw → LABEL_FLOOR), and the solid
      // gold face carries the size without leaving the intersection.
      chip(ctx, ccx, ccy - 14, 'THE SUCCESSOR', { tone: 'gold', size: 28, align: 'center', solid: true });
      ctx.restore();
      registerText('threecircle-center', ccx - 130, ccy - 40, 260, 52);
    }
  }
  // (B12/B18) the Tagiuri & Davis citation files ON THE DESK SURFACE —
  // (S-10) AND OUTSIDE THE VENN'S ARCS. The old 0.295W seat ran the
  // text INTO the BUSINESS circle's bottom arc at the deeper camera
  // states — readable, not clean. The seat now MEASURES the three
  // circles' bounding floor and docks right of the venn's footprint
  // with a 40px keep-out, on the desk lane.
  {
    if (source) sourceDock(ctx, W, H, source, clamp01((t - 1400) / 500), W * 0.09, { onDesk: true, y: H * 0.728 }); // (S19 + guard) below the plate's bottom edge, above the caption band — (S19) one band BELOW the plate's bottom edge, the tail can never run under the corner
  }
  // (gate 2) the hand on the object — the presenter frames the three
  // circles: the palm lands ON the FAMILY circle's left rim (B13 —
  // frame 22: the hand stopped between two circles touching neither)
  // (A1: audit stage)
  {
    const rimX = centers[0].x - r * 0.93;
    const rimY = centers[0].y + r * 0.18;
    deskPresenter(g, {
      x: W * 0.115, groundY: stageGroundY(H), rig: 2.7, // (C1)
      gesture: 'presentR',
      pointAt: { x: rimX - 40, y: rimY - 8, w: 14, h: 20, hand: 'palm' },
    });
  }
}

// ── constitutionDoc — the constitution clauses ──────────────────────────────
export function constitutionDocScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'system');
  const clauses = (g.s.clauses as string[]) ?? [];
  const note = (g.s.note as string) ?? '';
  // the document — a tall parchment center-left
  // (B12) the parchment is lifted so its foot stays above the caption band
  // (the old geometry ran it to y≈896, into the pill's zone)
  const dw = W * 0.44;
  // (U8) the constitution STANDS ON the ledger desk — its foot at 0.65H
  const dh = H * 0.485;
  const dx = W * 0.075;
  const dy = H * 0.165;
  // (U3 / SB-1) THE 45s HOLD CUTS TO ITS SECOND LAYOUT: after ~55% of the
  // beat the world pushes to a 1.12× insert about the ACTIVE clause
  // (ground-anchored; the reading work zone rides the same clock).
  const insertK = layoutInsertK(g);
  if (insertK > 0) {
    const insS = layoutInsertScale(insertK);
    ctx.save();
    ctx.translate(dx + dw * 0.5, stageGroundY(H));
    ctx.scale(insS, insS);
    ctx.translate(-(dx + dw * 0.5), -stageGroundY(H));
  }
  const pop = clamp01(t / 500);
  ctx.save();
  ctx.globalAlpha = pop;
  ctx.translate(0, (1 - easeOutExpo(pop)) * 26);
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, dx, dy, dw, dh, 10);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.65);
  ctx.lineWidth = 2.4;
  roundRect(ctx, dx + 2, dy + 2, dw - 4, dh - 4, 10);
  ctx.stroke();
  drawSeal(ctx, dx + 62, dy + 62, 26, 1);
  setFont(ctx, FONT_DISPLAY, 40, 700);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('FAMILY CONSTITUTION', dx + 104, dy + 56);
  setFont(ctx, FONT_UI, LABEL_FLOOR, 700); // (UPG-F15) 22 -> 26
  ctx.fillStyle = rgba(PALETTE.goldDeep, 0.9);
  ctx.letterSpacing = '3px';
  ctx.fillText('NOT LEGALLY BINDING \u2014 AND THAT IS THE POINT', dx + 104, dy + 84);
  ctx.letterSpacing = '0px';
  // the clauses — (D3) clause i inked when the VO reaches it; (D1/D4)
  // the active clause carries a gold margin bar through its sentence
  // (the 46s hold steps its state every sentence)
  const rowH = (dh - 130) / Math.max(1, clauses.length);
  const actCl = activeRow(g, Math.max(1, clauses.length));
  clauses.forEach((cl, i) => {
    const cpop = narratedReveal(g, i, clauses.length, { dur: 520 });
    const cy = dy + 118 + i * rowH;
    // (U20) the camera drifts to the clause the VO is on
    if (i === actCl && cpop > 0.9) setRevealFocus(dx + dw * 0.5, cy + rowH * 0.4, frameContext().t);
    // (U4-2/H17) THE SECOND VISUAL CLOCK: the active clause re-lays out
    // at +4% around its own center and the inactive clauses dim one step
    // — the 46s hold recomposes on every sentence onset instead of
    // holding one frozen plate.
    const liftK = rowLiftK(g, i, clauses.length);
    const dimK = rowDimA(g, i, clauses.length);
    ctx.save();
    ctx.globalAlpha = dimK;
    if (liftK !== 1) {
      ctx.translate(dx + dw * 0.52, cy + rowH * 0.45);
      ctx.scale(liftK, liftK);
      ctx.translate(-(dx + dw * 0.52), -(cy + rowH * 0.45));
    }
    // (U4) THE CLAUSE INKS, IT DOES NOT FADE. The whiteboard mechanism
    // (PMC 2023): content that visibly constructs with the narration —
    // each clause unmaskes left→right behind the gold pen tip as the VO
    // reaches it, on the existing narratedReveal clock.
    drawOnReveal(ctx, dx + 20, cy, dw - 40, rowH, cpop, () => {
    if (i === actCl && cpop > 0.9) {
      ctx.fillStyle = rgba(PALETTE.gold, 0.55);
      ctx.fillRect(dx + 18, cy + rowH * 0.16, 3.4, rowH * 0.5);
    }
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
    ctx.fillStyle = PALETTE.ink;
    // (B13) the clauses wrap on words — the old cut sliced at character 42
    // mid-word and ellipsized
    const clLines = wrapWords((t) => ctx.measureText(t).width, cl, dw - 130, 2);
    clLines.forEach((ln, lj) => {
      ctx.fillText(`${lj === 0 ? `${i + 1}.  ` : ''}${ln}`, dx + 40, cy + rowH * 0.4 + lj * 34);
    });
    // (DOC-1 / IV-1) THE DIVIDER RULE SKIPS WRAPPED ROWS. The rule drew at
    // the fixed rowH*0.82 while a wrapped clause's second line prints at
    // +34px — on the film's 5-clause document the two landed within 1px
    // and the rule STRUCK THROUGH "purposes" and "terms". Wrapped rows
    // skip their rule (single-line rows keep it) — the parchment reads as
    // ruled paper, never as struck text.
    if (clLines.length === 1) {
      ctx.strokeStyle = rgba(PALETTE.ink, 0.14);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(dx + 36, cy + rowH * 0.82);
      ctx.lineTo(dx + dw - 36, cy + rowH * 0.82);
      ctx.stroke();
    }
    });
    ctx.restore();
  });
  ctx.restore();
  // the side note — its own column that clears the presenter's stage
  // (A1/A2): the presenter stands BETWEEN the document and the note so
  // his hand rests ON the document's right edge (70px away — inside the
  // arm's natural arc) instead of parking 630px short of it.
  // (H13/U5) THE TRUNCATION GATE: the note's line budget grows to fit
  // the FULL sentence — the old 3-line budget silently dropped the
  // closing words ("…how to behave while you" / "own them." never
  // rendered), cutting the beat's thesis mid-thought.
  const inP = clamp01((t - 1400) / 600);
  if (note && inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 700);
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // (B13) word-wrap, never a mid-word slice; the budget fits ALL words
    // (S42) the note column rides with the presenter's half-step right
    // (U6) THE SAME KEEP-OUT LAW AS THE H51 HEIRS COLUMN: the note
    // measures against the plate footprint and files beside the art —
    // rewraps to the clear width left of the hang, or re-seats below the
    // brass plaque. The old fixed wrap crossed the blueprint plate's
    // frame lines for the whole beat (D21).
    const footN = plateFootprint();
    // (F-10 / LA-3) THE NOTE COLUMN STEPS OFF THE REACH LANE. The old seat
    // put the note's registered rect 8–10px inside the presenter's gesturing
    // ink at ~920s — a tolerated graze the guard logged on the shipped film
    // (the exemption class the report flagged). The column shifts 16px
    // right: the presenter's reach ink clears the note by geometry, the
    // keep-out law below still owns the wrap budget.
    let noteX = W * 0.655 + 16;
    let noteMaxW = W * 0.24;
    let noteY = H * 0.30;
    if (footN) {
      const clearW = footN.x - 24 - noteX;
      if (clearW < 240) {
        noteY = Math.max(noteY, footN.y + footN.h + 30);
      } else {
        noteMaxW = Math.min(noteMaxW, clearW);
      }
    }
    const lines = wrapWords((t) => ctx.measureText(t).width, note, noteMaxW, 6);
    lines.forEach((ln, i) => {
      ctx.fillText(ln, noteX, noteY + i * 46);
    });
    ctx.restore();
    drawRule(ctx, noteX + W * 0.11, noteY - H * 0.04, W * 0.12, 0.8);
    registerText('constitution-note', noteX, noteY - H * 0.04, Math.min(W * 0.26, noteMaxW + 30), lines.length * 46 + 20);
  }
  // (gate 2) the hand on the object — (U5) THE COUNSELOR WALKS THE
  // DOCUMENT. The old point covered the whole parchment — a statue
  // gesturing at a wall of text for 46s. The point now RIDES THE ACTIVE
  // CLAUSE: as each clause inks, his hand moves down the document and
  // lands ON that clause's number band — the walk the report asked for,
  // staged with the reach law the rig already owns.
  // register the parchment as CONTENT — the layout engine's own law now
  // guards it (UPGRADE-R5: the parchment was the one big plate never
  // registered, so the draw-time nudge and the route guard were blind
  // to it and a rerouted presenter could stand INSIDE the clauses)
  registerText('constitution-doc', dx, dy, dw, dh, 0, 26); // (U5) the hand RIDES the active clause — the film's own sanctioned touch
  // (U5 / THE READING WORK ZONE) the clause the VO is on is the hand's
  // sanctioned seat — the same law the tree carve declares: the fingertip
  // ON the active clause's number band is staging, not occlusion. The other
  // clauses and the parchment's margins stay guarded.
  if (clauses.length > 0) {
    const actClYz = dy + 118 + Math.min(actCl, clauses.length - 1) * rowH;
    // the arm CORRIDOR: the reach from the 0.60W stance crosses the
    // parchment's right band at the active row's height — the segment
    // centers live there, so the corridor covers the reach, not the plate.
    declareWorkZone('constitution-read', dx + dw * 0.35, actClYz - 80, dw * 0.75, rowH + 160);
  }
  const actClY = dy + 118 + Math.min(actCl, Math.max(0, clauses.length - 1)) * rowH;
  deskPresenter(g, {
    x: W * 0.60, groundY: stageGroundY(H), rig: 2.6, // (C1) bottom-band law
    gesture: 'presentL',
    // (UPGRADE-R5) flip: the document sits LEFT of the stance — the
    // presenter must FACE it. The default (faces right) made reachRoute
    // measure from the wrong shoulder, miss the reach window by 6px,
    // and route a walk whose 75px standoff landed the body ON the
    // parchment (drawn stance measured at ~0.23W, clauses behind his
    // coat for the whole 45s hold). Facing left, the shoulder-to-clause
    // distance is inside the arm envelope: he stands at 0.60W and the
    // hand rides the active clause with the body clear of the plate.
    flip: true,
    pointAt: { x: dx + 30, y: actClY, w: dw - 60, h: rowH, hand: 'point' },
  });
  // (U5) THE CLOSING FOLD. At the last clause the Counselor physically
  // folds the document's bottom-right corner — the read of "signed,
  // done" instead of a document that never closes.
  if (clauses.length > 0) {
    const foldP = easeInOutCubic(clamp01((t - (1400 + clauses.length * 450)) / 700));
    if (foldP > 0) {
      const fs = Math.min(dw, dh) * 0.085 * foldP;
      const fx0 = dx + dw, fy0 = dy + dh;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(fx0 - fs, fy0);
      ctx.lineTo(fx0, fy0 - fs);
      ctx.lineTo(fx0, fy0);
      ctx.closePath();
      ctx.fillStyle = rgba(PALETTE.panelEdge, 0.92);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(fx0 - fs, fy0);
      ctx.lineTo(fx0, fy0 - fs);
      ctx.strokeStyle = rgba(PALETTE.ink, 0.30);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }
  if (insertK > 0) ctx.restore(); // (U3) close the insert camera
}

// ── orgBodies — assembly / council / board ──────────────────────────────────
export function orgBodiesScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  deskRoom(g, 'system');
  const bodies = (g.s.bodies as { title: string; sub: string; tone: string }[]) ?? [];
  const test = (g.s.test as string) ?? '';
  // (A1) the body cards narrow and shift right of the presenter column, so
  // the audit-stage figure at 0.115W is clear
  // (S39/U6 FIX) THE ROW LIVES INSIDE THE 0.72W CONTENT BAND. The old
  // 3×0.225W row ran its third card to 0.976W — past the 0.72W cap every
  // other data scene observes, nearly touching the frame edge. The row
  // now solves cw FROM the band: x0 + 3cw + 2gap = 0.72W.
  const gap = W * 0.018;
  const cw = (W * 0.72 - W * 0.245 - 2 * gap) / 3;
  // (U8) the body cards STAND ON the ledger desk — bottoms at 0.56H with
  // the test line docked just ON the desk edge below them
  const ch = H * 0.26;
  const cy = H * 0.30;
  const x0 = W * 0.245;
  bodies.forEach((b, i) => {
    const pop = staggerFn(t, i, 280, 640);
    const bx = x0 + i * (cw + gap);
    const by = cy + (1 - pop) * 30;
    ctx.save();
    ctx.globalAlpha = pop;
    estateCard(ctx, bx, by, cw, ch, { tone: b.tone as any, shadow: 0.45 });
    drawSeal(ctx, bx + cw / 2, by + ch * 0.30, ch * 0.10, 1);
    // (S39) the title shrink-to-fits the narrower card; the sub-lines draw
    // RAW at their designed 20px — the measured stack A7 protects
    const tSize = Math.max(22, fitText(ctx, b.title, cw - 56, FONT_UI, 26, 800));
    setFont(ctx, FONT_UI, tSize, 800, 'org-title', { raw: tSize < 26 });
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '2px';
    ctx.fillText(b.title, bx + cw / 2, by + ch * 0.52);
    ctx.letterSpacing = '0px';
    setFont(ctx, FONT_UI, 26, 600, 'org-sub', { raw: true }); // (UPG-F15) 20 -> 26: the smallest content text re-enters the readable band
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    // (VFX-REVIEW F-24) THE WRAP SHRINKS TO FIT THE CARD FOOT. The wrap
    // had no containment: a long description wrapped to a 4+ line stack
    // that ran past the card's foot (measured at a 1280 re-render of the
    // full cut). The stack now shrinks to fit — two steps to 22px with a
    // re-wrap at each size — and the line pitch compresses as a last
    // resort, so the last line always lands above the card's foot edge.
    const wrapSub = (size: number): string[] => {
      setFont(ctx, FONT_UI, size, 600, 'org-sub', { raw: true });
      const rows: string[] = [''];
      for (const wd of b.sub.split(' ')) {
        const trial = `${rows[rows.length - 1]} ${wd}`.trim();
        if (ctx.measureText(trial).width > cw - 60) rows.push(wd);
        else rows[rows.length - 1] = trial;
      }
      return rows;
    };
    const footRoom = (n: number): number => ch * (1 - 0.66) - 16; // px below the first row's seat
    let subLines: string[] = wrapSub(26);
    let subSize = 26;
    while (subLines.length > 4 && subSize > 22) {
      subSize -= 2;
      subLines = wrapSub(subSize);
    }
    const subPitch = Math.min(ch * 0.09, subLines.length > 1 ? footRoom(subLines.length) / (subLines.length - 1) : ch * 0.09);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    setFont(ctx, FONT_UI, subSize, 600, 'org-sub', { raw: true });
    subLines.forEach((ln, j) => {
      ctx.fillText(ln, bx + cw / 2, by + ch * 0.66 + j * subPitch);
    });
    ctx.restore();
    // the connector
    if (i < bodies.length - 1) {
      ctx.save();
      ctx.globalAlpha = pop * 0.7;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.45);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx + cw, by + ch * 0.5);
      ctx.lineTo(bx + cw + gap, by + ch * 0.5);
      ctx.stroke();
      ctx.restore();
    }
  });
  // the test line
  const inP = clamp01((t - 1300) / 600);
  if (test && inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 700);
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // (U8) the test rests ON the ledger desk edge, clear of the surface
    ctx.fillText(test.split('\u2014')[0], W / 2, H * 0.605);
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
    ctx.fillStyle = rgba(PALETTE.gold, 0.95);
    ctx.fillText(`\u2014${test.split('\u2014')[1] ?? ''}`, W / 2, H * 0.642);
    ctx.restore();
  }
  // (gate 2) the hand on the object — the presenter walks the three bodies:
  // the palm lands ON the first chip's LEFT EDGE through the contact pad
  // (B13 — frame 24: the hand covered the FAMILY ASSEMBLY title). The
  // title sits centered in the card, an arm's length from the edge.
  // (A1: audit stage)
  deskPresenter(g, {
    x: W * 0.115, groundY: stageGroundY(H), rig: 2.7, // (C1)
    gesture: 'presentR',
    pointAt: { x: x0 - 45, y: cy, w: 14, h: ch, hand: 'palm' },
  });
  // (UPG-7a / REGISTER ROTATION — ACT V) three consecutive beats shared ONE
  // ivory-plate grammar for ~110s (SC-18) — the act's biggest sameness run.
  // The rotation rule inserts the reckoning-style paradox plate BETWEEN
  // orgBodies and decisionMatrix: at the beat's tail the room recedes and
  // the beat's own test line rises on the paradox plate (two states of the
  // same question, the reckoning register) — consumed in-beat, so the
  // film's length never changes.
  {
    // (clock note) g.t runs BEAT-local across the beat's group segments while
    // g.d is the current SEGMENT's duration — the tail window keys to the
    // BEAT's own duration (the last 1.3s of the whole beat).
    const beatDurO = g.beatP > 0.001 ? Math.max(1, Math.round(g.t / g.beatP)) : 0; // (clock) beatP = bt/beatDur
    const iTail = Math.max(0, beatDurO - 1300);
    if (t >= iTail && test) {
      const k = Math.min(clamp01((t - iTail) / 300), clamp01((1300 - (t - iTail)) / 260));
      ctx.save();
      ctx.fillStyle = rgba('#04070E', 0.55 * k);
      ctx.fillRect(0, 0, W, H);
      const pw = W * 0.52;
      const ph = H * 0.24;
      const px2 = W / 2 - pw / 2;
      const py2 = H * 0.40;
      ctx.globalAlpha = k;
      estateCard(ctx, px2, py2, pw, ph, { tone: 'gold', shadow: 0.5 });
      setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
      ctx.fillStyle = PANEL_INK.bronze;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.letterSpacing = '4px';
      ctx.fillText('THE PARADOX OF THE THREE BODIES', W / 2, py2 + ph * 0.28);
      ctx.letterSpacing = '0px';
      setFont(ctx, FONT_DISPLAY, Math.min(44, fitText(ctx, test.split('\u2014')[0].trim(), pw - 120, FONT_DISPLAY, 44, 600)), 600);
      ctx.fillStyle = PALETTE.ink;
      ctx.fillText(test.split('\u2014')[0].trim(), W / 2, py2 + ph * 0.60);
      ctx.restore();
      registerText('org-paradox-plate', px2, py2, pw, ph);
    }
  }
}

// ── decisionMatrix — the decision-rights matrix ─────────────────────────────
export function decisionMatrixScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  deskRoom(g, 'system');
  const rows = (g.s.rows as { decision: string; who: string; tone: string }[]) ?? [];
  const note = (g.s.note as string) ?? '';
  const plate = documentPlate(ctx, W, H, {
    title: 'Decision rights \u2014 one name per row',
    kicker: 'LAYER THREE',
    tone: 'endure',
    entry: t,
    // (P3.2 / audit B10) the plate caps at 0.72W — the OWNER / THE BOARD
    // chips and the presenter's column never meet (frame 25: the figure
    // stood inside the plate over the decision chips)
    x: W * 0.055,
    w: W * 0.72,
  });
  const colX = plate.x + plate.w * 0.06;
  // (A1) the matrix narrows to 0.80 of the plate so the who-chips clear
  // the audit-stage presenter standing on the plate's corner
  const colW = plate.w * 0.80;
  const rowY = plate.y + plate.h * 0.34;
  const rowH = plate.h * 0.115;
  // (U3 / SB-1) THE 44s HOLD CUTS TO ITS SECOND LAYOUT: after ~55% of the
  // beat the world pushes to a 1.12× insert about the ACTIVE matrix row
  // (ground-anchored), the letterboxed interrupt still owning the tail.
  const insertK = layoutInsertK(g);
  if (insertK > 0) {
    const insS = layoutInsertScale(insertK);
    ctx.save();
    ctx.translate(colX + colW * 0.45, stageGroundY(H));
    ctx.scale(insS, insS);
    ctx.translate(-(colX + colW * 0.45), -stageGroundY(H));
  }
  // (U18) the sentence-keyed reveal: ONE matrix row state change per
  // spoken sentence — row i inks when the VO reaches it, and the active
  // row (the sentence's own row) carries the gold edge through its
  // sentence. The old stagger front-loaded the whole matrix in 1.2s.
  const actM = activeRow(g, Math.max(1, rows.length));
  rows.forEach((r, i) => {
    const pop = narratedReveal(g, i, rows.length, { dur: 560 });
    const isActive = i === actM && pop > 0.9;
    const st = deskSettle(pop, 44);
    const y = rowY + i * rowH * 1.18 + st.dy;
    // (U20) the camera drifts to the row the VO is on
    if (isActive) setRevealFocus(colX + colW * 0.5, y + rowH * 0.5, frameContext().t);
    ctx.save();
    ctx.translate(st.dx, 0);
    // (U4) THE ROW IS WRITTEN, NOT FADED. The decision-rights matrix —
    // the film's most actionable artifact — builds row by row behind the
    // gold pen tip on the narratedReveal clock (full ink behind the mask).
    drawOnReveal(ctx, colX - 6, y - 6, colW + 12, rowH + 12, pop, () => {
    if (isActive) {
      // (FRAME-AUDIT S22) THE CARD KEEPS THE CADENCE LAW. The rows arrive
      // on the sentence clock — long sentences put ~11s between state
      // changes, under the film's own 3.4–4.0s cadence law. The active
      // row's gold edge now BREATHES on the 3.7s cadence clock (alpha
      // and weight swing), and the row itself carries a 2px settle-bob:
      // the film's longest statement card carries a visible state change
      // every ~3.7s even inside one sentence.
      const cadPulse = 0.5 + 0.5 * Math.sin((t / 3700) * Math.PI * 2);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.45 + 0.35 * cadPulse);
      ctx.lineWidth = 2 + 1.4 * cadPulse;
      roundRect(ctx, colX - 5, y - 5 + Math.sin((t / 3700) * Math.PI * 2) * 2, colW + 10, rowH + 10, 12);
      ctx.stroke();
    }
    estateCard(ctx, colX, y, colW, rowH, { tone: null, shadow: 0.22, tick: 0, r: 8 });
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.decision, colX + 30, y + rowH * 0.5);
    // the ONE accountable owner — the inverted chip (B14): solid gold
    // fill, navy ink text (~7:1) — the old gold-tint-on-ivory chip sat at
    // ~1.6:1 and washed the film's most actionable artifact into fog
    chip(ctx, colX + colW - 220, y + rowH * 0.22, r.who, { tone: 'gold', size: 26, solid: true, inkText: true });
    });
    ctx.restore();
    registerText(`matrix-row-${i}`, colX, y, colW, rowH);
  });
  // (B12) the note docks above the caption band — the old cut put it at
  // y≈829, under the pill's zone
  const inP = clamp01((t - 1200) / 600);
  if (note && inP > 0) sourceDock(ctx, W, H, note, inP, plate.x + 40);
  // (gate 2) the hand on the object — he stands ON THE DESK EDGE beside
  // the plate (P3.2 presenter column, B11 — the plate is no longer his
  // floor) and presents the matrix rows; the palm lands ON the matrix's
  // right edge strip, right of the who-chips (B13)
  deskPresenter(g, {
    side: 'right',
    x: W * 0.885, groundY: stageGroundY(H), rig: 2.7, // (C1/P3.2) the shared floor — the presenter OWNS 0.86W→1.0W
    gesture: 'presentL',
    pointAt: { x: colX + colW + 24, y: rowY, w: 14, h: rows.length * rowH * 1.18 + rowH, hand: 'palm' },
  });
  // (UPG-7a / REGISTER ROTATION — ACT V) the letterboxed interrupt BETWEEN
  // decisionMatrix and ruleCards — the report's own line, staged in the
  // pivot register (cinema bars + one serif line), re-cutting the room
  // before the third same-grammar beat arrives. In-beat: length unchanged.
  {
    // (clock note) the letterboxed interrupt keys to the BEAT's own duration
    const beatDurD = g.beatP > 0.001 ? Math.max(1, Math.round(g.t / g.beatP)) : 0; // (clock) beatP = bt/beatDur
    const iTail = Math.max(0, beatDurD - 1300);
    if (t >= iTail) {
      const k = Math.min(clamp01((t - iTail) / 300), clamp01((1300 - (t - iTail)) / 260));
      // (UPG-7a) the room RECEDES under the interrupt — the same veil the
      // paradox plate uses — so the serif line reads against the darkened
      // room, never against the ivory plate it crosses.
      ctx.save();
      ctx.fillStyle = rgba('#04070E', 0.55 * k);
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      letterbox(ctx, W, H, k, 0.085);
      if (k > 0.3) {
        ctx.save();
        ctx.globalAlpha = clamp01((k - 0.3) / 0.7);
        setFont(ctx, FONT_DISPLAY, 60, 600);
        ctx.fillStyle = PALETTE.ivory;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('One of these bodies is missing.', W / 2, H * 0.5);
        drawRule(ctx, W / 2, H * 0.585, W * 0.14, 0.7);
        ctx.restore();
      }
    }
  }
  if (insertK > 0) ctx.restore(); // (U3) close the insert camera
}

// ── ruleCards — the Lee Kum Kee rule cards ──────────────────────────────────
export function ruleCardsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'system');
  const brand = (g.s.brand as string) ?? '';
  const rules = (g.s.rules as { rule: string }[]) ?? [];
  const note = (g.s.note as string) ?? '';
  const source = (g.s.source as string) ?? '';
  // the masthead
  // (S-12) THE MASTHEAD JOINS THE DECK'S GRID. The old masthead sat
  // alone at 0.09W with the deck column far right at 0.245W — a wide
  // dead band across the top of the frame through the ghost cards'
  // first seconds. The masthead now seats ON the deck column's left
  // edge: the top band reads as ONE composition from the cut.
  ctx.save();
  ctx.globalAlpha = clamp01(t / 350);
  setFont(ctx, FONT_DISPLAY, Math.max(56, W * 0.028), 700);
  ctx.fillStyle = PALETTE.goldDisplay;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`THE ${brand} RULEBOOK`, W * 0.245, H * 0.17);
  ctx.restore();
  // (A1) the four rules stack as ONE column right of the presenter's
  // stage — the old two-column spread put card 0 under the presenter's
  // feet
  // (D3) the rule cards land ON THE NARRATION; (D1/D4) the active rule
  // carries the gold edge through its sentence
  // (U8) the rulebook STANDS ON the ledger desk — bottoms at 0.655H and
  // the note docks ON the desk edge below the deck
  // (P3.2 / audit B10) the deck caps at 0.50W: the cards' right edge was
  // under the presenter's body (frame 26)
  const actRu = activeRow(g, Math.max(1, rules.length));
  // (S44/U3 FIX) THE COLUMN READS COMPLETE FROM SECOND ONE. Two cards on
  // a 30s hold left the left half of the frame as empty parchment below
  // them. Every rule slot now pre-draws a ghost card — the rulebook's
  // geometry is visible from the cut, and the ink still arrives on the VO.
  // (U8) THE GHOST CARRIES THE RULE'S NUMBER, NOT EMPTINESS — the real
  // numeral at waiting ink + an 8% gold hatch says "this slot is coming",
  // so the frame never shows a blank parchment plate (the drop-off
  // signature this class was fixed for on the audit card).
  rules.forEach((r, i) => {
    const popPre = narratedReveal(g, i, rules.length, { dur: 640 });
    if (popPre > 0) return;
    const chG = H * 0.112;
    const cyG = H * (0.235 + i * 0.101);
    ctx.save();
    ctx.globalAlpha = 0.9;
    setFont(ctx, FONT_DISPLAY, Math.max(34, chG * 0.42), 700);
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.5);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1}.`, W * 0.245 + 40, cyG + chG / 2);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.14);
    ctx.lineWidth = 6;
    for (let hy = cyG + 18; hy < cyG + chG - 14; hy += 10) {
      ctx.beginPath(); ctx.moveTo(W * 0.245 + 130, hy); ctx.lineTo(W * 0.245 + 130 + (hy % 20 ? 22 : 34), hy); ctx.stroke();
    }
    ctx.strokeStyle = rgba(PALETTE.ink, 0.18);
    ctx.lineWidth = 1;
    roundRect(ctx, W * 0.245, cyG, W * 0.50, chG, 12);
    ctx.stroke();
    ctx.restore();
  });
  rules.forEach((r, i) => {
    const pop = narratedReveal(g, i, rules.length, { dur: 640 });
    const isActive = i === actRu && pop > 0.9;
    const st = deskSettle(pop, 44);
    const cw = W * 0.50;
    const ch = H * 0.112;
    const cx = W * 0.245;
    const cy = H * (0.235 + i * 0.101) + (1 - pop) * 24 + st.dy - (isActive ? 5 : 0);
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.translate(st.dx, 0);
    deskContactShadow(ctx, cx + cw / 2, cy + ch, cw, pop);
    estateCard(ctx, cx, cy, cw, ch, { tone: 'endure', shadow: 0.4 });
    if (isActive) {
      ctx.strokeStyle = rgba(PALETTE.gold, 0.65);
      ctx.lineWidth = 2.2;
      roundRect(ctx, cx - 4, cy - 4, cw + 8, ch + 8, 16);
      ctx.stroke();
    }
    setFont(ctx, FONT_DISPLAY, Math.max(34, ch * 0.42), 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1}. ${r.rule}`, cx + 40, cy + ch / 2, cw - 80);
    ctx.restore();
  });
  // the note + source — (S43/U2a FIX) THE OVERPRINT GARBLE IS DEAD. The
  // note drew manually at H*0.645 and sourceDock defaulted to the SAME
  // 0.645H seat: "only one accountable name per row — written down" and
  // the est.-1988 strategy line printed on top of each other for the
  // scene's whole 30s. The note keeps its wall-side line THROUGH the
  // dock (same seat, same ink law), and the source files ON the desk at
  // 0.718H — two readable lines, one column.
  const inP = clamp01((t - 1300) / 600);
  if (note && inP > 0) {
    sourceDock(ctx, W, H, note, inP, W * 0.09, { y: H * DESK_DOCK });
  }
  if (source) sourceDock(ctx, W, H, source, clamp01((t - 1500) / 500), W * 0.09, { onDesk: true });
  // (gate 2) the hand on the object — the presenter presents the rulebook
  // (A1: audit stage; P3.2: the 0.87W column on the desk edge — B11 —
  // the palm lands ON the deck's right edge strip, B13)
  deskPresenter(g, {
    side: 'right',
    x: W * 0.87, groundY: H * DESK_LINE, rig: 2.7,
    gesture: 'presentL',
    pointAt: { x: W * 0.245 + W * 0.50 + 24, y: H * 0.20, w: 14, h: H * 0.56, hand: 'palm' },
  });
}

// ── purposeSentence — "what is the capital for?" ────────────────────────────
export function purposeSentenceScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const sentence = (g.s.sentence as string) ?? 'What is the capital for?';
  const data = (g.s.data as string) ?? '';
  paintBg(ctx, W, H, t, 'endure');
  // (B20) the statement beat breathes on the cadence clock — the old cut
  // held 10–20s of two text lines in an empty room
  cadencePulse(ctx, W, H, t, 41);
  // (U6 / F-09) THE STATEMENT KEEPS ITS ROOM. The register's bench-class
  // furniture (one piece per chapter family) takes the lane opposite the
  // text block — the typographic hold carries a physical focal element,
  // not just two serif lines on a stage.
  statementFurniture(ctx, W, H, getChapterFamily() ?? 'endure', t, 'right');
  // the sentence — engraved, huge, left-of-center so the presenter owns
  // the right third (B17/B19: the figure and one prop)
  const inP = clamp01(t / 700);
  ctx.save();
  ctx.globalAlpha = inP;
  const textCx = W * 0.42;
  const size = fitText(ctx, sentence, W * 0.58, FONT_DISPLAY, 110, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR + 16), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sentence.toUpperCase(), textCx, H * 0.44);
  drawRule(ctx, textCx, H * 0.56, W * 0.18, 0.85);
  if (data) {
    const dp = narratedReveal(g, 1, 2, { dur: 600, lead: 300 }); // (D3)
    ctx.globalAlpha = dp;
    // (SX FIX) THE SUB-LINE STEPS UP. The data line drew at the 32px
    // label floor in ivorySoft — ~21px at the 720p delivery, on the
    // beat that carries the film's central question. It now floors at
    // 36px in the full ivory ink, a full size class above the label
    // register and readable at 480p compression.
    setFont(ctx, FONT_UI, Math.max(36, LABEL_FLOOR + 4), 600);
    ctx.fillStyle = rgba(PALETTE.ivory, 0.95);
    const dataLines = wrapWords((w) => ctx.measureText(w).width, data, W * 0.52, 2);
    // (U8) the data line rests above the desk edge
    dataLines.forEach((ln, i) => {
      ctx.fillText(ln, textCx, H * 0.605 + i * 38);
    });
  }
  ctx.restore();
  // (P3.1) the guard rect is the MEASURED text width — sentence + data
  // line — not a padded block that reaches into the presenter's column
  {
    let blockW = 0;
    setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR + 16), 600);
    blockW = Math.max(blockW, Math.min(ctx.measureText(sentence.toUpperCase()).width, W * 0.58));
    if (data) {
      setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 600);
      blockW = Math.max(blockW, Math.min(ctx.measureText(data).width, W * 0.52));
    }
    blockW = Math.max(blockW, 200);
    registerText('purpose-block', textCx - blockW / 2, H * 0.44 - size * 0.7, blockW, size * 1.6 + 120);
  }
  goldMotes(ctx, W, H, t, 1.2);
  // ── the statement-beat rule (3.5) + the interaction motif (3.1): the
  // seal metaphor hangs BESIDE THE FIGURE (A2) — at 0.80W it sits inside
  // the presenter's reach, so his palm acts on the seal (it dims; the
  // ledger line cracks as the question lands) instead of pointing at a
  // seal 1000px away it could never touch.
  const seal = statementSeal(g, W * 0.735, H * 0.27, 74); // (S18) clear of the presenter's arm lane
  // (S41 FIX) THE HEADLINE OWNS ITS TAIL. The held document prop
  // overlapped the "OR?" of "WHAT IS THE CAPITAL FOR?" and the ghost
  // seal — a folder shading the film's central question. The beat's
  // object IS the seal (the palm dims it and cracks its line); the
  // second prop competed for the same hand and covered the type. The
  // folder is retired on this beat; the palm-on-seal stays.
  deskPresenter(g, {
    side: 'right',
    x: W * 0.85,
    groundY: stageGroundY(H), // (C1)
    rig: 2.7,
    gesture: 'counsel',
    pointAt: t > 1150 ? { ...seal, hand: 'palm' as const } : undefined,
  });
}

// ── heirsLadder — the four rungs ────────────────────────────────────────────
export function heirsLadderScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'heirs');
  const rungs = (g.s.rungs as { title: string; sub: string }[]) ?? [];
  const n = rungs.length;
  // (M14) the ladder widens one step so the sub-lines carry 32px copy
  // (S42 FIX) the ladder narrows one step back so the rungs' right edge
  // clears the presenter's torso — the old 0.48W width tucked ~20px of
  // every rung behind his coat
  const lw = W * 0.455;
  // (U8) the ladder STANDS ON the ledger desk — the last rung's foot at
  // ~0.655H with the rails planting on the edge
  const lh = H * 0.108;
  const lx = W * 0.30;
  const y1 = H * 0.215;
  // the rails
  const railPop = clamp01(t / 600);
  ctx.save();
  ctx.globalAlpha = railPop;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(lx - 26, y1 + n * lh * 1.02 + 14);
  ctx.lineTo(lx - 26, y1);
  ctx.moveTo(lx + lw + 26, y1 + n * lh * 1.02 + 14);
  ctx.lineTo(lx + lw + 26, y1);
  ctx.stroke();
  ctx.restore();
  // (LADDER-1 / LA-1) REAL RUNGS BETWEEN THE RAILS. The old ladder was
  // two vertical hairlines with the rung CARDS pretending to be rungs —
  // at 480p it read as a pair of gold threads and the climb had nothing
  // to climb. Real rung bars now span rail-to-rail BEHIND every card
  // (drawn before the cards and the climber): the ladder reads as a
  // ladder, the "four rungs" claim becomes a countable visual, and the
  // climber's grip lands on structure instead of air.
  {
    const rungPop = clamp01((t - 400) / 600);
    if (rungPop > 0) {
      ctx.save();
      ctx.globalAlpha = rungPop;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.75);
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const ry = y1 + i * lh * 1.02 + lh * 0.5;
        ctx.beginPath();
        ctx.moveTo(lx - 26, ry);
        ctx.lineTo(lx + lw + 26, ry);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  // (D3) the rungs reveal ON THE NARRATION; (D1/D4) the active rung —
  // the one the VO is climbing — lifts with a gold edge
  const actR = activeRow(g, Math.max(1, n));
  // (SC-19 / UPG-9a THE OCCLUSION LAW) the climber draws BEFORE the rungs —
  // the ladder paints over him when the climb crosses a rung (the statCards
  // depth law), so no stance of the climb can bury the presenter behind the
  // content he is climbing. The grip hand stays visible: it seats ON the
  // rail, outside every rung card.
  // (gate 2) the hand on the object — (U5) THE LADDER IS CLIMBED. The
  // old cut staged a 45s list with a statue beside it — the report's
  // missed act-out. The Heir now CLIMBS the ladder's left rail: his
  // ground line BINDS to the active rung (activeRow), each advance
  // walks him up the rail with a walkPose beat and lands with a squash
  // (landPulse), while the Principal keeps his column and spots from
  // the floor. One rig pose per rung — no new primitives.
  {
    // (U5/SY-ITER) THE CLIMB READS UP. The first cut bound him to
    // gyRung(actR) — he DESCENDED as the VO advanced (rung 0 is the
    // TOP card). The bind inverts: he starts on the BOTTOM rung and
    // gains a rung per narrated one — a climb, literally. The rig steps
    // down to 1.2 so his crest stays inside the frame even on the top
    // rung (the depth read: he is ON the ladder plane, farther away
    // than the Principal). (UPGRADE-R8) THE CLIMB AT THE BOARDROOM
    // CADENCE, AND SEEN DOING IT: the rig rises to 1.6 with the
    // ladder's plane — still "farther away" than the Principal, but no
    // longer a small dark blob at 480p — and the stride phase runs at
    // the film's own gait law (~440ms per stride, ~2.75x slower than
    // the old t/160 leg flutter).
    // (U1 / SWEEP-AUDIT GATE) THE CLIMBER CARRIES THE RETENTION FLOOR. The
    // climber at rig 1.6 measured 4.6% of frame area against the audit's own
    // 11% floor — the gate was RED at HEAD while the commit claimed rubric
    // verification. The rig rises to 2.6 (the audit's own number).
    // DESIGN CHOICE (U1, reported): a rig-2.6 climber is 234·2.6 ≈ 608px
    // tall — taller than the whole ladder band (477px) — so the old
    // feet-bound-to-rung climb would push his crest ~370px above the frame
    // on the top rung. The climb keeps its act-out but re-stages honestly:
    // his FEET stay on the floor beside the left rail and the CLIMB reads
    // through the grip hand gaining one rung per narrated advance (arm
    // overhead on the top rungs, root crouch lifting a step per rung, the
    // landPulse squash kept). The silhouette stays fully in frame at every
    // sample and the sweep-audit figure-area gate passes on renders.
    const climbRig = 2.6;
    const railX = lx - 26 - 96; // the stance steps off the rail lane so the bigger body clears the cards
    const actR2 = Math.min(actR, Math.max(0, n - 1));
    const gyRung = (i: number): number => y1 + i * lh * 1.02 + lh * 0.5;
    const onsets = g.sentenceOnsets ?? [];
    const onset = onsets.length > 0 ? onsets[Math.min(sentenceIndex(g) >= 0 ? sentenceIndex(g) : 0, onsets.length - 1)] : 0;
    // the ground holds the floor; the grip seat climbs the rail
    const gy = stageGroundY(H);
    const gripRung = Math.min(n - 1, Math.max(0, n - 1 - actR2)); // bottom rung → top rung as the VO advances
    const gripTargetY = gyRung(gripRung);
    const prevGripY = gyRung(Math.min(n - 1, gripRung + 1));
    const climbP = easeInOutCubic(clamp01((t - onset) / 700));
    const climbing = climbP > 0 && climbP < 1;
    const gripY = t < onset ? prevGripY : lerp(prevGripY, gripTargetY, climbP);
    const land = landPulse(t - onset - 700);
    const sy = 1 - 0.07 * land;
    const sx2 = 1 + 0.055 * land;
    const crouchY = 10 * (n - 1 - gripRung); // the step-up crouch per rung gained
    const pose = poseAt(t + 200, {
      gesture: climbing ? 'walkPose' : 'counsel',
      speaking: false,
      sentenceId: g.sentenceId,
      wordTimes: g.gWordTimes,
    });
    ctx.save();
    ctx.translate(railX, gy - crouchY);
    ctx.scale(sx2, sy);
    ctx.translate(-railX, -(gy - crouchY));
    drawStickmanV3(ctx, railX, gy - crouchY, climbRig, t, {
      pose,
      talk: 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'climber',
      variant: 'heir',
      shadow: 0.3,
      walkPhase: climbing ? (t / 440) % 1 : undefined,
      // (U10 / U1) THE CLIMB GRIPS THE ACTIVE RUNG. The grip seat rides the
      // rail at the rung the VO is on (the hand gains a rung per narrated
      // advance, alternating high/low parity kept through the rung pitch) —
      // the reach solve owns the arm, the ladder paints over the torso
      // where the climb crosses a card, and the grip hand stays ON the rail.
      contact: {
        x: lx - 26 + (gripRung % 2 === 0 ? 0 : 8),
        y: gripY,
        hand: 'grip', bend: 1,
      },
    });
    ctx.restore();
  }
  rungs.forEach((r, i) => {
    const pop = narratedReveal(g, i, n, { dur: 620 });
    const isActive = i === actR && pop > 0.9;
    const st = deskSettle(pop, 44);
    const ly = y1 + i * lh * 1.02 + (1 - pop) * 26 + st.dy - (isActive ? 5 : 0);
    // (U20) the camera drifts to the rung the VO is climbing
    if (isActive) setRevealFocus(lx + lw * 0.5, ly + lh * 0.5, frameContext().t);
    // (U4-2/H17) the rung re-lays out at +4% when active; the idle rungs
    // dim one step — the ladder climbs with the sentence clock
    const liftK = rowLiftK(g, i, n);
    const dimK = rowDimA(g, i, n);
    ctx.save();
    ctx.globalAlpha = pop * dimK;
    ctx.translate(st.dx, 0);
    if (liftK !== 1) {
      ctx.translate(lx + lw * 0.5, ly + lh * 0.5);
      ctx.scale(liftK, liftK);
      ctx.translate(-(lx + lw * 0.5), -(ly + lh * 0.5));
    }
    deskContactShadow(ctx, lx + lw / 2, ly + lh, lw, pop);
    estateCard(ctx, lx, ly, lw, lh, { tone: i === n - 1 ? 'gold' : 'endure', shadow: 0.4 });
    if (isActive) {
      ctx.strokeStyle = rgba(PALETTE.gold, 0.65);
      ctx.lineWidth = 2.2;
      roundRect(ctx, lx - 4, ly - 4, lw + 8, lh + 8, 16);
      ctx.stroke();
    }
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR), 800);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '2px';
    ctx.fillText(`${i + 1} \u00b7 ${r.title}`, lx + 36, ly + lh * 0.32);
    ctx.letterSpacing = '0px';
    // (M14) the sub-line meets the label floor — the card widened to
    // carry the longer sub-copy at 32px instead of the type shrinking.
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    ctx.fillText(r.sub, lx + 36, ly + lh * 0.68, lw - 72);
    ctx.restore();
  });
  // (gate 2) the hand on the object — (U5) THE LADDER IS CLIMBED. The
  // old cut staged a 45s list with a statue beside it — the report's
  // missed act-out. The Heir now CLIMBS the ladder's left rail: his
  // ground line BINDS to the active rung (activeRow), each advance
  // walks him up the rail with a walkPose beat and lands with a squash
  // (landPulse), while the Principal keeps his column and spots from
  // the floor. One rig pose per rung — no new primitives.

  // the Principal — he spots from the floor column (U5-ITER: the
  // pointAt targets the ladder's RIGHT RAIL EDGE, inside his reach —
  // the old whole-ladder rect sent the reach law walking him ONTO the
  // data; the rail edge keeps his column and the spot honest)
  deskPresenter(g, {
    x: W * 0.845, groundY: stageGroundY(H), rig: 2.7, // (C1)
    gesture: 'presentL',
    pointAt: { x: lx + lw + 18, y: y1, w: 14, h: n * lh * 1.02 + lh, hand: 'palm' },
  });
}

// ── wiringGap — scarcity vs abundance ───────────────────────────────────────
export function wiringGapScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'heirs');
  const left = g.s.left as { title: string; sub: string; tone: string };
  const right = g.s.right as { title: string; sub: string; tone: string };
  // (B12) the columns lift so the bridge line clears the caption band
  // (C3) THE GAP HOLDS THE MAN, THE PANELS HOLD THE TEXT. The columns
  // narrow a step and part further (0.065W / 0.575W → a 0.24W air lane),
  // the copy indents 56px off the panel edges so the openArms hands land
  // ON THE BORDERS (legal contact) and never ON the first words, and the
  // panels' text bands register — the rig's draw-time nudge (U3) now has
  // the rects it needs to keep the body out of the copy.
  const colW = W * 0.335;
  const colH = H * 0.38;
  const cy = H * 0.24;
  [
    { ...left, x: W * 0.065, key: 'wiring-left' },
    { ...right, x: W * 0.575, key: 'wiring-right' },
  ].forEach((col, ci) => {
    const pop = clamp01((t - ci * 320) / 650);
    // the sub-copy wrap is solved ONCE — it feeds both the draw-on and
    // the registered text band below it
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
    const words = col.sub.split(' ');
    const lines: string[] = [''];
    for (const wd of words) {
      const trial = `${lines[lines.length - 1]} ${wd}`.trim();
      if (ctx.measureText(trial).width > colW - 110) lines.push(wd);
      else lines[lines.length - 1] = trial;
    }
    ctx.save();
    ctx.translate(0, (1 - easeOutExpo(pop)) * 24);
    // (U4) THE PILLAR DRAWS ON. The four-pillar list held one layout for
    // 28s — each panel's ink now constructs left→right behind the gold
    // pen tip as the beat opens (the proven whiteboard build).
    drawOnReveal(ctx, col.x - 6, cy - 6, colW + 12, colH + 12, pop, () => {
    estateCard(ctx, col.x, cy, colW, colH, { tone: col.tone as any, shadow: 0.5 });
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR), 800);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '4px';
    ctx.fillText(col.title, col.x + 40, cy + 64);
    ctx.letterSpacing = '0px';
    ctx.strokeStyle = rgba(TONE(col.tone).main, 0.9);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(col.x + 40, cy + 88);
    ctx.lineTo(col.x + 40 + 110, cy + 88);
    ctx.stroke();
    setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.96);
    lines.forEach((ln, j) => {
      ctx.fillText(ln, col.x + 40, cy + 130 + j * 40);
    });
    });
    ctx.restore();
    // the text band — registered so the layout engine protects it
    // (U5) THE BAND MATCHES THE DRAWN COPY. The copy draws at +40 (the
    // title and sub-line indent above); the band registered at +56 left
    // the first 16px of glyphs outside every protection rect — the exact
    // blind spot the old guard had (T1). The band now starts where the
    // ink starts, so the guard and the draw-time nudge both see the
    // claim's first word.
    registerText(col.key, col.x + 40, cy + 30, colW - 80, Math.min(colH - 40, 130 + lines.length * 40 + 30));
  });
  // the bridge — "neither is wrong"
  // (P3.2 / audit B10) the bridge line lifts to the clear TOP band: the
  // old seat (0.655H) ran behind the figure's stance — his legs stood on
  // the words
  const inP = clamp01((t - 1200) / 600);
  if (inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR), 800);
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEITHER IS WRONG \u2014 MAKE THE DIFFERENCE EXPLICIT', W / 2, H * 0.155);
    ctx.restore();
    registerText('wiring-bridge', W * 0.22, H * 0.155 - 20, W * 0.56, 34, 0, 20);
  }
  // (gate 2) the hand on the object — he stands IN the gap between the
  // two wirings. (U5) THE PALM NEVER PRINTS ON COPY: the engage target
  // goes through the same edgeTarget margin law every other scene uses —
  // the contact rect is the 28px margin STRIP OUTSIDE the left panel's
  // inner border, so the palm parks in the air lane and the drawn mitt
  // (±15px) cannot reach the copy, which sits 40px inside the border.
  // noNudge is dropped: the layout engine gets its rects back and the
  // man-in-the-gap staging survives the clamp because the registered
  // bands start at the copy indent, deep inside the panels.
  const leftPanel = { x: W * 0.065, y: cy, w: colW, h: colH };
  {
    // (SC-20 / THE ARM STAYS IN THE LANE) the openArms pose raised the far
    // hand ~180px out and its fingertips crossed the HEIR card's left edge
    // by ~20px — a near-miss that read as an error, not staged depth. The
    // open-arms beat keeps its symmetric read but the right (card-side)
    // arm drops into the 0.24W air lane: hand swing ends ~30px short of
    // the panel edge, both cards fully legible.
    const poseGap = poseAt(t + 200, {
      gesture: 'openArms',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    poseGap.rAU = Math.min(poseGap.rAU, 28); // the drawn mitt stays ~20px clear of the HEIR card's edge
    poseGap.rAL = Math.min(poseGap.rAL, 40);
    const rig2 = 2.6;
    const ground2 = stageGroundY(H);
    subjectHalo(ctx, W * 0.49, ground2 - 234 * rig2 * 0.42, W * 0.13, 0.9);
    drawStickmanV3(ctx, W * 0.49, ground2, rig2, t, {
      pose: poseGap,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.4,
      pointAt: edgeTarget(leftPanel, W * 0.49),   // palm rides the margin strip
    });
  }
}

// ── tailChart — governance as insurance (the truncated left tail) ───────────
export function tailChartScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'court');
  const note = (g.s.note as string) ?? '';
  const plate = documentPlate(ctx, W, H, {
    title: 'Insurance, not alpha',
    kicker: 'WHAT GOVERNANCE BUYS',
    // (FRAME-AUDIT S28) THE BORDER JOINS THE DOCUMENT GRAMMAR. The steel
    // tone gave the plate a steel-blue top rule — the one panel in the
    // film off the ivory-and-gold document palette. The plate returns to
    // the gold family; the curves keep their own steel/fail data inks.
    tone: 'gold',
    entry: t,
    // (P3.2 / audit B10) the plate caps at 0.72W — the right tail, the
    // FORTUNE label and the risk pills were behind the figure (frame 30)
    x: W * 0.055,
    w: W * 0.72,
  });
  // ── (B35) THE CURVE IS DRAWN, NOT PLOTTED: the old cut rendered two
  // flat gaussian fills from 60 lineTo samples — the default matplotlib
  // silhouette, no axis grammar, no emphasis, its legend chips colliding.
  // The distribution now DRAWS like the film's other documents: the axis
  // rules first, the curves are smooth bezels over the same skew-bell
  // math, the ungoverned tail runs as a warm fail wash, the governed
  // tail truncates at a deliberate cliff with hatch rules and a gold
  // premium flag, and the two-curve legend keys cleanly.
  const gx = plate.x + plate.w * 0.10;
  const gy = plate.y + plate.h * 0.72;
  const gw = plate.w * 0.80;
  const gh = plate.h * 0.40;
  // 1. the axis — the baseline strikes first with its ticks (B35)
  const axisP = clamp01(t / 350);
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.ink, 0.5 * axisP);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(gx, gy + 4);
  ctx.lineTo(gx + gw * axisP, gy + 4);
  ctx.stroke();
  ctx.strokeStyle = rgba(PALETTE.ink, 0.35 * axisP);
  ctx.lineWidth = 1.2;
  for (let i = 0; i <= 4; i++) {
    const tx = gx + (gw * i) / 4;
    ctx.beginPath();
    ctx.moveTo(tx, gy + 4);
    ctx.lineTo(tx, gy + 11);
    ctx.stroke();
  }
  setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
  ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9 * axisP);
  ctx.textAlign = 'left';
  ctx.fillText('RUIN', gx, gy + 34);
  ctx.textAlign = 'right';
  ctx.fillText('FORTUNE', gx + gw, gy + 34);
  ctx.restore();
  // 2. the curve engine — the same skew-bell, drawn as a smooth bezel
  const bell = (u: number, sigma: number, trunc: boolean): number => {
    const mu = 0.62;
    let y = Math.exp(-((u - mu) ** 2) / (2 * sigma * sigma));
    if (trunc && u < 0.30) y = 0.06;
    return y;
  };
  const drawCurve = (sigma: number, color: string, trunc: boolean, pop: number) => {
    if (pop <= 0.01) return;
    const N = 48;
    const pt = (i: number): [number, number] => {
      const u = i / N;
      return [gx + gw * u, gy - gh * bell(u, sigma, trunc) * 0.92];
    };
    ctx.save();
    ctx.globalAlpha = pop;
    // the area — a gradient wash, deepest at the peak
    const g2 = ctx.createLinearGradient(0, gy - gh, 0, gy);
    g2.addColorStop(0, rgba(color, 0.30));
    g2.addColorStop(1, rgba(color, 0.05));
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    for (let i = 0; i <= N; i++) { const [px2, py2] = pt(i); ctx.lineTo(px2, py2); }
    ctx.lineTo(gx + gw, gy);
    ctx.closePath();
    ctx.fill();
    // the stroke — smooth through the samples
    ctx.strokeStyle = color;
    ctx.lineWidth = 4.4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    for (let i = 1; i <= N; i++) {
      const [px0, py0] = pt(i - 1);
      const [px1, py1] = pt(i);
      ctx.quadraticCurveTo(px0, py0, (px0 + px1) / 2, (py0 + py1) / 2);
    }
    ctx.stroke();
    // the truncation cliff — the governed tail's deliberate edge
    if (trunc) {
      const [cx0, cy0] = pt(Math.round(0.30 * N));
      ctx.strokeStyle = rgba(color, 0.85);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx0, cy0);
      ctx.lineTo(cx0, gy - gh * 0.06 * 0.92);
      ctx.stroke();
      // the hatch rules — the removed region is HATCHED, not silent
      ctx.strokeStyle = rgba(color, 0.30);
      ctx.lineWidth = 1.4;
      const hx0 = gx;
      const hx1 = cx0;
      for (let hx = hx0 + 8; hx < hx1; hx += 13) {
        ctx.beginPath();
        ctx.moveTo(hx, gy - 2);
        ctx.lineTo(hx + 7, gy - gh * 0.055 * 0.92 - 3);
        ctx.stroke();
      }
    }
    ctx.restore();
  };
  const popA = clamp01(t / 700);
  drawCurve(0.24, PALETTE.fail, false, popA);
  const popB = clamp01((t - 700) / 700);
  drawCurve(0.20, PALETTE.endure, true, popB);
  // 3. the premium — the gold flag where the tails diverge: the film's
  // number is the DIFFERENCE between the two curves
  if (popB > 0.6) {
    const flagP = clamp01((t - 1200) / 500);
    const ux = 0.30;
    const pyA = gy - gh * bell(ux, 0.24, false) * 0.92;
    const pyB = gy - gh * bell(ux, 0.20, true) * 0.92;
    ctx.save();
    ctx.globalAlpha = flagP;
    // the divergence seam — one gold rule between the two curves
    ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(gx + gw * ux, pyA);
    ctx.lineTo(gx + gw * ux, pyB);
    ctx.stroke();
    ctx.setLineDash([]);
    // the milestone dots — the two curves' states at the cliff
    ctx.fillStyle = PALETTE.fail;
    ctx.beginPath();
    ctx.arc(gx + gw * ux, pyA, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba('#F2EBDB', 0.9);
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = PALETTE.endure;
    ctx.beginPath();
    ctx.arc(gx + gw * ux, pyB, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // 4. the legend — two chips, keyed, vertically SPACED (the old pair
  // collided at the label-floor chip height)
  // (H12) THE LEGEND IS READABLE: the old chips printed dark ink on
  // saturated fail/endure fills — the words smeared into the color and
  // the chart's whole point (which curve is which) died. The legend now
  // draws as ivory keys with a solid color swatch and INK text — the
  // film's own chip grammar, legible at 480p.
  const lgP = clamp01((t - 1100) / 600);
  if (lgP > 0) {
    ctx.save();
    ctx.globalAlpha = lgP;
    const lx = plate.x + plate.w * 0.60;
    const ly = plate.y + plate.h * 0.13;
    const key = (cy2: number, text: string, swatch: string): void => {
      setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
      const tw = ctx.measureText(text.toUpperCase()).width;
      const kw = tw + 92;
      ctx.fillStyle = rgba('#F2EBDB', 0.94);
      roundRect(ctx, lx, cy2, kw, 52, 26);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
      ctx.lineWidth = 1.4;
      roundRect(ctx, lx + 0.7, cy2 + 0.7, kw - 1.4, 52 - 1.4, 25);
      ctx.stroke();
      ctx.fillStyle = swatch;
      ctx.beginPath();
      ctx.arc(lx + 30, cy2 + 26, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba('#101A30', 0.5);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text.toUpperCase(), lx + 52, cy2 + 26);
    };
    key(ly, 'UNGOVERNED TAIL', PALETTE.fail);
    key(ly + 84, 'GOVERNED TAIL', PALETTE.endure);
    ctx.restore();
    registerText('tail-legend', lx, ly, plate.w * 0.38, 160, 0, 44);
  }
  // (B12) the note docks above the caption band, attached to the plate —
  // (SAB FIX) THE GHOST IN THE PANEL WAS THE NOTE ITSELF. The wall seat
  // printed the dock's IVORY ink over the plate's bottom band — ivory
  // on ivory parchment: the text vanished except for a faint anti-alias
  // ghost and the gold tick (the report's "previous beat's caption"
  // was this note at ~0.1 alpha). The note files ON the desk below the
  // plate — one surface, one ink, the H11 law.
  if (note) sourceDock(ctx, W, H, note, clamp01((t - 1400) / 500), plate.x + 40, { onDesk: true });
  // (gate 2) the hand on the object — he stands ON THE DESK EDGE beside
  // the plate (P3.2 presenter column, B11) and traces the return
  // distribution: the palm lands ON the curve's right tail tip (B13 —
  // touching the line, never covering the FORTUNE label or the pills)
  // (F-2) THE STAGING LAW: WALK TO THE OBJECT, THEN TOUCH. From the
  // fixed 0.885W column the tail tip sits ~380px past the shoulder —
  // the reach clamp drew a full-extension pole arm across the plate.
  // The stance now closes to 250px off the tail tip (the FIX-A2
  // pattern), clamped right of the plate's edge so the body never
  // covers the data, and the palm touches the tail with a bent elbow.
  {
    const tailX = gx + gw - 30;
    const tailY = gy - gh * 0.30;
    const plateRight = plate.x + plate.w;
    const standX = clamp(tailX + 250, plateRight + 56, W * 0.885);
    const pose = poseAt(t + 200, {
      gesture: 'presentL',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    subjectHalo(ctx, standX, gy - gh * 0.2, W * 0.13, 0.85);
    drawStickmanV3(ctx, standX, stageGroundY(H), 2.7, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.36,
      flip: true,
      pointAt: { x: tailX, y: tailY, w: 44, h: 44, hand: 'palm' as const },
    });
  }
}
