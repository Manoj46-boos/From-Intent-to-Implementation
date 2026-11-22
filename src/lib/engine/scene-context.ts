/**
 * scene-context.ts — the per-frame scene context handed to every drawer,
 * plus the reaction system (the camera's push beats).
 */

import { BeatSpec } from './script-data';
import { SentenceSeg } from './timeline';
import type { RoomTone } from './theme';

export interface SceneCtx {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  /** beat-local ms — runs continuously through the beat */
  beatT: number;
  /** scene-group local ms (the continuous scene clock) */
  t: number;
  /** ms since the scene group started (legacy alias) */
  sceneT: number;
  /** scene-group duration, ms */
  d: number;
  /** progress through the scene group, 0..1 */
  p: number;
  /** progress through the beat, 0..1 */
  beatP: number;
  /** the merged scene props (group's first beat merged under this beat's) */
  s: Record<string, any>;
  /** the raw beat spec */
  beat: BeatSpec;
  speaking: boolean;
  wordTimes: number[];
  wordTexts: string[];
  gWordTimes: number[];
  sentenceId?: string;
  prevSentenceId?: string;
  sentenceT?: number;
  sentenceDurMs?: number;
  /** (D3) this beat's sentence onsets, beat-local ms — the staging clock */
  sentenceOnsets?: number[];
  channelName: string;
  nextVideoTitle: string;
  /** the beat's chapter index */
  chapterIdx: number;
  chapterTone: RoomTone;
}

/**
 * The reaction system — the camera's push windows. A scene declares a
 * reaction beat (start, dur, faceScale); the director pushes in and the
 * host's face enlarges for that window. Deterministic in t.
 */
export interface Reaction {
  start: number;
  dur: number;
  faceTarget: number;
  pose?: string;
}

const REACTIONS = new Map<string, Reaction[]>();

export function declareReactions(sceneKey: string, rs: Reaction[]): void {
  REACTIONS.set(sceneKey, rs);
}

export function reactionsFor(sceneKey: string): Reaction[] {
  return REACTIONS.get(sceneKey) ?? [];
}

/** The active reaction at scene-group time t (null outside windows). */
export function reactionAt(sceneKey: string, t: number): { r: Reaction; p: number; out: number } | null {
  const rs = reactionsFor(sceneKey);
  for (const r of rs) {
    if (t >= r.start && t < r.start + r.dur) {
      const inP = Math.min(1, (t - r.start) / 500);
      const outP = Math.max(0, (t - (r.start + r.dur - 500)) / 500);
      return { r, p: inP, out: outP };
    }
  }
  return null;
}
