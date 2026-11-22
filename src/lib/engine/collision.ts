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
 */

import { CAPTION_ZONE_TOP } from './theme';

export interface GuardRect {
  id: string;
  kind: 'pill' | 'content' | 'fixed';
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

/** Whether this render carries captions (the director sets it per frame). */
let CAPTIONS_ON = true;
export function setGuardCaptions(on: boolean): void {
  CAPTIONS_ON = on;
}

export function resetGuard(context = ''): void {
  REG = [];
  void context;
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

export function registerText(id: string, x: number, y: number, w: number, h: number): void {
  registerRect({ id, kind: 'content', x, y, w, h, depth: 6 });
}

export function declareHostContact(id: string, x: number, y: number, w: number, h: number): void {
  registerRect({ id: `contact:${id}`, kind: 'fixed', x, y, w, h, depth: 2 });
}

/** The caption pill's reserved band (the director registers it per frame). */
export function registerCaptionPill(x: number, y: number, w: number, h: number): void {
  registerRect({ id: 'caption-pill', kind: 'pill', x, y, w, h, depth: 4 });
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
  // dedupe (a rect can violate both sweeps)
  const seen = new Set<string>();
  return out.filter((v) => {
    const k = `${v.kind}:${v.id}:${Math.round(v.rect.x)},${Math.round(v.rect.y)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
