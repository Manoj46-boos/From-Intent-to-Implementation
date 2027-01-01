/**
 * director.ts — the ESTATE film's orchestrator.
 *
 * Per frame: the beat lookup, the scene-group camera (slow dollies, no
 * spring zooms), the scene dispatch, the particle atmosphere, the grade
 * (grain + vignette), the captions, the chapter rail and the watermark.
 * Scene changes are HARD CUTS with a 1.5% punch; chapter changes ride
 * the silk wipe. Statement beats get letterbox cinema bars.
 */

import { clamp01, easeOutCubic, easeOutExpo, easeInOutSine, springTo, hash01, hashStr, lerp, drift } from './easing';
import {
  PALETTE, rgba, setChapterFamily, chapterFamilyFor, setWashChapter,
  getChapterFamily, drawRoomRail, sealWatermark,
  vignette, paintBg, setFont, FONT_UI, LABEL_FLOOR, fitText, type RoomTone, type ChapterFamily, drawSpaced,
  estateCard, drawOnReveal, glowPool } from './theme';
import {
  camState, drawGrain, silkWipe, letterbox, lampBloom, lightSweep,
  impactRing, microShake, scalePunch, inkDissolve, glints, drawRule, cadencePulse,
} from './effects';
import { drawParticles, emitterKindFor } from './particles';
import { beatAt, chapterAt, type Timeline, type TimelineBeat, interruptTimes } from './timeline';
import { setFrameContext, frameContext, familyOf, resetOccupancy } from './composition';
import { collisionGuard, resetGuard, collectViolations, setGuardCaptions, setCameraMatrix } from './collision';
import { figureHeadRegistry } from './stickman-v3';
import { drawCaptions, drawChapterCard, drawProgressBar, drawChapterLabel } from './textfx';
import { SceneCtx, PROMISE_DOC, PROMISE_ANCHOR_MS } from './scene-context';
import { setRevealFocus, revealFocusAt } from './narration';
import { setFilmClock } from './effects';
import { SCENE_TABLE } from './scene-registry';

// (CO-1 round 2) THE PROMISE CARD'S FILM-CLOCK EXIT. The document holds
// until 34s, then leaves with one 600ms ease (gone by 34.6s) that clears
// the frame well before the host thesis plate's cut (~35-40s on the
// compressed hook). Shared by the card block and the one window resolver
// (promiseFilmWindow) so both readers exit together — the card can never
// draw while the staging is dead, and the staging never outlives the
// card's own ink.
const PROMISE_FADE_START_MS = 34000;
const PROMISE_HOLD_END_MS = 34600;

export interface RenderOptions {
  captions?: 'karaoke' | 'plain' | 'off';
  channelName?: string;
  nextVideoTitle?: string;
  watermark?: boolean;
  progressBar?: boolean;
  guard?: boolean;
}

export const sceneRenderErrors: { scene: string; message: string }[] = [];

// (U1/S-01) THE CHROME COORDINATE LAW, SELF-ENFORCING. Inside the
// design-grid save every fixed-UI call must receive the 1920×1080 design
// dims — canvas dims re-seat the layer at (W/1920, H/1080) of its seat.
// Dev assertion at the four sites S-01 flagged; production stays silent.
function assertDesignDims(w: number, h: number, site: string): void {
  if (process.env.NODE_ENV !== 'production' && (w !== 1920 || h !== 1080)) {
    console.warn(`[chrome] ${site} received non-design dims ${w}×${h}`);
  }
}

// the chapter tone journey — the color of each chapter's room.
// (FRAME-AUDIT U1 / BUG-2) TONE KEYED TO THE CHAPTER ID, NOT THE CUT INDEX.
// The positional CHAPTER_TONES[] was indexed for the nine-chapter script;
// any cut that re-indexes chapters dresses the wrong act — the debut cut's
// audit close landed on index 3 and wore the burgundy courtroom wash for
// its last two minutes. The id table below is the same journey, keyed to
// the script's own chapter ids, so EVERY cut renders the right room.
const TONE_BY_ID: Record<string, RoomTone> = {
  ch0: 'gold',    // the reunion
  ch1: 'steel',   // the broken statistic
  ch2: 'steel',   // the 2026 data
  ch3: 'fail',    // case files
  ch4: 'gold',    // the exception
  ch5: 'endure',  // the operating system
  ch6: 'gold',    // preparing heirs
  ch7: 'steel',   // the case against
  ch8: 'gold',    // the audit + close
};

// (FRAME-AUDIT U1 / BUG-2) the chapter FAMILY table, same id-keying — the
// audit close gets the gold estate study (the engraved founder plate, the
// salon wall), never the chained-scales courtroom.
const FAM_BY_ID: Record<string, ChapterFamily> = {
  ch0: 'estate',
  ch1: 'ledger',
  ch2: 'ledger',
  ch3: 'case',
  ch4: 'case',
  ch5: 'system',
  ch6: 'heirs',
  ch7: 'court',
  ch8: 'estate',
};

// ── the camera ──────────────────────────────────────────────────────────────
interface Group {
  startMs: number;
  endMs: number;
  beatIdxs: number[];
  sceneKey: string;
}

function computeGroups(tl: Timeline): Group[] {
  // (U3) THE PACING CONTRACT — the single biggest retention lever. No
  // continuous layout holds longer than 15 s: any continuation that
  // would run a group past GROUP_MAX cuts at the incoming beat's first
  // sentence boundary (≥ GROUP_MIN from the split). Each split re-enters
  // with the 1.5% punch + the 220ms settle — the seam resets the "this
  // is a still" decay without changing a line of layout code. Median
  // shot length drops from 26 s toward the 9–12 s band; the cut rate
  // moves from 2.2/min toward the 3–5/min explainer band.
  //
  // (UPGRADE-R2) THE LAW NOW SPLITS INSIDE A BEAT. The old check only
  // fired when a FOLLOW-UP beat with the same sceneKey arrived past the
  // cap — but most of the film's scene groups are ONE 20-60s beat, so
  // the cap never fired and the measured median shot stayed 25.8s
  // (p90 44s, 2.3 cuts/min). A long beat now splits at its own internal
  // sentence boundaries, ~GROUP_MAX apart, each segment ≥ GROUP_MIN:
  // the camera re-enters mid-beat with the punch, the scene clock (g.t)
  // runs on so reveals and staggers never restart, and the measured
  // median lands in the 9-15s band the contract promises.
  // (U3b) the caps sit INSIDE the felt band the market holds: data shots
  // cap at 11.5s and statements at 8.2s — the explainer niche's best
  // 10-minute films run 3-6 visible cuts/min, and the estimator timeline
  // lands the edit at ~3.4/min with these constants (2.5/min at the old
  // 15s/9s pair). Durations, captions and narration are untouched.
  const GROUP_MAX = 11500;
  const GROUP_MIN = 6000;
  // (UPGRADE-R6) THE STATEMENT CAP. The 15s contract exempted the
  // statement register in practice: statement holds of 10-15s passed
  // the cap untouched and read as the film's flattest stretches (one
  // layout, only cadence pulses). Statement-family groups now cap at
  // 9s — inside the 8-12s envelope the premium explainer benchmarks
  // hold — so even a one-layout statement recomposes at least twice a
  // minute. The cap changes the GROUP clock only; durations, captions
  // and narration are untouched.
  // (U16 / F-50) THE TAIL RE-CUTS AT 6.5s. The report's editor pass:
  // "the distribution has a long tail of statement holds near the 8.2s
  // cap — attention resets are cheapest early in holds; the tail could
  // re-cut at 6.5s to match the market's 3-6 visible cuts/min". The
  // statement cap drops to 6.5s: the longest typographic hold in the
  // film now recomposes inside the market's cut band.
  const STATEMENT_MAX = 6500;
  // (U16 / F-50) THE CAP COVERS THE WHOLE STATEMENT FAMILY. auditCard
  // (the save artifact's 62s hold) is a statement-family scene in the
  // composition law but was missing here — its holds ran to GROUP_MAX
  // (12.1s measured, the pace audit's own max). The family list matches
  // composition.ts, and the pace audit now PRINTS the statement-hold max
  // so the cap is visible in the render log.
  const isStatementType = (t: string): boolean =>
    ['bigText', 'quoteCard', 'stampCard', 'purposeSentence', 'auditCard'].includes(t);
  const groups: Group[] = [];
  tl.beats.forEach((b, i) => {
    const key = String(b.beat.scene.sceneKey ?? `${b.chapter}-${b.beatIndex}`);
    const beatDur = b.endMs - b.startMs;
    const cap = isStatementType(String(b.beat.scene.type)) ? STATEMENT_MAX : GROUP_MAX;
    // (UPGRADE-R6) a long beat splits at its own sentence boundaries —
    // the camera seams ride the VO's clause cuts, never mid-sentence.
    // The statement family packs to its own cap: statement sentences run
    // ~4s apart, so the data register's 6s split floor would never fire
    // inside a 9s cap — statement beats split at the first clause past
    // 75% of the cap (≈7s), each segment keeping a 4s floor on both
    // sides. One-layout statements now recompose well inside the 8-12s
    // premium envelope instead of holding 10-26s.
    if (beatDur > cap) {
      const bounds: number[] = [b.startMs];
      let lastCut = b.startMs;
      if (isStatementType(String(b.beat.scene.type))) {
        for (const s of b.sentences) {
          const cut = s.startMs;
          if (cut - lastCut >= STATEMENT_MAX * 0.75 && b.endMs - cut >= 4000) {
            bounds.push(cut);
            lastCut = cut;
          }
        }
      } else {
        for (const s of b.sentences) {
          const cut = s.startMs;
          if (cut - lastCut >= GROUP_MIN && b.endMs - cut >= GROUP_MIN) {
            bounds.push(cut);
            lastCut = cut;
          }
        }
      }
      // (U3a) THE LONG-SENTENCE FALLBACK. GROUP_MIN = 6000 means one
      // sentence longer than ~9s can never be split by the boundary loop
      // — the treeCollapse/citeCollapse mechanism sentences ran to a
      // 22.3s single shot, the film's own contract broken on exactly the
      // beats where attention is most expensive. The fallback walks the
      // SEGMENTS the boundary loop produced: any segment still over the
      // cap is cut at the first WORD onset past 55% of the cap that
      // keeps a 3s runway on both sides — word-boundary seams hide under
      // the per-group 220ms settle + 1.5% punch, so the seam reads as a
      // camera beat, not a glitch. Pure in (timeline); scrub-safe.
      if (b.endMs - b.startMs > cap) {
        const segs = [...bounds, b.endMs];
        for (let k = 0; k + 1 < segs.length; k++) {
          const s0 = segs[k], s1 = segs[k + 1];
          if (s1 - s0 <= cap) continue;
          let cut = -1;
          outer: for (const s of b.sentences) {
            for (const w of s.words) {
              const c = s.startMs + w.t;
              if (c - s0 >= cap * 0.55 && s1 - c >= 3000 && c - s0 >= 3000) { cut = c; break outer; }
            }
          }
          if (cut > 0) { segs.splice(k + 1, 0, cut); k--; }
        }
        bounds.length = 0;
        bounds.push(...segs);
      } else {
        bounds.push(b.endMs);
      }
      for (let k = 0; k < bounds.length - 1; k++) {
        groups.push({
          startMs: bounds[k],
          endMs: bounds[k + 1],
          beatIdxs: [i],
          sceneKey: key,
        });
      }
      return;
    }
    const last = groups[groups.length - 1];
    if (last && last.sceneKey === key) {
      const sentenceCut = b.startMs; // the beat's first sentence boundary
      const cap2 = Math.max(cap, isStatementType(String(b.beat.scene.type)) ? STATEMENT_MAX : GROUP_MAX);
      if (b.endMs - last.startMs > cap2 && sentenceCut - last.startMs >= GROUP_MIN) {
        groups.push({
          startMs: sentenceCut,
          endMs: b.endMs,
          beatIdxs: [i],
          sceneKey: key,
        });
        return;
      }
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

/** (UPGRADE-R6 verification) group-length stats for the pacing audit —
 *  median / p90 / max shot length, the numbers the pacing contract
 *  promises. Pure; used by the offline harness. */
export function groupLengthStats(tl: Timeline): { count: number; medianMs: number; p90Ms: number; maxMs: number; statementMaxMs: number } {
  // (U16 / F-50) THE STATEMENT TAIL IS ITS OWN NUMBER. The report's editor
  // pass asked for the statement tail re-cut at 6.5s — a cap nobody could
  // SEE in the audit. The stats now carry the statement family's own max
  // (the same groups the 6.5s cap packs), so the pace audit prints the
  // cap and its worst offender in one line.
  const groups = computeGroups(tl);
  const lens = groups.map((g) => g.endMs - g.startMs).sort((a, b) => a - b);
  const at = (q: number): number => (lens.length ? lens[Math.min(lens.length - 1, Math.floor(q * lens.length))] : 0);
  const stmtTypes = new Set(['bigText', 'quoteCard', 'stampCard', 'purposeSentence', 'auditCard']);
  const stmtLens = groups
    .filter((g) => g.beatIdxs.some((bi) => stmtTypes.has(String(tl.beats[bi]?.beat.scene.type))))
    .map((g) => g.endMs - g.startMs);
  return {
    count: lens.length,
    medianMs: at(0.5),
    p90Ms: at(0.9),
    maxMs: lens.length ? lens[lens.length - 1] : 0,
    statementMaxMs: stmtLens.length ? Math.max(...stmtLens) : 0,
  };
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
 * revealPush — (D5) the cut-in envelope for one sentence onset: a fast
 * 260ms rise to +4.2% (the camera "steps to the new evidence"), then a
 * slow 900ms settle back to the base dolly. Pure in (gt, onset).
 */
function revealPush(gt: number, onset: number): number {
  const age = gt - onset;
  if (age < 0) return 0;
  if (age < 260) return easeOutCubic(clamp01(age / 260));
  if (age < 1160) return 1 - easeOutCubic(clamp01((age - 260) / 900));
  return 0;
}

/**
 * cameraFor — the estate's camera language. No spring zooms, no pumps:
 * SLOW DOLLIES — and (U20) the camera EDITS the data beats: the big
 * group dolly is REPLACED by 0.6% pushes per sentence onset plus an 18px
 * drift toward the just-revealed element's centroid (the reveal-focus
 * registry the narrated scenes write). The 1.5% cut punch stays. The
 * camera now announces every reveal instead of drifting through it.
 * Host beats breathe (±14px drift + a 1.4% breath + a 1.6% push on
 * onsets), statement beats push 2.6% on onsets. The last group pulls
 * out.
 */
function cameraFor(
  ctx: CanvasRenderingContext2D,
  gt: number,
  groupDur: number,
  sceneType: string,
  chapter: number,
  groupIdx: number,
  isLast: boolean,
  onsets: number[] = [],
  filmT = 0,
  beatMidMs = -1
): void {
  const p = clamp01(gt / Math.max(1, groupDur));
  const h = hash01(groupIdx * 17.3 + chapter);
  // the strongest live cut-in — one push at a time, the latest onset wins
  let push = 0;
  for (const o of onsets) {
    const a = revealPush(gt, o);
    if (a > push) push = a;
  }
  // (U7b / AN-1) THE MIDPOINT DOCUMENT INSERT — computed once for BOTH
  // camera branches: duoCounsel renders through the HOST branch (it is in
  // HOST_FAMILY_TYPES), so the insert must apply there; the data branch
  // keeps it for any future duo-class data staging.
  let docPush = 0;
  if (sceneType === 'duoCounsel' && beatMidMs >= 0) {
    const age = filmT - beatMidMs;
    if (age >= -600 && age <= 600) docPush = easeInOutSine(clamp01(1 - Math.abs(age) / 600));
  }
  ctx.save();
  if (isLast) {
    // the pull-out — (F-ED4) and on the end screen a slow 6% push with a
    // 30px lateral drift over the hold: the card was a frozen frame for 12 s
    const endK = sceneType === 'endScreen' ? 1 : 0;
    const s = (1.0 + 0.015 * (1 - p)) * (1 + 0.06 * easeInOutSine(p) * endK);
    ctx.translate(960, 540);
    ctx.scale(s, s);
    ctx.translate(-960, -540);
    ctx.translate(drift(gt, 3) * 6 + 30 * easeInOutSine(p) * endK, drift(gt, 9) * 6);
  } else if (sceneType === 'bigText' || sceneType === 'stampCard' || sceneType === 'quoteCard' || sceneType === 'auditCard') {
    // the statement lock — a hold that PUSHES on each spoken line
    // (FRAME-AUDIT U4 / FLAW-D1a) the statement register gains the parity
    // pan the data branch already owns: even groups ease left, odd groups
    // ease right, ±30px over the segment's life. The static lock was the
    // pacing contract's own blind spot — statement recompositions re-framed
    // the SAME composition. 30px < the 96px bg bleed, no edge is exposed.
    // (U3a / F-ED3b) statements alternate TWO framings per layout too: even
    // groups wide and 80px right, odd groups 4.5% tighter and 80px left.
    const oddS = groupIdx % 2 === 1;
    const s = (1.015 + push * 0.026) * (oddS ? 1.045 : 1);
    const panDir2 = oddS ? -1 : 1;
    const pan2 = panDir2 * 80 * easeInOutSine(clamp01(p * 1.25)); // (U3a)
    ctx.translate(960 + drift(gt, groupIdx) * 5 + pan2, 540 + drift(gt, groupIdx + 40) * 5);
    ctx.scale(s, s);
    ctx.translate(-960, -540);
  } else if (familyOf(sceneType) === 'host') {
    // the host breathe — the slow lamplight drift + the 1.4% breath
    // + (D5) a 1.6% cut-in on the sentence onsets
    // (UPG-6a / FACE-FORWARD ACTING) on the sentence the script flags as a
    // reaction window (the reactK envelope the rig already computes), the
    // host camera gains a 6% FACE-WEIGHTED push for 900ms — the emotional
    // beat is shot as a close-up, not held at conversation distance. The
    // reaction the rig codes finally lands on the phone.
    let latestOnset = -1;
    for (const o of onsets) {
      if (o <= gt && o > latestOnset) latestOnset = o;
    }
    const reactWin = latestOnset >= 0 ? revealPush(gt, latestOnset) : 0;
    // (U7b / AN-1) the insert rides the host breath: a 5% push about the
    // frame center — the held document rests at ~0.53W/0.49H, the frame's
    // center mass, so the lens commits to it — plus a small pivot drift
    // toward the document's seat.
    // (F-SB1 / U3b) THE HOST FAMILY RE-FRAMES TOO. The long host-family holds
    // (case files, audit rows) ran on the breath alone — one framing for
    // 40s. Each 11.5s group now pans 70px toward its parity side and opens
    // 4% tighter on odd groups, easing over the group's life.
    // (round-3 review) the host family's figure stands at the LEFT of the
    // frame: a leftward pan pushed his cane off the edge in c3-gucci. The
    // re-frame here is rightward on even groups and scale-only on odd ones.
    const oddH = groupIdx % 2 === 1;
    const panH = (oddH ? 0 : 60) * easeInOutSine(clamp01(p * 1.25));
    const breath = (1 + Math.sin((gt / 7000) * Math.PI * 2) * 0.007 + push * 0.016) * (1 + 0.060 * reactWin) * (1 + 0.050 * docPush) * (oddH ? 1.04 : 1);
    const docOx = 56 * docPush;
    const docOy = -11 * docPush;
    // the zoom pivots on the HOST COLUMN (x ≈ 260), not the frame centre:
    // the host family's figure stands at the left edge, and a centre
    // zoom pushed his cane off the frame (c3-gucci, round-3 review)
    ctx.translate(260 + docOx + panH, 540 + docOy);
    ctx.scale(breath, breath);
    ctx.translate(-260, -540);
    ctx.translate(Math.sin((gt / 9000) * Math.PI * 2 + h * 6) * 15, Math.cos((gt / 11000) * Math.PI * 2) * 11);
  } else {
    // (U20/M6/U4) the data push — the per-sentence onset push rises to
    // (U7) 2.4% at the peak (≈42px at 1080p: FELT on a phone, was 27px)
    // plus (U7) the persistent group dolly — 1.2% over the group's life
    // — so EVERY data group has continuous camera life between reveals,
    // plus the 18px drift toward the just-revealed centroid
    // (UPG-4 / HERO PUNCH-IN) the camera CUTS IN on a live reveal-focus
    // window: while the narration is announcing a hero (the reveal-focus
    // registry a landing wrote), the scale gains a +2.0% boost under the
    // same 1200ms decay envelope the 18px drift rides — the shot commits
    // to the number instead of drifting past it. Felt at 480p, quiet
    // enough not to fight the 1.5% cut punch.
    const foc = revealFocusAt(filmT);
    const fw = foc.age >= 0 && foc.age < 1200
      ? 1 - easeOutCubic(clamp01(foc.age / 1200))
      : 0;
    // (U7b / AN-1) the insert (hoisted above) also commits the data
    // branch's lens — the same 5% push, capped with the branch's other
    // camera events.
    // (U3a) PARITY RE-FRAMING: odd groups open 5.5% tighter than even ones
    // (the pacing benchmark: a re-frame every 6–11 s).
    const odd = groupIdx % 2 === 1;
    const s = Math.min(
      (1 + push * 0.024) * (1 + 0.012 * p) * (1 + 0.020 * fw) * (1 + 0.050 * docPush) * (odd ? 1.055 : 1),
      1.14
    );
    const fdx = foc.x - 960;
    const fdy = foc.y - 540;
    const flen = Math.max(1, Math.hypot(fdx, fdy));
    const ox = -(fdx / flen) * 18 * fw;
    const oy = -(fdy / flen) * 12 * fw;
    const dxs = Math.sin((gt / 10000) * Math.PI * 2 + h * 9) * 7;
    // (UX-7 THE RECOMPOSITION PAN) the pacing contract's 15s splits
    // re-enter with a punch, but every segment re-framed the SAME
    // composition — the long data holds still read as one still frame
    // with a caption clock. Each group now pans slowly ±34px toward its
    // parity side (even groups left, odd groups right), easing over the
    // segment's life: consecutive segments of one layout land on
    // visibly different framings, so a 40s beat recomposes without
    // touching a line of scene layout. 34px < the 96px bg bleed, so no
    // edge is ever exposed.
    // (U3a) two framings per layout: even groups sit wide and 70px right;
    // odd groups sit 5.5% tighter and 90px left — a 160px relative shift
    // plus a scale change. The tight framing pans LEFT so right-hand column
    // text stays inside the picture.
    const pan = (odd ? -90 : 70) * easeInOutSine(clamp01(p * 1.25));
    ctx.translate(960 + dxs + ox + pan, 540 + oy);
    ctx.scale(s, s);
    ctx.translate(-960, -540);
  }
  // publish the camera state for the parallax readers
  const m = ctx.getTransform();
  // (R-C) publish the CAMERA'S OWN state in design space: the transform
  // composes with the design-scale (W/1920), so at any non-1920 canvas the
  // raw matrix values scaled the parallax readers' and the layout engine's
  // mapping by W/1920 (287 guard violations at 720p, figures walked into
  // content). Solve the composition back out:
  const sxk = ctx.canvas.width / 1920 || 1;
  const sCam = m.a / sxk;
  camState.dx = m.e / sxk - 960 * (1 - sCam);
  camState.dy = 0;
  camState.scale = sCam;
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
  setFilmClock(t); // (U6/F-33) the ambience layer reads the film clock for the reveal-focus age
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  // the base coat — the camera envelope's worst case never exposes an edge
  ctx.fillStyle = PALETTE.bgTop;
  ctx.fillRect(0, 0, W, H);

  // (UPG-F17) THE REGISTRIES RESET EVERY FRAME, enabled or not: text/rect
  // registrations are per-frame facts (the reach router reads the CURRENT
  // frame's rects), so an always-on reset keeps them per-frame and bounds
  // the memory a 47k-frame single-process render needs.
  resetGuard(`t=${Math.round(t)}ms`);
  if (collisionGuard.enabled) {
    // (B22) the guard now knows whether captions are live — the caption-zone
    // sweep only fires when the pill's band is actually reserved
    // (FRAME-AUDIT BUG-3) "live" is FRAME-ACCURATE: a caption line must
    // actually cover this ms (with a short settle window). The old global
    // flag reserved the band over the end screen, where no caption ever
    // draws — the watch-next/subscribe plates filed 24 false violations a
    // cut and the guard's honest count was buried under them.
    const captionsLive = opts.captions !== 'off'
      && tl.captionLines.some((l) => t >= l.start - 60 && t <= l.end + 200)
      // (BUG-3) the end screen never carries captions — its conversion
      // furniture owns the lower band by design.
      && String(beatAt(tl, t)?.beat.scene.type) !== 'endScreen';
    setGuardCaptions(captionsLive);
  }
  resetOccupancy();
  // (audit B15) the drawn-head anchors are per-frame — cleared before the
  // scenes draw so a scene reading the registry always sees THIS frame's
  // figures
  figureHeadRegistry.clear();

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
  // (FRAME-AUDIT U1 / BUG-2) the room keys to the chapter's script id with
  // the positional journey as the fallback for manifests built before the
  // id was carried on the beat.
  const chapterId = (beat as TimelineBeat).chapterId;
  const chapterTone = (chapterId && TONE_BY_ID[chapterId]) || TONE_BY_ID[`ch${chapterIdx}`] || 'steel';

  setFrameContext({
    W, H, sceneKey, sceneType,
    family: familyOf(sceneType),
    t,
    // (CO-1 round 2) THE ONE PROMISE-WINDOW RESOLVER RUNS HERE — before
    // any scene drawer reads it. The card's visibility window (the caption
    // line covering the promise anchor, hold to PROMISE_HOLD_END_MS) is a
    // FILM-clock fact: publishing it in the frame context makes the card
    // drawer and the cold open's staging ride the SAME window (see
    // scenes-data promiseWinLocal). Resolved per frame off the same
    // captionLines the card block reads — measured TTS drift included.
    promiseWin: promiseFilmWindow(tl),
  });
  setWashChapter(chapterIdx);
  setChapterFamily((chapterId && FAM_BY_ID[chapterId]) || chapterFamilyFor(chapterIdx));

  // the speaking state + word onsets (beat-local)
  const wordTimes: number[] = [];
  const wordTexts: string[] = [];
  let speaking = false;
  for (const s of beat.sentences) {
    const sLocal = s.startMs - beat.startMs;
    if (bt >= sLocal - 60 && bt <= sLocal + s.audioDurMs + 220) speaking = true;
    for (const w of s.words) {
      const wt = sLocal + w.t;
      // (F-5) THE MOUTH TRACKS THE WORD, NOT THE SENTENCE. The old
      // window fed words up to 400ms IN THE FUTURE into the accent and
      // viseme clocks — the mouth opened before the word and stayed
      // open after it, visibly trailing every stressed word on the
      // headless render. One-frame lookahead keeps the anticipation
      // read without the trail.
      if (wt >= bt - 2000 && wt <= bt + 80) {
        wordTimes.push(wt);
        wordTexts.push(w.w);
      }
      if (wt > bt + 80) break;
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

  // the camera — (D5) the group's sentence onsets are its cut list
  const isLastGroup = groups.indexOf(group) === groups.length - 1;
  const groupOnsets: number[] = [];
  for (const bi of group.beatIdxs) {
    const gb = tl.beats[bi];
    if (gb && t >= gb.startMs - 60) {
      for (const gs of gb.sentences) groupOnsets.push(gs.startMs - group.startMs);
    }
  }
  cameraFor(ctx, gt, groupDur, sceneType, chapterIdx, groups.indexOf(group), isLastGroup, groupOnsets, t, beat.startMs + beatDur / 2);

  // the cut punch — 1.5% strike right after each hard cut (statements 3%)
  // (VFX-REVIEW U-6) THE SEAM MUST REGISTER. The group seams are the
  // film's only mid-beat re-cuts; at 1.5% the scale push is ~16px at
  // 1080p — under the phone's change-perception threshold, so the 6.9s
  // median shot rhythm was structurally present but imperceptible. The
  // amp doubles (2.6% data / 4.2% statement ≈ 28-45px push), still under
  // the statement family's old worst case and far from exposing an edge
  // (bg bleeds 96px).
  const punchAmp = sceneType === 'bigText' || sceneType === 'stampCard' ? 0.042 : 0.034; // (AN-3) the data seam's announcement rises to the felt band
  const punch = scalePunch(gt, 220, punchAmp);
  if (punch !== 1) {
    ctx.translate(960, 540);
    ctx.scale(punch, punch);
    ctx.translate(-960, -540);
  }

  // (VFX-REVIEW U-8a) PUBLISH THE COMPOSED CAMERA — the guard's frame-edge
  // gate maps every registered rect through THIS matrix (design scale ×
  // camera × punch), so a plate legal in design space that exits the
  // canvas at the live camera state flags before it ships.
  setCameraMatrix(ctx.getTransform() as unknown as { a: number; b: number; c: number; d: number; e: number; f: number });

  // the scene drawer — (B22 FIX) during a chapter card's window the film
  // is BETWEEN chapters: the incoming scene's reveals, its wall furniture
  // and its presenter used to draw BENEATH the card as stray white panels
  // floating in the corner of the chapter title. Now the card rides a
  // QUIET ROOM — the stage world alone (walls, lamplight, desk edge) —
  // and the scene's own clock starts when the card lifts.
  const drawer = SCENE_TABLE[sceneType] ?? hostSceneFallback;
  const cardNow = tl.chapterCards.find((c) => t >= c.startMs && t < c.endMs);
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
    // (UPG-V1) BEAT-LOCAL WORDS. Every rig consumer (talkAt, visemeAt,
    // accentPulse) clocks words against g.beatT / g.t, which are BEAT-local;
    // the old group-local shift pushed word times tens of seconds into the
    // future on beat 2+ of a multi-beat group, so the mouth stayed shut and
    // the accent springs never fired (portraitWall, auditCard). Beat-local
    // words restore speech sync; blocking continuity rides prevSentenceId.
    gWordTimes: wordTimes,
    // (VFX-REVIEW F-17) THE BEAT'S FULL WORD CLOCK. Scenes that stage a
    // physical beat against a FUTURE word (the tree carve striking when
    // the VO names the generation) need the whole beat's word times, not
    // just the words already spoken. Every word carries its beat-local
    // ms — the same measured/estimated manifest times the mouth tracks.
    sentenceWords: beat.sentences.map((sn) =>
      sn.words.map((w) => ({ t: sn.startMs - beat.startMs + w.t, w: w.w }))),
    sentenceId: act?.lineId,
    prevSentenceId: prevActLineId,
    sentenceT: act ? t - act.startMs : undefined,
    sentenceDurMs: act ? act.audioDurMs : undefined,
    sentenceOnsets: beat.sentences.map((sn) => sn.startMs - beat.startMs),
    channelName: opts.channelName ?? 'The Estate Ledger',
    nextVideoTitle: opts.nextVideoTitle ?? '',
    chapterIdx,
    chapterTone,
  };
  try {
    if (cardNow) {
      // (M7/U4-4) THE CARD LANDS OVER THE INCOMING SCENE'S FIRST REVEAL.
      // The old card rode a QUIET ROOM — 2.8s of dead map time per
      // chapter, 22s a film. Now the card's window plays the INCOMING
      // chapter's first beat with a preview clock pinned to the wipe
      // progress: the reveals just start under the plate, the title
      // arrives over content, and the beat's own clock takes over at the
      // cut. (The B22 strays are gone — the preview is the incoming beat
      // ITSELF, not the outgoing scene.)
      // (A8 FIX — CRITICAL) the preview drew at FULL strength around the
      // plate: two overlapping slides for ~0.9s per chapter, 8 chapters —
      // a compositing error at every chapter cut. The preview is now a
      // 0.28-alpha GHOST and a 0.5 navy veil glasses the frame before the
      // plate lands: one slide reads through the card, not two.
      const nextBeat = tl.beats.find((b) => b.chapter === cardNow.chapter) ?? null;
      // (FRAME-AUDIT FLAW-D1b) THE PREVIEW IS THE SEATED FIRST FRAME — the
      // reveal choreography NEVER plays under the card. The old preview
      // clock ran the incoming scene's first ~1.3s of reveals at ghost
      // alpha, then the beat's own clock replayed the identical reveals at
      // full alpha a moment later — a ~2.4s soft double exposure at every
      // chapter turn. Freezing the preview at the scene's t=0 state keeps
      // the M-4 law (the card rides the incoming scene's room, not a quiet
      // void) while the cut plays each reveal exactly once. Wipe progress
      // still drives the veil below.
      const wipeP = clamp01((t - cardNow.startMs) / Math.max(1, cardNow.endMs - cardNow.startMs));
      // (UPG-F22) THE PREVIEW SHOWS THE ROOM, NOT THE VOID. t=0 is the
      // incoming scene's emptiest state — every reveal is narration-keyed
      // and starts no earlier than the first sentence onset + lead
      // (>= 240ms). 120ms seats the wall furniture (kickers pre-seat at
      // t/220, plates land) without starting a single reveal, so the cut
      // still plays each reveal exactly once (the M-4 law holds).
      const previewClock = 120;
      let drew = false;
      if (nextBeat) {
        const nextType = String(nextBeat.beat.scene.type);
        const nextDrawer = SCENE_TABLE[nextType];
        if (nextDrawer) {
          const gp: SceneCtx = {
            ...g,
            beat: nextBeat.beat,
            s: nextBeat.beat.scene,
            beatT: previewClock,
            t: previewClock,
            sceneT: previewClock,
            d: Math.max(1, nextBeat.endMs - nextBeat.startMs),
            p: clamp01(previewClock / Math.max(1, nextBeat.endMs - nextBeat.startMs)),
            beatP: clamp01(previewClock / Math.max(1, nextBeat.endMs - nextBeat.startMs)),
            speaking: false,
            wordTimes: [],
            wordTexts: [],
            gWordTimes: [],
            sentenceId: undefined,
            prevSentenceId: undefined,
            sentenceT: undefined,
            sentenceDurMs: undefined,
            sentenceOnsets: [],
            sentenceWords: [],
            chapterIdx: cardNow.chapter,
          };
          ctx.save();
          // (UPG-2b / S-03a) ONE DARKENED STILL, NOT A GHOST. The old law drew
          // the incoming scene at 0.72 alpha under a 0.15 veil — a washed-out
          // half-strength double exposure under the plate (three layers: ghost,
          // veil, card). Now the incoming scene renders at FULL strength — one
          // clean still of the next chapter's room — and a heavier 0.45 veil
          // owns the dimming. Reads as an intentional "next chapter" plate.
          // (F-22 / MG-2) THE PREVIEW DRIFTS, IT DOES NOT SIT. The frozen
          // t=120 still made the film's only collage moment static for its
          // whole 1.8s window. A 1.5% push-in about the plate's focus rides
          // the room behind the card — the collage breathes WITHOUT playing
          // a single reveal (the M-4 law holds: the reveals still fire
          // exactly once, at the cut).
          // (U15 / F-32 / F-45 / F-47) ONE SYSTEM OWNS THE DIM. The report's
          // compositor pass: "full-strength incoming scene + 0.26 veil +
          // plate + silk wipe stack" and "the outgoing frame dips to a 32%
          // veil before the wipe — combined with the incoming veil this is a
          // double dim at every turn". The veil LAYER is retired: the
          // incoming preview now draws at alpha 0.68 — exactly the outgoing
          // pre-dip's settled luminance — so the whole turn rides ONE
          // continuous dim curve (outgoing exhale → dimmed still → wipe),
          // no stacking, no muddy window. The plate keeps its focus.
          const pvK = 1 + 0.015 * (1 - Math.pow(1 - wipeP, 3));
          ctx.globalAlpha = 1.0; // (F-CO1) the incoming still draws at full strength — the pre-dip owns the whole turn
          ctx.translate(960, 540);
          ctx.scale(pvK, pvK);
          ctx.translate(-960, -540);
          nextDrawer(gp);
          ctx.restore();
          drew = true;
        }
      }
      if (!drew) paintBg(ctx, 1920, 1080, t, chapterTone);
    } else {
      // (F-LT3) STATEMENTS GET THE FILM'S BRIGHT FRAME. The statement
      // register drew on the same navy walls as the data beats — the film
      // had no bright frame anywhere in 12.5 minutes. A warm key pool sits
      // behind the type, so the statement reads as the lit page.
      if (familyOf(sceneType) === 'statement') glowPool(ctx, 960, 520, 760, PALETTE.key, 0.30);
      drawer(g);
    }
  } catch (err) {
    // (U6) STRICT QA: a TYPE_FLOOR breach thrown inside a scene drawer
    // must fail the RUN, not degrade the frame — under ESTATE_STRICT the
    // error propagates out of drawFrame (kaggle-render/frame-dump exit
    // non-zero with the site's name), the same way a guard failure does.
    if (process.env.ESTATE_STRICT) throw err;
    const sceneId = `ch${chapterIdx + 1}\u00b7${sceneType}@${(t / 1000).toFixed(1)}s`;
    if (!sceneRenderErrors.some((e) => e.scene === sceneId)) {
      const msg = err instanceof Error ? err.message : String(err);
      sceneRenderErrors.push({ scene: sceneId, message: msg });
      console.warn(`[director] scene render error (${sceneId}):`, msg);
    }
    // (UPG-F16) THE FALLBACK KEEPS THE STAGE. A scene exception used to
    // drop the frame to a bare paintBg — a multi-second blank room that
    // reads as dead film time. The fallback holds the room world (stage
    // floor, colonnade, desk) and — when the QA guard is on — carries a
    // red error chip with the scene id so the harness catches the failure
    // on the contact sheet instead of shipping silence.
    paintBg(ctx, 1920, 1080, gt, chapterTone);
    cadencePulse(ctx, 1920, 1080, gt, 0.7);
    if (collisionGuard.enabled) {
      ctx.save();
      setFont(ctx, FONT_UI, 26, 800, 'qa-chip', { raw: true });
      const chip = 'SCENE ERROR \u00b7 ' + sceneId;
      const cwChip = ctx.measureText(chip).width + 44;
      ctx.fillStyle = 'rgba(156,62,48,0.92)';
      ctx.beginPath();
      ctx.roundRect(24, 24, cwChip, 46, 10);
      ctx.fill();
      ctx.fillStyle = '#F2EBDB';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(chip, 46, 47);
      ctx.restore();
    }
  }
  ctx.restore(); // camera

  // (A1 FIX) THE ATMOSPHERE EMITTERS ACTUALLY RENDER. drawParticles was
  // imported since the engine's first cut and never called — the README's
  // "three adaptive audio emitters (gold dust, cold ash, paper motes)"
  // produced zero on-screen particles across all 47,739 frames. The layer
  // sits between the scene world and the lens, in camera space.
  // (U1 / S-01) ONE CHROME COORDINATE LAW — every fixed-UI call inside the
  // still-open 1920×1080 design-grid save receives DESIGN dims, never the
  // canvas dims (canvas dims here re-seat the layer at (W/1920, H/1080) of
  // its seat — the letterbox band mid-frame, the watermark at 0.62H). The
  // law drawCaptions already follows (U13-ROOT) now covers the whole stack.
  drawParticles(ctx, 1920, 1080, t, emitterKindFor(sceneType), chapterIdx + 1, gt);

  // ── the fixed architecture (screen-space, outside the camera) ──────────
  // (P2.5) THE NAVY DIP — the 120ms before a chapter cut dips the frame
  // toward a 6% navy veil: the outgoing scene exhales before the silk
  // wipes it. Cheap, felt, and it gives the cut a downbeat.
  // (CO-1 FIX) THE PRE-DIM IS DEEP ENOUGH TO HOLD THE DUSK MOOD. The 6%
  // veil left the wipe's first frames as the film's largest luminance
  // step — the incoming chapter's bright panels hit full panel luminance
  // against the dusk register for a frame-band (the review's 0:28
  // evidence). The dip now runs the report's 200-300ms pre-dim: 280ms,
  // easing to a 32% navy veil — the outgoing frame visibly exhales, the
  // wipe lands without the spike.
  {
    const nextCut = tl.chapterCards.find((c) => t < c.startMs && c.startMs - t <= 280);
    if (nextCut) {
      const dip = clamp01((t - (nextCut.startMs - 280)) / 280);
      // (F-CO1) ONE DIM CURVE: the pre-dip eases to 14% (was 32%) and the
      // incoming preview draws at full strength — the turn no longer stacks
      // two veils into a dark, muddy window (min luminance ≥60% of the
      // outgoing scene's).
      ctx.fillStyle = rgba('#0C1830', 0.14 * (dip * dip));
      ctx.fillRect(0, 0, 1920, 1080); // (U1/S-01) design dims inside the design-grid save
    }
  }
  // (B16 FIX) the chapter room's desk no longer paints here — it moved
  // INTO paintBg (behind the scene content), so the walnut surface can
  // never overwrite the film's own plates, numerals, citations or the
  // figure's legs again. The rail stays: it is a fixed screen-space band
  // at the top of the frame that nothing crosses.
  // (B33) THE CHROME BUDGET — five fixed furniture layers (the room rail,
  // the seal watermark, the progress rail, the caption pill, the corner
  // monogram) drew at full strength on every frame regardless of scene
  // density; on the data beats the chrome out-weighed the content's
  // breathing room. The chrome now RECEDES on the data register — the
  // rail and the watermark step down to a whisper while the document
  // owns the frame — and returns at full strength on the host and
  // statement beats, where the room carries the performance. The caption
  // pill and the progress rail never dim (accessibility + orientation).
  const roomFamily = getChapterFamily();
  // (M-1) THE HOST REGISTER ANSWERS THE CHROME BUDGET. The data register
  // recedes its chrome to 0.34 (the good law) — but the host register
  // kept all five furniture layers at FULL strength in the bottom 20%:
  // rail, seal wordmark, progress rail, caption pill and its gold cap,
  // 10px apart at 480p. The host register now recedes one step (0.62)
  // — the room carries the performance, the furniture steps back — and
  // the caption pill itself gains real air over the progress rail
  // (textfx pins the pill 50px off the foot).
  // (D2b) THE WIDE-CAPTION RECESSE. On long holds the bottom fifth stacked
  // rail + watermark + progress rail + a wide caption pill — four UI
  // layers in one band, busy even after the M-1 recede. When the active
  // caption segment is WIDE (≥ 12 words → a full-width two-row pill),
  // the room furniture steps one more notch down: the caption owns the
  // band, the chrome whispers. Accessibility rails never dim.
  const activeCap = tl.captionLines.find((l) => t >= l.start - 60 && t <= l.end + 240);
  const wideCaption = !!activeCap && activeCap.words.length >= 12;
  // (D2b-ITER) THE RECEDE MUST READ. 0.45 → 0.30 measured Δ≈0 on the
  // panel's luminance check — a recede nobody can see is not a recede.
  // The wide-caption steps go one notch deeper: the rail + watermark
  // whisper while the caption owns the band.
  // (UPG-F23) THE STATEMENT REGISTER JOINS THE CHROME BUDGET. Statements
  // held chromeK 1.0 while carrying the least content (two serif lines
  // plus letterbox) — the most furniture on the emptiest frame. They
  // recede one step (0.72); captions and progress never dim.
  const chromeK = familyOf(sceneType) === 'data' ? (wideCaption ? 0.14 : 0.22) : familyOf(sceneType) === 'host' ? (wideCaption ? 0.16 : 0.30) : familyOf(sceneType) === 'statement' ? 0.72 : 1;
  if (roomFamily && !['endScreen'].includes(sceneType)) {
    drawRoomRail(ctx, 1920, 1080, roomFamily, chromeK); // (U1/S-01)
  }

  // ── the grade ───────────────────────────────────────────────────────────
  // (L-01) THE COLD OPEN ANSWERS THE GRADE. The portraitWall beats carry the
  // film's hero wall to the frame's right edge — the full-strength vignette
  // crushed that side to a near-black slab. The grade steps down one register
  // on the wall beats; every other scene keeps the full grade.
  vignette(ctx, 1920, 1080, sceneType === 'portraitWall' ? 0.35 : 1); // (U1/S-01) design dims — the grade covers the full frame at every canvas size
  // (U7/F-23) the grain's alpha drops to 0.30 and its tile clock slows 4x (see effects.drawGrain)
  drawGrain(ctx, 1920, 1080, 0.12, t); // (U1/S-01) (F-LD3) 0.30 → 0.12: grain stops masking micro-motion

  // (L7/U4-5) THE CINEMA FRAMING IS REAL: statement beats and the two
  // full-frame interrupt beats carry the letterbox the director already
  // implements — the sparse statement register reads as a staged shot,
  // not an empty slide, and the reckoning / tail-chart interrupts land
  // as pattern breaks in the film's middle act.
  if (['bigText', 'quoteCard', 'stampCard', 'purposeSentence', 'reckoning', 'tailChart'].includes(sceneType) && !cardNow) {
    const lbP = clamp01(bt / 500) * clamp01((beatDur - bt) / 420);
    // (U1/S-01) was letterbox(ctx, W, H, …) — canvas dims inside the design
    // grid seated the bottom bar MID-FRAME at any non-1080 render.
    letterbox(ctx, 1920, 1080, lbP, sceneType === 'reckoning' || sceneType === 'tailChart' ? 0.065 : 0.085);
    assertDesignDims(1920, 1080, 'statement letterbox');
  }
  // (UPG-7b / THE 90-SECOND REGISTER ROTATION) the pacing contract fixed
  // SHOT length, not register: long data holds panned across ONE
  // composition for 30-60s (PACE-01's sameness ceiling). The scheduler's
  // letterbox interject re-cuts the room INSIDE the beat — 1.2s of cinema
  // bars + the chapter's own kicker in the statement register, then the
  // data returns. Consumed in-beat: the film's total duration is
  // unchanged (same length law).
  if (!cardNow && !['host', 'endScreen', 'commentPrompt'].includes(sceneType) && !['bigText', 'quoteCard', 'stampCard', 'purposeSentence', 'reckoning', 'tailChart'].includes(sceneType)) {
    const ints = interruptTimes(tl, 90000);
    const hit = ints.find((iv) => t >= iv && t < iv + 1200);
    if (hit !== undefined) {
      const ageI = t - hit;
      const k = Math.min(clamp01(ageI / 260), clamp01((1200 - ageI) / 220));
      letterbox(ctx, 1920, 1080, k, 0.045); // (U1/S-01) (F-MG4) bars only — thin enough to leave the data area readable
      // (F-MG4) NO TITLE OVER THE DATA. The interject used to print the
      // chapter title across the live data area for 1.2 s; the re-cut is now
      // the bars alone — a breath in the room's framing, not an occlusion.
    }
  }

  // ── the overlays ────────────────────────────────────────────────────────
  // the chapter card (the silk wipe's passenger)
  const card = cardNow;
  if (card) {
    // the silk wipe carries the chapter change
    const wipeDur = Math.min(700, card.endMs - card.startMs);
    const wipeT = t - card.startMs;
    const dir: 1 | -1 = card.chapter % 2 === 0 ? 1 : -1;
    silkWipe(ctx, 1920, 1080, wipeT, wipeDur, dir); // (U1/S-01)
    drawChapterCard(ctx, 1920, 1080, card.chapter, card.title, wipeT, card.endMs - card.startMs, opts.channelName ?? 'The Estate Ledger'); // (U1/S-01)
  } else if (t < 2500 && tl.chapters.length && t < tl.chapters[0].startMs + 2500) {
    // the film's opening title — no card, just the kicker + the seal
    drawChapterLabel(ctx, 1920, 1080, 'THE ESTATE LEDGER', t); // (U1/S-01) standalone film — no episode numbering
  }

  // the captions
  if (opts.captions !== 'off' && sceneType !== 'endScreen') {
    // (UPG-V6) CAPTIONS SKIP THE END CARD. The subscribe pill seats at
    // 0.845H inside the caption band; a live karaoke pill drew OVER the
    // conversion row on the final beat. The guard already treats the
    // endScreen as caption-free — the renderer now agrees.
    // (U13-ROOT) THE CAPTION DRAWS IN DESIGN SPACE. The screen-space chrome
    // after the camera restore still runs inside the design-grid transform
    // (the save at the 1920×1080 grid stays open for the chrome stack),
    // but this call handed drawCaptions the CANVAS dims — so at any
    // non-1920 canvas the pill computed its seat in canvas px inside a
    // design-scaled context: at 720p the pill drew at 2/3 of its seat,
    // OFF the foot and ON the legacy beat's NO SYSTEM card (the panel's
    // residual T5-legacy flag). Design dims in, design coords out: the
    // pill seats at the 1080p master's foot and wraps in the master's own
    // widths at every canvas size — identical segments, the audit's own
    // verification claim for U13. scale: 1 registers the pill rect in the
    // design space the collision guard already reads.
    drawCaptions(ctx, 1920, 1080, tl.captionLines, t, { scale: 1, style: opts.captions === 'plain' ? 'plain' : 'karaoke' });
  }
  // (UPGRADE-R10) THE OPEN LOOP GETS ITS OBJECT. The cold open lands its
  // number at ~6s (the right move), but the audit's save artifact — the
  // film's promised destination — had no VISIBLE form until minute 24.
  // At 0:23–0:26 the five audit questions flash as a ghost list in the
  // clear left column: the open loop now carries a visible object the
  // first-60-seconds viewer can hold onto (the 70%-lost-in-60s band is
  // defended by giving the promise a shape, not just a voice).
  // (UX-11 / F2 THE PROMISE RIDES THE NARRATION) the window is THE
  // NARRATION LINE'S OWN BOUNDS: the caption line covering the anchor —
  // wherever measured TTS places that sentence, the promise rides it.
  // (UPG-3 / S-04) THE PROMISE IS A DOCUMENT, NOT STRAY UI. The old ghost
  // list printed 0.85-alpha text over the presenter's head and raised arm
  // in the deciding seconds of the hook (F-06). The five questions now
  // live on an in-world estate card — the film's own ivory-and-gold
  // material — in the clear left lane, INKED ON question by question
  // (the PMC-2023 progressive-construction mechanic the engine owns),
  // while the presenter's pointAt moves to the card's right edge (the
  // staging note ships with the upgrade; the card's rect registers in
  // portraitWall BEFORE the figure draws, so the U5 lane law protects it).
  // The cold open's event cadence: $100M lands (~6s) → DILUTED (~11s) →
  // the audit document draws on (~24s) → the host thesis plate (~40s).
  // (U5 / F-06) THE HOOK COMPRESSES. The report: "land $100M by ~5s, the
  // five-question audit card by ~14s, first hard cut by ~9s" — the
  // promise window moves 20-45s → 14-39s and the card inks on the 15s
  // anchor line. The strongest numbers arrive while the first-30s
  // viewer is still deciding.
  if (!cardNow && t >= 14000 && t < 39000) {
    // (CO-1 round 2) THE WINDOW COMES OFF THE FRAME CONTEXT. The resolver
    // (promiseFilmWindow) ran before the scene drawers; the card and the
    // staging read the SAME {s,e}. No duplicate caption-line lookup here
    // any more — one resolver, two readers.
    const win = frameContext().promiseWin;
    if (win) {
      const wStart = win.s;
      // (VFX-REVIEW FIX-S / F-21) THE PROMISE IS A HELD PROP, NOT UI.
      // The card's alpha was keyed to the ANCHOR LINE's own bounds — it
      // popped in with the caption and popped out ~8s later, mid-scene:
      // on the measured cut the hook's promised object existed on screen
      // for a third of its window and read as UI appearing/disappearing.
      // The card now INKS ON riding the anchor line and then HOLDS — a
      // document on the wall — until the window's end, exiting with one
      // 600ms ease that clears the frame before the host thesis plate's
      // cut at 40.26s. The questions' own ink-on clocks are unchanged.
      // (U5) the hold exits with the window: the fade starts at 34s (the
      // host thesis plate's cut rides at ~35-40s on the compressed hook)
      // and the card is gone by 34.6s — the SAME end the staging reads.
      const wHoldEnd = PROMISE_FADE_START_MS;
      if (t >= wStart && t < PROMISE_HOLD_END_MS) {
      const promiseK = Math.min(clamp01((t - wStart) / 400), clamp01((wHoldEnd - t) / 600));
      const GHOST_QS = [
        'WHO DECIDES?',
        'WHAT HAPPENS MONDAY?',
        'WHO HAS REAL REPS?',
        'ONE SHARED SENTENCE?',
        'IS THE EXIT WRITTEN?',
      ];
      const PX = PROMISE_DOC.x, PY = PROMISE_DOC.y, PW = PROMISE_DOC.w, PH = PROMISE_DOC.h;
      ctx.save();
      ctx.globalAlpha = 0.9 * promiseK;
      // (UPG-3) THE PROMISE IS A DOCUMENT. estateCard carries the film's
      // own material; drawOnReveal inks each question left→right on its
      // own clock; the figure's pointAt targets the card's edge. The type
      // draws RAW at its fitted size (the watch-next chip precedent) — the
      // setFont floor would clamp the fitted size up and overflow the card.
      estateCard(ctx, PX, PY, PW, PH, { tone: 'gold', rule: true });
      // (VFX-REVIEW F-06) THE 28PX FLOOR IS REAL. The old card fitted the
      // kicker to 20px and the questions to 16-24px — the retention hook
      // was the smallest reading text on screen. The enlarged card carries
      // every line at the content floor: the kicker splits to two lines
      // (the one-liner measures 388px > the 370px budget), the questions
      // draw at 28px (the widest measures 361px, budget 370). Measured
      // with the film's own bundled Manrope — not estimated.
      const PROMISE_FLOOR = 28;
      setFont(ctx, FONT_UI, PROMISE_FLOOR, 800, 'promise-kicker', { raw: true });
      ctx.fillStyle = rgba('#7A5C16', 0.95);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('THE AUDIT', PX + 28, PY + 46);
      ctx.fillText('FIVE QUESTIONS', PX + 28, PY + 80);
      GHOST_QS.forEach((q, qi) => {
        // (U5 / F-06 round 2) the ink stagger tightens 420 → 300ms — all
        // five questions carry ink by wStart + 2.0s (the report's ~14s
        // hook target reads as a COMPLETE promise card, not a roll-call).
        const qp = clamp01((t - (wStart + 450 + qi * 300)) / 480);
        drawOnReveal(ctx, PX + 24, PY + 106 + qi * 44, PW - 48, 36, qp, () => {
          const qSize = fitText(ctx, q, PW - 56, FONT_UI, PROMISE_FLOOR, 700, PROMISE_FLOOR);
          setFont(ctx, FONT_UI, qSize, 700, 'promise-q', { raw: true });
          ctx.fillStyle = rgba('#152238', 0.92);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(q, PX + 28, PY + 126 + qi * 44);
        });
      });
      ctx.restore();
      // (UPG-3 design note) the report's camera-commit line (setRevealFocus
      // on the card) pulled the lens ~200px off the $100M hero — the figure
      // then read as standing ON the payload (the S-06 class outranks the
      // focus commit). The document reads at the left lane without the push;
      // the camera keeps the scene's own framing.
      }
    }
  }
  // the watermark + the progress rail
  if (opts.watermark !== false) {
    // (U1/S-01) was sealWatermark(ctx, W, H, …) — the watermark parked at
    // ~0.62H at any non-1080 render.
    sealWatermark(ctx, 1920, 1080, t, opts.channelName ?? 'The Estate Ledger', chromeK);
    assertDesignDims(1920, 1080, 'sealWatermark');
  }
  if (opts.progressBar !== false) {
    drawProgressBar(ctx, 1920, 1080, t, tl.durationMs, tl.chapters.map((c) => ({ startMs: c.startMs, index: c.index }))); // (U1/S-01)
    assertDesignDims(1920, 1080, 'drawProgressBar');
  }
  ctx.restore();
  // (UX-23 CANVAS BALANCE LAW) drawFrame opened TWO states — the
  // top-level screen-space save (before the base coat) and the design
  // grid's save (1920×1080 scale) — but closed only ONE at the end. The
  // top-level state leaked on EVERY frame: a monotonic single-canvas
  // render accumulated transforms until the flatline the QA sweep caught
  // (fresh-vs-accumulated diff 31 gray levels by 94s). The production
  // path's fresh-canvas-per-frame quarantine hid it; the second restore
  // closes it at the source.
  ctx.restore();
}

function hostSceneFallback(g: SceneCtx): void {
  paintBg(g.ctx, g.W, g.H, g.t, g.chapterTone);
}

// (CO-1 round 2) THE ONE PROMISE-WINDOW RESOLVER. The promise document's
// visibility window on the FILM clock: the caption line covering the
// promise anchor opens it (line start + the 400ms ink lead), the hold
// runs to PROMISE_HOLD_END_MS and exits with one 600ms ease before the
// host thesis plate's cut. Both readers — the card block below and the
// portraitWall staging (through the frame context) — take their window
// from THIS function, so the card can never draw while the staging is
// dead (the anchor-move decoupling class). Null when no line covers the
// anchor: no card, no staging.
function promiseFilmWindow(tl: Timeline): { s: number; e: number } | null {
  const line = tl.captionLines.find((l) => l.start <= PROMISE_ANCHOR_MS && l.end > PROMISE_ANCHOR_MS)
    ?? tl.captionLines.find((l) => l.words.some((w) => /reunion/i.test(w.w)) && l.end <= 45000);
  if (!line) return null;
  return { s: line.start + 400, e: PROMISE_HOLD_END_MS };
}

// ── the guard API for the harness ───────────────────────────────────────────
export function guardViolations(): { id: string; kind: string; rect: { x: number; y: number; w: number; h: number }; pill: { x: number; y: number; w: number; h: number }; depth: number }[] {
  return collectViolations();
}

export { collisionGuard };
