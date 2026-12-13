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

// (UPG-F27 / R10f) the never-wired Reaction declaration system is deleted —
// the camera push and face-pop windows it duplicated are owned by the
// narration-keyed revealFocus registry (narration.ts) in production.
