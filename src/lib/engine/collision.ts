/**
 * collision.ts — the offline collision guard.
 *
 * Every caption pill and fixed overlay registers its rect before scenes
 * draw; scenes register their content rects. The guard reports overlaps
 * between live content and the fixed furniture so the harness can fail
 * a render before it ships. Dev/harness only — zero cost in production.
 */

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

export function resetGuard(context = ''): void {
  REG = [];
  void context;
}

export function registerRect(r: GuardRect): void {
  REG.push(r);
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
  for (const p of pills) {
    for (const c of contents) {
      const dx = Math.max(0, Math.min(p.x + p.w, c.x + c.w) - Math.max(p.x, c.x));
      const dy = Math.max(0, Math.min(p.y + p.h, c.y + c.h) - Math.max(p.y, c.y));
      const depth = Math.min(dx, dy);
      if (depth > (c.depth ?? 6)) {
        out.push({
          id: c.id,
          kind: `${c.kind}-vs-${p.kind}`,
          rect: { x: c.x, y: c.y, w: c.w, h: c.h },
          pill: { x: p.x, y: p.y, w: p.w, h: p.h },
          depth: Math.round(depth),
        });
      }
    }
  }
  return out;
}
