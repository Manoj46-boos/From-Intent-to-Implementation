/**
 * director.ts — the ESTATE film's orchestrator.
 *
 * Per frame: the beat lookup, the scene-group camera (slow dollies, no
 * spring zooms), the scene dispatch, the particle atmosphere, the grade
 * (grain + vignette), the captions, the chapter rail and the watermark.
 * Scene changes are HARD CUTS with a 1.5% punch; chapter changes ride
 * the silk wipe. Statement beats get letterbox cinema bars.
 */

import { clamp01, easeOutCubic, easeOutExpo, springTo, hash01, hashStr, lerp, drift } from './easing';
import {
  PALETTE, setChapterFamily, chapterFamilyFor, setWashChapter,
  getChapterFamily, drawRoomRail, drawChapterRoom, sealWatermark,
  vignette, paintBg, type RoomTone,
} from './theme';
import {
  camState, drawGrain, silkWipe, letterbox, lampBloom, lightSweep,
  impactRing, microShake, scalePunch, inkDissolve, glints,
} from './effects';
import { drawParticles, emitterKindFor } from './particles';
import { beatAt, chapterAt, type Timeline, type TimelineBeat } from './timeline';
import { setFrameContext, familyOf, resetOccupancy } from './composition';
import { collisionGuard, resetGuard, collectViolations, setGuardCaptions } from './collision';
import { drawCaptions, drawChapterCard, drawWatermark, drawProgressBar, drawChapterLabel } from './textfx';
import { SceneCtx } from './scene-context';
import { SCENE_TABLE } from './scene-registry';

export interface RenderOptions {
  captions?: 'karaoke' | 'plain' | 'off';
  channelName?: string;
  nextVideoTitle?: string;
  watermark?: boolean;
  progressBar?: boolean;
  guard?: boolean;
}

export const sceneRenderErrors: { scene: string; message: string }[] = [];

// the chapter tone journey — the color of each chapter's room
const CHAPTER_TONES: RoomTone[] = [
  'gold',    // ch0 the reunion
  'steel',   // ch1 the broken statistic
  'steel',   // ch2 the 2026 data
  'fail',    // ch3 case files
  'gold',    // ch4 the exception
  'endure',  // ch5 the operating system
  'gold',    // ch6 preparing heirs
  'steel',   // ch7 the case against
  'gold',    // ch8 the audit + close
];

// ── the camera ──────────────────────────────────────────────────────────────
interface Group {
  startMs: number;
  endMs: number;
  beatIdxs: number[];
  sceneKey: string;
}

function computeGroups(tl: Timeline): Group[] {
  const groups: Group[] = [];
  tl.beats.forEach((b, i) => {
    const key = String(b.beat.scene.sceneKey ?? `${b.chapter}-${b.beatIndex}`);
    const last = groups[groups.length - 1];
    if (last && last.sceneKey === key) {
      last.endMs = b.endMs;
      last.beatIdxs.push(i);
    } else {
      groups.push({
        startMs: b.startMs,
        endMs: b.endMs,
        beatIdxs: [i],
        sceneKey: key,
      });
    }
  });
  return groups;
}

let groupCache: { tl: Timeline; groups: Group[] } | null = null;
function groupsFor(tl: Timeline): Group[] {
  if (!groupCache || groupCache.tl !== tl) {
    groupCache = { tl, groups: computeGroups(tl) };
  }
  return groupCache.groups;
}

function groupAt(groups: Group[], tMs: number): Group | null {
  let lo = 0;
  let hi = groups.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const g = groups[mid];
    if (tMs < g.startMs) hi = mid - 1;
    else if (tMs >= g.endMs) lo = mid + 1;
    else return g;
  }
  return groups.length ? groups[Math.min(groups.length - 1, Math.max(0, lo))] : null;
}

/**
 * cameraFor — the estate's camera language. No spring zooms, no pumps:
 * SLOW DOLLIES. Each scene group gets one move, keyed to the group's
 * family: host beats breathe (±14px drift + a 1.5% breath), data beats
 * hold still with a slow push-in, statement beats lock with a letterbox
 * register. The last group of the film pulls out.
 */
function cameraFor(
  ctx: CanvasRenderingContext2D,
  gt: number,
  groupDur: number,
  sceneType: string,
  chapter: number,
  groupIdx: number,
  isLast: boolean
): void {
  const p = clamp01(gt / Math.max(1, groupDur));
  const h = hash01(groupIdx * 17.3 + chapter);
  ctx.save();
  if (isLast) {
    // the pull-out
    const s = 1.0 + 0.015 * (1 - p);
    ctx.translate(960, 540);
    ctx.scale(s, s);
    ctx.translate(-960, -540);
    ctx.translate(drift(gt, 3) * 6, drift(gt, 9) * 6);
  } else if (sceneType === 'bigText' || sceneType === 'stampCard' || sceneType === 'quoteCard' || sceneType === 'auditCard') {
    // the statement lock — a hold with a whisper of drift
    const s = 1.015;
    ctx.translate(960, 540);
    ctx.scale(s, s);
    ctx.translate(-960, -540);
    ctx.translate(drift(gt, groupIdx) * 5, drift(gt, groupIdx + 40) * 5);
  } else if (familyOf(sceneType) === 'host') {
    // the host breathe — the slow lamplight drift + the 1.4% breath
    const breath = 1 + Math.sin((gt / 7000) * Math.PI * 2) * 0.007;
    ctx.translate(960, 540);
    ctx.scale(breath, breath);
    ctx.translate(-960, -540);
    ctx.translate(Math.sin((gt / 9000) * Math.PI * 2 + h * 6) * 15, Math.cos((gt / 11000) * Math.PI * 2) * 11);
  } else {
    // the data push — one slow 2.2% dolly-in across the group
    const s = 1 + 0.022 * easeOutCubic(p);
    const dx = Math.sin((gt / 10000) * Math.PI * 2 + h * 9) * 9;
    ctx.translate(960 + dx, 540);
    ctx.scale(s, s);
    ctx.translate(-960, -540);
  }
  // publish the camera state for the parallax readers
  const m = ctx.getTransform();
  camState.dx = m.e - (1 - m.a) * 0 - 0;
  camState.dy = 0;
  camState.scale = m.a;
  void lerp;
}

// ── the master draw ─────────────────────────────────────────────────────────
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  tl: Timeline,
  tMs: number,
  opts: RenderOptions
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const t = clamp01(tMs / Math.max(1, tl.durationMs)) * tl.durationMs;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  // the base coat — the camera envelope's worst case never exposes an edge
  ctx.fillStyle = PALETTE.bgTop;
  ctx.fillRect(0, 0, W, H);

  if (collisionGuard.enabled) {
    resetGuard(`t=${Math.round(t)}ms`);
    // (B22) the guard now knows whether captions are live — the caption-zone
    // sweep only fires when the pill's band is actually reserved
    setGuardCaptions(opts.captions !== 'off');
  }
  resetOccupancy();

  const beat = beatAt(tl, t);
  const groups = groupsFor(tl);
  const group = groupAt(groups, t);
  if (!beat || !group) {
    paintBg(ctx, W, H, t, 'steel');
    ctx.restore();
    return;
  }

  const gt = t - group.startMs;
  const groupDur = Math.max(1, group.endMs - group.startMs);
  const bt = t - beat.startMs;
  const beatDur = Math.max(1, beat.endMs - beat.startMs);
  const sceneType = String(beat.beat.scene.type);
  const sceneKey = String(beat.beat.scene.sceneKey ?? sceneType);
  const chapterIdx = beat.chapter;
  const chapterTone = CHAPTER_TONES[Math.min(chapterIdx, CHAPTER_TONES.length - 1)];

  setFrameContext({
    W, H, sceneKey, sceneType,
    family: familyOf(sceneType),
    t,
  });
  setWashChapter(chapterIdx);
  setChapterFamily(chapterFamilyFor(chapterIdx));

  // the speaking state + word onsets (beat-local)
  const wordTimes: number[] = [];
  const wordTexts: string[] = [];
  let speaking = false;
  for (const s of beat.sentences) {
    const sLocal = s.startMs - beat.startMs;
    if (bt >= sLocal - 60 && bt <= sLocal + s.audioDurMs + 220) speaking = true;
    for (const w of s.words) {
      const wt = sLocal + w.t;
      if (wt >= bt - 2000 && wt <= bt + 400) {
        wordTimes.push(wt);
        wordTexts.push(w.w);
      }
      if (wt > bt + 400) break;
    }
  }
  // the active sentence (film-wide)
  let sIdx = -1;
  for (let i = 0; i < beat.sentences.length; i++) {
    const s = beat.sentences[i];
    if (s.startMs <= t) sIdx = i;
    else break;
  }
  const act = sIdx >= 0 ? beat.sentences[sIdx] : null;
  // the previous sentence — film-wide, not beat-local (B3): the host's
  // blocking needs to know where he came from across beat boundaries,
  // or the first sentence of every beat teleports him to a new block.
  let prevActLineId: string | undefined = undefined;
  if (sIdx >= 1) {
    prevActLineId = beat.sentences[sIdx - 1].lineId;
  } else {
    const thisBeatIdx = tl.beats.indexOf(beat);
    for (let bi = thisBeatIdx - 1; bi >= 0; bi--) {
      const pb = tl.beats[bi];
      if (pb.sentences.length > 0) {
        prevActLineId = pb.sentences[pb.sentences.length - 1].lineId;
        break;
      }
    }
  }

  // the merged scene props (group's first beat under this beat's)
  const gFirstBeat = tl.beats[group.beatIdxs[0]];
  const sceneProps: Record<string, any> =
    gFirstBeat && gFirstBeat !== beat
      ? { ...gFirstBeat.beat.scene, ...beat.beat.scene }
      : beat.beat.scene;

  // scale context (the design grid is 1920×1080)
  const sx = W / 1920;
  const sy = H / 1080;
  ctx.save();
  ctx.scale(sx, sy);

  // the camera
  const isLastGroup = groups.indexOf(group) === groups.length - 1;
  cameraFor(ctx, gt, groupDur, sceneType, chapterIdx, groups.indexOf(group), isLastGroup);

  // the cut punch — 1.5% strike right after each hard cut (statements 3%)
  const punchAmp = sceneType === 'bigText' || sceneType === 'stampCard' ? 0.032 : 0.015;
  const punch = scalePunch(gt, 220, punchAmp);
  if (punch !== 1) {
    ctx.translate(960, 540);
    ctx.scale(punch, punch);
    ctx.translate(-960, -540);
  }

  // the scene drawer
  const drawer = SCENE_TABLE[sceneType] ?? hostSceneFallback;
  const g: SceneCtx = {
    ctx,
    W: 1920,
    H: 1080,
    beatT: bt,
    t: bt,
    sceneT: bt + (beat.startMs - tl.beats[group.beatIdxs[0]].startMs),
    d: groupDur,
    p: clamp01(gt / groupDur),
    beatP: clamp01(bt / beatDur),
    s: sceneProps,
    beat: beat.beat,
    speaking,
    wordTimes,
    wordTexts,
    gWordTimes: wordTimes.map((wt) => wt + (beat.startMs - group.startMs)),
    sentenceId: act?.lineId,
    prevSentenceId: prevActLineId,
    sentenceT: act ? t - act.startMs : undefined,
    sentenceDurMs: act ? act.audioDurMs : undefined,
    channelName: opts.channelName ?? 'The Estate Ledger',
    nextVideoTitle: opts.nextVideoTitle ?? '',
    chapterIdx,
    chapterTone,
  };
  try {
    drawer(g);
  } catch (err) {
    const sceneId = `ch${chapterIdx + 1}\u00b7${sceneType}@${(t / 1000).toFixed(1)}s`;
    if (!sceneRenderErrors.some((e) => e.scene === sceneId)) {
      const msg = err instanceof Error ? err.message : String(err);
      sceneRenderErrors.push({ scene: sceneId, message: msg });
      console.warn(`[director] scene render error (${sceneId}):`, msg);
    }
    paintBg(ctx, 1920, 1080, gt, chapterTone);
  }
  ctx.restore(); // camera

  // ── the fixed architecture (screen-space, outside the camera) ──────────
  const roomFamily = getChapterFamily();
  if (roomFamily && !['endScreen'].includes(sceneType)) {
    drawRoomRail(ctx, W, H, roomFamily);
    drawChapterRoom(ctx, W, H, roomFamily);
  }

  // ── the grade ───────────────────────────────────────────────────────────
  vignette(ctx, W, H, 1);
  drawGrain(ctx, W, H, 0.42, t);

  // ── the overlays ────────────────────────────────────────────────────────
  // the chapter card (the silk wipe's passenger)
  const card = tl.chapterCards.find((c) => t >= c.startMs && t < c.endMs);
  if (card) {
    // the silk wipe carries the chapter change
    const wipeDur = Math.min(700, card.endMs - card.startMs);
    const wipeT = t - card.startMs;
    const dir: 1 | -1 = card.chapter % 2 === 0 ? 1 : -1;
    silkWipe(ctx, W, H, wipeT, wipeDur, dir);
    drawChapterCard(ctx, W, H, card.chapter, card.title, wipeT, card.endMs - card.startMs, opts.channelName ?? 'The Estate Ledger');
  } else if (t < 2500 && tl.chapters.length && t < tl.chapters[0].startMs + 2500) {
    // the film's opening title — no card, just the kicker + the seal
    drawChapterLabel(ctx, W, H, 'EPISODE 5 \u00b7 THE ESTATE LEDGER', t);
  }

  // the captions
  if (opts.captions !== 'off') {
    drawCaptions(ctx, W, H, tl.captionLines, t, { scale: W / 1920, style: opts.captions === 'plain' ? 'plain' : 'karaoke' });
  }
  // the watermark + the progress rail
  if (opts.watermark !== false) {
    sealWatermark(ctx, W, H, t, opts.channelName ?? 'The Estate Ledger');
  }
  if (opts.progressBar !== false) {
    drawProgressBar(ctx, W, H, t, tl.durationMs, tl.chapters.map((c) => ({ startMs: c.startMs, index: c.index })));
  }
  ctx.restore();
}

function hostSceneFallback(g: SceneCtx): void {
  paintBg(g.ctx, g.W, g.H, g.t, g.chapterTone);
}

// ── the guard API for the harness ───────────────────────────────────────────
export function guardViolations(): { id: string; kind: string; rect: { x: number; y: number; w: number; h: number }; pill: { x: number; y: number; w: number; h: number }; depth: number }[] {
  return collectViolations();
}

export { collisionGuard };
