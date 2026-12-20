/**
 * composition.ts — the frame's ownership law.
 *
 * Three rules, enforced offline by the harness:
 *   1. EVERY FRAME BELONGS TO A FAMILY (host / data / statement) and the
 *      family declares what owns the frame and how much of it the subject
 *      must OCCUPY: host beats — the figure fills ≥ 10% of frame area;
 *      data beats — the hero document fills ≥ 18%.
 *   2. ONE DARK MASS + ONE GOLD MASS per frame — the ink on the documents
 *      is the dark; the gold hardware (the seal, the numerals, the hair)
 *      is the bright. Never two of either.
 *   3. Figures and heroes register their true drawn bbox as a side effect
 *      of drawing; the harness asserts the floors per frame. Scrub-safe.
 */

export type FrameFamily = 'host' | 'data' | 'statement';

export const AREA_FLOORS = {
  /** The host's ink-bbox floor. The 10% figure in the audit was measured
   *  on the visual envelope (halo + gesture reach); the harness registers
   *  the tighter drawn-ink bbox, so the enforceable ink floor is 8.5. */
  hostFigurePct: 8.5,
  dataHeroPct: 18,
  /** (A1 + U9) the data-beat presenter floor — the retention asset must
   *  own real frame area on the beats it stages, not stamp the corner.
   *  The scale law sets the data-scene presenter at rig 2.6 minimum,
   *  which at the gesture envelope owns ≥11% of frame area. */
  dataFigurePct: 11,
};

/** Scene types that always stage the presenter (the host family). */
// (UPG-X11) THE FAMILY LISTS ALIGN TO THE REGISTRY. walkHost, sealStamp,
// paradoxResolve and auditClose have no drawer in scene-registry.ts — a
// script beat with those types would render the bare-room fallback while
// the family lists promised them chrome. The phantom names are gone.
const HOST_FAMILY_TYPES = new Set([
  'host', 'duoCounsel', 'endScreen', 'commentPrompt', 'reckoning',
]);
const STATEMENT_FAMILY_TYPES = new Set(['bigText', 'quoteCard', 'auditCard', 'stampCard']);

export function familyOf(sceneType: string): FrameFamily {
  if (HOST_FAMILY_TYPES.has(sceneType)) return 'host';
  if (STATEMENT_FAMILY_TYPES.has(sceneType)) return 'statement';
  return 'data';
}

export const FAMILY_TEMPLATE: Record<
  FrameFamily,
  { darkMass: string; brightMass: string; figureFloorPct: number; heroFloorPct: number }
> = {
  host: {
    darkMass: 'the figure ink (the presenter is the dark mass against the light)',
    brightMass: 'one gold hero accent (the seal, the numeral, the hairline) — never gold confetti',
    figureFloorPct: AREA_FLOORS.hostFigurePct,
    heroFloorPct: 0,
  },
  data: {
    darkMass: 'the document ink + the hero numeral',
    brightMass: 'the gold hardware of the document (the rule, the seal, the highlighted value)',
    figureFloorPct: AREA_FLOORS.dataFigurePct,
    heroFloorPct: AREA_FLOORS.dataHeroPct,
  },
  statement: {
    darkMass: 'the display headline (ivory serif on navy)',
    brightMass: 'the gold kicker rule',
    figureFloorPct: 0,
    heroFloorPct: AREA_FLOORS.dataHeroPct,
  },
};

// ── Per-frame context (set by the director, read by scene drawers) ──────────
export interface FrameContext {
  W: number;
  H: number;
  sceneKey: string;
  sceneType: string;
  family: FrameFamily;
  t: number;
  // (CO-1 round 2) THE PROMISE WINDOW RIDES THE FILM CLOCK. The director
  // resolves the promise card's visibility window (the caption line
  // covering PROMISE_ANCHOR_MS) ONCE per frame and publishes it here; the
  // card drawer and the scene-side staging (the promise-doc lane, the
  // intent pad, the work zone, the presenter's pointAt) both read THE
  // SAME window. The old beat-local onset resolution decoupled the moment
  // the anchor moved (24000 → 14200): in the gather beat the beat start
  // outran the anchor, the local window resolved null and the staging
  // orphaned (the presenter's clamped palm inked the $100M meter's pad at
  // 21.3-21.8s). One resolver, two readers — no per-beat clock can split
  // them again. Film ms; null = no anchor line (no card, no staging).
  promiseWin?: { s: number; e: number } | null;
}

let FRAME_CTX: FrameContext = {
  W: 1920, H: 1080, sceneKey: '?', sceneType: '?', family: 'data', t: 0,
  promiseWin: null,
};

export function setFrameContext(ctx: FrameContext): void {
  FRAME_CTX = ctx;
}

export function frameContext(): FrameContext {
  return FRAME_CTX;
}

// ── The occupancy registry (reset per frame, asserted per frame) ────────────
export interface AreaReg {
  sceneKey: string;
  label: string;
  kind: 'figure' | 'hero';
  family: FrameFamily;
  x: number;
  y: number;
  wPx: number;
  hPx: number;
  pctArea: number;
  /** multi-figure subjects merge into ONE union bbox under a group tag. */
  group?: string;
}

const AREA_REG: AreaReg[] = [];

export function resetOccupancy(): void {
  AREA_REG.length = 0;
}

export function areaRegistry(): AreaReg[] {
  return AREA_REG.slice();
}

export function figureAreaPct(wPx: number, hPx: number, frameW: number, frameH: number): number {
  if (frameW <= 0 || frameH <= 0 || wPx <= 0 || hPx <= 0) return 0;
  return (wPx * hPx) / (frameW * frameH) * 100;
}

/** rig scale that makes a unitW×unitH rig own pct% of the frame's area. */
export function scaleForFigureArea(
  unitW: number, unitH: number, pct: number, frameW: number, frameH: number
): number {
  if (unitW <= 0 || unitH <= 0) return 1;
  return Math.sqrt((pct / 100) * frameW * frameH / (unitW * unitH));
}

export function registerFigureArea(
  sceneKey: string, label: string,
  x: number, y: number, wPx: number, hPx: number,
  frameW: number, frameH: number,
  group?: string
): void {
  AREA_REG.push({
    sceneKey, label, kind: 'figure', family: FRAME_CTX.family,
    x: Math.round(x), y: Math.round(y),
    wPx: Math.round(wPx), hPx: Math.round(hPx),
    pctArea: Math.round(figureAreaPct(wPx, hPx, frameW, frameH) * 10) / 10,
    group,
  });
}

export function registerHeroArea(
  sceneKey: string, label: string, wPx: number, hPx: number,
  frameW: number, frameH: number
): void {
  AREA_REG.push({
    sceneKey, label, kind: 'hero', family: FRAME_CTX.family,
    x: 0, y: 0,
    wPx: Math.round(wPx), hPx: Math.round(hPx),
    pctArea: Math.round(figureAreaPct(wPx, hPx, frameW, frameH) * 10) / 10,
  });
}

export interface OccupancyViolation {
  sceneKey: string;
  label: string;
  reason: string;
}

export function occupancyViolations(): OccupancyViolation[] {
  const out: OccupancyViolation[] = [];
  const merged: AreaReg[] = [];
  const groups = new Map<string, AreaReg[]>();
  for (const a of AREA_REG) {
    if (a.kind === 'figure' && a.group) {
      const g = groups.get(a.group) ?? [];
      g.push(a);
      groups.set(a.group, g);
    } else {
      merged.push(a);
    }
  }
  for (const [tag, g] of groups) {
    const x0 = Math.min(...g.map((e) => e.x));
    const y0 = Math.min(...g.map((e) => e.y));
    const x1 = Math.max(...g.map((e) => e.x + e.wPx));
    const y1 = Math.max(...g.map((e) => e.y + e.hPx));
    merged.push({
      ...g[0],
      label: `${tag}(${g.length}d)`,
      x: x0, y: y0, wPx: x1 - x0, hPx: y1 - y0,
      pctArea: Math.round(figureAreaPct(x1 - x0, y1 - y0, FRAME_CTX.W, FRAME_CTX.H) * 10) / 10,
    });
  }
  for (const a of merged) {
    const floor = a.kind === 'figure'
      ? FAMILY_TEMPLATE[a.family].figureFloorPct
      : FAMILY_TEMPLATE[a.family].heroFloorPct;
    if (floor > 0 && a.pctArea < floor) {
      out.push({
        sceneKey: a.sceneKey,
        label: `${a.kind}:${a.label}`,
        reason:
          a.kind === 'figure'
            ? `figure owns ${a.pctArea}% of frame area (floor ${floor}%) — raise the staging rig or tighten the framing`
            : `hero object owns ${a.pctArea}% of frame area (floor ${floor}%) — scale the hero to the data-beat template`,
      });
    }
  }
  return out;
}

// ── The presence rule (B19) ──────────────────────────────────────────────────
// "You are building a stick-man financial channel: the stick man is the
// retention asset and the brand." The figure must appear — or drive the
// frame's motif — in at least 40% of the runtime. These are the scene
// types that stage the figure (the host register, the rebuilt cold open,
// the statement beats and the two big-number beats that carry the
// presenter via scenes-cast.deskPresenter).
export const PRESENCE_FLOOR_PCT = 40;

export const FIGURE_STAGED_TYPES = new Set([
  'host', 'duoCounsel', 'reckoning',
  'portraitWall', 'bigText', 'purposeSentence', 'gapBars', 'statCards',
  // (B34) the statement holds stopped bypassing the presence rule — the
  // quotation and verdict plates now stage the presenter (scenes-text)
  'quoteCard', 'stampCard',
  // the 3.1 interaction pass — every data register now carries the
  // presenter (hand on the object, gate 2)
  'proverbRow', 'citeCollapse', 'treeCollapse', 'failureBars',
  'contrastColumns', 'readinessSplit', 'wealthRiver', 'passRates',
  'caseTimeline', 'h51Lock', 'poolGrid', 'threeCircle', 'constitutionDoc',
  'orgBodies', 'decisionMatrix', 'ruleCards', 'heirsLadder', 'wiringGap',
  'tailChart', 'auditCard',
]);

export interface PresenceReport {
  totalMs: number;
  figureMs: number;
  pct: number;
  passes: boolean;
  uncoveredGroups: { type: string; sceneKey: string; ms: number }[];
}

interface PresenceBeatLike {
  startMs: number;
  endMs: number;
  beat: { scene: { type: string; sceneKey?: string } };
}

/** Runtime share of beats that stage the figure (consecutive beats of one
 * scene group merge into one entry for the uncovered list). */
export function presenceReport(beats: PresenceBeatLike[]): PresenceReport {
  let figureMs = 0;
  let totalMs = 0;
  const uncovered: { type: string; sceneKey: string; ms: number }[] = [];
  let lastKey: string | null = null;
  let lastType: string | null = null;
  for (const b of beats) {
    const dur = Math.max(0, b.endMs - b.startMs);
    totalMs += dur;
    const type = String(b.beat.scene.type);
    const key = String(b.beat.scene.sceneKey ?? type);
    if (FIGURE_STAGED_TYPES.has(type)) {
      figureMs += dur;
      lastKey = null;
    } else {
      if (key === lastKey) {
        uncovered[uncovered.length - 1].ms += dur;
      } else {
        uncovered.push({ type, sceneKey: key, ms: dur });
      }
      lastKey = key;
      lastType = type;
    }
  }
  void lastType;
  const pct = totalMs > 0 ? (figureMs / totalMs) * 100 : 0;
  return {
    totalMs: Math.round(totalMs),
    figureMs: Math.round(figureMs),
    pct: Math.round(pct * 10) / 10,
    passes: pct >= PRESENCE_FLOOR_PCT,
    uncoveredGroups: uncovered.sort((a, b) => b.ms - a.ms),
  };
}

// ── The value-structure gate (ONE dark mass + ONE gold mass) ────────────────
export interface ValueSample {
  darkPct: number;
  brightPct: number;
}

/**
 * The value bands for the MIDNIGHT register — inverted from the old film:
 * the frame is dark-dominant by design, so the DARK floor is high (the
 * navy walls are the field) and the guard watches the GOLD mass instead.
 */
const VALUE_BANDS: Record<FrameFamily, { dark: [number, number]; bright: [number] }> = {
  host: { dark: [46, 92], bright: [0.35] },
  // (U13 / F-41) THE CASE FRAMES KEEP THEIR LIGHT. The data band's 94%
  // dark ceiling let case-chapter frames crush to near-black with a
  // floating ivory head at 480p (the report's lighting pass). The
  // ceiling lifts one value step to 91% — the crush floor the report's
  // own frames sat against — and the statement band follows to 93%.
  data: { dark: [40, 91], bright: [0.22] },
  statement: { dark: [50, 93], bright: [0.2] },
};

export function valueMassViolations(sample: ValueSample, family: FrameFamily): string[] {
  const band = VALUE_BANDS[family];
  const out: string[] = [];
  if (sample.darkPct < band.dark[0]) {
    out.push(`frame too bright (${sample.darkPct.toFixed(1)}% < ${band.dark[0]}% dark) — the navy register is lost`);
  }
  if (sample.darkPct > band.dark[1]) {
    out.push(`frame flooded dark (${sample.darkPct.toFixed(1)}% > ${band.dark[1]}%) — near-black, no light structure`);
  }
  if (sample.brightPct < band.bright[0]) {
    out.push(`NO gold mass (${sample.brightPct.toFixed(2)}% < ${band.bright[0]}%) — the frame has no value accent`);
  }
  return out;
}
