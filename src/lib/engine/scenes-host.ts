/**
 * scenes-host.ts — the host register: the Counselor on his stage.
 *
 * hostScene — the editorial composition: figure at the left third
 * (staged on a warm pool of lamplight), the serif headline block filling
 * the right two-thirds. Blocking walks between three stage blocks per
 * sentence; gestures are sentence-keyed; the face enlarges on reactions.
 *
 * duoCounsel — the two-figure scenes (the deferred conversation, the
 * roles, the speed argument), the skeptic, the leave.
 *
 * commentPrompt / endScreen — the engagement plates.
 */

import { clamp01, easeOutExpo, easeOutCubic, easeInOutCubic, hashStr, lerp, drift, wrapWords } from './easing';
import {
  PALETTE, rgba, setFont, fitText, roundRect, drawSeal, estateCard, chip,
  paintBg, scenePlate, glowPool, FONT_DISPLAY, FONT_UI, TYPE_FLOOR, LABEL_FLOOR,
  deskEdgeY, plateFootprint, CAPTION_ZONE_TOP, PANEL_INK, drawSpaced } from './theme';
import { goldMotes, subjectHalo, drawRule, impactRing, sealRing, cadencePulse, microShake } from './effects';
import { SceneCtx } from './scene-context';
import { registerFigureArea, scaleForFigureArea } from './composition';
import { registerText } from './collision';
import { speakerIsSecond, activeRow } from './narration';
import { POSES, poseAt, blendPose, walkIn, type Pose } from './stickman';
import { accentPulse } from './stickman';
import { sentenceTake } from './stickman';
import { drawStickmanV3, figureHeadRegistry } from './stickman-v3';

// the blocking set — three stage blocks the host walks between. (A8)
// The blocks sit close enough to the headline column that the host's
// near hand REACHES the copy — the far block's shoulder sits ~300px from
// the hero rect, inside the reach+lean envelope, so "engage the
// headline" lands ON the type instead of hovering short of it.
const BLOCKS = [0.285, 0.345, 0.405];
/** the block-to-block move: walk (or tween) the gap in this window (B3)
 *  (U5 MOTION PASS) 800ms — the largest block gap (0.12W) walks at the
 *  boardroom cap 0.29 px/ms in 794ms, so the stride never sprints */
const BLOCK_MOVE_MS = 800;


// (FRAME-AUDIT FLAW-09) THE DAMPED HEAD ANCHOR. The speech-tail arcs
// anchored to the head's LIVE registry — every word-strike bob shook the
// arc's seat. Per-tag low-pass state: the anchor chases the live head at
// ~0.2/frame (≈180ms time constant at 30fps), so 100–200ms strike spikes
// flatten while the slow breathing sway still reads. One entry per drawn
// figure tag; the renderer is frame-stateless, this is the one exception
// (the same pattern director.ts uses for its group cache).
const headAnchorDamp = new Map<string, { x: number; y: number; r: number; init: boolean }>();
function dampHeadAnchor(tag: string, live: { x: number; y: number; r: number } | undefined): { x: number; y: number; r: number } | undefined {
  if (!live) return undefined;
  // (BUG-01 / SCENE-LOCAL STATE) the damped anchor is PER-SCENE state: the
  // tag now carries the beat's scene key (callers pass
  // `${sceneKey}:register`), so a new beat's tail initializes from THIS
  // frame's head — the chevron can never travel in from the previous
  // scene's head position for ~0.5s after a hard cut.
  let s = headAnchorDamp.get(tag);
  if (!s || !s.init) { s = { ...live, init: true }; headAnchorDamp.set(tag, s); return { x: s.x, y: s.y, r: s.r }; }
  const k = 0.2;
  s.x += (live.x - s.x) * k;
  s.y += (live.y - s.y) * k;
  s.r += (live.r - s.r) * k;
  return { x: s.x, y: s.y, r: s.r };
}

/** (C1/E5) THE BOTTOM-BAND LAW: the caption pill owns the band below
 *  0.85H; the stage ground sits at 0.80H so every figure's feet and
 *  shoes stay above the karaoke pill with real air. Every host-family
 *  scene reads this one constant — no per-scene ground lines.
 *
 *  (P0.6) THE DESK LAW — RESOLVED, OPTION (a). The presenter stages at
 *  THE DESK'S FAR EDGE: the VISIBLE ground is the gold edge (0.66H);
 *  the rig draws at the footwell (edge + 0.046H) so the stride lifts,
 *  the shoe extents and the floor shadow stay sunk below the desk
 *  plane, which the rig's own footwell pass repaints over the legs —
 *  FEET HIDDEN BY DESIGN, hands working ON the gold edge via contact.
 *  The banker owns his desk; the desk never bisects the content (the
 *  $100M card bottoms lift to 0.64H, clear of the edge line).
 *
 *  (UPG-1 / SIGNATURE-SILHOUETTE) FEET ON THE WALNUT. The footwell law
 *  erased the presenter's legs in nearly every beat of the film — the
 *  market's premium stick-man channels keep the FULL body on screen
 *  because legs + shoes carry weight, stance and the walk. The stage
 *  ground now plants the shoes ON the desk's walnut surface, a hair
 *  above the gold edge: the legs read from hem to shoe at every rig,
 *  the desk's gold edge still reads as the surface line in front of
 *  the shoes, and the rig's own footwell pass never triggers (the
 *  ground sits ABOVE its 0.66H+24 gate). Hands still rest ON the edge
 *  — the lean now has a floor under it. */
export function stageGroundY(H: number): number {
  return deskEdgeY(H) - H * 0.012;
}

function hostGroundY(H: number): number {
  return stageGroundY(H);
}

/** The host's rig scale: makes the figure own the host-family floor.
 *  (P0.6) at the desk-edge ground the rig sits at 2.72 — the hair crest
 *  keeps ~0.15H of air under the room rail, and the figure + gestures
 *  still clear the 8.5% host area floor. */
const HOST_RIG = 2.72;

/**
 * (FRAME-AUDIT U2 / FLAW-06) THE HAND LAW — the palm NEVER parks on type.
 * edgeTarget resolves a presenter's engage target to the MARGIN STRIP
 * beside the plate's near edge: the contact rect is the margin, not the
 * text, so the clearance clamp can never seat the hand ON a glyph, and
 * when the arm cannot reach, the hand hovers just off the edge —
 * presenting, not covering. `pad` is the air between the palm's seat and
 * the plate's edge (28px keeps the drawn palm clear of the type).
 */
export function edgeTarget(
  p: { x: number; y: number; w: number; h: number },
  fromX: number, pad = 28
): { x: number; y: number; w: number; h: number; hand: 'palm' } {
  const near = fromX < p.x + p.w / 2 ? p.x - pad : p.x + p.w + pad;
  return { x: near, y: p.y + p.h * 0.30, w: pad, h: p.h * 0.42, hand: 'palm' as const };
}

function drawHost(
  g: SceneCtx,
  cx: number,
  opts: {
    pose: Pose; faceScale?: number; prop?: 'document' | 'pen'; talking?: boolean;
    walkPhase?: number; landAt?: number;
    pointAt?: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' };
  }
): void {
  const { ctx, W, H, t } = g;
  const groundY = hostGroundY(H);
  drawStickmanV3(ctx, cx, groundY, HOST_RIG, t, {
    pose: opts.pose,
    talk: opts.talking ? 1 : 0,
    wordTimes: g.gWordTimes,
    wordTexts: g.wordTexts,
    beatT: t,
    faceScale: opts.faceScale ?? 1,
    prop: opts.prop,
    subject: true,
    figureTag: 'host',
    shadow: 0.5,
    walkPhase: opts.walkPhase,
    landAt: opts.landAt,
    pointAt: opts.pointAt,
  });
  void W;
}

/**
 * hostScene — the editorial host beat. The layout: the host on the left
 * third, the headline block on the right two-thirds (kicker chip, serif
 * headline with the last line in gold, hairline rule, sub copy).
 */
export function hostScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const s = g.s;
  const headline = (s.headline as string) ?? 'The estate.\nGoverned.';
  const sub = (s.sub as string) ?? '';
  const kicker = (s.kicker as string) ?? 'THE ESTATE LEDGER';
  const gesture = (s.gesture as string) ?? 'counsel';

  // the room
  paintBg(ctx, W, H, t, g.chapterTone);
  // (H10) THE HOST'S WALL DRESSES PER CHAPTER — the register B31 built.
  // The host seat hardcoded 'estate', so all nine chapters hung the same
  // engraved founder-bust plate: a default-avatar prop on the film's
  // most-used scene type. The plate family + seed now derive from the
  // CHAPTER, so each act hangs its own art (estate → heirs → ledger …)
  // and the seed keys to the scene so the hang never repeats inside an
  // act.
  // (S16 FIX) ch0 hangs the ESTATE wall plate — the same family the cold
  // open establishes. The old 'ledger' seat put a ledger wall behind the
  // reunion host: two different rooms for one chapter.
  // (U12) THE TWO IDENTITY SYSTEMS AGREE. The host plate table hung a
  // grafted "heirs" tree behind Act I's statistics host (ch1) and a
  // ledger plate behind Act VII's skeptic chapter (ch7) — contradicting
  // the chapter family table (ch1 = ledger, ch7 = court) the data scenes
  // key to. The two entries now match it: one wall grammar per chapter.
  const HOST_PLATE_FAMILIES = ['estate', 'ledger', 'case', 'heirs', 'system', 'court', 'heirs', 'court', 'heirs'];
  const hostFamily = HOST_PLATE_FAMILIES[Math.min(g.chapterIdx, HOST_PLATE_FAMILIES.length - 1)] ?? 'estate';
  scenePlate(ctx, W, H, g.chapterTone, 1, hostFamily as any, { seed: String(`${g.chapterIdx}-${g.beat.scene.sceneKey ?? 'host'}`) });
  // the host's stage light
  subjectHalo(ctx, W * 0.30, H * 0.42, W * 0.20, 1);
  // the faint editorial column rules
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.ivory, 0.05);
  ctx.lineWidth = 1.4;
  [0.36, 0.5].forEach((u) => {
    ctx.beginPath();
    ctx.moveTo(W * u, H * 0.16);
    ctx.lineTo(W * u, H * 0.82);
    ctx.stroke();
  });
  ctx.restore();

  // ── the host — blocking between the sentence blocks (B3) ──
  // The old cut teleported: a new sentence hashed to a new block and
  // hx snapped 80-250px in one frame, mid-scene, on screen. Now the
  // change is staged: the host WALKS the gap (stride phase consumed by
  // the rig, B2) or tweens a short step with easeInOutCubic, and lands
  // with the body's squash (B5).
  const entry = (s.entrance as string) ?? undefined;
  const blockIdx = g.sentenceId
    ? Math.floor(hashStr(g.sentenceId) * BLOCKS.length) % BLOCKS.length
    : 1;
  const prevIdx = g.prevSentenceId
    ? Math.floor(hashStr(g.prevSentenceId) * BLOCKS.length) % BLOCKS.length
    : blockIdx;
  const targetX = W * BLOCKS[blockIdx];
  const prevX = W * BLOCKS[prevIdx];
  let hx = targetX;
  let walkPhase: number | undefined;
  let landAt: number | undefined;
  if (entry === 'walk') {
    // (B24) the landing gates on the walk's OWN clock (walkMs)
    // (U5 MOTION PASS) the entry walk runs at the boardroom cap
    const entryWalkMs = Math.max(1500, Math.ceil((targetX - W * 0.08) / 0.29));
    const w = walkIn(W * 0.08, targetX, t, entryWalkMs);
    if (t < w.walkMs) {
      hx = w.x;
      walkPhase = w.phase;
    } else if (t < w.walkMs + 240) {
      // the entrance lands: body squash + knee fold (B5)
      landAt = t - w.walkMs;
    }
  } else if (blockIdx !== prevIdx) {
    const sT = g.sentenceT ?? BLOCK_MOVE_MS + 1;
    const gap = Math.abs(targetX - prevX);
    if (sT < BLOCK_MOVE_MS) {
      if (gap > 60) {
        // walk the gap — the stride, not the slide
        const w = walkIn(prevX, targetX, sT, BLOCK_MOVE_MS);
        hx = w.x;
        walkPhase = w.phase;
      } else {
        hx = lerp(prevX, targetX, easeInOutCubic(clamp01(sT / BLOCK_MOVE_MS)));
      }
    } else if (sT < BLOCK_MOVE_MS + 240) {
      // arrived: the land-squash window (B5)
      landAt = sT - BLOCK_MOVE_MS;
    }
  }
  const pose = poseAt(t + 200, {
    gesture: walkPhase !== undefined ? 'walkPose' : gesture,
    speaking: g.speaking,
    sentenceId: g.sentenceId,
    prevSentenceId: g.prevSentenceId,
    sentenceT: g.sentenceT,
    wordTimes: g.gWordTimes,
    pointBias: 'right',
  });
  // (A6 FIX) THE FACE-REACTION SYSTEM IS ON. The old line multiplied the
  // whole envelope by 0 — the headline promise "the face enlarges on
  // reactions" never rendered. The face now leans in on CONTENT beats:
  // when the words around the current frame carry a number (%/$/digit),
  // the feature frame pops 16% with a per-word accent pulse, keyed to the
  // same BEAT-LOCAL word clocks the gestures use (g.t is beat-local; the
  // first cut mixed it with the group-local gWordTimes and the pulses
  // never fired).
  const actIsNumeric = /\d|%|\$/.test(g.wordTexts.join(' '));
  const facePop = actIsNumeric
    ? 0.16 * accentPulse(g.t, g.wordTimes)
    : 0;
  // ── (B1) the host ENGAGES the headline: when the gesture is
  // presentational the near hand takes the block — point at the
  // headline, present the copy. The API existed; nothing called it.
  // (FIX-F18 → FRAME-AUDIT U2/FLAW-06) THE PALM PRESSES THE MARGIN, NOT
  // THE TYPE. FIX-F18's 16px column still let the clearance clamp seat
  // the drawn palm ON the serif glyphs (the palm is ~30px wide at the
  // host rig — wider than the strip — and at 1:08 the mitt covered the
  // first letters of "that never happened."). U2's edgeTarget is the
  // full law: the contact rect is the 28px MARGIN BESIDE the headline
  // plate, the clamp resolves inside THAT, and the glyphs are untouchable
  // on every host beat (1:08 / 2:24 / 5:44 / 9:21 in the old cut).
  const presentational = pose.rHand === 'point' || pose.rHand === 'palm'
    || pose.lHand === 'point' || pose.lHand === 'palm';
  const pointAt = presentational && walkPhase === undefined
    ? edgeTarget({ x: W * 0.475, y: H * 0.24, w: W * 0.44, h: H * 0.42 }, hx)
    : undefined;
  drawHost(g, hx, { pose, faceScale: 1 + facePop, talking: g.speaking, walkPhase, landAt, pointAt });

  // ── the type block — the right two-thirds ──
  const tx = W * 0.475;
  const tw = W * 0.44;
  // (UX-6b / F4 THE HOST REGISTER NEVER OPENS ON A DARK ROOM) the block
  // faded in from a 0.3 base alpha — the first ~1.5s of EVERY host beat
  // was the dimmest stretch in the film (QA sweep flagged 40-46s /
  // 56-72s; an opening that reads "nothing here yet" is a scroll cue).
  // The block now cuts in at 0.55 and the kicker chip is PRE-SEATED with
  // its own fast reveal, so the frame always carries a readable anchor.
  const inP = 0.55 + 0.45 * clamp01((t - 150) / 700); // (C2) cut in WITH content
  // (UX-6b) the pre-seated kicker chip — readable from frame 0
  ctx.save();
  ctx.globalAlpha = Math.max(inP, clamp01(t / 220));
  chip(ctx, tx, H * 0.148, kicker, { tone: 'gold', size: 28 });
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = inP;
  ctx.translate(0, (1 - easeOutExpo(clamp01((t - 150) / 700))) * 22);
  // the headline — engraved serif, last line gold
  const lines = headline.split('\n');
  let hSize = 96;
  for (const ln of lines) hSize = Math.min(hSize, fitText(ctx, ln, tw, FONT_DISPLAY, 100, 600));
  hSize = Math.max(hSize, TYPE_FLOOR + 12);
  setFont(ctx, FONT_DISPLAY, hSize, 600);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  lines.forEach((ln, i) => {
    const pop = clamp01((t - 220 - i * 140) / 620);
    ctx.save();
    ctx.globalAlpha = inP * pop;
    ctx.fillStyle = i === lines.length - 1 ? PALETTE.goldDisplay : PALETTE.ivory;
    ctx.fillText(ln, tx, H * 0.30 + i * hSize * 1.16);
    ctx.restore();
  });
  // the hairline rule
  drawRule(ctx, tx + W * 0.07, H * 0.30 + lines.length * hSize * 1.16 - hSize * 0.24, W * 0.1, 0.7);
  // the sub — word-wrapped to the column
  // (SC-02 / THE SUB PRE-SEATS WITH THE CUT) the sub drew inside the
  // block's own 0.55→1.0 fade — on some host cuts the right column read
  // half-occupied for ~1s (the post-cut blank corner is a scroll cue).
  // The thesis line now pre-seats like the kicker chip: readable alpha
  // from the cut's first frame, settling with the block's ease.
  ctx.globalAlpha = Math.max(inP, clamp01(t / 220));
  setFont(ctx, FONT_UI, Math.max(36, TYPE_FLOOR - 4), 500);
  ctx.fillStyle = rgba(PALETTE.ivory, 0.95);
  const subY0 = H * 0.30 + lines.length * hSize * 1.16 + 40;
  const wrapped = sub
    ? sub.split('\n').flatMap((para) => {
        const words = para.split(' ');
        const rows: string[] = [];
        let cur = '';
        for (const w of words) {
          const trial = cur ? `${cur} ${w}` : w;
          if (ctx.measureText(trial).width > tw && cur) { rows.push(cur); cur = w; }
          else cur = trial;
        }
        if (cur) rows.push(cur);
        return rows;
      })
    : [];
  // (UPG-V8) THE SUB STOPS ABOVE THE CAPTION BAND. The wrap had no row
  // cap: a long thesis sub under three headline lines reached ~922px —
  // inside the pill's reserved band (CAPTION_ZONE_TOP = 800) — and the
  // caption printed over the copy. The wrap now ends above the band.
  const maxRows = Math.max(1, Math.floor((CAPTION_ZONE_TOP - subY0 - 24) / 42));
  wrapped.slice(0, maxRows).forEach((ln, i) => {
    ctx.fillText(ln, tx, subY0 + i * 42);
  });
  ctx.restore();

  goldMotes(ctx, W, H, t, 0.8);
}

/**
 * duoCounsel — the two-figure beats. Modes:
 *   defer     — the founder and the heir, the conversation deferred
 *   roles     — owner vs manager
 *   speed     — the founder's edge vs the committee
 *   leave     — the heir walks out of the charade
 *   definition — Rockefeller vs the pile
 */
export function duoCounselScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  const s = g.s;
  const mode = (s.mode as string) ?? 'roles';
  const caption = (s.caption as string) ?? '';
  const groundY = stageGroundY(H); // (C1) above the caption band
  const talking = g.speaking;

  paintBg(ctx, W, H, t, g.chapterTone);
  scenePlate(ctx, W, H, g.chapterTone, 1, 'heirs', { seed: String(g.beat.scene.sceneKey ?? 'heirs') });

  const poseHost = poseAt(t + 400, {
    // (A2) once the document has crossed the table, the founder's hands
    // come back to HIMSELF — the weigh beat — instead of an arm reaching
    // into the space between the two figures for a target it cannot
    // touch. Before the hand-off, counsel drives the conversation.
    gesture: mode === 'defer' && t >= 3400 ? 'weigh' : 'counsel',
    speaking: talking, sentenceId: g.sentenceId, wordTimes: g.gWordTimes,
  });
  let poseB: Pose = POSES.neutral;
  let bWalk: { x: number; phase?: number } | null = null;
  // (A2) the second figure steps CLOSE to the table plane: at 0.62W the
  // near shoulder sits ~285px from the founder's hand-off lane and ~285px
  // from the jab target — inside the reach+lean envelope, so the heir's
  // point and the skeptic's jab LAND instead of parking short of a
  // target they cannot touch.
  const heirRig = 2.75;
  const heirX = W * 0.62;
  // the casting (B4): the scene's second figure is a CHARACTER, not a
  // clone — the Heir in the softer brass register, the Skeptic cut steel
  // with rolled sleeves. One man talking to his mirror is a placeholder.
  let secondVariant: 'heir' | 'skeptic' = 'skeptic';
  let secondPoint: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' } | undefined;
  if (mode === 'defer') {
    poseB = POSES.leanIn;
    secondVariant = 'heir';
    // the Heir leans in — and (SC-12b) the POINT waits for the document:
    // the old static rect (0.30W) sat ~490px from his shoulder — past the
    // arm's ~260px envelope — so the pointing arm parked visibly short of
    // the document for the whole crossing. The lean-in IS the
    // anticipation; the pointing arm fires only when the document is
    // inside his reach (handoffP ≥ 0.38, his own grip seat) and tracks
    // the LIVE document position.
  } else if (mode === 'roles') {
    poseB = poseAt(t + 1000, { gesture: 'presentL', speaking: false });
    secondVariant = 'skeptic';
    // the Skeptic jabs at the founder while making the owner/manager case
    // (S46 FIX) THE JAB LANDS SHORT OF THE FOUNDER'S HAND LANE. The old
    // target (0.40W) sat ~20px from the founder's cycle-gesture reach —
    // two hands meeting in mid-air between the figures. The jab rect
    // seats at 0.43W: a jab INTO the gap between them, never a touch.
    secondPoint = { x: W * 0.43, y: H * 0.30, w: W * 0.055, h: H * 0.42, hand: 'point' };
  } else if (mode === 'speed') {
    poseB = POSES.weigh;
    secondVariant = 'skeptic';
  } else if (mode === 'definition') {
    poseB = POSES.shrug;
    secondVariant = 'heir';
  } else if (mode === 'leave') {
    // (UX-22 / F25 THE EXIT LANDS THE POINT, v2 — panel round 3) the
    // walk-out still crossed the right frame edge mid-stride — the
    // emotional beat of Act VI ended with a cropped body edge. The exit
    // now targets a VISIBLE STOP inside the frame: the heir walks the
    // 4700ms pace to 0.88W — his own column, clear of the founder — and
    // lands with the body's stop-squash on screen. The beat ends on the
    // heir's face, not on a cropped shoe.
    const w = walkIn(W * 0.66, W * 0.88, t, 4700);
    bWalk = w;
    secondVariant = 'heir';
  }

  // (U5) THE CALLED-BACK BEAT. On the beat's twist line (the last
  // sentence's onset) the LISTENER TURNS and starts to walk away — then
  // is called back before the beat ends. The duo's 35s holds stop being
  // two men standing: the staging itself carries the conversation's
  // turn. Built from the existing walkIn primitive — no new rig code —
  // and the leave mode keeps its own full exit. (guard) the arc needs
  // ~4.3s of runway: on short beats (U3's split groups) the walk keys to
  // the latest onset that leaves the full arc room, else it stays off.
  let heirAway = false;
  if ((mode === 'roles' || mode === 'speed' || mode === 'definition') && !bWalk) {
    const onsets = g.sentenceOnsets ?? [];
    const beatDur = d ?? 20000;
    const ARC = 4300;
    let twist = -1;
    for (let i = onsets.length - 1; i >= 0; i--) {
      if (beatDur - onsets[i] >= ARC) { twist = onsets[i]; break; }
    }
    if (twist < 0 && beatDur >= ARC) twist = beatDur - ARC;
    if (twist >= 0) {
      const awayDur = 1500, holdDur = 900, backDur = 1600;
      const tSince = t - twist;
      if (tSince > 0 && tSince < awayDur) {
        const w = walkIn(W * 0.62, W * 0.705, tSince, awayDur);
        bWalk = { x: w.x, phase: w.phase };
        heirAway = true;
      } else if (tSince >= awayDur && tSince < awayDur + holdDur) {
        bWalk = { x: W * 0.705 };
        heirAway = true;
      } else if (tSince >= awayDur + holdDur && tSince < awayDur + holdDur + backDur) {
        const w = walkIn(W * 0.705, W * 0.62, tSince - awayDur - holdDur, backDur);
        bWalk = { x: w.x, phase: w.phase };
      }
    }
  }
  // the second figure is mid-departure — the speech furniture gates on it
  const secondMoving = !!bWalk && (heirAway || mode === 'leave');

  // (3.1) the hand-across timing — the document travels across the table
  // plane from the founder's reach to the heir's, at their hand height.
  // (audit B14) BOTH hands hold the OBJECT through the exchange: the
  // founder's palm grips the document's near edge, the heir's grips its
  // far edge, 52px apart ON the 120px document — the film's one
  // two-character emotional beat is a hand-off, not two arms fighting
  // over nothing (frame 32). The exchange windows overlap 0.38–0.62 so
  // the object is never unheld.
  const handoffP = easeInOutCubic(clamp01((t - 2400) / 1000));
  const handoffDocX = lerp(W * 0.285 + 150, W * 0.62 - 150, handoffP);
  const handoffDocY = groundY - H * 0.30 - Math.sin(Math.PI * handoffP) * 18;

  // (FIG-06 / THE PAGE TURN) once the heir HOLDS the constitution
  // (handoffP ≥ 0.62) he LEAFS it — one page-turn sweep on the near arm,
  // 900ms: the film's central emotional prop gets read, not just held.
  const leafK = mode === 'defer' && handoffP >= 0.62
    ? Math.sin(clamp01((t - (2400 + 620)) / 900) * Math.PI)
    : 0;
  if (leafK > 0.01) {
    poseB = blendPose(poseB, POSES.leaf, leafK * 0.85);
  }

  // ── (C5) the speaker cue — dialogue is STAGED, not laid out. The
  // caption card grows a gold tail to the figure who owns the line, the
  // speaker steps forward (rig ×1.035) under a stronger lamp, and the
  // listener settles 4% darker. The floor alternates with the sentences
  // (narration.speakerIsSecond), so the conversation breathes and the
  // viewer always knows WHO is talking — the duo's most human beats stop
  // being two cut-outs flanking a PowerPoint box.
  const speaker2 = speakerIsSecond(g, mode);
  // (P0.6) the duo rigs sit a step under the solo host rig: the speaker
  // step-forward and the desk staging must clear the top-band caption
  // plate (the plate's foot sits at 0.18H — the speaker's hair crest
  // keeps ~35px of air under it at the desk edge ground).
  // (UPG-1 COMPANION) with the feet now planted ON the walnut (ground
  // raised 0.046H → −0.012H), the duo crests ride 63px higher — the
  // rigs step down ~4.5% so the raised crest keeps its air under the
  // caption plate (guard: duo-caption depth 13px at 456.8s → 0).
  // (FIG-07 companion) the raised motion floor bobs the crest ±6.4px — the
  // duo rigs give the caption plate another hair of air.
  const hostRig = 2.62 * (speaker2 ? 1.0 : 1.035);
  const heirRigFinal = 2.59 * (speaker2 ? 1.035 : 1.0);

  // the host — near, key-lit
  subjectHalo(ctx, W * 0.30, H * 0.44, W * 0.2, speaker2 ? 0.8 : 1.25);
  drawStickmanV3(ctx, W * 0.285, groundY, hostRig, t, {
    pose: poseHost,
    talk: talking && !speaker2 ? 1 : 0,
    wordTimes: g.gWordTimes,
    wordTexts: g.wordTexts,
    beatT: t,
    subject: true,
    figureTag: 'host',
    subjectGroup: 'duo',
    alpha: speaker2 ? 0.9 : 1,
    prop: mode === 'defer' && t < 2400 ? 'document' : undefined,
    // (B14) the founder CARRIES the document across — his palm grips
    // the document's near edge (ON the object), releasing only after the
    // heir's grip is seated. Before the hand-off his hand RESTS ON the
    // desk edge (the banker at his desk — no arm reaching into void).
    // (P0.6) the desk-edge rests sit a hand-clearance ABOVE the gold
    // edge: the palm lies ON the desk's far edge, fingertips kissing it.
    // (U9) THE WEIGH POSE DOCKS AT THE CHIN. POSES.weigh raises the
    // pinch beside the face a head-width short of the jaw — a salute,
    // not "hand to chin weighing" (S10, duoCounsel defer at 472.8s full
    // cut). Once the hand-off clears, the pinch hand docks ON the TRUE
    // drawn jaw from the head registry (the same source the speech-cue
    // arcs already read): the pose name, the narration register and the
    // screen finally agree. Registry lags one frame at the pose switch —
    // the figure is static in weigh, so the dock lands exact.
    contact: mode === 'defer'
      ? (t >= 2400 && handoffP < 0.62
          ? { x: handoffDocX - 26, y: handoffDocY, hand: 'palm', bend: 1 }
          : t < 2400
            ? { x: W * 0.285 + 30 * hostRig, y: deskEdgeY(H) - 10, hand: 'palm', bend: 1 }
            : { dock: 'chin' as const, hand: 'pinch', bend: 1 as const, closeBend: true })
      : mode === 'leave'
        // (B14) in leave the founder's hand stays ON the desk — the
        // walking heir's swing can never overlap it (frame 33: two hands
        // meeting at one point over nothing)
        ? { x: W * 0.285 + 30 * hostRig, y: deskEdgeY(H) - 10, hand: 'palm', bend: 1 }
        : undefined,
  });
  // the second figure — the Heir / the Skeptic, in THEIR material.
  // (3.1) the two figures FACE EACH OTHER: flip mirrors the second
  // figure's blocking toward the host (except the leave walk-out), and
  // the head's look-at chain turns the face toward its own target.
  // (UPG-F27 / R10f) THE PAYOFF REACHES THE LISTENER'S FACE: on the
  // beat's final sentence onset the non-speaking figure blends toward
  // the shock pose for ~900ms — the expressive range the rig codes but
  // no scene ever routed. Pure in (t, sentenceT); scrub-safe.
  const lastOnset = g.sentenceOnsets && g.sentenceOnsets.length ? g.sentenceOnsets[g.sentenceOnsets.length - 1] : -1;
  const payoffK = lastOnset >= 0 && g.sentenceT !== undefined && g.sentenceT >= lastOnset && g.sentenceT < lastOnset + 900 && !speaker2
    ? easeOutCubic(clamp01((g.sentenceT - lastOnset) / 900)) * 0.75
    : 0;
  const heirPoseFinal = payoffK > 0.01
    ? blendPose(bWalk ? POSES.walkPose : poseB, POSES.shock, payoffK)
    : (bWalk ? POSES.walkPose : poseB);
  drawStickmanV3(ctx, bWalk ? bWalk.x : heirX, groundY, heirRigFinal, t + 600, {
    pose: heirPoseFinal,
    walkPhase: bWalk?.phase,
    variant: secondVariant,
    subject: true,
    figureTag: 'second',
    subjectGroup: 'duo',
    alpha: speaker2 ? 1 : 0.9,
    shadow: 0.38,
    flip: heirAway ? false : (mode !== 'leave' || bWalk === null),
    // (B14) the heir RECEIVES the document — his palm grips the far edge
    // (ON the object) as it arrives, overlapping the founder's hold
    // through the 0.38–0.62 exchange window
    contact: mode === 'defer' && t >= 2400 && handoffP >= 0.38
      ? { x: handoffDocX + 26, y: handoffDocY, hand: 'palm', bend: -1 }
      : undefined,
    pointAt: bWalk
      ? undefined
      : mode === 'defer' && t >= 2400 && handoffP >= 0.38
        ? { x: handoffDocX - 30, y: handoffDocY - 50, w: 60, h: 100, hand: 'point' } // (SC-12b) tracks the LIVE document, inside reach
        : secondPoint,
  });
  // ── (C5) the speaker's voice marks — three animated gold arcs beside
  // the active speaker's MOUTH: (audit B15) the old seat guessed the head
  // position from a height formula and clipped the hair crest — the
  // anchors now read the figure's TRUE drawn head (the head registry),
  // so the arcs sit at cheek height, outside the face's silhouette,
  // fanning AWAY from the head at every pose and look-at. Drawn AFTER
  // the figures so they read over the halo.
  if (!secondMoving || !speaker2) {
    const head = figureHeadRegistry.get(speaker2 ? 'second' : 'host');
    const side = speaker2 ? -1 : 1;
    const ax = head ? head.x + side * (head.r * 1.12 + 6) : (speaker2 ? heirX : W * 0.285) + side * 46;
    const ay = head ? head.y + head.r * 0.32 : groundY - 234 * (speaker2 ? heirRigFinal : hostRig) * 0.795;
    const marks = talking ? (t / 260) % 3 : -1;
    ctx.save();
    ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.9);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const on = marks >= 0 && i < 1 + Math.floor(marks);
      ctx.globalAlpha = on ? 0.95 : 0.22;
      ctx.lineWidth = 3.4;
      const r0 = 10 + i * 9;
      ctx.beginPath();
      ctx.arc(ax, ay, r0, -0.7 * side + (side < 0 ? Math.PI : 0), (0.25 - i * 0.16) * side + (side < 0 ? Math.PI : 0), side < 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  // (3.1) the hand-across document — slides from the founder's reach to
  // the heir's between the two figures, an arc on the table plane. The
  // doc is a HELD PROP (both palms grip it through the exchange) — not
  // registered content: the guard protects information, not props.
  // (UPGRADE-R9 / FIX-F07) THE GRIP IS DRAWN ON THE PROP. The palms are
  // contact targets 26px inside the edges, but the mitt is smaller than
  // the 120px prop — mid-transfer the document read as floating between
  // two thin gold strokes. Wherever a palm owns an edge, the prop now
  // carries a second contact knuckle line ON that edge (two ink lines,
  // not one): the grip read is drawn where the eye looks — at the object.
  if (mode === 'defer' && t >= 2400) {
    // (UPG-8 / THE DOCUMENT BECOMES A PROP) the blank white rectangle with
    // three faint lines is gone: the film's central emotional prop now
    // carries the film's own material law — the ivory estate card at 150%
    // of the old size so the grip reads, corner ticks, the engraved
    // heading and the wax seal dot. The grip knuckle lines carry over.
    const dw = 180;
    const dh = 126;
    ctx.save();
    ctx.translate(handoffDocX, handoffDocY);
    ctx.rotate(-0.05 + Math.sin(Math.PI * handoffP) * -0.10);
    estateCard(ctx, -dw / 2, -dh / 2, dw, dh, { tone: 'gold', tick: 0.8, shadow: 0 });
    // (UPG-8 v2) the engraving draws RAW — the 40px type floor would blow a
    // 15px prop heading into a 32px slab twice the card's width. The
    // heading is a prop engraving, not reading copy: the raw sizes keep it
    // INSIDE the card, one line each, no overlap.
    ctx.fillStyle = PANEL_INK.bronze;
    setFont(ctx, FONT_UI, 13, 800, 'doc-prop-head', { raw: true });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawSpaced(ctx, 'THE FAMILY CONSTITUTION', 0, -dh / 2 + 22, 0.5, 'center');
    setFont(ctx, FONT_UI, 10, 600, 'doc-prop-sub', { raw: true });
    ctx.fillStyle = rgba(PANEL_INK.bronze, 0.75);
    drawSpaced(ctx, 'DRAFT 1 \u00b7 FOR THE FAMILY TO SIGN', 0, -dh / 2 + 40, 0.3, 'center');
    // the engraved ledger lines the heir is about to read
    ctx.strokeStyle = rgba('#3D4C68', 0.5);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-dw * 0.3, -dh * 0.08 + i * dh * 0.22);
      ctx.lineTo(dw * 0.3, -dh * 0.08 + i * dh * 0.22);
      ctx.stroke();
    }
    drawSeal(ctx, dw / 2 - 20, dh / 2 - 20, 11, 0.85); // the wax seal
    // the founder's grip — knuckle lines on the doc's left edge while
    // his palm owns it (until the exchange window opens)
    if (handoffP < 0.62) {
      ctx.strokeStyle = rgba('#B98F2E', 0.9);
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      for (const ky of [-dh * 0.16, dh * 0.08]) {
        ctx.beginPath();
        ctx.moveTo(-dw / 2 - 7, ky - 5);
        ctx.lineTo(-dw / 2 + 9, ky - 1);
        ctx.stroke();
      }
    }
    // the heir's grip — knuckle lines on the doc's right edge once his
    // hand seats (the exchange window opens at 0.38)
    if (handoffP >= 0.38) {
      ctx.strokeStyle = rgba('#B98F2E', 0.9);
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      for (const ky of [-dh * 0.16, dh * 0.08]) {
        ctx.beginPath();
        ctx.moveTo(dw / 2 + 7, ky + 3);
        ctx.lineTo(dw / 2 - 9, ky - 1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // the caption plate — (B13) TWO-LINE capacity with word-wrap. (A6) the
  // plate sits in the top band with clear air. (C5) the card now carries
  // a SPEECH TAIL: a gold curved hairline from the card's foot to a
  // chevron above the active speaker's head — the line is OWNED, not
  // floating between two men like a layout textbox.
  if (caption) {
    ctx.save();
    const inP = clamp01((t - 350) / 600);
    ctx.globalAlpha = inP;
    const cw = W * 0.46;
    const ch = H * 0.128;
    const cx = W / 2;
    const cy = H * 0.052;
    estateCard(ctx, cx - cw / 2, cy, cw, ch, { tone: 'gold', shadow: 0.35 });
    // the wrap MUST measure with the caption's own font — set it first
    // (SP FIX) THE DIALOG IS THE SMALLEST BODY TEXT NO MORE. The plate's
    // 27–29px copy was the smallest reading text on screen while the
    // scene had nothing else to read. The caption now floors at the
    // 32px label register and MEASURES at its drawn size, so the wrap
    // never lies about the line widths.
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR), 600);
    const capLines = wrapWords((w) => ctx.measureText(w).width, caption, cw - 90, 2);
    const capSize = capLines.length > 1 ? 30 : 32;
    setFont(ctx, FONT_UI, capSize, 600);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    capLines.forEach((ln, i) => {
      const ly = cy + ch / 2 + (i - (capLines.length - 1) / 2) * (capSize * 1.5);
      ctx.fillText(ln, cx, ly);
    });
    ctx.restore();
    // (U7 law: the guard protects INFORMATION, not props) the register is the
    // DIALOG TEXT block, not the card's whole ivory face — the speakers'
    // crests graze the card's foot by the film's own composition (the plate
    // floats over the conversation), and the figure-vs-content sweep exists
    // to keep type readable, not to police the prop's margins.
    registerText('duo-caption', cx - (cw - 90) / 2, cy + ch * 0.18, cw - 90, ch * 0.64, 0, 30);
    // the speech tail — toward the active speaker, easing to its seat
    // beside the face (audit B15): the anchor reads the figure's TRUE
    // drawn head, so the chevron lands just off the cheek — never above
    // the hair crest, never floating in space.
    if (!secondMoving || !speaker2) {
      const tailP = easeOutCubic(clamp01((t - 500) / 500));
      const head = figureHeadRegistry.get(speaker2 ? 'second' : 'host');
      // (FRAME-AUDIT FLAW-09) the duo tail's anchor is damped like the
      // comment plate's — the arc holds its seat through the hold.
      const dampHead = dampHeadAnchor(`${String(g.beat.scene.sceneKey ?? 'duo')}:${speaker2 ? 'duo-second' : 'duo-host'}`, head);
      const spX = speaker2 ? heirX : W * 0.285;
      const spRig = speaker2 ? heirRigFinal : hostRig;
      const side = spX < cx ? -1 : 1;
      const x0 = cx + side * cw * 0.18;
      const y0 = cy + ch;
      const tx = dampHead ? dampHead.x + side * (dampHead.r + 18) : spX + side * 46;
      const ty = dampHead ? dampHead.y + dampHead.r * 0.25 : groundY - 234 * spRig * 0.795;
      const x1 = lerp(cx, tx, tailP);
      const y1 = lerp(y0 + 30, ty, tailP);
      ctx.save();
      ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.9 * inP);
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0 + side * 40, y0 + (y1 - y0) * 0.5, x1, y1);
      ctx.stroke();
      // the chevron at the speaker's end
      ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.95 * inP);
      ctx.beginPath();
      ctx.moveTo(x1, y1 + 12);
      ctx.lineTo(x1 - 9 * side, y1);
      ctx.lineTo(x1, y1 - 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

/**
 * reckoning — the paradox-resolve moment: the two claims collide, the
 * host stands between them, the seal stamps the synthesis. (B18) The
 * scene was complete, registered, and referenced by ZERO script beats —
 * the one stage where the character and the data share the frame sat on
 * the shelf for the whole film. It is now shipped as an act pivot, and
 * its claims/synthesis are driven by the beat's props.
 */
export function reckoningScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const s = g.s;
  const claims = (s.claims as { text: string; tone: string }[]) ?? [
    { text: 'The pile stays intact', tone: 'fail' },
    { text: 'The family still functions', tone: 'endure' },
  ];
  const synthesis = (s.synthesis as string) ?? 'WHICH FAMILY SUCCEEDED?';
  paintBg(ctx, W, H, t, g.chapterTone);
  // (S45/U3 FIX) THE BEAT MAP — REVEAL → COLLIDE → SYNTHESIS. The old
  // staging flanked the host with two static cards for 26s: one state
  // change in the whole hold. The claims now live on the hold's clock —
  // they flank at the cut, STEP IN at 40% of the hold, and near-collide
  // at 70% — so the synthesis stamp lands on two claims that visibly
  // met. The host's palm tracks the card he engages.
  const holdP = clamp01(t / Math.max(1, g.d));
  // (SC-16 / THE PARADOX SEATS EARLY) the claims used to step in at 40% and
  // 70% of the hold — for the first ~10s of a 26s beat only one faint card
  // and the host were on screen (the act pivot opened sparse). The map
  // compresses: claim 2 seats at 22% (with the beat's first sentence), the
  // near-collide lands at 48% — the synthesis stamp now answers TWO claims
  // that visibly met.
  const w1 = easeInOutCubic(clamp01((holdP - 0.22) / 0.06));
  const w2 = easeInOutCubic(clamp01((holdP - 0.48) / 0.06));
  // the slide steps respect the HOST'S LANE: the 0.30W cards stop where
  // the 0.5W host's torso band (±0.072W) still clears both edges — the
  // near-collide seats the cards at 0.275/0.725W, just off his envelope.
  const cardCx = (i: number): number => {
    const base = W * (i === 0 ? 0.20 : 0.80);
    const step1 = W * (i === 0 ? 0.24 : 0.76);
    const step2 = W * (i === 0 ? 0.275 : 0.725);
    return lerp(lerp(base, step1, w1), step2, w2);
  };
  claims.forEach((c, i) => {
    const pop = clamp01((t - i * 260) / 600);
    ctx.save();
    ctx.globalAlpha = pop;
    const cw = W * 0.30;
    const ch = H * 0.18;
    const cx = cardCx(i);
    const cy = H * 0.32;
    estateCard(ctx, cx - cw / 2, cy, cw, ch, { tone: c.tone as any, shadow: 0.4 * pop });
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.text, cx, cy + ch / 2);
    ctx.restore();
    registerText(`claim-${i}`, cx - W * 0.15, H * 0.32, W * 0.30, H * 0.18);
  });
  // the host between them — (H15) NO ORPHAN CLAIM. The old seat pointed
  // at the right chip only; "The pile stays intact" floated untouched —
  // the industry's side, the exact comment-bait the beat exists for. The
  // engagement now ALTERNATES with the sentences (activeRow over the two
  // claims: each claim's edge gets the palm on its own sentence), and a
  // gold connector runs from EACH claim card to the synthesis seal when
  // it stamps, so both chips read as owned.
  subjectHalo(ctx, W * 0.5, H * 0.5, W * 0.17, 1.1);
  const actClaim = activeRow(g, 2, 4600);
  // (UPG-F27 / R10f) THE VERDICT REGISTER ROUTES: the reckoning host now
  // draws his sentence targets from the verdict/leanBack bank (coded since
  // the first cut, unreachable before the R2 bank fix).
  // (FIG-06 / THE BRACE) on the synthesis stamp the host BRACES — both
  // hands grip the desk edge as the verdict lands: the weight of the
  // argument arrives in the body, not just the seal.
  // (clock) g.d is the group SEGMENT's duration — the brace keys to the
  // BEAT's own hold (beatP = bt/beatDur), so the brace peaks at the
  // synthesis stamp of the whole 26s beat, not a 7s segment.
  const beatDurR = g.beatP > 0.001 ? Math.max(1, Math.round(t / g.beatP)) : Math.max(1, g.d);
  const stampAgeBrace = t - Math.max(2200, beatDurR * 0.42);
  const braceK = stampAgeBrace >= 0 && stampAgeBrace < 1600
    ? Math.sin(clamp01(stampAgeBrace / 1600) * Math.PI)
    : 0;
  const pose0 = poseAt(t, { gesture: 'verdict', speaking: g.speaking, sentenceId: g.sentenceId, wordTimes: g.gWordTimes });
  const pose = braceK > 0.01 ? blendPose(pose0, POSES.brace, braceK * 0.8) : pose0;
  // (staging note) the host STANDS ON the walnut (UPG-1) — the desk edge he
  // braces on sits at his own feet line, so the brace is carried by the
  // POSE (both arms low-forward, grip glyphs) with no contact override:
  // an edge contact from this stance would be 480px below the shoulder,
  // far past the arm's honest envelope.
  // (UPG-1 companion / THE SYNTHESIS PLATE'S AIR) the raised ground pushes
  // the reckoning host's crest into the synthesis plate's band — the plate
  // floats a hair above his head by composition. The reckoning rig steps
  // down one hair (2.72 → 2.58): the plate keeps its clear band, the figure
  // keeps the audit floor.
  drawStickmanV3(ctx, W * 0.5, stageGroundY(H), 2.58, t, {
    pose,
    talk: g.speaking ? 1 : 0,
    wordTimes: g.gWordTimes,
    wordTexts: g.wordTexts,
    beatT: t,
    subject: true,
    figureTag: 'host',
    pointAt: braceK > 0.01
      ? undefined // the brace owns the arms during the stamp window
      : actClaim === 0
      ? { x: cardCx(0) + W * 0.15 + 8, y: H * 0.32, w: 14, h: H * 0.18, hand: 'palm' }   // the LEFT chip's right edge, tracking the beat map
      : { x: cardCx(1) - W * 0.15 - 45, y: H * 0.32, w: 14, h: H * 0.18, hand: 'palm' }, // the RIGHT chip's left edge
  });
  // the connector — each claim card links to the synthesis while it stamps
  const stampAtC = Math.max(2200, g.d * 0.42);
  if (t >= stampAtC) {
    const connP = clamp01((t - stampAtC) / 500);
    ctx.save();
    ctx.globalAlpha = connP * 0.8;
    ctx.strokeStyle = rgba(PALETTE.gold, 0.75);
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(W * 0.20, H * 0.30);
    ctx.quadraticCurveTo(W * 0.30, H * 0.21, W * 0.46, H * 0.175);
    ctx.moveTo(W * 0.80, H * 0.30);
    ctx.quadraticCurveTo(W * 0.70, H * 0.21, W * 0.54, H * 0.175);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  // the seal stamps the synthesis — (A7) moved to the TOP title band:
  // the old seat (H·0.665) printed the film's key paradox chip ON the
  // presenter's thighs and beheaded the figure mid-frame. The stamp now
  // lands in the clear band above the host's head, between the claims.
  const stampAt = Math.max(2200, g.d * 0.42);
  const age = t - stampAt;
  if (age > 0) {
    // (A2/U5) THE SYNTHESIS SLAM LANDS WITH FURNITURE — the ring + the
    // 220ms jolt, the same impact grammar as the verdict stamps.
    impactRing(ctx, W * 0.5, H * 0.155, age, 44, 280);
    const shake = microShake(t, stampAt, 6);
    sealRing(ctx, W * 0.5, H * 0.155, W * 0.09, age);
    ctx.save();
    ctx.globalAlpha = clamp01(age / 400) * 0.97;
    ctx.translate(W * 0.5 + shake.dx, H * 0.155 + shake.dy);
    ctx.rotate(-0.02);
    // (U6) THE WALL HANG IS A KEEP-OUT FOR THE TITLE BAND TOO. The gold
    // synthesis plate measures against the plate footprint: when its
    // right edge would cross the hang's left edge (24px air), the type
    // steps down to the corridor the art leaves — the film's key paradox
    // chip never prints across a picture frame again.
    const footR = plateFootprint();
    let synthSize = 46;
    setFont(ctx, FONT_UI, synthSize, 800);
    let tw = ctx.measureText(synthesis).width;
    if (footR) {
      const synthMaxW = footR.x - 24 - W * 0.5 - 44;
      if (synthMaxW > 200 && tw + 88 > synthMaxW) {
        synthSize = Math.max(34, Math.floor(synthSize * synthMaxW / (tw + 88)));
        setFont(ctx, FONT_UI, synthSize, 800);
        tw = ctx.measureText(synthesis).width;
      }
    }
    ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
    ctx.lineWidth = 6;
    roundRect(ctx, -tw / 2 - 44, -52, tw + 88, 104, 14);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    roundRect(ctx, -tw / 2 - 32, -40, tw + 64, 80, 10);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.textBaseline = 'middle';
    drawSpaced(ctx, synthesis, 0, 0, 4, 'center'); // (TEXT-03) drawSpaced
    ctx.restore();
    registerText('reckoning-synthesis', W * 0.5 - tw / 2 - 44, H * 0.155 - 52, tw + 88, 104, 0, 44); // (FIG-06) the brace beat's crest graze is air; the synthesis type stays guarded
  }
}

/**
 * commentPrompt — (E3) the community moment is STAGED, not an
 * afterthought: the Counselor WALKS IN and asks the question himself —
 * the plate shifts left-of-center, grows a speech tail to the figure,
 * and carries the stakes visual (the film's scoreline as a ledger row).
 * Comment prompts convert when a CHARACTER asks.
 */
export function commentPromptScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const s = g.s;
  const prompt = (s.prompt as string) ?? 'Which family succeeded?';

  paintBg(ctx, W, H, t, g.chapterTone);
  // (gate 8) the debate plate breathes on the cadence clock
  cadencePulse(ctx, W, H, t, 43);
  // the plate — left-of-center, the figure owns the right third
  const inP = clamp01(t / 500);
  ctx.save();
  ctx.globalAlpha = inP;
  const pw = W * 0.56;
  const ph = H * 0.36;
  const px = W * 0.29 - pw / 2;
  const py = H * 0.185 + (1 - easeOutExpo(inP)) * 26;
  // (FRAME-AUDIT FLAW-27) THE DEBATE PLATE LEAVES THE VOID CLASS. The
  // #0A1322 glass at 0.9 alpha measured ~1.2:1 on the wall — a navy void
  // with floating text held for 26s. The film's own statement material
  // law (U4) applies: the key lamp pools on the plate, the glass lifts
  // to #17244A (~2:1 on the wall — the frame's value mass stays the gold
  // frame below), and the plate keeps its gold hardware.
  glowPool(ctx, px + pw * 0.5, py + ph * 0.5, pw * 0.9, PALETTE.key, 0.24);
  ctx.fillStyle = rgba('#17244A', 0.94);
  roundRect(ctx, px, py, pw, ph, 20);
  ctx.fill();
  // (gate 7) the gold frame carries the plate's value mass
  ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.95);
  ctx.lineWidth = 3.4;
  roundRect(ctx, px + 1, py + 1, pw - 2, ph - 2, 20);
  ctx.stroke();
  drawSeal(ctx, px + 76, py + ph * 0.26, 40, 1);
  setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 800);
  ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.98);
  ctx.textBaseline = 'middle';
  drawSpaced(ctx, 'THE COMMENT DEBATE', px + 128, py + ph * 0.26, 4, 'left'); // (TEXT-03) drawSpaced
  ctx.textAlign = 'left'; // (TEXT-03 fix) the prompt + stakes rows align to the plate inset
  const size = fitText(ctx, prompt, pw - 130, FONT_DISPLAY, 52, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.textAlign = 'left';
  // (S49 FIX) THE WRAP RESPECTS CLAUSES. The old word-wrap broke the
  // conversion line mid-clause ("…would your family fail? No / names
  // needed.") — the caption pill's clause-aware wrap was never ported
  // here. Clauses split first (on ?!.—·:), then each clause word-wraps
  // inside the plate: no sentence ever straddles the line break.
  const clauseWrap = (text: string, maxW: number, maxLines: number): string[] => {
    const clauses = text.split(/(?<=[?!.—·:])\s+/).filter(Boolean);
    const out: string[] = [];
    for (const cl of clauses) {
      const clLines = wrapWords((w) => ctx.measureText(w).width, cl, maxW, 2);
      out.push(...clLines);
      if (out.length >= maxLines) break;
    }
    return out.slice(0, maxLines);
  };
  const lines = clauseWrap(prompt, pw - 130, 2);
  lines.forEach((ln, i) => {
    ctx.fillText(ln, px + 70, py + ph * (0.52 + (i - (lines.length - 1) / 2) * 0.24));
  });
  // (E3) the stakes visual — the scoreline as a ledger row inside the plate
  // (U3c) THE SECOND ACT. At 12s the row flips: the two dynasty names
  // recede, "YOUR FAMILY?" lifts to the gold register and an underline
  // sweeps beneath it — the 24s low-variety hold becomes two
  // compositions, and the community ask fires its natural second beat
  // right where session-value viewers decide to stay or leave.
  const act2 = clamp01((t - 12000) / 700);
  const act2E = easeOutCubic(act2);
  const stakesY = py + ph * 0.78;
  setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 700);
  const rowBase = 'THE ROCKEFELLERS  \u00b7  THE VANDERBILTS';
  const rowAsk = '  \u00b7  YOUR FAMILY?';
  const rowBaseW = ctx.measureText(rowBase).width;
  // the dynasty names recede as the ask takes the row's value mass
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92 - 0.37 * act2E);
  ctx.fillText(rowBase, px + 70, stakesY);
  // "YOUR FAMILY?" lifts: gold, heavier, 6px rise
  setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8) + 1, 800);
  ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.62 + 0.38 * act2E);
  ctx.fillText(rowAsk, px + 70 + rowBaseW, stakesY - 6 * act2E);
  // the underline sweeps under the ask once the flip starts
  if (act2 > 0) {
    const askW = ctx.measureText(rowAsk).width;
    ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.95);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(px + 70 + rowBaseW + 2, stakesY + 13);
    ctx.lineTo(px + 70 + rowBaseW + 2 + (askW - 4) * act2E, stakesY + 13);
    ctx.stroke();
  }
  setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 700);
  // the gold kicker rule — the plate's value accent (gate 7)
  ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.95);
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(px + 70, py + ph * 0.90);
  ctx.lineTo(px + 70 + 190, py + ph * 0.90);
  ctx.stroke();
  ctx.restore();
  registerText('comment-plate', px, py, pw, ph);

  const figX = W * 0.765;
  const ground = stageGroundY(H);
  const rig = 2.8;
  // (E3) the Counselor walks in and ASKS — the question lives in his
  // mouth and his palm presents the plate
  let fx = figX;
  let walkPhase: number | undefined;
  let landAt: number | undefined;
  {
    // (B24) the landing gates on the walk's OWN clock (walkMs)
    // (U5 MOTION PASS) the entry walk at the boardroom cap
    const w = walkIn(W * 0.95, figX, t, Math.max(950, Math.ceil((W * 0.95 - figX) / 0.29)));
    if (t < w.walkMs) {
      fx = w.x;
      walkPhase = w.phase;
    } else if (t < w.walkMs + 226) {
      landAt = t - w.walkMs;
    }
  }
  // (FRAME-AUDIT FLAW-27) THE GOLD X IS GONE. The presentL pose folded
  // the pointing arm across the torso while the cane planted on the far
  // side — cane + forearm crossed as a large gold X and the prop read as
  // held awkwardly. The ask pose is 'weigh' — both hands up, elbows IN,
  // no fold across the body — and the palm still presents the plate via
  // the pointAt path below (the cane stays planted at the far side).
  const pose = poseAt(t + 200, {
    gesture: walkPhase !== undefined ? 'walkPose' : 'weigh',
    speaking: g.speaking,
    sentenceId: g.sentenceId,
    prevSentenceId: g.prevSentenceId,
    sentenceT: g.sentenceT,
    wordTimes: g.gWordTimes,
    pointBias: 'left',
  });
  // (U3c) the figure TAKES the flip: a double-take keyed to the row's
  // second act (t=12s), not to the narration — the ask is the beat here.
  const posed = t >= 12000 && t < 12700
    ? sentenceTake(pose, t, 12000)
    : pose;
  subjectHalo(ctx, figX, ground - 234 * rig * 0.5, W * 0.15, 1.1);
  drawStickmanV3(ctx, fx, ground, rig, t, {
    pose: posed,
    talk: g.speaking ? 1 : 0,
    wordTimes: g.gWordTimes,
    wordTexts: g.wordTexts,
    beatT: t,
    subject: true,
    figureTag: 'host',
    shadow: 0.42,
    walkPhase,
    landAt,
    pointAt: t > 950
      ? { x: px + pw + 24, y: py, w: 14, h: ph, hand: 'palm' as const }
      : undefined,
  });

  // (E3) the speech tail from the plate to the Counselor — drawn AFTER
  // the figure so its anchor reads the TRUE drawn head (audit B15): the
  // chevron seats just off the cheek, never above the hair crest.
  // (FRAME-AUDIT FLAW-09) THE ANCHOR IS DAMPED. The tail read the head's
  // LIVE registry every frame — the head's word-strike bob and breathing
  // sway shook the arc's seat through the whole hold. The anchor passes
  // through a per-tag low-pass (≈180ms time constant): word-strike spikes
  // (100–200ms) flatten out, the slow sway keeps its read, the signature
  // arc stops jittering.
  {
    const tailP = easeOutCubic(clamp01((t - 420) / 480));
    const tailHead = figureHeadRegistry.get('host');
    // (FRAME-AUDIT FLAW-09) THE ANCHOR IS DAMPED — and (BUG-01) the damped
    // state is SCENE-LOCAL: the tag carries the beat's scene key, so a new
    // comment beat initializes from THIS frame's head instead of chasing
    // the previous scene's anchor across the cut.
    const tailAnchor = dampHeadAnchor(`${String(g.beat.scene.sceneKey ?? 'comment')}:comment-host`, tailHead);
    // (UPG-F29) THE CORD STOPS AT THE SHOULDER, NOT THE CHEEK: the old
    // anchor sat beside the face with a chevron aimed at it — a stray
    // wire to first-time viewers. The cord now lands at the shoulder
    // line (head anchor + 2.35r) and ends in a small gold dot, reading
    // as a tether between the debate plate and its presenter.
    const tx2 = tailAnchor ? tailAnchor.x - tailAnchor.r * 0.62 : figX - 74;
    const ty2 = tailAnchor ? tailAnchor.y + tailAnchor.r * 2.35 : ground - 234 * rig * 0.795;
    ctx.save();
    ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.9 * inP);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    const x0 = px + pw;
    const y0 = py + ph * 0.30;
    const x1 = lerp(x0 + 30, tx2, tailP);
    const y1 = lerp(y0 + 40, ty2, tailP);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, y1 - 60, x1, y1);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.95 * inP);
    ctx.beginPath();
    ctx.arc(x1, y1, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0, y0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  goldMotes(ctx, W, H, t, 0.6);
}

/**
 * endScreen — (E2) the ONE conversion screen stops being the sparsest
 * frame: the seal + the next-film plate are joined by a SUBSCRIBE ROW
 * (solid gold plate + bell) and two WATCH-NEXT plates with play
 * chevrons and duration chips — all on a real radial soft pool.
 */
export function endScreenScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const s = g.s;
  const nextTitle = (s.nextTitle as string) ?? g.nextVideoTitle;

  paintBg(ctx, W, H, t, 'gold');
  // (gate 8) even the close plate breathes on the cadence clock
  cadencePulse(ctx, W, H, t, 7);
  // (E2) the soft pool — a real radial falloff behind the composition
  // (the old "pool" was a faint rectangular patch)
  glowPool(ctx, W / 2, H * 0.40, W * 0.34, PALETTE.key, 0.20);
  glowPool(ctx, W / 2, H * 0.42, W * 0.18, '#FFEFC9', 0.12);
  // (UX-13 / F22 THE END SCREEN NEVER OPENS BLANK) the conversion
  // furniture faded up over 0.7-1.2s from a near-black seal — the first
  // second of the session-start screen was the emptiest frame in the
  // film (panel: kicker opaque but episode card faint, subscribe pill
  // absent at +0.6s). Every layer now lands INSIDE the first second:
  // the main plate cuts in at 0.5, the watch-next cards pop from 180ms,
  // the subscribe row from 420ms — settled by ~0.9s.
  const inP = 0.5 + 0.5 * clamp01(t / 450);
  ctx.save();
  ctx.globalAlpha = inP;
  const cy = H * 0.40;
  drawSeal(ctx, W / 2, cy - H * 0.185, H * 0.105, 1);
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
  ctx.fillStyle = rgba(PALETTE.gold, 0.95);
  ctx.textBaseline = 'middle';
  drawSpaced(ctx, g.channelName.toUpperCase(), W / 2, cy + 10, 6, 'center'); // (TEXT-03) drawSpaced
  ctx.textAlign = 'center'; // (TEXT-03 fix) the title + sources center on the seal
  const size = fitText(ctx, nextTitle, W * 0.56, FONT_DISPLAY, 58, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR + 4), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText(nextTitle, W / 2, cy + H * 0.095);
  drawRule(ctx, W / 2, cy + H * 0.14, W * 0.14, 0.8);
  setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 6), 600);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
  ctx.fillText('Sources for every figure are in the description \u2014 check my footnotes.', W / 2, cy + H * 0.175);
  ctx.restore();

  // (E2) the watch-next plates — two dark-glass cards with play chevrons
  // (M8) NO FAKE METADATA: the old plates baked durations for videos that
  // do not exist ("18:40", "24:12") — stale lies on the film's last
  // frame the moment episode timings slip. The chips carry evergreen
  // labels instead (the tag shortens so it fits the floored label size).
  const wn = [
    { title: 'The Trust Nobody Audits', tag: 'EPISODE 6', dur: 'NEXT FILM' },
    { title: 'The Inheritance Trap', tag: 'EPISODE 4', dur: 'FULL FILM' },
  ];
  const wnW = W * 0.255;
  const wnH = H * 0.155;
  const wnY = H * 0.635;
  wn.forEach((n, i) => {
    const pop = clamp01((t - 180 - i * 160) / 450);
    const cx = W * (i === 0 ? 0.385 : 0.615);
    const px = cx - wnW / 2;
    const py = wnY + (1 - easeOutExpo(pop)) * 20;
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.fillStyle = rgba('#0A1322', 0.9);
    roundRect(ctx, px, py, wnW, wnH, 14);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.75);
    ctx.lineWidth = 2;
    roundRect(ctx, px + 1, py + 1, wnW - 2, wnH - 2, 14);
    ctx.stroke();
    // the play chevron — the watch-next affordance
    ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.95);
    ctx.beginPath();
    const chx = px + 44;
    const chy = py + wnH * 0.42;
    ctx.moveTo(chx - 12, chy - 15);
    ctx.lineTo(chx + 16, chy);
    ctx.lineTo(chx - 12, chy + 15);
    ctx.closePath();
    ctx.fill();
    setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 800);
    ctx.fillStyle = rgba(PALETTE.gold, 0.92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(n.tag, px + 74, py + wnH * 0.30);
    // (S50 FIX) THE TITLE FITS WITH REAL PADDING. The old fillText ran
    // with a maxWidth argument — canvas glyph-squeezes the string to the
    // plate's edge, which read as type crammed edge-to-edge on the film's
    // last frame. fitText shrinks the SIZE instead: the title keeps its
    // letterforms and a real right margin.
    // (D18/U12) THE SESSION-VALUE TYPE CLEARS THE COMPRESSION FLOOR. The
    // watch-next titles fit from 30px (the old 24-28px results sat at the
    // mobile-bitrate edge on the film's LAST frame — the conversion
    // furniture) and the duration chips floor at 24px. Same layout, one
    // size class up.
    const wnSize = fitText(ctx, n.title, wnW - 110, FONT_UI, Math.max(30, LABEL_FLOOR + 2), 700, 18);
    // (FIX-F19) THE TITLE DRAWS AT ITS MEASURED FIT. The fit is now taken
    // at true sizes (the probe measures raw), so drawing raw at the fitted
    // size is the honest result: the title fills its box at the largest
    // size that fits (cap 28px) instead of degenerating to a 16px
    // min-size through the clamped probe.
    setFont(ctx, FONT_UI, wnSize, 700, 'watch-next-title', { raw: true });
    ctx.fillStyle = PALETTE.ivory;
    ctx.fillText(n.title, px + 74, py + wnH * 0.58);
    // the duration chip — (FIX-F19) lifted off the 15px sub-floor: chips
    // at 15-17px raw die at 480p compression, the exact fate the floor
    // law exists to prevent. (D18) the chip floor steps to 24px.
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 4), 700);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.85);
    ctx.fillText(n.dur, px + 74, py + wnH * 0.82);
    ctx.restore();
    registerText(`watch-next-${i}`, px, py, wnW, wnH);
  });

  // (E2) the subscribe row — the conversion ask, in hardware gold.
  // (S-17) NO SCHEDULE CLAIM BAKED INTO PIXELS. The old row hard-coded
  // "NEW FILMS EVERY TUESDAY" — a delivery promise the channel must
  // keep forever or re-render the film for. The row now carries an
  // evergreen series line: the ask survives any schedule.
  const subP = clamp01((t - 420) / 450);
  ctx.save();
  ctx.globalAlpha = subP;
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
  const label = 'SUBSCRIBE \u00b7 THE SERIES CONTINUES';
  const lw = ctx.measureText(label).width;
  const bw = lw + 150;
  const bx = W / 2 - bw / 2;
  const by = H * 0.845;
  const bh = 58;
  ctx.fillStyle = rgba(PALETTE.gold, 0.96);
  roundRect(ctx, bx, by, bw, bh, bh / 2);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.9);
  ctx.lineWidth = 1.6;
  roundRect(ctx, bx + 0.8, by + 0.8, bw - 1.6, bh - 1.6, bh / 2 - 0.8);
  ctx.stroke();
  // the bell — one arc + clapper, breathing with the gold
  ctx.strokeStyle = rgba(PALETTE.ink, 0.95);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  const bellX = bx + 44;
  const bellY = by + bh / 2 + Math.sin(t / 700) * 2.2;
  ctx.beginPath();
  ctx.arc(bellX, bellY, 9, Math.PI * 1.15, Math.PI * 1.85);
  ctx.moveTo(bellX - 10, bellY + 4);
  ctx.quadraticCurveTo(bellX, bellY - 14, bellX + 10, bellY + 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bellX, bellY + 8, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = rgba(PALETTE.ink, 0.95);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.textBaseline = 'middle';
  drawSpaced(ctx, label, bx + 72, by + bh / 2 + 1, 2, 'left'); // (TEXT-03) drawSpaced
  ctx.restore();
  registerText('subscribe-row', bx, by, bw, bh);

  goldMotes(ctx, W, H, t, 1.1);
}
