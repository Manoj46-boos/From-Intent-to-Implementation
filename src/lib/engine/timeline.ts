/**
 * timeline.ts — turns the script + the measured voice into the film's
 * edit decision list: beats, chapter cards, caption lines, the silk
 * cut times, the dramatic-silence windows.
 */

import { BeatSpec, ChapterSpec, SCRIPT } from './script-data';
import { CaptionLine } from './textfx';
import { clamp01, splitSentences } from './easing';

export interface SentenceSeg {
  lineId: string;
  /** absolute ms in the finished film */
  startMs: number;
  audioDurMs: number;
  /** word timings relative to the sentence start (ms) */
  words: { t: number; d: number; w: string }[];
  text: string;
}

export interface TimelineBeat {
  chapter: number;
  chapterTitle: string;
  /** (FRAME-AUDIT U1) the chapter's script id — room tone + family key to
   *  THIS, never to the cut's positional index (the old index lookup dressed
   *  the audit close in the courtroom wash when the cut re-indexed). */
  chapterId: string;
  beatIndex: number;
  beat: BeatSpec;
  startMs: number;
  endMs: number;
  sentences: SentenceSeg[];
  speakStartMs: number;
  speakEndMs: number;
}

export interface Timeline {
  durationMs: number;
  fps: number;
  totalFrames: number;
  beats: TimelineBeat[];
  chapterCards: { startMs: number; endMs: number; index: number; title: string; chapter: number }[];
  chapters: { index: number; title: string; startMs: number; endMs: number }[];
  captionLines: CaptionLine[];
  voIntervals: { start: number; end: number }[];
  /** every hard cut = the start of each scene group (silk whooshes land here) */
  cutTimes: number[];
  /** ~1.4s after each counting scene starts — the glass ding lands here */
  dataDingTimes: number[];
  /** dramatic-silence windows — beats flagged `dropOut` duck the bed */
  silenceWindows: { start: number; end: number }[];
}

export interface AudioManifest {
  lines: Record<string, { key: string; durationMs: number; words: { t: number; d: number; w: string }[] }>;
}

const SENTENCE_GAP = 90; // (U6) the voice clock retunes toward the 160–190 WPM explainer band
const BEAT_LEAD_IN = 80;
// (M7/U4-4) THE MAP COSTS WHAT THE RETENTION CURVE CAN PAY. The old card
// held 2800ms of quiet room — eight interruptions of non-content, 22s of
// dead map time on one film. The card now holds 1600ms (the wipe lands in
// 700ms, the plate seats at ~460ms, ~1s of legible title) AND rides the
// incoming chapter's first reveal (director.ts), so the map time is
// transition, not absence.
// (U5 / AN-1 — the rendered-evidence review) THE CARD STOPS BEING A LONG
// REST. Every chapter change carried ~1.8s of static dark card plus walk-in
// (676.3-678.1s strip) — dead air in the film's most predictable drop zone.
// 2400 → 1800ms: the wipe lands in 700ms, the incoming chapter's plate
// ghost rides the card's last 600ms (director.ts), ~1.1s of legible title.
// (U16 / F-48) THE CARD LANDS AT ≤1.2s. The report's editor pass:
// "premium cuts land chapter cards in ≤1.2s or over the outgoing scene's
// motion — 14.4s of transition across the film". The card drops to
// 1150ms: the wipe keeps its 700ms landing and the title reads for
// ~450ms over the incoming room's drift — eight turns give back ~5.2s
// of near-static runtime.
const CHAPTER_CARD_DUR = 1150; // was 2400, then 1800
// (U6 / AN-2) THE END SCREEN TRIMS TO 12s. 14s of frozen layout padded the
// runtime and flattened the retention graph's last minute; 12s keeps the
// session-banking hold inside the premium band without the dead tail.
const END_SCREEN_HOLD = 12000; // was 14000

/**
 * breathAfter — the punctuation-aware pause. The estate register
 * breathes longer than the old film: a full stop gets a real beat, a
 * clause a half, and the payoff lines a held silence.
 */
export function breathAfter(sentence: string): number {
  const s = sentence.replace(/[""\u201d\u2019]+$/, '').trim();
  // (U6) THE VOICE CLOCK. The measured ~133 WPM + 130ms base gaps spent
  // ~4.2 minutes of the film on dead air. The base drops 130 -> 90ms, the
  // full-stop bonus 300 -> 220ms, the payoff bonus 300 -> 260ms - net ~95s
  // shorter, a denser felt pace - while the dramatic-silence windows keep
  // their relative weight against the denser base.
  let gap = 90;
  if (/[.!?]/.test(s.slice(-2))) gap += 220;
  else if (/[,;:\u2014\u2013]/.test(s.slice(-2))) gap += 110;
  if (
    /[.!?]$/.test(s) &&
    /\b(fortune|system|conversation|later|audit|definition|insurance|heirs|institution)\b/i.test(s)
  ) {
    gap += 260;
  }
  return gap;
}

export function buildTimeline(
  manifest: AudioManifest,
  fps: number,
  /** (FIX-T) the chapter list the timeline is built from. Defaults to the
   *  full SCRIPT. A cut manifest (e.g. FIRST_UPLOAD_CUT) MUST be paired
   *  with its own chapter list — the manifest's line ids (`ci-bi-si`) are
   *  indices into THIS array. The old hard-wired SCRIPT iterated the full
   *  9-chapter script while the 10-minute cut's manifest only carried 4
   *  chapters, so chapters 4-7 collapsed to ~460ms flashes and the audit
   *  close was crushed to ~11s with no voice. */
  script: ChapterSpec[] = SCRIPT
): Timeline {
  const beats: TimelineBeat[] = [];
  const chapterCards: Timeline['chapterCards'] = [];
  const captionLines: CaptionLine[] = [];
  const voIntervals: { start: number; end: number }[] = [];

  let now = 0;
  script.forEach((chapter: ChapterSpec, ci: number) => {
    if (ci > 0) {
      chapterCards.push({
        startMs: now,
        endMs: now + CHAPTER_CARD_DUR,
        index: ci,
        title: chapter.title,
        chapter: ci,
      });
      now += CHAPTER_CARD_DUR;
    }
    chapter.beats.forEach((beat: BeatSpec, bi: number) => {
      const sentences: SentenceSeg[] = [];
      const chunks = beat.vo
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const prefix = `${ci}-${bi}-`;
      const sentIdxs: number[] = [];
      let k = 0;
      while (manifest.lines[`${prefix}${k}`]) {
        sentIdxs.push(k);
        k++;
      }
      let local = BEAT_LEAD_IN;
      let lastGap = SENTENCE_GAP;
      for (const si of sentIdxs) {
        const entry = manifest.lines[`${prefix}${si}`];
        sentences.push({
          lineId: `${prefix}${si}`,
          startMs: now + local,
          audioDurMs: entry.durationMs,
          words: entry.words,
          text: chunks[si] ?? '',
        });
        const gap = chunks[si] !== undefined ? breathAfter(chunks[si]) : SENTENCE_GAP;
        lastGap = gap;
        local += entry.durationMs + gap;
      }
      const speakDur = Math.max(0, local - BEAT_LEAD_IN - lastGap);
      const pause = beat.pauseAfter ?? 380;
      const isEndScreen = beat.scene.type === 'endScreen';
      const beatDur = BEAT_LEAD_IN + speakDur + pause + (isEndScreen ? END_SCREEN_HOLD : 0);
      beats.push({
        chapter: ci,
        chapterTitle: chapter.title,
        chapterId: chapter.id, // (FRAME-AUDIT U1) the id rides every beat
        beatIndex: bi,
        beat,
        startMs: now,
        endMs: now + beatDur,
        sentences,
        speakStartMs: BEAT_LEAD_IN,
        speakEndMs: BEAT_LEAD_IN + speakDur,
      });
      if (sentences.length) {
        voIntervals.push({ start: now + BEAT_LEAD_IN, end: now + BEAT_LEAD_IN + speakDur });
        for (const s of sentences) {
          captionLines.push({
            start: s.startMs,
            end: s.startMs + s.audioDurMs,
            words: s.words.map((w) => ({ t: s.startMs + w.t, d: w.d, w: w.w })),
          });
        }
      }
      now += beatDur;
    });
  });

  const chapters = script.map((c, ci) => {
    const first = beats.find((b) => b.chapter === ci)!;
    const chBeats = beats.filter((b) => b.chapter === ci);
    const last = chBeats[chBeats.length - 1];
    return { index: ci, title: c.title, startMs: first.startMs, endMs: last.endMs };
  });

  const durationMs = Math.ceil(now + 500);

  const cutTimes: number[] = [];
  for (let i = 0; i < beats.length; i++) {
    const prevKey = i > 0 ? beats[i - 1].beat.scene.sceneKey : null;
    if (beats[i].beat.scene.sceneKey !== prevKey && beats[i].startMs > 0) {
      cutTimes.push(beats[i].startMs);
    }
  }
  const dataDingTimes: number[] = [];
  for (const b of beats) {
    // (T3/U12) THE DING CLOCK FIRES ON REAL SCENE TYPES. The old list
    // named surveyBars / readinessBar / dotGrid / gauge — scene types
    // that do not exist in the registry — so the glass ding silently
    // skipped most of the counting beats it was written for. The list is
    // the film's actual counting register: statCards, gapBars,
    // contrastColumns, readinessSplit, h51Lock.
    if (['statCards', 'gapBars', 'contrastColumns', 'readinessSplit', 'h51Lock'].includes(b.beat.scene.type)) {
      dataDingTimes.push(b.startMs + 1400);
    }
  }
  const silenceWindows: { start: number; end: number }[] = [];
  for (const b of beats) {
    if (b.beat.dropOut) {
      const silenceDur = Math.min(1500, Math.max(500, (b.speakEndMs - b.speakStartMs) * 0.35));
      const payoffStart = b.startMs + b.speakStartMs;
      silenceWindows.push({ start: Math.max(0, payoffStart - silenceDur), end: payoffStart });
    }
  }

  return {
    durationMs,
    fps,
    totalFrames: Math.ceil((durationMs / 1000) * fps),
    beats,
    chapterCards,
    chapters,
    captionLines,
    voIntervals,
    cutTimes,
    dataDingTimes,
    silenceWindows,
  };
}

/** Binary search for the beat covering time t (chapter cards overlay beats). */
export function beatAt(tl: Timeline, tMs: number): TimelineBeat | null {
  const beats = tl.beats;
  let lo = 0;
  let hi = beats.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const b = beats[mid];
    if (tMs < b.startMs) hi = mid - 1;
    else if (tMs >= b.endMs) lo = mid + 1;
    else return b;
  }
  return beats.length ? beats[Math.min(beats.length - 1, Math.max(0, lo))] : null;
}

export function chapterAt(tl: Timeline, tMs: number): number {
  let c = 0;
  for (const ch of tl.chapters) {
    if (tMs >= ch.startMs) c = ch.index;
  }
  return c;
}

/** The film's chapter list, from the real rendered timings. */
export function youtubeChapters(tl: Timeline): string {
  return tl.chapters
    .map((c) => {
      const s = Math.floor(c.startMs / 1000);
      const m = Math.floor(s / 60);
      const sec = String(s % 60).padStart(2, '0');
      return `${m}:${sec} ${c.title}`;
    })
    .join('\n');
}

/**
 * (UPG-7 / REGISTER ROTATION) interruptTimes — the scheduler the report
 * specifies: every ≈90 s of data register, a 1.2 s letterbox interject
 * re-cuts the room (the pattern the pivots already use, formalized). Host
 * and big-text beats are EXCLUDED — they are register changes themselves —
 * so the interject only ever lands INSIDE a data hold that has been
 * running ≈90 s since the last register change. Consumed IN-BEAT (the
 * director overlays it on the current beat's clock), so the film's total
 * duration never changes.
 */
export function interruptTimes(tl: Timeline, everyMs = 90000, deepSceneMs = 40000): number[] {
  const out: number[] = [];
  // (VFX-REVIEW FIX-M / F-13) THE T=0 ARTIFACT IS GONE AND THE ROTATION
  // FIRES MID-FILM. Three bugs made the 90s register rotation inert on
  // the shipped cut: (1) `last` started at -Infinity, so the FIRST beat
  // measured a ≥90s gap from nothing and the interject fired at t=0 —
  // an artifact letterbox over the cold open; (2) the scheduler counted
  // beats the draw filter EXCLUDES (commentPrompt, endScreen, the
  // statement family), so it scheduled interjects the renderer threw
  // away; (3) on this cut no data stretch between two host beats runs
  // 90s — resetting the clock at every register change would keep the
  // feature inert forever. The clock now runs on FILM time since the
  // last interject (the wall-clock law the report specifies: "every
  // ≈90 s of data register"), the interject only ever LANDS on a beat
  // the draw filter would render (the excluded registers can never
  // host it), and a beat that opens right on a chapter card re-anchors
  // the clock — the card is itself the register change, so the film
  // never stacks a letterbox on a silk wipe.
  //
  // (U7a / AD-1) THE ROTATION FIRES INSIDE LONG SINGLE-LAYOUT HOLDS. The
  // review's longest scene (c3-gucci, 45.8s) opens its chapter — the
  // card re-anchors the clock — so a 90s (or 60s) cadence measured from
  // the beat's start could never land inside it and the hold rode four
  // camera caps with no register change. Two laws close that hole:
  // (1) the report's deepening — a beat longer than deepSceneMs (40s)
  // earns the 0.67× cadence (≈60s); (2) the in-hold re-cut — when that
  // cadence cannot expire inside the hold (its remainder exceeds the
  // beat's life), the letterbox lands at the hold's MIDPOINT, kept ≥8s
  // from both edges and ≥⅓·step since the last register change. The
  // film's longest hold gets its re-cut; the scheduler stays in-beat
  // (consumed by director.ts on the current clock), so the film's total
  // duration never changes.
  const EXCLUDED = new Set(['host', 'endScreen', 'commentPrompt', 'bigText', 'quoteCard', 'stampCard', 'purposeSentence', 'reckoning', 'tailChart']);
  let last = tl.beats.length ? tl.beats[0].startMs : 0;
  for (const b of tl.beats) {
    const type = String(b.beat.scene.type);
    // a beat that opens on a fresh chapter card: the card WAS the re-cut —
    // the clock re-anchors. (U7a) the beat itself still evaluates for the
    // in-hold re-cut below: the review's longest scene (c3-gucci) opens
    // its chapter, and skipping it here would leave the film's longest
    // hold without a register change forever.
    const ch = tl.chapters.find((c) => b.startMs >= c.startMs && b.startMs < c.endMs);
    const onCard = ch && b.startMs - ch.startMs <= 3000;
    if (onCard) last = b.startMs;
    if (EXCLUDED.has(type) || type.startsWith('big')) continue;
    const sceneLen = b.endMs - b.startMs;
    const step = sceneLen > deepSceneMs ? Math.round(everyMs * 0.67) : everyMs; // 60s inside 40s+ scenes
    if (!onCard && b.startMs - last >= step) { out.push(b.startMs); last = b.startMs; }
    else if (sceneLen > deepSceneMs) {
      const fireAt = b.startMs + (step - (b.startMs - last)); // when the 60s clock expires inside the hold
      if (fireAt < b.endMs - 4000 && fireAt - b.startMs > 8000) { out.push(Math.round(fireAt)); last = fireAt; }
      else {
        const mid = b.startMs + Math.round(sceneLen / 2);
        if (mid - last >= Math.round(step * 0.34) && mid - b.startMs > 8000 && b.endMs - mid > 8000) {
          out.push(mid); last = mid;
        }
      }
    }
  }
  return out;
}
