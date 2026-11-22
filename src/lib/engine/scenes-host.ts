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
  paintBg, scenePlate, FONT_DISPLAY, FONT_UI, TYPE_FLOOR, LABEL_FLOOR,
} from './theme';
import { goldMotes, subjectHalo, drawRule, impactRing, sealRing, cadencePulse } from './effects';
import { SceneCtx } from './scene-context';
import { registerFigureArea, scaleForFigureArea } from './composition';
import { registerText } from './collision';
import { POSES, poseAt, blendPose, walkIn, type Pose } from './stickman';
import { drawStickmanV3 } from './stickman-v3';

// the blocking set — three stage blocks the host walks between. (A8)
// The blocks sit close enough to the headline column that the host's
// near hand REACHES the copy — the far block's shoulder sits ~300px from
// the hero rect, inside the reach+lean envelope, so "engage the
// headline" lands ON the type instead of hovering short of it.
const BLOCKS = [0.285, 0.345, 0.405];
/** the block-to-block move: walk (or tween) the gap in this window (B3) */
const BLOCK_MOVE_MS = 620;

function hostGroundY(H: number): number {
  return H * 0.845;
}

/** The host's rig scale: makes the figure own the host-family floor. */
const HOST_RIG = 3.1;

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
  scenePlate(ctx, W, H, g.chapterTone, 1, 'estate');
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
    if (t < 1500) {
      const w = walkIn(W * 0.08, targetX, t, 1500);
      hx = w.x;
      walkPhase = w.phase;
    } else if (t < 1500 + 240) {
      // the entrance lands: body squash + knee fold (B5)
      landAt = t - 1500;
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
  const facePop = clamp01((t - (g.d - 900)) / 900) * 0;
  // ── the host ENGAGES the headline (B1): when the gesture is
  // presentational the near hand takes the block — point at the
  // headline, present the copy. The API existed; nothing called it.
  const heroRect = { x: W * 0.475, y: H * 0.24, w: W * 0.44, h: H * 0.42 };
  const presentational = pose.rHand === 'point' || pose.rHand === 'palm'
    || pose.lHand === 'point' || pose.lHand === 'palm';
  const pointAt = presentational && walkPhase === undefined
    ? {
        ...heroRect,
        hand: (pose.rHand === 'point' || pose.lHand === 'point' ? 'point' : 'palm') as 'point' | 'palm',
      }
    : undefined;
  drawHost(g, hx, { pose, faceScale: 1 + facePop, talking: g.speaking, walkPhase, landAt, pointAt });

  // ── the type block — the right two-thirds ──
  const tx = W * 0.475;
  const tw = W * 0.44;
  ctx.save();
  const inP = clamp01((t - 150) / 700);
  ctx.globalAlpha = inP;
  ctx.translate(0, (1 - easeOutExpo(inP)) * 22);
  // the kicker chip
  chip(ctx, tx, H * 0.205, kicker, { tone: 'gold', size: 28 });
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
  setFont(ctx, FONT_UI, Math.max(26, TYPE_FLOOR - 8), 500);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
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
  wrapped.forEach((ln, i) => {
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
  const { ctx, W, H, t } = g;
  const s = g.s;
  const mode = (s.mode as string) ?? 'roles';
  const caption = (s.caption as string) ?? '';
  const groundY = H * 0.86;
  const talking = g.speaking;

  paintBg(ctx, W, H, t, g.chapterTone);
  scenePlate(ctx, W, H, g.chapterTone, 1, 'heirs');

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
    // the Heir leans in and POINTS AT THE DOCUMENT the founder holds (B1)
    secondPoint = { x: W * 0.30, y: H * 0.34, w: W * 0.12, h: H * 0.2, hand: 'point' };
  } else if (mode === 'roles') {
    poseB = poseAt(t + 1000, { gesture: 'presentL', speaking: false });
    secondVariant = 'skeptic';
    // the Skeptic jabs at the founder while making the owner/manager case
    secondPoint = { x: W * 0.40, y: H * 0.30, w: W * 0.055, h: H * 0.42, hand: 'point' };
  } else if (mode === 'speed') {
    poseB = POSES.weigh;
    secondVariant = 'skeptic';
  } else if (mode === 'definition') {
    poseB = POSES.shrug;
    secondVariant = 'heir';
  } else if (mode === 'leave') {
    const w = walkIn(W * 0.66, W * 1.12, t, 4200);
    bWalk = w;
    secondVariant = 'heir';
  }

  // (3.1) the hand-across timing — the document travels across the table
  // plane from the founder's reach to the heir's, at their hand height
  const handoffP = easeInOutCubic(clamp01((t - 2400) / 1000));
  const handoffDocX = lerp(W * 0.285 + 150, W * 0.62 - 150, handoffP);
  const handoffDocY = groundY - H * 0.30 - Math.sin(Math.PI * handoffP) * 18;

  // the host — near, key-lit
  subjectHalo(ctx, W * 0.30, H * 0.44, W * 0.2, 1);
  drawStickmanV3(ctx, W * 0.285, groundY, HOST_RIG, t, {
    pose: poseHost,
    talk: talking ? 1 : 0,
    wordTimes: g.gWordTimes,
    wordTexts: g.wordTexts,
    beatT: t,
    subject: true,
    figureTag: 'host',
    subjectGroup: 'duo',
    prop: mode === 'defer' && t < 2400 ? 'document' : undefined,
    // (3.1) real blocking — in defer, the founder's hand CARRIES the
    // document across the table toward the heir
    contact: mode === 'defer' && t >= 2400 && handoffP < 0.55
      ? { x: handoffDocX - 44, y: handoffDocY, hand: 'palm', bend: 1 }
      : undefined,
  });
  // the second figure — the Heir / the Skeptic, in THEIR material.
  // (3.1) the two figures FACE EACH OTHER: flip mirrors the second
  // figure's blocking toward the host (except the leave walk-out), and
  // the head's look-at chain turns the face toward its own target.
  const heirPoseFinal = bWalk ? POSES.walkPose : poseB;
  drawStickmanV3(ctx, bWalk ? bWalk.x : heirX, groundY, heirRig, t + 600, {
    pose: heirPoseFinal,
    walkPhase: bWalk?.phase,
    variant: secondVariant,
    subject: true,
    figureTag: 'second',
    subjectGroup: 'duo',
    shadow: 0.38,
    flip: mode !== 'leave' || bWalk === null,
    // (3.1) the hand-across: the heir RECEIVES the document as it arrives
    contact: mode === 'defer' && t >= 2400 && handoffP >= 0.45
      ? { x: handoffDocX + 44, y: handoffDocY, hand: 'palm', bend: -1 }
      : undefined,
    pointAt: bWalk
      ? undefined
      : mode === 'defer' && t >= 2400
        ? { x: handoffDocX - 30, y: handoffDocY - 50, w: 60, h: 100, hand: 'point' }
        : secondPoint,
  });
  // (3.1) the hand-across document — slides from the founder's reach to
  // the heir's between the two figures, an arc on the table plane
  if (mode === 'defer' && t >= 2400) {
    const dw = 120;
    const dh = 84;
    ctx.save();
    ctx.translate(handoffDocX, handoffDocY);
    ctx.rotate(-0.05 + Math.sin(Math.PI * handoffP) * -0.10);
    ctx.fillStyle = '#F2EBDB';
    roundRect(ctx, -dw / 2, -dh / 2, dw, dh, 6);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
    ctx.lineWidth = 2;
    roundRect(ctx, -dw / 2, -dh / 2, dw, dh, 6);
    ctx.stroke();
    ctx.strokeStyle = rgba('#3D4C68', 0.5);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-dw * 0.3, -dh * 0.2 + i * dh * 0.24);
      ctx.lineTo(dw * 0.3, -dh * 0.2 + i * dh * 0.24);
      ctx.stroke();
    }
    ctx.restore();
    registerText('handoff-doc', handoffDocX - dw / 2, handoffDocY - dh / 2, dw, dh);
  }

  // the caption plate — (B13) TWO-LINE capacity with word-wrap. (A6) the
  // plate moved to the TOP band and shrunk: the old geometry (y 162–367)
  // parked the ivory card ON the host's head for the whole beat — a
  // dialogue scene where you cannot see who speaks. The card now sits
  // fully above both figures' heads with clear air.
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
    setFont(ctx, FONT_UI, 28, 600);
    const capLines = wrapWords((w) => ctx.measureText(w).width, caption, cw - 90, 2);
    const capSize = capLines.length > 1 ? 27 : 29;
    setFont(ctx, FONT_UI, Math.max(capSize, TYPE_FLOOR - 12), 600);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    capLines.forEach((ln, i) => {
      const ly = cy + ch / 2 + (i - (capLines.length - 1) / 2) * (capSize * 1.5);
      ctx.fillText(ln, cx, ly);
    });
    ctx.restore();
    registerText('duo-caption', cx - cw / 2, cy, cw, ch);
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
  claims.forEach((c, i) => {
    const pop = clamp01((t - i * 260) / 600);
    ctx.save();
    ctx.globalAlpha = pop;
    const cw = W * 0.30;
    const ch = H * 0.18;
    const cx = W * (i === 0 ? 0.20 : 0.80);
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
  // the host between them — the near hand PRESENTS the synthesis claim
  subjectHalo(ctx, W * 0.5, H * 0.5, W * 0.17, 1.1);
  const pose = poseAt(t, { gesture: 'openArms', speaking: g.speaking, sentenceId: g.sentenceId, wordTimes: g.gWordTimes });
  drawStickmanV3(ctx, W * 0.5, H * 0.855, HOST_RIG, t, {
    pose,
    talk: g.speaking ? 1 : 0,
    wordTimes: g.gWordTimes,
    wordTexts: g.wordTexts,
    beatT: t,
    subject: true,
    figureTag: 'host',
    pointAt: { x: W * 0.65, y: H * 0.3, w: W * 0.3, h: H * 0.2, hand: 'palm' },
  });
  // the seal stamps the synthesis — (A7) moved to the TOP title band:
  // the old seat (H·0.665) printed the film's key paradox chip ON the
  // presenter's thighs and beheaded the figure mid-frame. The stamp now
  // lands in the clear band above the host's head, between the claims.
  const stampAt = Math.max(2200, g.d * 0.42);
  const age = t - stampAt;
  if (age > 0) {
    sealRing(ctx, W * 0.5, H * 0.155, W * 0.09, age);
    ctx.save();
    ctx.globalAlpha = clamp01(age / 400) * 0.97;
    ctx.translate(W * 0.5, H * 0.155);
    ctx.rotate(-0.02);
    setFont(ctx, FONT_UI, 46, 800);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
    ctx.lineWidth = 6;
    const tw = ctx.measureText(synthesis).width;
    roundRect(ctx, -tw / 2 - 44, -52, tw + 88, 104, 14);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    roundRect(ctx, -tw / 2 - 32, -40, tw + 64, 80, 10);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '4px';
    ctx.fillText(synthesis, 0, 0);
    ctx.letterSpacing = '0px';
    ctx.restore();
    registerText('reckoning-synthesis', W * 0.5 - tw / 2 - 44, H * 0.155 - 52, tw + 88, 104);
  }
}

/**
 * commentPrompt — the mid-roll debate plate.
 */
export function commentPromptScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const s = g.s;
  const prompt = (s.prompt as string) ?? 'Which family succeeded?';

  paintBg(ctx, W, H, t, g.chapterTone);
  // (gate 8) the debate plate breathes on the cadence clock
  cadencePulse(ctx, W, H, t, 43);
  // the plate
  const inP = clamp01(t / 500);
  ctx.save();
  ctx.globalAlpha = inP;
  const pw = W * 0.62;
  const ph = H * 0.34;
  const px = W / 2 - pw / 2;
  const py = H * 0.20 + (1 - easeOutExpo(inP)) * 26;
  ctx.fillStyle = rgba('#0A1322', 0.9);
  roundRect(ctx, px, py, pw, ph, 20);
  ctx.fill();
  // (gate 7) the gold frame carries the plate's value mass
  ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.95);
  ctx.lineWidth = 3.4;
  roundRect(ctx, px + 1, py + 1, pw - 2, ph - 2, 20);
  ctx.stroke();
  drawSeal(ctx, px + 76, py + ph * 0.28, 40, 1);
  setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 800);
  ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.98);
  ctx.letterSpacing = '4px';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('THE COMMENT DEBATE', px + 128, py + ph * 0.28);
  ctx.letterSpacing = '0px';
  const size = fitText(ctx, prompt, pw - 130, FONT_DISPLAY, 52, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.textAlign = 'left';
  // (B13) word-wrap, never a mid-word slice — the old cut shipped
  // "No names need / ed."
  const lines = wrapWords((w) => ctx.measureText(w).width, prompt, pw - 130, 2);
  lines.forEach((ln, i) => {
    ctx.fillText(ln, px + 70, py + ph * (0.5 + (i - (lines.length - 1) / 2) * 0.24));
  });
  // the gold kicker rule — the plate's value accent (gate 7)
  ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.95);
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(px + 70, py + ph * 0.80);
  ctx.lineTo(px + 70 + 190, py + ph * 0.80);
  ctx.stroke();
  ctx.restore();
  registerText('comment-plate', px, py, pw, ph);
  goldMotes(ctx, W, H, t, 0.6);
}

/**
 * endScreen — the closing plate: seal, next film, subscribe line.
 */
export function endScreenScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const s = g.s;
  const nextTitle = (s.nextTitle as string) ?? g.nextVideoTitle;

  paintBg(ctx, W, H, t, 'gold');
  // (gate 8) even the close plate breathes on the cadence clock
  cadencePulse(ctx, W, H, t, 7);
  const inP = clamp01(t / 700);
  ctx.save();
  ctx.globalAlpha = inP;
  const cy = H * 0.42;
  drawSeal(ctx, W / 2, cy - H * 0.17, H * 0.115, 1);
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
  ctx.fillStyle = rgba(PALETTE.gold, 0.95);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '6px';
  ctx.fillText(g.channelName.toUpperCase(), W / 2, cy + 14);
  ctx.letterSpacing = '0px';
  const size = fitText(ctx, nextTitle, W * 0.56, FONT_DISPLAY, 58, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR + 4), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText(nextTitle, W / 2, cy + H * 0.11);
  drawRule(ctx, W / 2, cy + H * 0.155, W * 0.14, 0.8);
  setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 6), 600);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
  ctx.fillText('Sources for every figure are in the description \u2014 check my footnotes.', W / 2, cy + H * 0.19);
  ctx.restore();
  goldMotes(ctx, W, H, t, 1.1);
}
