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
  /** (VFX-REVIEW F-17) the beat's FULL word clock — every sentence's words
   *  with beat-local ms, so a staged physical beat can key to a FUTURE
   *  word (the tree fist strikes when the VO names the generation). */
  sentenceWords?: { t: number; w: string }[][];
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
// (VFX-REVIEW F-06) THE CARD GROWS TO ITS 28PX FLOOR. The old 300px box
// fitted the five questions to 16-24px raw type (fitText floors 16/18) —
// the retention hook was the smallest reading text in the film. The card
// enlarges to carry every line at the 28px content floor: 420px wide
// (budget 364 ≥ the measured 355px of the widest question, Manrope 700),
// re-seated to the TOP-LEFT wall seat (20, 110) — the only left-lane seat
// where the enlarged box stays clear of the presenter's face (head left
// edge ≈ 470), the salon hang (0.315W), the engraved wall caption (~697)
// and the $100M hero (0.42W) — with the presenting palm ON its right edge
// (446, mid-card) inside the honest reach envelope. Design px (1920×1080).
// (CO-1 — the rendered-evidence review) THE CARD NARROWS TO ITS MEASURE.
// The 426px card's right edge (456) sat inside the presenter's standing
// lane: his presenting ink reached 44-56px into the registered rect and
// the shipped render carried a guard-flagged frame at 22.83s. The card
// keeps every question at its measured 28px width (the widest measures
// 355px, budget 364) and the right edge moves to 440 — the presenter's
// ink clears it by geometry, the presentation rides the intent pad.
export const PROMISE_DOC = { x: 20, y: 110, w: 420, h: 330 };

// (UPG-3) the promise's narration anchor — the caption line covering this
// film-ms owns the document's display window (rides measured TTS drift).
// (U5 / F-06) THE HOOK'S ANCHOR MOVES TO 15s. The audit promise card
// inks by ~14s (the report's hook compression): the strongest promise
// object arrives while the first-30s viewer is still deciding.
// (U5 / F-06 round 2) the anchor pulls to 14.2s so the card + questions ink by ~15s
export const PROMISE_ANCHOR_MS = 14200;

// (UPG-F27 / R10f) the never-wired Reaction declaration system is deleted —
// the camera push and face-pop windows it duplicated are owned by the
// narration-keyed revealFocus registry (narration.ts) in production.
