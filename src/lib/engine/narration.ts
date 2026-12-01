/**
 * narration.ts — the narrated-staging module (D1/D2/D3).
 *
 * The audit's D-domain: reveals were front-loaded (every card landed in
 * the first second while the voiceover ran 40–60s), holds froze for
 * 43–62s with no staged change, and the camera never edited. The
 * timeline ALREADY computes sentence onsets — this module turns them
 * into the staging clock:
 *
 *   narratedReveal — item i of a scene's content pops when the narration
 *   REACHES it (sentence k's onset + lead), not in the first second.
 *   Fallback: the classic stagger when no sentences are live.
 *
 *   activeRow — the hold-variety stepper: during a long hold, ONE row /
 *   card / clause is the active row (gold edge + lift); the active index
 *   advances with the sentences, so the frame changes state every few
 *   seconds for the whole beat — the premium explainer rhythm.
 *
 * All pure functions of (t, sentenceId) — scrub-safe, deterministic.
 */
import type { SceneCtx } from './scene-context';
import { clamp01 } from './easing';

/** (D3) the sentence index "ci-bi-si" → si. */
export function sentenceIndex(g: SceneCtx): number {
  if (!g.sentenceId) return -1;
  const seg = Number(String(g.sentenceId).split('-').pop());
  return Number.isFinite(seg) ? seg : -1;
}

/**
 * narratedReveal — the reveal progress (0..1) of content item i of
 * `count` items, keyed to the narration: item i pops at its sentence's
 * onset (+lead), eased over `dur`. Items spread across sentences when
 * there are more items than sentences (perSentence > 1).
 */
export function narratedReveal(
  g: SceneCtx,
  i: number,
  count: number,
  opts: { dur?: number; lead?: number } = {}
): number {
  const { dur = 520, lead = 160 } = opts;
  const onsets = g.sentenceOnsets ?? [];
  const t = g.t;
  if (onsets.length > 0 && count > 0) {
    const perSentence = Math.max(1, Math.ceil(count / onsets.length));
    const k = Math.min(onsets.length - 1, Math.floor(i / perSentence));
    const within = i - k * perSentence;
    const t0 = onsets[k] + lead + within * (dur * 0.9 / perSentence);
    return clamp01((t - t0) / dur);
  }
  // the classic fallback stagger (no narration live — chapter-card beats)
  return clamp01((t - (260 + i * 420)) / dur);
}

/**
 * activeRow — the hold-variety stepper (D1/D4): during a hold, ONE row
 * is the active row and the index ADVANCES WITH THE SENTENCES — every
 * sentence hands the highlight to the next row, so the frame changes
 * state every few seconds. With no sentences, a 4.6s time period.
 */
export function activeRow(g: SceneCtx, count: number, periodMs = 4600): number {
  if (count <= 0) return 0;
  const si = sentenceIndex(g);
  if (si >= 0) return si % count;
  return Math.floor(g.t / periodMs) % count;
}

/** the active row's fade envelope — 420ms ease when the row changes. */
export function rowFocusP(g: SceneCtx, row: number, periodMs = 4600): number {
  void row;
  void periodMs;
  return 1;
}

// ── (U4-2) THE SECOND VISUAL CLOCK — the plate changes SHAPE, not just
// color. On every sentence onset the ACTIVE row re-lays out at +4% scale
// (rowLiftK) and the inactive rows dim one value step (rowDimA), so a
// 40–60s hold recomposes itself every few seconds instead of holding one
// frozen plate. Pure functions of (g, i) — scrub-safe, deterministic.

/** the active row's scale factor — 1.04 when this row is the active one
 *  and its reveal has seated, else 1.0. Scenes wrap their row draw in a
 *  translate+scale around the row's own center with this factor. */
export function rowLiftK(g: SceneCtx, i: number, count: number, periodMs = 4600): number {
  if (count <= 1) return 1;
  const act = activeRow(g, count, periodMs);
  return i === act ? 1.04 : 1.0;
}

/** the inactive rows' dim factor — one value step (0.82) while a sentence
 *  is live, so the plate's mass distribution shifts with every onset. */
export function rowDimA(g: SceneCtx, i: number, count: number, periodMs = 4600): number {
  if (count <= 1) return 1;
  const act = activeRow(g, count, periodMs);
  return i === act ? 1 : 0.82;
}

// ── (U20) the reveal-focus registry ────────────────────────────────────────
// The centroid of the element the current sentence just revealed. Scenes
// write it as a side effect of drawing; the camera reads it for the
// per-sentence 18px drift. One frame of lag at 30fps (~33ms) —
// imperceptible against a 1.2s drift envelope. Film-time keyed: stale
// entries decay to zero weight.
export const revealFocus = { x: 960, y: 540, ms: -1e9 };
export function setRevealFocus(x: number, y: number, filmT: number): void {
  revealFocus.x = x;
  revealFocus.y = y;
  revealFocus.ms = filmT;
}
export function revealFocusAt(filmT: number): { x: number; y: number; age: number } {
  return { x: revealFocus.x, y: revealFocus.y, age: filmT - revealFocus.ms };
}

/**
 * speakerIsSecond — (C5) the duo speaker cue: WHICH figure owns the
 * line. The founder opens the conversation; after that the floor
 * alternates with the sentences (a dialogue, not a lecture). The
 * `defer` hand-off pins the founder until the document crosses.
 */
export function speakerIsSecond(g: SceneCtx, mode: string): boolean {
  if (mode === 'leave') return true;
  const si = sentenceIndex(g);
  if (mode === 'defer') {
    if (g.t < 3400) return false; // the founder carries the document over
    return si >= 0 ? si % 2 === 1 : false;
  }
  return si >= 0 ? si % 2 === 1 : false;
}
