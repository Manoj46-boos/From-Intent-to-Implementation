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

// (UPG-3 / S-04) THE PROMISE IS A DOCUMENT. The cold open's five-question
// promise seats as an in-world estate card — the film's own material — at
// this design-space rect: the DESK LANE right of the presenter, below the
// $100M hero card (clear of its glyphs and sub-line), left of the caption
// band, inside the presenter's reach envelope so he can present its edge.
// Shared here (a leaf module) so the portraitWall drawer can REGISTER the
// rect before its figure draws (the U5 lane law) and point the presenter
// at the card's edge, while the director draws the document itself on the
// same constants. Design px (1920×1080).
//   Design choice vs the report's idealized (430, 430) seat: the engine's
//   evolved hero card (0.31–0.73W × 0.40–0.64H, the UPG-10b hero band)
//   occupies the report's seat — the document takes the desk lane instead
//   (the seat the report itself names), sized to sit inside the junction
//   presenter's ~257px reach envelope so the presenting palm lands honest
//   and the caption reserve band (0.74H+) stays clear.
export const PROMISE_DOC = { x: 58, y: 437, w: 300, h: 306 };

// (UPG-3) the promise's narration anchor — the caption line covering this
// film-ms owns the document's display window (rides measured TTS drift).
export const PROMISE_ANCHOR_MS = 24000;

// (UPG-F27 / R10f) the never-wired Reaction declaration system is deleted —
// the camera push and face-pop windows it duplicated are owned by the
// narration-keyed revealFocus registry (narration.ts) in production.
