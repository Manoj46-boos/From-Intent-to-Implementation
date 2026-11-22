/**
 * gates.ts — the ten gates every chapter must pass before render (3.7,
 * Table 3). The 100-judge rubric, automated:
 *
 *   1 Presence       — figure or figure-driven motif ≥ 40% of each
 *                      chapter's runtime (the 3.5 presence law)
 *   5 No mid-word    — zero slice(0, N) in any drawer (static)
 *   8 Cadence        — every long hold is cadence-covered (pulse or a
 *                      living figure)
 *   9 Body weight    — walkPhase consumed by the rig, landAt in the rig,
 *                      no direct host teleport (static, code-level)
 *
 * Gates 2/3/4/6/7/10 are RUNTIME gates — the sweep script asserts them
 * per rendered frame (interaction ledger, caption-band guard, contrast
 * pairs, hero-scale registry, value-mass sample, thumbnail legibility).
 */

import { clamp01 } from './easing';
import { FIGURE_STAGED_TYPES } from './composition';

export interface GateResult {
  gate: string;
  pass: boolean;
  detail: string;
}

interface GateBeatLike {
  startMs: number;
  endMs: number;
  chapter: number;
  beat: { scene: { type: string; sceneKey?: string } };
}

/** Gate 1 — presence, per chapter (≥ 40% of runtime stages the figure). */
export function presenceGates(beats: GateBeatLike[]): GateResult[] {
  const chapters = new Map<number, GateBeatLike[]>();
  for (const b of beats) {
    const list = chapters.get(b.chapter) ?? [];
    list.push(b);
    chapters.set(b.chapter, list);
  }
  const out: GateResult[] = [];
  for (const [ch, list] of [...chapters.entries()].sort((a, b) => a[0] - b[0])) {
    let figureMs = 0;
    let totalMs = 0;
    for (const b of list) {
      totalMs += b.endMs - b.startMs;
      if (FIGURE_STAGED_TYPES.has(String(b.beat.scene.type))) figureMs += b.endMs - b.startMs;
    }
    const pct = totalMs > 0 ? clamp01(figureMs / totalMs) * 100 : 0;
    out.push({
      gate: `ch${ch} presence`,
      pass: pct >= 40,
      detail: `${pct.toFixed(0)}% of chapter runtime stages the figure (floor 40%)`,
    });
  }
  return out;
}

/** Gate 8 — cadence: every hold > 4.5s carries a visible state-change clock. */
const PULSE_COVERED = new Set([
  'portraitWall', 'proverbRow', 'statCards', 'citeCollapse', 'treeCollapse',
  'failureBars', 'gapBars', 'contrastColumns', 'readinessSplit', 'wealthRiver',
  'passRates', 'caseTimeline', 'h51Lock', 'poolGrid', 'threeCircle',
  'constitutionDoc', 'orgBodies', 'decisionMatrix', 'ruleCards',
  'purposeSentence', 'heirsLadder', 'wiringGap', 'tailChart',
  'bigText', 'endScreen', 'quoteCard', 'stampCard', 'auditCard', 'commentPrompt',
]);
const LIVING_FIGURE = new Set(['host', 'duoCounsel', 'reckoning', 'walkHost', 'sealStamp', 'paradoxResolve']);

export function cadenceGates(beats: GateBeatLike[]): GateResult[] {
  let lastKey = '';
  let t0 = 0;
  let lastType = '';
  const out: GateResult[] = [];
  const flush = (endMs: number): void => {
    const dur = endMs - t0;
    if (dur <= 4500) return;
    const ok = PULSE_COVERED.has(lastType) || LIVING_FIGURE.has(lastType);
    out.push({
      gate: `cadence ${lastKey || lastType}`,
      pass: ok,
      detail: `${(dur / 1000).toFixed(1)}s hold ${ok ? 'is' : 'is NOT'} cadence-covered`,
    });
  };
  for (const b of beats) {
    const key = String(b.beat.scene.sceneKey ?? b.beat.scene.type);
    const type = String(b.beat.scene.type);
    if (key !== lastKey) {
      flush(b.startMs);
      lastKey = key;
      lastType = type;
      t0 = b.startMs;
    }
  }
  const last = beats[beats.length - 1];
  if (last) flush(last.endMs);
  return out;
}

/**
 * Gates 5 + 9 — the static source checks. `src` maps filename → source.
 */
export function sourceGates(src: Record<string, string>): GateResult[] {
  const out: GateResult[] = [];
  const drawers = ['scenes-data.ts', 'scenes-host.ts', 'scenes-text.ts', 'scenes-cast.ts'];
  const bad: string[] = [];
  for (const f of drawers) {
    const code = src[f] ?? '';
    for (const m of code.matchAll(/\.slice\(0\s*,\s*\d+\)/g)) {
      bad.push(`${f}: ${m[0]}`);
    }
  }
  out.push({
    gate: '5 no mid-word cuts',
    pass: bad.length === 0,
    detail: bad.length ? bad.join(' · ') : 'zero slice(0, N) in any drawer',
  });
  const rig = src['stickman-v3.ts'] ?? '';
  const host = src['scenes-host.ts'] ?? '';
  const walkConsumed = /walkPoseAt\(/.test(rig) && /o\.walkPhase/.test(rig);
  const landUsed = /landPulse\(/.test(rig);
  const noTeleport = /walkIn\(/.test(host) && /easeInOutCubic\(/.test(host);
  out.push({
    gate: '9 body weight',
    pass: walkConsumed && landUsed && noTeleport,
    detail: `walkPhase ${walkConsumed ? 'consumed' : 'IGNORED'} · land-squash ${landUsed ? 'in rig' : 'MISSING'} · block moves ${noTeleport ? 'staged' : 'teleport'}`,
  });
  return out;
}

/** The full static gate table. */
export function staticGateTable(beats: GateBeatLike[], src: Record<string, string>): GateResult[] {
  return [...presenceGates(beats), ...sourceGates(src), ...cadenceGates(beats)];
}
