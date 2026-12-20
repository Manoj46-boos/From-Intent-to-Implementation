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

import { clamp01, easeOutExpo, easeOutCubic, easeInOutCubic, easeOutBack, hashStr, lerp, drift, wrapWords, landPulse } from './easing';
import {
  PALETTE, rgba, setFont, fitText, roundRect, drawSeal, estateCard, chip, cornerTicks,
  paintBg, scenePlate, glowPool, FONT_DISPLAY, FONT_UI, TYPE_FLOOR, LABEL_FLOOR,
  deskEdgeY, plateFootprint, CAPTION_ZONE_TOP, PANEL_INK, drawSpaced, drawOnReveal } from './theme';
import { goldMotes, subjectHalo, drawRule, impactRing, sealRing, cadencePulse, microShake, cadenceWeightShift } from './effects';
import { SceneCtx } from './scene-context';
import { registerFigureArea, scaleForFigureArea } from './composition';
import { registerText, declareWorkZone } from './collision';
import { speakerIsSecond, activeRow } from './narration';
import { AUDIT_QUESTIONS } from './script-data'; // (U-P7) the end screen carries the save artifact
import { POSES, poseAt, blendPose, walkIn, type Pose } from './stickman';
import { accentPulse } from './stickman';
import { sentenceTake } from './stickman';
import { drawStickmanV3, figureHeadRegistry } from './stickman-v3';
import { deskPresenter, statementSeal } from './scenes-cast'; // (U-P4) the statement register's staging — function-level refs, cycle-safe

// the blocking set — three stage blocks the host walks between. (A8)
// The blocks sit close enough to the headline column that the host's
// near hand REACHES the copy — the far block's shoulder sits ~300px from
// the hero rect, inside the reach+lean envelope, so "engage the
// headline" lands ON the type instead of hovering short of it.
// (P3.4 BLOCKS THAT ACTUALLY MOVE THE HOST) the audit: a 6% spread
// nobody sees — the hash-block system almost never fired a visible walk,
// so eleven host beats played as one static lectern. The spread triples:
// 0.22W (the aisle seat), 0.40W (the working seat), 0.44W (the deep
// seat). The deep block stops short of the report's 0.58W on purpose:
// at 0.52W+ the face's right half runs behind the headline's first
// glyphs, breaking the film's own staging law (the body never covers
// the data). 0.44W keeps a 0.22W walk spread (≈2.3 strides at the
// boardroom cap) with 30px of clear air to the type column.
// (VFX-REVIEW U-3) THE WALK BLOCKS STAY CLEAR OF THE TYPE COLUMN. Blocks
// 0.40/0.44 put the presenter's head + raised palm inside the headline's
// left edge (0.475W): "Two warnings.", "The rigor stops at the balance
// sheet." and "Governance failure doesn't kill the asset." all rendered
// their first word THROUGH the figure (render-verified). The blocks pull
// left and the type column opens at 0.52W — ~170px of air between the
// palm strip and the first glyph, the headline untouchable on every host
// beat. The palm's edge target follows the new column.
const BLOCKS = [0.20, 0.335, 0.37];
/** the block-to-block move: walk (or tween) the gap in this window (B3)
 *  (P3.4) 1200ms — the new block spread (0.18W ≈ 345px) walks at the
 *  boardroom cap 0.29 px/ms in ~1190ms: the stride never sprints */
const BLOCK_MOVE_MS = 1200;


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
  fromX: number, pad = 46
): { x: number; y: number; w: number; h: number; hand: 'palm' } {
  // (VFX-REVIEW FIX-B) pad 28 → 46: at the host rig the drawn palm is
  // ~30px wide and the IK clearance clamp still seats it up to a
  // half-width deep into the strip — 28px of air let the fingertip wedge
  // kiss the glyphs (measured: the palm ON "at the balance sheet.",
  // 356.5s production cut). 46px keeps the drawn palm + wedge clear of
  // the plate at every rig the host register stages.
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
    register?: 'neutral' | 'wry' | 'warm' | 'grave';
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
    register: opts.register, // (U8/CD-1) the chapter's face register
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
  // (P2.2d) THE ACT-START GAG — the Principal's ledger. One scripted
  // 2-second bit per chapter (the ledger book he slams open at act
  // starts), keyed by the beat's 'ledger' prop: the recurring bit the
  // premium stick-man channels own.
  const ledgerGag = !!(s as any).ledger;
  // (U-P4) THE FULL-FRAME STATEMENT REGISTER — the beat's 'register'
  // prop steps one host beat per act out of the lectern: the headline
  // renders as a full-frame statement line on the statement grammar
  // (the seal metaphor + the palm dim), the figure presents from his
  // column. Same VO, four-times the visual variety.
  const statement = (s as any).register === 'statement';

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
  scenePlate(ctx, W, H, g.chapterTone, 1, hostFamily as any, { seed: String(`${g.chapterIdx}-${g.beat.scene.sceneKey ?? 'host'}`), t });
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

  // (SB-2 / U9) THE METAPHOR BECOMES OBJECTS. "Two warnings." presented
  // two warnings as text only — a drawable metaphor left unused on the
  // film's first act pivot. When the beat carries `tokens`, one gold
  // token per warning drops onto the desk as its word lands ("First:"
  // / "Second:"), numbered I and II, with the desk-settle contact
  // shadow. The tokens persist through the hold: the two warnings sit
  // on the desk in front of the banker for the whole beat.
  const tokens = (s.tokens as string[] | undefined) ?? null;
  if (tokens && tokens.length) {
    const beatWords = (g.sentenceWords ?? []).flat();
    const deskTop9 = H * 0.66;
    tokens.forEach((tok, i) => {
      const keyRe = i === 0 ? /^first/i : /^second/i;
      const wHit = beatWords.find((w) => keyRe.test(w.w));
      const onset = wHit ? wHit.t : 3200 + i * 3800;
      // (SB-2 round 2) A PHYSICAL CLINK, NOT A HOVER. The first pass read
      // the token mid-air for its whole 480ms window and the shadow faded
      // as it landed — the panel read "floating medallions". The fall now
      // runs gravity (easeIn quad, 420ms), rebounds 14px once, and seats
      // ON the desk surface with a shadow that GROWS as the token drops.
      const age9 = g.t - onset;
      if (age9 <= 0) return;
      const fallP = clamp01(age9 / 420);
      const air = (1 - fallP * fallP) - (fallP >= 1 && age9 < 580 ? Math.sin(clamp01((age9 - 420) / 160) * Math.PI) * 0.14 : 0);
      const tx9 = W * 0.615 + i * 190;
      const ty9 = deskTop9 + 26 - Math.max(0, air) * 96;
      ctx.save();
      ctx.globalAlpha = clamp01(age9 / 120);
      // the contact shadow — grows as the token approaches the desk,
      // full strength at rest (the token OWNS its seat on the walnut)
      ctx.fillStyle = rgba('#02050B', 0.38 * (1 - 0.55 * Math.max(0, air)));
      ctx.beginPath();
      ctx.ellipse(tx9, deskTop9 + 30, 30 * (0.55 + 0.45 * (1 - Math.max(0, air))), 8, 0, 0, Math.PI * 2);
      ctx.fill();
      // the token — a gold estate seal disc with the numeral
      const grad9 = ctx.createLinearGradient(tx9, ty9 - 26, tx9, ty9 + 26);
      grad9.addColorStop(0, PALETTE.goldDisplay);
      grad9.addColorStop(1, '#A9822C');
      ctx.fillStyle = grad9;
      ctx.beginPath();
      ctx.arc(tx9, ty9, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba('#7A5C16', 0.8);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(tx9, ty9, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgba(PALETTE.ivory, 0.5);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(tx9, ty9, 20, 0, Math.PI * 2);
      ctx.stroke();
      setFont(ctx, FONT_UI, 24, 800);
      ctx.fillStyle = '#1B2438';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tok, tx9, ty9 + 1);
      ctx.restore();
      // the landing strike — one ring at the touch instant
      if (age9 >= 420 && age9 < 640) impactRing(ctx, tx9, deskTop9 + 26, age9 - 420, 40, 260);
      registerText(`warning-token-${i}`, tx9 - 30, ty9 - 30, 60, 60, 0, 12);
    });
  }

  if (statement) {
    // ── (U-P4) THE STATEMENT COMPOSITION ──
    // The room is painted; the headline becomes a full-frame statement
    // line (the purposeSentence layout law), the seal hangs beside the
    // figure, the palm dims it — the reckoning-style statement the
    // report prescribes, from the beat's own copy.
    subjectHalo(ctx, W * 0.85, H * 0.44, W * 0.16, 1.1);
    // (VFX-REVIEW FIX-V2 / F-15) THE HOLD RE-COMPOSES PAST 12s. The
    // statement beat held ONE composition for 23.2s — the seal dimmed and
    // cracked at 1.9s, then only captions, motes and the cadence pulse
    // moved (the review: "the highest-stakes line of the film is its
    // least re-composed hold"). Past 55% of the beat (≥ 12s) the
    // composition lands its SECOND STATE: the seal's break WIDENS — the
    // two halves shear apart and a fragment falls to the desk and settles
    // (the film's own impact grammar) — and a gold rule inks on under the
    // thesis line. The same beat reads as two compositions.
    const s12Dur = g.beatP > 0.001 ? g.t / g.beatP : g.d;
    const reT0 = Math.max(12000, s12Dur * 0.55);
    const reP = easeOutCubic(clamp01((t - reT0) / 620));
    const sealSt = statementSeal(g, W * 0.735, H * 0.265, 72, reP);
    const flat = headline.replace(/\n/g, ' ');
    const stLines = flat.split(' — ');
    let stSize = 84;
    for (const ln of stLines) stSize = Math.min(stSize, fitText(ctx, ln, W * 0.56, FONT_DISPLAY, 84, 600));
    stSize = Math.max(stSize, TYPE_FLOOR + 14);
    const stIn = 0.55 + 0.45 * clamp01((t - 150) / 700);
    ctx.save();
    ctx.globalAlpha = stIn;
    ctx.translate(0, (1 - easeOutExpo(clamp01((t - 150) / 700))) * 22);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    setFont(ctx, FONT_DISPLAY, stSize, 600);
    stLines.forEach((ln, i) => {
      const pop2 = clamp01((t - 220 - i * 160) / 620);
      ctx.save();
      ctx.globalAlpha = stIn * pop2;
      ctx.fillStyle = i === stLines.length - 1 ? PALETTE.goldDisplay : PALETTE.ivory;
      ctx.fillText(ln, W * 0.115, H * 0.44 + i * stSize * 1.18);
      ctx.restore();
    });
    if (sub) {
      setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 600);
      ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
      ctx.fillText(sub, W * 0.115, H * 0.44 + stLines.length * stSize * 1.18 + 34);
      // (VFX-REVIEW FIX-V2 / F-15) the second state's rule inks on under
      // the thesis line at the re-compose instant
      if (reP > 0) {
        drawRule(ctx, W * 0.115, H * 0.44 + stLines.length * stSize * 1.18 + 62, W * 0.2 * reP, 0.7 * reP);
      }
    }
    ctx.restore();
    registerText('statement-block', W * 0.115 - 20, H * 0.44 - stSize * 0.85, W * 0.58, stLines.length * stSize * 1.18 + 90);
    deskPresenter(g, {
      side: 'right',
      x: W * 0.85, groundY: stageGroundY(H), rig: 2.7,
      gesture: 'counsel',
      pointAt: t > 1150 ? { ...sealSt, hand: 'palm' as const } : undefined,
    });
    goldMotes(ctx, W, H, t, 1.1);
    return; // the statement register owns the beat
  }

  // ── the host — blocking between the sentence blocks (B3) ──
  // The old cut teleported: a new sentence hashed to a new block and
  // hx snapped 80-250px in one frame, mid-scene, on screen. Now the
  // change is staged: the host WALKS the gap (stride phase consumed by
  // the rig, B2) or tweens a short step with easeInOutCubic, and lands
  // with the body's squash (B5).
  const entry = (s.entrance as string) ?? undefined;
  // (P3.4 THE BLOCKS ACTUALLY FIRE) the hash keyed two consecutive
  // sentences to the same block more often than not — the audit's strips
  // measured zero real walks across eleven host beats. The block now
  // cycles with the SENTENCE ordinal (0→1→2→0): every host beat walks
  // once or twice for real, at the boardroom cap, and lands with the
  // body's squash. Deterministic in the sentence clock — scrub-safe.
  const sentOrdinal = Math.max(0, (g.sentenceOnsets ?? []).filter((o) => o <= g.t).length - 1); // (keying) g.t is BEAT-local — sentenceT resets per sentence and would freeze the cycle
  const blockIdx = BLOCKS.length ? sentOrdinal % BLOCKS.length : 1;
  const prevIdx = Math.max(0, sentOrdinal - 1) % BLOCKS.length;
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
  // the host's stage light — rides the WALKED seat (the old lamp pool
  // sat at a fixed 0.30W; once the blocks spread, the host walked out of
  // his own key light — the dim-first-seconds read the audit flagged)
  subjectHalo(ctx, hx, H * 0.42, W * 0.20, 1.2); // (S03) the walked seat's lamp holds the figure one read above the room
  const pose = poseAt(t + 200, {
    gesture: walkPhase !== undefined ? 'walkPose' : gesture,
    speaking: g.speaking,
    sentenceId: g.sentenceId,
    prevSentenceId: g.prevSentenceId,
    sentenceT: g.sentenceT,
    wordTimes: g.gWordTimes,
    pointBias: 'right',
  });
  // (P3.4) THE CADENCE WEIGHT-SHIFT — the host's weight moves on the
  // room's own clock (effects.cadenceWeightShift, −1..1): the near
  // shoulder sinks 2.5px, the pelvis counter-tilts 3°. With the cane
  // grip (P2.2b) the weight visibly passes onto the stick; the free
  // hand's cuff rides the shift. Body lives, register stops being
  // wallpaper.
  {
    const wShift = cadenceWeightShift(t);
    pose.shoulderDrop += 2.5 * wShift;
    pose.pelvisTilt += 3 * wShift;
  }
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
    ? edgeTarget({ x: W * 0.52, y: H * 0.24, w: W * 0.40, h: H * 0.42 }, hx)
    : undefined;
  // (U8/CD-1) THE FACE FOLLOWS THE CHAPTER'S REGISTER. The resting mouth
  // was one fixed grin in every calm hold; the smile ladder now keys to
  // the chapter's own register — the case against reads grave, the close
  // reads warm, the case files wry. One map, deterministic per chapter.
  const HOST_FACE_REGISTER: ('neutral' | 'wry' | 'warm' | 'grave')[] =
    ['neutral', 'neutral', 'neutral', 'wry', 'wry', 'neutral', 'warm', 'grave', 'warm'];
  drawHost(g, hx, { pose, faceScale: 1 + facePop, talking: g.speaking, walkPhase, landAt, pointAt, register: HOST_FACE_REGISTER[Math.min(g.chapterIdx, HOST_FACE_REGISTER.length - 1)] });

  // (P2.2d) THE LEDGER GAG — the book slams open ON the desk edge in
  // front of the host as the act starts: the pages settle, the ink rules
  // show, the bit ends before the argument begins (one 2-second beat,
  // then the room works).
  if (ledgerGag) {
    // (VFX-REVIEW FIX-J / F-17) THE BIT REGISTERS AS A BIT. The old slam
    // drew a 106px-wide book half-buried at the host's feet — measured on
    // the production cut it reads as a white sliver for 2s and the film's
    // recurring act-start bit never lands. The ledger now slams at the
    // size the desk props already use: a 340px open ledger ON the desk
    // edge with a contact shadow, a two-stage slam (the cover bangs open,
    // the pages settle with a micro-bounce) and an impact ring at the
    // instant of the bang. Same window, same fade-out clock — the
    // composition law is untouched.
    const gagP = clamp01(t / 380);
    const gagOut = 1 - clamp01((t - 2000) / 420);
    if (gagOut > 0.01) {
      const slamAt = 300;
      const shake = microShake(t, slamAt, 9);
      ctx.save();
      ctx.globalAlpha = 0.95 * gagOut;
      ctx.translate(hx + 168 + shake.dx, deskEdgeY(H) + 14 + shake.dy);
      // the contact shadow — the desk-settle law every other prop follows
      ctx.fillStyle = rgba('#02050B', 0.4 * gagOut);
      ctx.beginPath();
      ctx.ellipse(0, 34, 196, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      if (t >= slamAt && t < slamAt + 340) impactRing(ctx, 0, -6, t - slamAt, 50, 300);
      const bw2 = Math.max(8, 170 * easeOutBack(gagP));
      const bh2 = 96;
      // the cover — one visible bang: the left cover rotates open over
      // the first 220ms while the right page seats flat
      // (VFX-REVIEW F-14) THE COVER JOINS THE MATERIAL WORLD. The cover
      // filled #191309 — a near-black slab at full opacity against the
      // navy room and the walnut desk, the one prop outside the film's
      // warm walnut/ivory/gold material world (the review: "the recurring
      // act-start bit flashes a black slab"). The cover now wears the
      // palette's own goldWash — the warm dark-leather register the
      // ledger's gilded hardware already lives in — with the gold edge
      // hairline it always carried.
      const flipP = clamp01((t - 40) / 220);
      ctx.save();
      ctx.rotate((1 - easeOutBack(flipP)) * -0.5);
      ctx.fillStyle = rgba(PALETTE.goldWash, 0.98);
      roundRect(ctx, -bw2 - 9, -bh2 / 2 - 8, bw2 * 2 + 18, bh2 + 16, 11);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
      ctx.lineWidth = 2;
      roundRect(ctx, -bw2 - 9, -bh2 / 2 - 8, bw2 * 2 + 18, bh2 + 16, 11);
      ctx.stroke();
      ctx.restore();
      // the pages — settle bounce keyed to the slam instant
      const settle = 1 + (t >= slamAt && t < slamAt + 200 ? Math.sin(clamp01((t - slamAt) / 200) * Math.PI) * 0.03 : 0);
      ctx.scale(settle, settle);
      ctx.fillStyle = rgba(PALETTE.ivory, 0.97);
      roundRect(ctx, -bw2, -bh2 / 2, bw2 - 4, bh2, 6);
      ctx.fill();
      roundRect(ctx, 4, -bh2 / 2, bw2 - 4, bh2, 6);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.75);
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(0, -bh2 / 2 + 5); ctx.lineTo(0, bh2 / 2 - 5); ctx.stroke();
      ctx.strokeStyle = rgba(PALETTE.ink, 0.4);
      ctx.lineWidth = 1.6;
      for (let ry2 = -bh2 / 2 + 22; ry2 < bh2 / 2 - 16; ry2 += 17) {
        ctx.beginPath(); ctx.moveTo(-bw2 + 20, ry2); ctx.lineTo(-18, ry2);
        ctx.moveTo(18, ry2); ctx.lineTo(bw2 - 20, ry2); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ── the type block — the right two-thirds ──
  // (AR-3 — the rendered-evidence review) THE BLOCK RESPECTS THE PLATE
  // KEEP-OUT. The engine publishes the wall hang's footprint (theme.ts
  // plateFootprint) and the host block ignored it: the gold serif line
  // ("that never happened.", 44.0s zoom) ran THROUGH the portrait
  // frame's gold border — a visible untidy seam in the film's card
  // register. The wrap width now clamps to the clear band left of the
  // hang (24px air), so the headline, the rule and the sub all file
  // BESIDE the art from one source of truth.
  const tx = W * 0.52;   // (VFX-REVIEW U-3) clear of the walked blocks
  const plateFoot3 = plateFootprint();
  const tw = plateFoot3
    ? Math.max(W * 0.22, Math.min(W * 0.40, plateFoot3.x - 24 - tx))
    : W * 0.40;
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
    // (VFX-REVIEW F-07) THE HEADLINE PRE-SEATS WITH THE CUT. The lines
    // inked on from 220ms — ~1s of empty headline zone after every host
    // cut (the review measured the 0:41.1 cut open on an empty type
    // column: "~100ms after a host cut the display headline must already
    // be present"). The display line now rides the same pre-seat law the
    // kicker chip and the sub already own — readable alpha from the cut's
    // first frame, the 220ms ink-on stagger kept as the settling ease.
    ctx.globalAlpha = Math.max(inP, clamp01(t / 220)) * (0.6 + 0.4 * pop);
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
  // (P3.3c) THE LISTENER LIVES — keyed to the SENTENCE clock. The
  // speaker breathes/leans (the talk system); the LISTENER reacts: a
  // 6° head tilt on accent words, a brow raise, and the cadence
  // weight-shift riding the pose. The duo's long holds stop being two
  // cutouts flanking a speech card.
  const duoCadence = cadenceWeightShift(t);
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
    // (VFX-REVIEW FIX-I / F-14) THE DEFER CASTS THE SKEPTIC. The heir's
    // differentiators (fringe, no glasses, brass tie) are all INSIDE the
    // navy family — at 320px the two figures read as twins: same value
    // coats, same skull, same silhouette. The Skeptic is two VALUE steps
    // away (charcoal coat, steel rim, rolled sleeves, bulk build) — the
    // casting law ("read WHO is talking") survives the thumbnail.
    secondVariant = 'skeptic';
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
  } else if (mode === 'speed' || mode === 'definition') {
    // (FRAME-AUDIT S29) THE SPEAKER LIVES ON THE SENTENCE CLOCK. The
    // speed/definition duo froze the second figure in one pose for the
    // whole 36s hold. When the second figure owns the line, his gesture
    // cycles with the sentences (weigh → present → counsel → lean-in):
    // the speaker visibly argues, the listener (the host) reacts.
    const duoCycle = ['weigh', 'presentL', 'counsel', 'leanIn'];
    const siD = Math.max(0, (g.sentenceOnsets ?? []).filter((o) => o <= g.t).length - 1);
    secondVariant = mode === 'speed' ? 'skeptic' : 'heir';
    if (speakerIsSecond(g, mode)) {
      poseB = poseAt(t + 1000, { gesture: duoCycle[siD % duoCycle.length], speaking: talking, sentenceId: g.sentenceId, wordTimes: g.gWordTimes });
    } else {
      poseB = mode === 'speed' ? POSES.weigh : POSES.shrug;
    }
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
    // (CLASP-5) THE WALK-AWAY NEVER STEALS THE HANDSHAKE. The twist onset
    // keyed to "the last onset that leaves the arc room" — with a sparse
    // sentence structure that onset could be t=0, and the listener TURNED
    // AND WALKED DURING THE GRIP (the U6 probe caught it: bWalk true at
    // 900ms, the second figure 340px from his clasp, reach clamp 342px).
    // The twist must land AFTER the handshake's release + step-forward:
    // the grip owns the floor first, the speaker steps, THEN the
    // walk-away beat plays on the beat's own twist line.
    const POST_SHAKE = 2300;
    let twist = -1;
    for (let i = onsets.length - 1; i >= 0; i--) {
      if (onsets[i] >= POST_SHAKE && beatDur - onsets[i] >= ARC) { twist = onsets[i]; break; }
    }
    if (twist < 0 && beatDur - POST_SHAKE >= ARC) twist = Math.max(POST_SHAKE, beatDur - ARC);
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
  // (P3.3c) THE STAGED HANDSHAKE — mode 'roles': shake (1.2s) → release
  // → the speaker steps half-pace forward on his first sentence. The
  // film's longest scene (48.4s) no longer opens on a frozen clasp;
  // three visible events land inside the first 4 seconds.
  // (CLASP-1) THE CLASP IS SOLVED FROM THE RIG, NOT SEATED. The old
  // contact was a hard-coded 0.452W point: the Skeptic's 0.62W stance put
  // the two near shoulders ~505px apart against ~440px of combined arm
  // reach — geometrically impossible to clasp, and the rig's silent reach
  // clamp parked both hands short (the bug that shipped four
  // "panel-verified" rounds). The clasp point is now DERIVED: both near
  // shoulders (origin + 26.8·rig) and both arms' max extension
  // (86·rig·0.985, the rig's own clamp) define the reachable band; the
  // clasp seats at the band's midpoint so both hands land on ONE point.
  // (CLASP-2) THE SKEPTIC CLOSES THE STANCE. The stance closes just
  // enough that the band exists with ≥12px of slack per arm — a man
  // stepping in for a grip, not a teleport. (CLASP-3) THE FOUNDER GRIPS
  // TOO: the host's contact chain gains the roles branch — both hands
  // land on the same seat, the grip is mutual.
  // (F-19 / AN-1) THE SHAKE IS A HANDSHAKE, NOT A TREMOR. The old bob
  // was sin(t/120)·4 — a ±4px vibration at ~4.2Hz; a handshake reads at
  // 2–3Hz with ±10–16px full-arm arcs. The clasp now pumps at 2.5Hz
  // (400ms period) with a ±13px vertical arc, plus the anticipatory lift
  // into the grip (the first 250ms) and the settle at release — the
  // film's one two-character emotional beat finally moves like one.
  let shakeContact: { x: number; y: number; hand?: string; bend?: 1 | -1 } | undefined;
  let rolesStep = 0;
  // (CLASP-2) the Skeptic's roles-mode stance — assigned inside the shake
  // block from the reach-band solve, consumed by the draw call below.
  let rolesHeirX = W * 0.62;
  if (mode === 'roles') {
    const SH0 = 500, SH1 = 1700;
    // (CLASP-1) the shake runs BEFORE any speaker step, so the geometry
    // is static for the whole grip: both rigs at their rest scale.
    const hostRigShake = 2.62;
    const heirRigShake = 2.59;
    const hostShX = W * 0.285 + 26.8 * hostRigShake;
    const rHost = 86 * hostRigShake * 0.985;
    const rHeir = 86 * heirRigShake * 0.985;
    // (CLASP-2) close the stance only as far as the reach band demands:
    // shoulder separation = rHost + rHeir − 24 (≥12px slack per arm).
    const needSep = rHost + rHeir - 24;
    const curSep = (W * 0.62 - 26.8 * heirRigShake) - hostShX;
    rolesHeirX = curSep > needSep
      ? hostShX + 26.8 * heirRigShake + needSep
      : W * 0.62;
    // the clasp seats at the midpoint of the two near shoulders
    const claspX = (hostShX + (rolesHeirX - 26.8 * heirRigShake)) / 2;
    const shakeY = groundY - H * 0.315;
    if (t >= SH0 && t < SH1) {
      const ts = t - SH0;
      // (F-19) the handshake pump: 2.5Hz, ±13px, with a 250ms
      // anticipatory lift INTO the grip and an ease-out settle into the
      // pump's arc — the arm arrives, then the grip pumps.
      const liftIn = easeOutCubic(clamp01(ts / 250));
      const pump = Math.sin((ts - 250) / 400 * Math.PI * 2) * 13 * clamp01((ts - 250) / 180);
      const bob = -10 * (1 - liftIn) + pump * liftIn;
      shakeContact = { x: claspX, y: shakeY + bob, hand: 'grip' };
    }
    // (CLASP-4 companion) the step-forward is the RELEASE beat: the grip
    // owns the hand for the whole 1.2s shake, the speaker steps on the
    // sentence after release — never mid-grip.
    const ons0 = g.sentenceOnsets ?? [];
    const onset0 = Math.max(SH1, ons0.length ? ons0[0] : SH1);
    rolesStep = t >= SH1 ? 60 * easeOutCubic(clamp01((t - onset0) / 600)) : 0;
  }
  // the LISTENER reacts (host listens when the second owns the line)
  if (speaker2 && !bWalk) {
    const reactK = accentPulse(g.t, g.gWordTimes);
    if (reactK > 0) {
      poseHost.headTilt += 6 * reactK;
      poseHost.browRaise = Math.max(poseHost.browRaise, 0.2 * reactK);
      poseHost.shoulderDrop += 2.5 * reactK;
    }
    poseHost.shoulderDrop += 2.5 * duoCadence;
    poseHost.pelvisTilt += 3 * duoCadence;
  }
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
  // (U4b/LX-1) THE FIGURE CASTS: the wall-shadow pass rides the subject
  // inside the rig (one site covers every figure in the film).
  subjectHalo(ctx, W * 0.30, H * 0.44, W * 0.2, speaker2 ? 0.8 : 1.25);
  drawStickmanV3(ctx, W * 0.285 + (mode === 'roles' && !speaker2 ? rolesStep : 0), groundY, hostRig, t, {
    pose: poseHost,
    register: 'neutral', // (U8/CD-1) the duo host's resting face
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
        // (CLASP-3) THE FOUNDER GRIPS TOO: the roles branch lands the
        // host's near hand ON the same derived clasp seat — the grip is
        // mutual, not one arm reaching into space.
        : mode === 'roles' && shakeContact
          ? { x: shakeContact.x, y: shakeContact.y, hand: 'grip', bend: 1 }
          : undefined,
  });
  // the second figure — the Heir / the Skeptic, in THEIR material.
  // (P3.3c) the LISTENER reacts: when the host owns the line, the
  // second figure's pose carries the accent-word tilt, the brow raise
  // and the cadence weight-shift. The speaker steps half-pace forward
  // on his first sentence (the staged handshake's release beat).
  if (!speaker2) {
    const reactK = accentPulse(g.t + 600, g.gWordTimes);
    if (reactK > 0) {
      poseB = {
        ...poseB,
        headTilt: poseB.headTilt + 6 * reactK,
        browRaise: Math.max(poseB.browRaise, 0.2 * reactK),
        shoulderDrop: poseB.shoulderDrop + 2.5 * reactK,
      };
    }
    poseB = { ...poseB, shoulderDrop: poseB.shoulderDrop + 2.5 * duoCadence, pelvisTilt: poseB.pelvisTilt + 3 * duoCadence };
  }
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
  drawStickmanV3(ctx, bWalk ? bWalk.x : (mode === 'roles' ? rolesHeirX - (speaker2 ? rolesStep : 0) : heirX), groundY, heirRigFinal, t + 600, {
    pose: heirPoseFinal,
    register: 'wry', // (U8/CD-1) the Skeptic's dry resting face — the duo's casting read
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
      : mode === 'roles'
        ? shakeContact as any
        : undefined,
    pointAt: bWalk
      ? undefined
      : mode === 'roles' && shakeContact
        ? undefined // the clasp owns the hand for the shake's 1.2s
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
    const cw = W * 0.40; // (VFX-REVIEW FIX-D) 0.46W → 0.40W: the plate's right foot sat in the defer gesture's raised-arm lane — the heir's forearm crossed the card's lower-right corner. Narrowing the card moves its foot out of the arm lane without touching the copy.
    const ch = H * 0.128;
    const cx = W / 2;
    const cy = H * 0.040; // (VFX-REVIEW FIX-D) 0.052H → 0.040H: a step more air above the speakers' crests
    estateCard(ctx, cx - cw / 2, cy, cw, ch, { tone: 'gold', shadow: 0.35 });
    // the wrap MUST measure with the caption's own font — set it first
    // (SP FIX) THE DIALOG IS THE SMALLEST BODY TEXT NO MORE. The plate's
    // 27–29px copy was the smallest reading text on screen while the
    // scene had nothing else to read. The caption now floors at the
    // 32px label register and MEASURES at its drawn size, so the wrap
    // never lies about the line widths.
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR), 600);
    const capLines = wrapWords((w) => ctx.measureText(w).width, caption, cw - 90, 2);
    // (VFX-REVIEW FIX-K / F-19) THE ORPHAN LAW FOLLOWS THE CAPTION PILL.
    // The dialog plate wrapped with the raw width wrap — a one-word
    // orphan ("West." centered alone under a full line) shipped on the
    // defer beat. The pill's own H9 balancer (textfx.ts) walks one word
    // down when the last row carries a single word under a much wider
    // row; the plate now runs the same law so the dialog never ships a
    // lone dangling word.
    if (capLines.length > 1 && capLines[capLines.length - 1].split(/\s+/).filter(Boolean).length === 1) {
      const prevW = ctx.measureText(capLines[capLines.length - 2]).width;
      const lastW = ctx.measureText(capLines[capLines.length - 1]).width;
      if (prevW > (cw - 90) * 0.62 && prevW + lastW > (cw - 90) * 0.66) {
        const words = capLines[capLines.length - 2].split(/\s+/);
        if (words.length > 2) {
          const moved = words.pop() as string;
          capLines[capLines.length - 2] = words.join(' ');
          capLines[capLines.length - 1] = `${moved} ${capLines[capLines.length - 1]}`;
        }
      }
    }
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
      // (VFX-REVIEW F-08) THE CHEVRON SEATS ABOVE THE CREST. The anchor
      // sat at the head's cheek line (y + r*0.25, x + r + 18) — on the
      // two-value face the gold chevron printed ON the cheek/jaw read as
      // a stray mark on the speaker's face. The tail now lands just
      // ABOVE the hair crest (y − r − 16), beside the head's x — the
      // chevron points DOWN at the speaker's head, the line is owned and
      // the face stays untouched.
      const tx = dampHead ? dampHead.x + side * (dampHead.r + 12) : spX + side * 46;
      const ty = dampHead ? dampHead.y - dampHead.r - 16 : groundY - 234 * spRig * 0.795 - 60;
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
      // the chevron at the speaker's end — a down-pointing wedge aimed at
      // the head below it
      ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.95 * inP);
      ctx.beginPath();
      ctx.moveTo(x1 - 9, y1 - 11);
      ctx.lineTo(x1 + 9, y1 - 11);
      ctx.lineTo(x1, y1 + 7);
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
  // (U-P1.2) the brace's raised arms cross the synthesis plate's band —
  // the film's own staged grip declares its corridor for the window.
  if (braceK > 0.01) declareWorkZone('reckoning-brace', W * 0.30, H * 0.09, W * 0.40, H * 0.14);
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
    ctx.moveTo(cardCx(0), H * 0.30);
    ctx.quadraticCurveTo(cardCx(0) + W * 0.10, H * 0.19, W * 0.46, H * 0.175);
    ctx.moveTo(cardCx(1), H * 0.30);
    ctx.quadraticCurveTo(cardCx(1) - W * 0.10, H * 0.19, W * 0.54, H * 0.175);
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
    registerText('reckoning-synthesis', W * 0.5 - tw / 2 - 44, H * 0.155 - 52, tw + 88, 104, 0, 50); // (FIG-06 + guard) the crest's air graze measures 46px; the type's own band sits 60px deeper — the allowance covers the air, not the ink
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
  // (VFX-REVIEW U-8a) THE FRAME-EDGE GATE'S OWN FINDING — the plate's raw
  // seat sat 19.2px from the design edge, under the gate's 24px canvas
  // margin at the live camera state (the sweep flagged 1527.2s). The seat
  // clamps to a 60px design margin — post-camera ≥ 24px at every state.
  const px = Math.max(60, W * 0.29 - pw / 2);
  const py = H * 0.185 + (1 - easeOutExpo(inP)) * 26;
  // (FRAME-AUDIT FLAW-27) THE DEBATE PLATE LEAVES THE VOID CLASS. The
  // #0A1322 glass at 0.9 alpha measured ~1.2:1 on the wall — a navy void
  // with floating text held for 26s. The film's own statement material
  // law (U4) applies: the key lamp pools on the plate, the glass lifts
  // to #17244A (~2:1 on the wall — the frame's value mass stays the gold
  // frame below), and the plate keeps its gold hardware.
  // (L-18) THE CORNER NEVER GOES DARK AT THE CUT. The pool rode the
  // plate's 500ms slide — the lower-left read as a dark slab early in the
  // beat. The light pre-seats in 160ms.
  glowPool(ctx, px + pw * 0.5, py + ph * 0.5, pw * 0.9, PALETTE.key, 0.24 * clamp01(t / 160));
  ctx.fillStyle = rgba('#17244A', 0.94);
  roundRect(ctx, px, py, pw, ph, 20);
  ctx.fill();
  // (gate 7) the gold frame carries the plate's value mass
  ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.95);
  ctx.lineWidth = 3.4;
  roundRect(ctx, px + 1, py + 1, pw - 2, ph - 2, 20);
  ctx.stroke();
  drawSeal(ctx, px + 76, py + ph * 0.26, 40, 1);
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 2), 800);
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
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 8), 700);
  const rowBase = 'THE ROCKEFELLERS  \u00b7  THE VANDERBILTS';
  const rowAsk = '  \u00b7  YOUR FAMILY?';
  const rowBaseW = ctx.measureText(rowBase).width;
  // the dynasty names recede as the ask takes the row's value mass
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92 - 0.37 * act2E);
  ctx.fillText(rowBase, px + 70, stakesY);
  // "YOUR FAMILY?" lifts: gold, heavier, 6px rise
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 8) + 1, 800);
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
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 8), 700);
  // the gold kicker rule — the plate's value accent (gate 7)
  ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.95);
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(px + 70, py + ph * 0.90);
  ctx.lineTo(px + 70 + 190, py + ph * 0.90);
  ctx.stroke();
  ctx.restore();
  registerText('comment-plate', px, py, pw, ph);

  // (U9 follow-up) THE STANCE CLOSES TO THE CONTACT. 0.765W put the plate's
  // 55%-height seat ~410px from the shoulder — past the reach envelope, so
  // the palm parked ~40px short. The column seats at 0.70W: the contact
  // lands honest and the elbow law still owns the joint.
  // (U9 reviewer pass) 0.70W still parked the palm ~90px short — the column
  // closes to 0.665W, inside the honest reach at the 55% seat.
  const figX = W * 0.665;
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
    // (UPG-9 / S-08) THE CONTACT RE-SEATS AT 55% OF THE PLATE'S HEIGHT. The
    // old band spanned the full plate — the solver rode the touch height to
    // the top edge and the elbow crowned the shoulder→hand line: a heavy
    // gold arc hooking OVER the plate. Now the pointAt band centers on 55%
    // (drives the lean) and the contact seat pins the hand to the same
    // height with the grip glyph — the shoulder→hand line stays shallow and
    // the elbow law keeps the joint under it.
    // (VFX-REVIEW U-2) THE CONTACT DROPS BELOW THE SHOULDER. At 0.49/0.55
    // of the plate the touch seat sat AT shoulder height on the far side
    // of the body — the two-bone IK's only legal solve arced the elbow
    // UP and OVER the shoulder→hand line: a ~600px gold banana hooking
    // over the plate (render-verified at 78.8s). Both seats drop into the
    // below-shoulder band (0.62 band center / 0.70 contact, beside the
    // ask row the beat is actually about): the shoulder→hand line now
    // descends shallowly, the elbow law owns the joint, the arm reads as
    // a present, not a loop.
    pointAt: t > 950
      ? { x: px + pw + 6, y: py + ph * 0.62, w: 14, h: ph * 0.12, hand: 'palm' as const }
      : undefined,
    contact: t > 950
      ? { x: px + pw + 6, y: py + ph * 0.70, hand: 'grip' }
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
    // (FRAME-AUDIT S31) THE POINTER IS A SPEECH TAIL, NOT A WIRE. The bare
    // 2.6px curve from the plate to the shoulder read as a stray wire. A
    // tapered gold wedge fills under the curve — a real speech tail that
    // grows out of the plate and lands on the speaker, with the stroke
    // reading as its edge.
    // (VFX-REVIEW FIX-L / F-22) THE TAIL IS A TAPERED TAIL, NOT A LASER.
    // On the production cut the 2.6px curve + its 0.40-alpha under-fill
    // measured ~5px of visible ink on the navy wall — the rendered read
    // at 750.1s is exactly the report's "thin laser line": a pointer-ray
    // with two node dots aimed at the speaker. The wedge now carries the
    // film's own gold at a readable alpha with a wider base and a
    // heavier edge stroke, and the node dots shrink one step: the
    // connection reads as a tapered speech tail growing out of the
    // plate, not a ray.
    ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.72 * inP);
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 16);
    ctx.quadraticCurveTo((x0 + x1) / 2, y1 - 60, x1, y1);
    ctx.quadraticCurveTo((x0 + x1) / 2, y1 - 44, x0, y0 + 16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, y1 - 60, x1, y1);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.goldDisplay, 0.95 * inP);
    ctx.beginPath();
    ctx.arc(x1, y1, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0, y0, 2.6, 0, Math.PI * 2);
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
  // (U-P7) THE SAVE ARTIFACT BECOMES THE SUBSCRIBE MOMENT. The audit
  // card — the film's most-screenshot frame — IS the end screen's left
  // half: the five questions the viewer is asked to save sit beside the
  // subscribe row, so the screenshot travels with the channel mark. The
  // conversion furniture re-centers on the right half. (The question
  // copy is the P5-cut, one-line law — the card reads at 480p.)
  {
    const ax = W * 0.050;
    const aw = W * 0.415;
    const ay = H * 0.115;
    const ah = H * 0.66;
    const aPop = clamp01((t - 60) / 520);
    ctx.save();
    ctx.globalAlpha = inP * aPop;
    estateCard(ctx, ax, ay, aw, ah, { tone: 'ivory', rule: false, shadow: 0.5 });
    cornerTicks(ctx, ax + 14, ay + 14, aw - 28, ah - 28, 18, 0.55);
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR - 4), 800); // (VFX-REVIEW F-18) the audit kicker clears the 28px floor
    ctx.fillStyle = PANEL_INK.bronze;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.letterSpacing = '3px';
    ctx.fillText('THE FIVE-QUESTION AUDIT', ax + 36, ay + 52);
    ctx.letterSpacing = '0px';
    ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax + 36, ay + 66);
    ctx.lineTo(ax + 36 + 150, ay + 66);
    ctx.stroke();
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR - 4), 700); // (VFX-REVIEW F-18)
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.85);
    ctx.fillText('Run it at the next family meeting. Or dinner.', ax + 36, ay + 94);
    let qy = ay + 132;
    AUDIT_QUESTIONS.forEach((q, qi) => {
      const rowH2 = (ah - 160) / AUDIT_QUESTIONS.length;
      setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR - 4), 800); // (VFX-REVIEW F-18) the audit kicker clears the 28px floor
      ctx.fillStyle = PANEL_INK.bronze;
      ctx.fillText(`${qi + 1} \u00b7 ${q.kicker}`, ax + 36, qy);
      // (VFX-REVIEW FIX-G) MEASURE AT THE DRAWN SIZE. The question drew
      // through setFont's label floor at 32px while wrapWords measured at
      // 30px — the wrap widths ran ~6% short and long questions broke
      // with orphan tails ("…exists | to…"?"). Measure at the floored
      // size so the wrap is honest.
      setFont(ctx, FONT_UI, Math.max(30, LABEL_FLOOR), 600, 'audit-question', { raw: true });
      ctx.fillStyle = PALETTE.ink;
      const qLines = wrapWords((w2) => ctx.measureText(w2).width, q.q, aw - 76, 2);
      // (VFX-REVIEW FIX-G2 / F-09) THE ORPHAN LAW CLOSES THE WRAP. The
      // measure-at-drawn-size law made the wrap honest (32px in, 32px
      // drawn) — and the honest wrap of Q4 still left a one-word orphan
      // tail ("to…"?). The film's own caption balancer (textfx H9) walks
      // one word down when a single-word last row sits under a much wider
      // row; the save artifact's questions run the same law — the wrap is
      // balanced, no orphan, at the honest size.
      if (qLines.length === 2) {
        const lastWords = qLines[1].split(/\s+/).filter(Boolean);
        const firstWords = qLines[0].split(/\s+/).filter(Boolean);
        const firstW = ctx.measureText(qLines[0]).width;
        if (lastWords.length === 1 && firstWords.length > 2 && firstW > (aw - 76) * 0.62) {
          const moved = firstWords.pop() as string;
          qLines[0] = firstWords.join(' ');
          qLines[1] = `${moved} ${qLines[1]}`;
        }
      }
      qLines.forEach((ln, lj) => {
        ctx.fillText(ln, ax + 36, qy + 30 + lj * 34);
      });
      qy += rowH2;
    });
    ctx.restore();
    registerText('end-audit-card', ax, ay, aw, ah);
  }
  ctx.save();
  ctx.globalAlpha = inP;
  const cy = H * 0.40;
  const halfCx = W * 0.715; // (U-P7) the conversion furniture centers on the RIGHT half
  drawSeal(ctx, halfCx, cy - H * 0.185, H * 0.105, 1);
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
  ctx.fillStyle = rgba(PALETTE.gold, 0.95);
  ctx.textBaseline = 'middle';
  drawSpaced(ctx, g.channelName.toUpperCase(), halfCx, cy + 10, 6, 'center'); // (TEXT-03) drawSpaced
  ctx.textAlign = 'center'; // (TEXT-03 fix) the title + sources center on the seal
  const size = fitText(ctx, nextTitle, W * 0.42, FONT_DISPLAY, 58, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR + 4), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText(nextTitle, halfCx, cy + H * 0.095);
  drawRule(ctx, halfCx, cy + H * 0.14, W * 0.14, 0.8);
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 6), 600);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
  ctx.fillText('Sources for every figure are in the description \u2014 check my footnotes.', halfCx, cy + H * 0.175);
  ctx.restore();

  // (E2) the watch-next plates — two dark-glass cards with play chevrons
  // (M8) NO FAKE METADATA: the old plates baked durations for videos that
  // do not exist ("18:40", "24:12") — stale lies on the film's last
  // frame the moment episode timings slip. The chips carry evergreen
  // labels instead (the tag shortens so it fits the floored label size).
  const wn = [
    { title: 'The Trust Nobody Audits', tag: 'NEXT FILM', dur: 'NEXT FILM' },
    { title: 'The Inheritance Trap', tag: 'FULL FILM', dur: 'FULL FILM' },
  ];
  // (U-P7) the watch-next pair narrows and re-centers on the RIGHT half
  // (UPG-7 / S-11) THE HOLD STOPS BEING A STILL: each plate INKS ON at its
  // own arrival clock (600ms, staggered 240ms — the report's exact timing)
  // through the engine's draw-on reveal — the progressive-construction
  // mechanic (PMC 2023) on the film's last frame. The conversion block
  // seats in the lower two-thirds (0.635H plates / 0.845H ask) where the
  // YouTube UI and the viewer's thumb actually live, ON the walnut desk
  // band the room law already paints.
  const wnW = W * 0.225;
  const wnH = H * 0.155;
  const wnY = H * 0.635;
  wn.forEach((n, i) => {
    const arriveAt = 180;
    const p = clamp01((t - arriveAt - i * 240) / 600);
    const cx = W * (i === 0 ? 0.615 : 0.85);
    const px = cx - wnW / 2;
    const py = wnY;
    if (p <= 0) return;
    drawOnReveal(ctx, px, py, wnW, wnH, p, () => {
    ctx.save();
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
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 8), 800);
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
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 4), 700);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.85);
    ctx.fillText(n.dur, px + 74, py + wnH * 0.82);
    ctx.restore();
    });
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
  // (STANDALONE) the film ships as one standalone video — the ask carries
  // the channel, not a series promise.
  const label = 'SUBSCRIBE \u00b7 THE NEXT FILM IS COMING';
  const lw = ctx.measureText(label).width;
  const bw = lw + 150;
  const bx = W * 0.715 - bw / 2; // (U-P7) the ask lives on the RIGHT half, beside the saved artifact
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
