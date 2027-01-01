/**
 * collision.ts — the offline collision guard.
 *
 * Every caption pill and fixed overlay registers its rect before scenes
 * draw; scenes register their content rects. The guard reports overlaps
 * between live content and the fixed furniture so the harness can fail
 * a render before it ships. Dev/harness only — zero cost in production.
 *
 * B22: the old guard compared only rects scenes registered — and no
 * scene registered anything, so a fully-guarded engine shipped labels
 * painted over by bars and an invisible verdict banner. The sweep now
 * also enforces the CAPTION ZONE (theme.CAPTION_ZONE_TOP): when captions
 * are on, any content whose lowest edge crosses the reserved band is a
 * violation, pill live or not. The drawers register their content; the
 * harness runs the sweep with the guard on.
 *
 * (P3.1 / audit B10) FIGURE-VERSUS-CONTENT: the guard that caught text-
 * on-text now also points at the presenter. Every staged figure
 * registers its drawn ink bbox (stickman-v3, as a side effect of
 * drawing); the sweep asserts the figure never intersects a live
 * content rect deeper than the touch pad — the hand may land ON an
 * edge (the 3–8px contact pad), it may never cover the data. Fails the
 * sweep exactly like the caption gates.
 */

import { CAPTION_ZONE_TOP } from './theme';

/** How deep a figure may overlap a content rect before it counts as
 *  occlusion (px). The contact pad (3–8px) plus shadow/antialias slack. */
export const FIGURE_CONTENT_DEPTH = 12;

export interface GuardRect {
  id: string;
  kind: 'pill' | 'content' | 'fixed' | 'figure';
  x: number;
  y: number;
  w: number;
  h: number;
  /** how deep the overlap would have to be to count (px) */
  depth?: number;
}

export interface Violation {
  id: string;
  kind: string;
  rect: { x: number; y: number; w: number; h: number };
  pill: { x: number; y: number; w: number; h: number };
  depth: number;
}

let REG: GuardRect[] = [];
export const collisionGuard = { enabled: false };

// ── (VFX-REVIEW U-8) THE QC GATE THAT CATCHES WHAT SHIPPED ───────────────
// Two assertions the review demanded, wired into the offline sweep:
// (a) FRAME-EDGE PROXIMITY — every registered rect must keep ≥ 24px of
//     CANVAS margin under the frame's LIVE camera state (the director
//     publishes the composed matrix; the gate maps each rect's corners
//     through it). This is the F-03 class: a plate legal in design space
//     that exits the frame at the pan/dolly/punch worst case.
// (b) MEASURED-WITHOUT-TRACKING — plates that draw with letterSpacing
//     assert their measured width against a re-measure under the LIVE
//     tracking at draw time; a stale (untracked) measure drifts > 2px
//     and flags. This is the F-23 class.
export interface GateViolation {
  id: string;
  kind: 'frame-edge' | 'tracked-measure';
  detail: Record<string, number | string>;
}
const GATE_HITS: GateViolation[] = [];
export function resetGateViolations(): void {
  GATE_HITS.length = 0;
}
export function gateViolations(): GateViolation[] {
  return GATE_HITS.slice();
}

// the composed camera matrix (a, b, c, d, e, f) the director publishes
// after the camera + the punch have been applied to the design grid
let CAM: { a: number; b: number; c: number; d: number; e: number; f: number } | null = null;
export function setCameraMatrix(m: { a: number; b: number; c: number; d: number; e: number; f: number }): void {
  CAM = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e, f: m.f };
}

const EDGE_MARGIN = 24; // canvas px, the review's own frame-margin law

function checkFrameEdge(id: string, x: number, y: number, w: number, h: number): void {
  if (!CAM) return;
  const corners = [
    { x, y },
    { x: x + w, y },
    { x, y: y + h },
    { x: x + w, y: y + h },
  ];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const c of corners) {
    const sx = CAM.a * c.x + CAM.c * c.y + CAM.e;
    const sy = CAM.b * c.x + CAM.d * c.y + CAM.f;
    if (sx < minX) minX = sx;
    if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy;
    if (sy > maxY) maxY = sy;
  }
  const margins = { left: minX, top: minY, right: 1920 * CAM.a - maxX, bottom: 1080 * CAM.d - maxY };
  const worst = Math.min(margins.left, margins.top, margins.right, margins.bottom);
  if (worst < EDGE_MARGIN) {
    GATE_HITS.push({ id, kind: 'frame-edge', detail: { worst_margin_px: Math.round(worst * 10) / 10, ...mapRound(margins) } });
  }
}

function mapRound(m: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of Object.keys(m)) out[k] = Math.round(m[k] * 10) / 10;
  return out;
}

export function assertTrackedDraw(
  id: string,
  text: string,
  measuredWidth: number,
  ctx: CanvasRenderingContext2D
): void {
  const actual = ctx.measureText(text).width; // under the LIVE tracking
  if (Math.abs(actual - measuredWidth) > 2) {
    GATE_HITS.push({
      id,
      kind: 'tracked-measure',
      detail: { measured: Math.round(measuredWidth * 10) / 10, drawn: Math.round(actual * 10) / 10 },
    });
  }
}

/** Whether this render carries captions (the director sets it per frame). */
let CAPTIONS_ON = true;
export function setGuardCaptions(on: boolean): void {
  CAPTIONS_ON = on;
}

export function resetGuard(context = ''): void {
  REG = [];
  FRAME_INTENTS.length = 0;
  void context;
  NO_OVERLAP_SITES.length = 0;
  WORK_ZONES.length = 0;
  GATE_HITS.length = 0; // (U-8) the gate list is per-frame like the guard
  EXEMPTION_REPORT.clear(); // (F-38) the exemption report is per-frame too
  CAM = null;
}

export function registerRect(r: GuardRect): void {
  REG.push(r);
}

/** The rects registered so far this frame (the harness's guard viz). */
export function guardRects(): GuardRect[] {
  return REG.slice();
}

// ── the contrast ledger (gate 4, 3.7) ────────────────────────────────────────
// Drawers declare the (fg, bg) pairs of the text they paint; the sweep
// asserts every pair clears 4.5:1. Gold-on-ivory fails by default — the
// exact bug class B14 shipped for years — so the gate makes it unshippable.
let PAIRS: { id: string; fg: string; bg: string }[] = [];
export function resetContrastPairs(): void {
  PAIRS = [];
}
export function registerTextPair(id: string, fg: string, bg: string): void {
  PAIRS.push({ id, fg, bg });
}
export function contrastPairs(): { id: string; fg: string; bg: string }[] {
  return PAIRS.slice();
}

export function registerText(id: string, x: number, y: number, w: number, h: number, z = 0, depth = 6): void {
  // (U2) the optional z layer — rects registered above the frame's base
  // layer (chrome, chips, stamps) are the intruders the text-overlap
  // sweep checks assertNoOverlap sites against.
  // (FRAME-AUDIT U7) the optional depth — DOCUMENT PLATES cap their
  // sanctioned touch pad: the palm may seat ON the plate's edge (the
  // contact point ≤ pad + the seat's own variance); anything deeper —
  // the old 40px-in palm, the body on the paper — fails the sweep.
  registerRect({ id, kind: 'content', x, y, w, h, depth, z } as GuardRect & { z: number });
  // (VFX-REVIEW U-8a) THE FRAME-EDGE PROXIMITY RULE — every registered
  // rect maps through the frame's live camera matrix; a rect that would
  // sit under 24px of canvas margin at this camera state flags the gate.
  checkFrameEdge(id, x, y, w, h);
}

/** (U8 / S-09) THE INTENT PAD — the guard learns PRESENTING from OCCLUDING.
 *  A figure with a live pointAt/contact publishes the target rect it is
 *  presenting; the figure-vs-content sweep grants a 34px intent pad on THAT
 *  rect only — the honest "present the number" gesture passes, while torso
 *  overlap beyond the pad and walk-overs over any OTHER rect still fail. */
const FRAME_INTENTS: { rect: { x: number; y: number; w: number; h: number }; pad: number }[] = [];
export function registerGuardIntent(
  rect: { x: number; y: number; w: number; h: number },
  pad = 34
): void {
  FRAME_INTENTS.push({ rect, pad });
}
function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function intentPadFor(c: { x: number; y: number; w: number; h: number }): number | null {
  // the WIDEST pad registered for this rect wins: two intents on one card
  // (a 34px presentation pad and an 84px touch pad) used to resolve to
  // whichever was registered first
  let pad: number | null = null;
  for (const it of FRAME_INTENTS) {
    if (rectsOverlap(it.rect, c)) pad = pad === null ? it.pad : Math.max(pad, it.pad);
  }
  return pad;
}

/** (U3) the live content registry, read at draw time. The layout engine
 *  nudges the presenter's center-line OUT of these rects before the
 *  figure paints — the guard stops being a report and becomes a draw-time
 *  resolution. Only 'content' rects participate: pills/fixed furniture
 *  are screen-space and handled by their own laws. */
export function liveContentRects(): GuardRect[] {
  return REG.filter((r) => r.kind === 'content');
}

/** (P3.1) the figure's drawn ink bbox — registered by stickman-v3 as a
 *  side effect of drawing, so the sweep sees the TRUE drawn footprint. */
export function registerFigureZone(id: string, x: number, y: number, w: number, h: number): void {
  if (w <= 0 || h <= 0) return;
  registerRect({ id, kind: 'figure', x, y, w, h });
}

/** (P3.1) the figure's LIMB footprint — a segment sampled into small
 *  rects, so a diagonal arm is held to the pixels it actually crosses
 *  instead of the corner-heavy bounding box of its endpoints. The hand
 *  may land ON an edge through the contact pad; anything deeper fails. */
export function registerFigureSegment(
  id: string,
  x0: number, y0: number, x1: number, y1: number,
  widthPx: number
): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(len / 42));
  const r = Math.max(9, widthPx / 2);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = x0 + (x1 - x0) * u;
    const y = y0 + (y1 - y0) * u;
    registerRect({ id: `${id}:${i}`, kind: 'figure', x: x - r, y: y - r, w: r * 2, h: r * 2 });
  }
}

export function declareHostContact(id: string, x: number, y: number, w: number, h: number): void {
  registerRect({ id: `contact:${id}`, kind: 'fixed', x, y, w, h, depth: 2 });
}

/** The caption pill's reserved band (the director registers it per frame). */
export function registerCaptionPill(x: number, y: number, w: number, h: number): void {
  registerRect({ id: 'caption-pill', kind: 'pill', x, y, w, h, depth: 4 });
}

// (U2) THE TEXT-OVERLAP LAW — assertNoOverlap. After registerText(...),
// a site may declare "my measured ink rectangle must never intersect a
// higher-z registered rect on this frame". The sweep fires inside
// collectViolations as the same GUARD VIOLATION class the frame-gate
// counts, so the regression class that shipped the kicker-inside-the-
// question bug and the dock-under-the-plate bug fails the build instead
// of shipping.
const NO_OVERLAP_SITES: { id: string; x: number; y: number; w: number; h: number; z: number }[] = [];

// (FRAME-AUDIT U7 / BUG-3) THE SANCTIONED WORK ZONE. Some interactions
// require the body AT the document — the tree carve is the film's own
// best one. A scene declares the work zone for the interaction window;
// the figure-vs-content sweep exempts figure rects whose center falls
// inside it (the workman at his drafting table is staging, not
// occlusion). A body parked on the paper OUTSIDE a declared window
// still fails.
const WORK_ZONES: { id: string; x: number; y: number; w: number; h: number }[] = [];

// (F-38 / QC-1) THE EXEMPTION REPORT — every guard pass that SKIPPED a
// check (work zones, intent pads) is counted here per frame. qa-sweep and
// the probe print the report, so an exemption is a visible QA fact.
const EXEMPTION_REPORT = new Map<string, number>();
export function exemptionReport(): [string, number][] { return [...EXEMPTION_REPORT.entries()]; }
export function resetExemptionReport(): void { EXEMPTION_REPORT.clear(); }
export function declareWorkZone(id: string, x: number, y: number, w: number, h: number): void {
  if (!collisionGuard.enabled) return;
  WORK_ZONES.push({ id, x, y, w, h });
}
export function assertNoOverlap(id: string, x: number, y: number, w: number, h: number, z = 0): void {
  if (!collisionGuard.enabled) return;
  NO_OVERLAP_SITES.push({ id, x, y, w, h, z });
}
export function collectViolations(): Violation[] {
  if (!collisionGuard.enabled) return [];
  const out: Violation[] = [];
  const pills = REG.filter((r) => r.kind === 'pill');
  const contents = REG.filter((r) => r.kind === 'content');
  // ── sweep 1: live content vs the live caption pill (B12's exact bug) ──
  for (const p of pills) {
    for (const c of contents) {
      const dx = Math.max(0, Math.min(p.x + p.w, c.x + c.w) - Math.max(p.x, c.x));
      const dy = Math.max(0, Math.min(p.y + p.h, c.y + c.h) - Math.max(p.y, c.y));
      const depth = Math.min(dx, dy);
      if (depth > (c.depth ?? 6)) {
        out.push({
          id: c.id,
          kind: `${c.kind}-vs-pill`,
          rect: { x: c.x, y: c.y, w: c.w, h: c.h },
          pill: { x: p.x, y: p.y, w: p.w, h: p.h },
          depth: Math.round(depth),
        });
      }
    }
  }
  // ── sweep 2: the caption-zone law. When captions are on, the band
  // below CAPTION_ZONE_TOP belongs to the pill; content whose lowest
  // edge crosses it dies under the caption even when this ms sits
  // between captions. >8px of tolerance for shadows and descenders.
  if (CAPTIONS_ON) {
    for (const c of contents) {
      const over = c.y + c.h - CAPTION_ZONE_TOP;
      if (over > 8) {
        out.push({
          id: c.id,
          kind: 'caption-zone',
          rect: { x: c.x, y: c.y, w: c.w, h: c.h },
          pill: { x: 0, y: CAPTION_ZONE_TOP, w: 0, h: 0 },
          depth: Math.round(over),
        });
      }
    }
  }
  // ── sweep 3 (P3.1 / B10): the figure never paints over live content.
  // The hand may land ON an edge through the contact pad; anything deeper
  // is the occlusion class the audit recorded in 14 scenes.
  // (FRAME-AUDIT U7 / BUG-3) THE CONTACT-POINT LAW. The figure's arm/hand
  // rects are sampled discs — a palm seated ON a plate edge straddles the
  // boundary by its own ink radius, which the raw rect-overlap counted as
  // occlusion (the honest touch measured 18-29px deep). For disc-shaped
  // figure rects the sweep now measures the CONTACT POINT: how deep the
  // disc's CENTER sits inside the content rect. The pad stays honest —
  // palm on the edge (≤ pad + 2px) passes; palm or body on the data
  // fails. Non-disc figure rects (the drawn-body bbox) keep the raw
  // overlap law.
  const figures = REG.filter((r) => r.kind === 'figure');
  for (const f of figures) {
    for (const c of contents) {
      // (U8 / S-09) THE INTENT PAD. A figure PRESENTING a rect (live
      // pointAt/contact published this frame) gets the 34px intent pad on
      // THAT rect — depth beyond it still fails, and every other rect keeps
      // its own depth law.
      const intentPad = intentPadFor(c);
      const allowed = intentPad ?? (c.depth ?? FIGURE_CONTENT_DEPTH);
      const isDisc = f.w === f.h && f.w <= 44;
      // (U8) THE GUARD LEARNS WIDE PALMS. The contact-point law made a
      // palm CENTERED on a content border invisible (depth 0, pass) while
      // its drawn ink covered glyphs — the D23 blind spot: the wiringGap
      // palm printed over a claim's first word and the guard reported
      // zero violations on that exact frame. WIDE discs (host-rig palms,
      // > 20px) measure by raw rect overlap like the body bbox; only the
      // small fingertip discs keep the honest contact-point law.
      const wideDisc = isDisc && f.w > 20;
      // (U7) the sanctioned work zone — the body at a declared interaction
      // (the tree carve) is staging, not occlusion.
      const fcx = f.x + f.w / 2;
      const fcy = f.y + f.h / 2;
      const inWork = WORK_ZONES.some((z) => fcx >= z.x && fcx <= z.x + z.w && fcy >= z.y && fcy <= z.y + z.h);
      // (F-38 / QC-1) THE EXEMPTIONS ARE COUNTED, NOT SILENT. Walk-head
      // zones, work zones and intent pads all PASSED BY EXEMPTION — which
      // is exactly how the broken handshake survived four "panel-verified"
      // rounds while the guard stayed green. Every skipped check lands in
      // the exemption report; qa-sweep and the probe print it, so an
      // exemption is a visible QA fact, never a silent one.
      if (inWork) {
        const z = WORK_ZONES.find((zz) => fcx >= zz.x && fcx <= zz.x + zz.w && fcy >= zz.y && fcy <= zz.y + zz.h)!;
        const key = `${z.id}`;
        EXEMPTION_REPORT.set(key, (EXEMPTION_REPORT.get(key) ?? 0) + 1);
        continue;
      }
      if (intentPad !== null) {
        EXEMPTION_REPORT.set('intent-pad', (EXEMPTION_REPORT.get('intent-pad') ?? 0) + 1);
      }
      if (isDisc && !wideDisc) {
        const ccx = f.x + f.w / 2;
        const ccy = f.y + f.h / 2;
        const dxIn = Math.min(ccx - c.x, c.x + c.w - ccx);
        const dyIn = Math.min(ccy - c.y, c.y + c.h - ccy);
        const pen = Math.max(0, Math.min(dxIn, dyIn));
        // (U8 / S-09) under the INTENT PAD the pad speaks INK depth for the
        // presenting limb: the disc's own radius is the hand's honest ink,
        // not occlusion — so the presenting fingertip reaches pad-deep INTO
        // the rect it is presenting. Non-intent rects keep the raw
        // center-penetration law (pad + 2) untouched.
        const effPen = intentPad !== null ? Math.max(0, pen - f.w / 2) : pen;
        const lim = intentPad !== null ? intentPad : allowed + 2;
        if (effPen > lim) {
          out.push({
            id: c.id,
            kind: 'figure-vs-content',
            rect: { x: f.x, y: f.y, w: f.w, h: f.h },
            pill: { x: c.x, y: c.y, w: c.w, h: c.h },
            depth: Math.round(pen),
          });
        }
      } else {
        const dx = Math.max(0, Math.min(f.x + f.w, c.x + c.w) - Math.max(f.x, c.x));
        const dy = Math.max(0, Math.min(f.y + f.h, c.y + c.h) - Math.max(f.y, c.y));
        const depth = Math.min(dx, dy);
        if (depth > allowed) {
          out.push({
            id: c.id,
            kind: 'figure-vs-content',
            rect: { x: f.x, y: f.y, w: f.w, h: f.h },
            pill: { x: c.x, y: c.y, w: c.w, h: c.h },
            depth: Math.round(depth),
          });
        }
      }
    }
  }
  // ── sweep 4 (U2): the text-overlap law. Every site that called
  // assertNoOverlap this frame is checked against every registered
  // content rect with a higher z — the two type registers the audit
  // caught interleaving (kicker/question, dock/plate) can never share
  // pixels again without the gate failing.
  for (const s of NO_OVERLAP_SITES) {
    for (const r of REG) {
      if (r.id === s.id) continue;
      const rz = (r as GuardRect & { z?: number }).z ?? 0;
      if (rz <= s.z) continue;
      const dx = Math.max(0, Math.min(s.x + s.w, r.x + r.w) - Math.max(s.x, r.x));
      const dy = Math.max(0, Math.min(s.y + s.h, r.y + r.h) - Math.max(s.y, r.y));
      if (dx > 2 && dy > 2) {
        out.push({
          id: s.id,
          kind: 'text-overlap',
          rect: { x: s.x, y: s.y, w: s.w, h: s.h },
          pill: { x: r.x, y: r.y, w: r.w, h: r.h },
          depth: Math.round(Math.min(dx, dy)),
        });
      }
    }
  }
  // ── sweep 5 (F-QC1): TEXT-VS-TEXT, EVERY FRAME. The text-overlap law
  // above only fires for sites that opted in via assertNoOverlap; the
  // c1-bars garble (row label under the title) and the c3-lock smear
  // (ring caption over the source dock) never called it. Any two
  // label-height rects (< 70px tall) sharing more than 2px of pixels in
  // both axes is garbled type, whoever registered them. Cards and plates
  // (taller) are exempt: labels legitimately sit on them.
  {
    const labels = REG.filter((r) => r.kind === 'content' && r.h > 0 && r.h < 70);
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) {
        const a = labels[i], b = labels[j];
        const dx = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
        const dy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        if (dx > 2 && dy > 2) {
          out.push({
            id: a.id,
            kind: 'text-vs-text',
            rect: { x: a.x, y: a.y, w: a.w, h: a.h },
            pill: { x: b.x, y: b.y, w: b.w, h: b.h },
            depth: Math.round(Math.min(dx, dy)),
          });
        }
      }
    }
  }
  // dedupe (a rect can violate several sweeps)
  const seen = new Set<string>();
  return out.filter((v) => {
    const k = `${v.kind}:${v.id}:${Math.round(v.rect.x)},${Math.round(v.rect.y)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
