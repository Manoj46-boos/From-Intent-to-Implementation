/**
 * scenes-text.ts — the statement register: the film's big display
 * moments. bigText (the serif display over letterbox), quoteCard (the
 * engraved quotation plate), stampCard (the verdict stamp), auditCard
 * (the five-question save artifact).
 */

import { clamp, clamp01, easeOutExpo, easeOutCubic, easeInOutSine, stagger as staggerFn, hash01, hashStr, wrapWords } from './easing';
import {
  PALETTE, rgba, setFont, fitText, roundRect, drawSeal, cornerTicks,
  FONT_DISPLAY, FONT_UI, TYPE_FLOOR, LABEL_FLOOR, paintBg, TONE, CAPTION_ZONE_TOP, PANEL_INK,
  chip, chipWidth, drawOnReveal, estateCard, glowPool, scenePlate, drawSpaced } from './theme';
import { drawRule, letterbox, sealRing, goldMotes, cadencePulse, impactRing, microShake } from './effects';
import { SceneCtx } from './scene-context';
import { registerHeroArea, frameContext } from './composition';
import { registerText, registerTextPair, assertNoOverlap, registerGuardIntent } from './collision';
import { deskPresenter, statementSeal } from './scenes-cast';
import { setRevealFocus } from './narration';
import { walkIn, poseAt, POSES, blendPose } from './stickman';
import { drawStickmanV3 } from './stickman-v3';
import { subjectHalo } from './effects';
import { stageGroundY } from './scenes-host';
import { narratedReveal, activeRow, rowLiftK, rowDimA } from './narration';
import { getChapterFamily } from './theme';

/**
 * (U5 / AD-1) statementFurniture — THE LETTERBOX REGISTER GETS ITS ROOM.
 * The statement pivots and quotation plates held a serif line on a
 * near-empty room: the most furniture-free frames of the film landed
 * exactly where the edit says "cinema" (the letterbox promises a staged
 * shot and delivered an empty stage — the flattest retention moments sat
 * where the film is slowest). One piece of STANDING furniture per chapter
 * family now owns the frame's free lane — the walnut bench-class piece
 * the audit close already uses, with the family's own accent (the ledger
 * stacks a bound volume, the case family a document box, the court a
 * slender pedestal). Low-contrast, low-alpha, off the text block and the
 * presenter column; deterministic in t.
 */
export function statementFurniture(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  family: string,
  t: number,
  side: 'left' | 'right'
): void {
  const ground = stageGroundY(H);
  const benchW = W * 0.135;
  const bx = side === 'left' ? W * 0.045 : W * 0.815;
  const seatY = ground - H * 0.085;
  const legH = H * 0.085;
  ctx.save();
  ctx.globalAlpha = 0.85;
  // the legs
  ctx.fillStyle = rgba('#1A1420', 0.92);
  ctx.fillRect(bx + benchW * 0.10, seatY, W * 0.012, legH);
  ctx.fillRect(bx + benchW * 0.80, seatY, W * 0.012, legH);
  // the seat slab — walnut with the key-lit top
  const g = ctx.createLinearGradient(0, seatY, 0, seatY + H * 0.022);
  g.addColorStop(0, '#4A3524');
  g.addColorStop(1, '#2A1E15');
  ctx.fillStyle = g;
  ctx.fillRect(bx, seatY, benchW, H * 0.022);
  // the gold hairline — the film's edge law
  ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(bx, seatY);
  ctx.lineTo(bx + benchW, seatY);
  ctx.stroke();
  // the family accent — ONE object on the bench, in the family's material
  if (family === 'ledger' || family === 'heirs') {
    // the bound volume
    ctx.fillStyle = rgba('#263A63', 0.95);
    ctx.fillRect(bx + benchW * 0.24, seatY - H * 0.036, benchW * 0.5, H * 0.036);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(bx + benchW * 0.24, seatY - H * 0.036, benchW * 0.5, H * 0.036);
  } else if (family === 'case' || family === 'court') {
    // the case box
    ctx.fillStyle = rgba('#0E1B30', 0.95);
    ctx.fillRect(bx + benchW * 0.22, seatY - H * 0.044, benchW * 0.52, H * 0.044);
    ctx.strokeStyle = rgba(PALETTE.steel, 0.55);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(bx + benchW * 0.22, seatY - H * 0.044, benchW * 0.52, H * 0.044);
  } else {
    // the estate study: the seal weight — the estate's own stamp rest
    drawSeal(ctx, bx + benchW * 0.5, seatY - H * 0.024, H * 0.017, 1);
  }
  ctx.restore();
}

// ── bigText — the display statement ─────────────────────────────────────────
// (B17/B19) the old cut held 10–20s on two lines of text in an empty room
// — sparse plus static plus unlit reads as an unfinished slide. The beat
// now gets the figure and one prop: the presenter stands into the right
// third and the type block sits left-of-center.
// (U5) the letterbox register also gets its standing furniture (AD-1) —
// one bench-class piece per chapter family in the lane opposite the text.
export function bigTextScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  const s = g.s;
  const px = W * 0.21;
  const py = H * 0.24;
  const tone = (s.tone as string) ?? 'gold';
  const lines = (s.lines as string[]) ?? [''];
  const stamp = s.stamp !== false;

  paintBg(ctx, W, H, t, g.chapterTone);
  // (B20) the statement breathes on the cadence clock
  cadencePulse(ctx, W, H, t, hashStr(String(g.beat.scene.sceneKey ?? 'big')) % 89);
  // the statement frame — the cinema bars slide in
  const barsP = clamp01(t / 500) * clamp01((d - t) / 500);
  letterbox(ctx, W, H, barsP, 0.085);

  const kicker = (s.kicker as string) ?? null;
  // (UPG-F08) THE PIVOTS ALTERNATE SIDES. All four statement pivots shared
  // one composition — text left, presenter right — so by the third pivot
  // the register read as a template. Odd chapters mirror the block: text
  // right, presenter left, seal left. Every scripted element (kicker,
  // rule, guard rect, seal target, walk origin) rides the same flag.
  const alt = g.chapterIdx % 2 === 1;
  const textCx = W * (alt ? 0.58 : 0.42);
  // (U5 / AD-1) THE ROOM GETS ITS BENCH. The letterbox register's free
  // lane carries the chapter family's standing furniture — the staged
  // shot the cinema bars promise, no longer an empty stage.
  statementFurniture(ctx, W, H, getChapterFamily() ?? 'estate', t, alt ? 'right' : 'left');
  ctx.save();
  // (FRAME-AUDIT U4 / FLAW-10) THE FADE-IN DEAD FRAME IS GONE. The old
  // block cut in at 0.35 alpha — for ~0.8-1s after every hard cut the
  // statement was a near-blank frame (verified at 7:00). stampCard's ghost
  // law applies: the plate owns 0.75 alpha from t=0 (readable from the
  // cut's first frame), the kicker and the gold rule draw from t=0, and
  // only the last quarter of the settle rides the ease.
  const inP = 0.75 + 0.25 * clamp01(t / 700);
  ctx.globalAlpha = inP;
  const cy = H * 0.47 + (1 - easeOutExpo(inP)) * 30;
  // the kicker — (U4) seated from t=0, its gold rule with it
  if (kicker) {
    setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
    ctx.fillStyle = rgba(PALETTE.gold, 0.95);
    ctx.textBaseline = 'middle';
    // (TEXT-03 / M12) spacing through drawSpaced — identical pixels on
    // every target, no reliance on the browser-only letterSpacing property
    drawSpaced(ctx, kicker.toUpperCase(), textCx, H * 0.28, 6, 'center');
    drawRule(ctx, textCx, H * 0.315, W * 0.12, 0.7);
    ctx.textAlign = 'center'; // (TEXT-03 fix) the display lines center on the block axis
  }
  // the display lines — engraved serif, one gold
  // (P3.1 / audit B10) the lines draw CENTERED on the block's axis: the
  // old draw inherited a left-aligned canvas state, so every line ran
  // from textCx RIGHTWARD — into the presenter's column, where the
  // raised hand grazed the line's tail ("position." / "unhedged one.",
  // frame 45). Centered, the block sits left-of-center as designed and
  // the registered guard rect matches the glyphs.
  setFont(ctx, FONT_DISPLAY, 84, 600);
  let size = 84;
  for (const ln of lines) {
    size = Math.min(size, fitText(ctx, ln, W * 0.60, FONT_DISPLAY, 92, 600));
  }
  size = Math.max(size, TYPE_FLOOR + 8);
  setFont(ctx, FONT_DISPLAY, size, 600);
  ctx.textAlign = 'center';
  // (F-SB2) THE THIRD STATE. A 20s+ statement beat held two states (the
  // lines in, the gold underline at 6.2s) and then sat still. From the
  // beat's fourth sentence (62% of the beat when there are fewer) the
  // verdict line takes the stage: it grows 8% about its own centre while
  // the other lines dim to 55% — one recomposition, on the narration.
  const sOns3 = g.sentenceOnsets ?? [];
  const thirdAt = sOns3.length >= 4 ? sOns3[3] : d * 0.62;
  const k3 = easeInOutSine(clamp01((t - thirdAt) / 600));
  const goldI = tone === 'gold' ? Math.min(1, lines.length - 1) : -1;
  lines.forEach((ln, i) => {
    const ly = cy + (i - (lines.length - 1) / 2) * size * 1.24;
    const pop = staggerFn(t, i, 190, 760);
    ctx.save();
    ctx.globalAlpha = inP * pop * (i === goldI ? 1 : 1 - 0.45 * k3);
    ctx.fillStyle = i === goldI ? PALETTE.goldDisplay : PALETTE.ivory;
    if (i === goldI && k3 > 0) {
      ctx.translate(textCx, ly);
      ctx.scale(1 + 0.08 * k3, 1 + 0.08 * k3);
      ctx.translate(-textCx, -ly);
    }
    ctx.translate(0, (1 - pop) * 18);
    ctx.fillText(ln, textCx, ly);
    ctx.restore();
  });
  // the underline rule
  drawRule(ctx, textCx, cy + size * 0.9 + 30, W * 0.16, 0.75);
  // (VFX-REVIEW FIX-N3 / F-12 / U-7) THE SUB-HEADLINE'S KEY PHRASE
  // UNDERLINES AT ACT 2. The statement pivots held 17–23s on one static
  // layout; at cadence act 2 a gold underline draws itself beneath the
  // display block's key phrase (the gold line), measured to the text —
  // the one-visible-addition-per-hold law, the RSA grammar the report
  // prescribes for the statement family.
  {
    const act2 = clamp01((t - 6200) / 700);
    if (act2 > 0 && lines.length > 0) {
      const goldIdx = tone === 'gold' ? Math.min(1, lines.length - 1) : lines.length - 1;
      const keyLn = lines[goldIdx];
      const kw = Math.min(ctx.measureText(keyLn).width, W * 0.6);
      const kly = cy + (goldIdx - (lines.length - 1) / 2) * size * 1.24;
      ctx.save();
      ctx.strokeStyle = rgba(PALETTE.goldDisplay, 0.92);
      ctx.lineWidth = 3.4 * (1 + 0.6 * k3); // (F-SB2) the rule weightens with the verdict line
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(textCx - kw / 2, kly + size * 0.72);
      ctx.lineTo(textCx - kw / 2 + kw * easeOutCubic(act2), kly + size * 0.72);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
  // (P3.1) the guard rect is the MEASURED line width — the old padded
  // box claimed 0.62W for lines that end short of it
  setFont(ctx, FONT_DISPLAY, size, 600);
  let maxLine = 0;
  for (const ln of lines) maxLine = Math.max(maxLine, ctx.measureText(ln).width);
  registerText('bigtext-block', textCx - maxLine / 2 - maxLine * 0.04 * k3, cy - lines.length * size * 0.72 - size * 0.05 * k3, maxLine * (1 + 0.08 * k3), lines.length * size * 1.44 + 80 + size * 0.1 * k3); // (F-SB2) the grown verdict line stays inside the registered block

  goldMotes(ctx, W, H, t, 0.7);
  // ── the statement-beat rule (3.5) + the interaction motif (3.1): the
  // ghost seal hangs beside the line — and beside THE FIGURE (A2): at
  // 0.80W it sits inside the presenter's reach, so his palm ACTS on it
  // (dims it, cracks the ledger line) instead of pointing at a target
  // ~580px away it cannot touch.
  // (SC-09 / THE SEAL READS AT 480p) the ghost-seal interaction drew at
  // r·0.85 ≈ 63px — a small coin beside the line the palm dimmed
  // invisibly. The seat grows to r=110 (drawn ≈94px): the staged
  // metaphor finally has pixels on the phone.
  // (VFX-REVIEW FIX-V2 / F-15) THE SECOND STATE LANDS PAST 12s. The
  // pivot's first-half events (the 1.9s crack, the ~7s underline) left
  // the back half of a 23.2s hold to captions only — the review: "the
  // highest-stakes line of the film is its least re-composed hold". Past
  // 55% of the beat (≥12s) the seal's break WIDENS — the halves shear
  // apart, a fragment falls to the desk and settles, the seal drops to
  // its relic register — the hold reads as two compositions.
  const s12Dur = g.beatP > 0.001 ? g.t / g.beatP : g.d;
  const reT0 = Math.max(12000, s12Dur * 0.55);
  const reP = easeOutCubic(clamp01((t - reT0) / 620));
  const seal = statementSeal(g, W * (alt ? 0.265 : 0.735), H * 0.27, 110, reP); // (UPG-F08) the seal rides the parity side
  {
    const rig = 2.6; // (U9) the scale floor
    const ground = stageGroundY(H); // (C1)
    const standX = W * (alt ? 0.115 : 0.885); // (UPG-F08) the presenter owns the column opposite the text
    let fx = standX;
    let walkPhase: number | undefined;
    let landAt: number | undefined;
    {
      // (B24) the landing gates on the walk's OWN clock (walkMs) — the
      // squash fires on the real footfall, never on a guessed duration
      // (U5 MOTION PASS) the entry walk at the boardroom cap
      const w = walkIn(alt ? -W * 0.04 : W * 1.04, standX, t, Math.max(900, Math.ceil((W * 1.04 - standX) / 0.29))); // (UPG-F08) mirrored origin
      if (t < w.walkMs) {
        fx = w.x;
        walkPhase = w.phase;
      } else if (t < w.walkMs + 226) {
        landAt = t - w.walkMs;
      }
    }
    const pose = poseAt(t + 200, {
      gesture: walkPhase !== undefined ? 'walkPose' : 'counsel',
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: alt ? 'right' : 'left',
    });
    subjectHalo(ctx, standX, H * 0.44, W * 0.16, 1);
    drawStickmanV3(ctx, fx, ground, rig, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.4,
      // (S17 FIX) THE PROP RIDES THE FIGURE, NOT THE FRAME EDGE. The
      // document attached from t=0: during the walk-in the white folder
      // poked in from the frame edge alone for ~0.5s — a floating prop
      // with no carrier. The folder lands WITH the hand that holds it.
      prop: walkPhase === undefined ? 'document' : undefined,
      flip: !alt, // (UPG-F08) the mirrored figure faces the text block
      walkPhase,
      landAt,
      pointAt: t > 1150 ? { ...seal, hand: 'palm' as const } : undefined,
    });
    // (UPG-F08) THE SEAL GETS USED. The figure's palm seats on the seal at
    // 1150ms; the estate's own stamp furniture (impact ring + expanding
    // seal ring) fires under the palm at that instant — the statement is
    // sealed on screen instead of a prop hovering beside the line.
    if (t >= 1150 && t < 1670) impactRing(ctx, seal.x + seal.w / 2, seal.y + seal.h / 2, t - 1150, 60, 340);
    if (t >= 1150 && t < 1850) sealRing(ctx, seal.x + seal.w / 2, seal.y + seal.h / 2, 250, t - 1150);
  }
}

// ── quoteCard — the engraved quotation plate ────────────────────────────────
export function quoteCardScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  const s = g.s;
  const quote = (s.quote as string) ?? '';
  const attribution = (s.attribution as string) ?? '';

  paintBg(ctx, W, H, t, g.chapterTone);
  // (gate 8) the quotation hold breathes on the cadence clock
  cadencePulse(ctx, W, H, t, 23);
  // (U5 / AD-1) the quotation plate gets its room: the standing furniture
  // owns the free left lane (the plate owns center, the witness the right).
  statementFurniture(ctx, W, H, getChapterFamily() ?? 'estate', t, 'left');
  const plateW = W * 0.58;
  const plateH = H * 0.44;
  // (L-15) the plate's own lane geometry, defined before every use
  const px = W * 0.21;
  const py = H * 0.24;

  const inP = 0.4 + 0.6 * clamp01(t / 600); // (C2) the plate cuts in seated
  ctx.save();
  ctx.globalAlpha = inP;
  ctx.translate(0, (1 - easeOutExpo(clamp01(t / 600))) * 24);
  // the plate — (FRAME-AUDIT U4 / FLAW-23) THE QUOTATION GETS THE FILM'S
  // OWN MATERIAL LAW. The #0A1322 glass at 0.9 alpha measured 1.23:1 on
  // the #13273F wall — a navy void with floating text, and a violation of
  // the film's own rule two beats before the save artifact (documents are
  // ivory, hardware is gold). The key lamp pools on the plate and the
  // glass lifts to #17244A at 0.94 — the plate clears ~2:1 on the wall
  // while the gold frame stays the value mass.
  glowPool(ctx, px + plateW * 0.5, py + plateH * 0.5, plateW * 0.9, PALETTE.key, 0.26);
  // (SC-15 / THE QUOTATION IS A DOCUMENT) the U4 stop lifted the plate from
  // #0A1322 to #17244A — still a dark slide on a navy wall, still outside
  // the film's own document-material law (ivory paper, gold hardware) two
  // beats before the save artifact. The quotation now sits on the IVORY
  // estate plate: ink quote, bronze attribution, gold corner hardware —
  // the same material every other document in the film carries.
  estateCard(ctx, px, py, plateW, plateH, { tone: 'ivory', rule: false, shadow: 0.55 });
  // the desk contact shadow (the scenes-data helper is module-private) —
  // the same soft ellipse the other desk-seated documents cast
  ctx.save();
  ctx.globalAlpha *= 0.30 * inP;
  ctx.fillStyle = '#060B14';
  ctx.filter = 'none';
  ctx.beginPath();
  ctx.ellipse(px + plateW / 2, py + plateH + 10, plateW * 0.44, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  cornerTicks(ctx, px + 14, py + 14, plateW - 28, plateH - 28, 24, 0.8);
  // the quote mark — the engraved serif, gold hardware on ivory
  ctx.save();
  ctx.font = `700 ${plateH * 0.42}px ${FONT_DISPLAY}`;
  ctx.fillStyle = rgba(PALETTE.gold, 0.5);
  ctx.fillText('\u201C', px + 26, py + plateH * 0.36);
  ctx.restore();
  // the quote — vertically CENTERED in the plate band (S19 FIX): short
  // quotes no longer leave the lower third blank for 15–45s holds, and
  // a one-line quote steps up a size class so the plate keeps its mass.
  const qSizeSafe = Math.min(
    fitText(ctx, quote, plateW - 150, FONT_DISPLAY, 56, 600) * (quote.split('\n').length === 1 ? 1.22 : 1),
    plateH * 0.30
  );
  const qSize = qSizeSafe;
  setFont(ctx, FONT_DISPLAY, Math.max(qSize, TYPE_FLOOR), 600);
  ctx.fillStyle = PALETTE.ink; // (SC-15) ink on the document
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const qLines = quote.split('\n');
  const qLines2 = qLines.length;
  const qBlockH = qLines.length * qSize * 1.18;
  const qTopSafe = py + plateH * 0.5 - qBlockH * 0.42;
  const qTop = qTopSafe;
  qLines.forEach((ln, i) => {
    const pop = staggerFn(t, i, 150, 700);
    ctx.save();
    ctx.globalAlpha = inP * pop;
    ctx.fillText(ln, px + 90, qTop + i * qSize * 1.18);
    ctx.restore();
  });
  // (UX-21 / F19 THE QUOTE'S SECOND ACT) the plate held ONE composition
  // for 18.3s — the panel measured zero internal change across 442/448/
  // 454s (statement register may breathe, but a beat-boundary visible
  // change belongs here too). On the hold's second act an ink underline
  // draws under the quote's last line (the mast/rope emphasis), 700ms
  // wipe, and the quote mark's gold lifts one step with it. Pure in t.
  const act2 = clamp01((t - 6200) / 700);
  if (act2 > 0 && qLines.length > 0) {
    const lastLn = qLines[qLines.length - 1];
    const uw = Math.min(ctx.measureText(lastLn).width, plateW - 220);
    const uy = qTop + (qLines.length - 1) * qSize * 1.18 + qSize * 0.2;
    ctx.save();
    ctx.globalAlpha = act2;
    ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.85); // (SC-15) hardware ink on the document
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px + 90, uy);
    ctx.lineTo(px + 90 + uw * easeOutCubic(act2), uy);
    ctx.stroke();
    ctx.restore();
  }
  // (SC-15 / THE GUARD PROTECTS THE TYPE) the plate registers its measured
  // text block — the film's own bigtext law ("the guard rect is the
  // MEASURED line width") — not the whole ivory margin: the witness's
  // present-register sweep lives in the plate's right margin air, the
  // quote lines and the attribution stay untouchable.
  {
    setFont(ctx, FONT_DISPLAY, Math.max(qSizeSafe, TYPE_FLOOR), 600);
    let qMaxW2 = 0;
    for (const ln of qLines) qMaxW2 = Math.max(qMaxW2, ctx.measureText(ln).width);
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    const attrW = ctx.measureText(attribution.toUpperCase()).width;
    registerText('quote-plate', px + 66, qTopSafe - 30, Math.max(qMaxW2, attrW) + 68, qBlockH + 118, 0, 24);
  }
  // the attribution — bronze panel ink on the ivory plate (gate 4)
  // (VFX-REVIEW FIX-N1 / F-12 / U-7) THE HOLD'S SECOND ACT INKS THE
  // ATTRIBUTION ON. The plate held one composition for the whole quote;
  // at cadence act 2 the attribution line (and its gold kicker rule)
  // wipes on left-to-right through the engine's own drawOnReveal — the
  // document-under-construction grammar the report specifies for the
  // statement holds. The witness figure stays; the plate visibly
  // finishes assembling mid-hold.
  drawOnReveal(ctx, px + 66, py + plateH * 0.76, plateW - 150, plateH * 0.16, act2, () => {
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    ctx.fillStyle = PANEL_INK.bronze;
    drawSpaced(ctx, attribution.toUpperCase(), px + 90, py + plateH * 0.82, 3, 'left'); // (TEXT-03) drawSpaced
    // the gold kicker rule under the attribution — the frame's value accent
    drawRule(ctx, px + 90 + 130, py + plateH * 0.86, 110, 0.8);
  });
  ctx.restore();
  goldMotes(ctx, W, H, t, 0.5);
  // (U5 / AD-2) THE QUOTATION GETS ITS SEAL — the statement-beat rule
  // routed through EVERY statement scene. The quotation plate held no
  // metaphor the figure acts on; the estate's ghost seal now hangs in
  // the margin between the plate's right edge and the witness's column
  // (inside the honest reach), the palm DIMS it on arrival, the rings
  // fire at the seat, and the hold's back half SHEARS it — the witness
  // acts on the quotation, the plate is sealed, not decorated.
  const s12qDur = g.beatP > 0.001 ? g.t / g.beatP : g.d;
  const reT0q = Math.max(12000, s12qDur * 0.55);
  const rePq = easeOutCubic(clamp01((t - reT0q) / 620));
  const sealQ = statementSeal(g, W * 0.80, H * 0.27, 110, rePq);
  // ── (B34) THE PRESENTER OWNS THE HOLD: quoteCard ran 15-45s holds on
  // text alone in an empty room — the film's own presence rule was
  // bypassed exactly on its longest static holds. The Counselor now
  // walks into the right column and PRESENTS the quotation: his palm
  // rides the plate's right edge, the room keeps its speaker.
  {
    const rig = 2.6; // (U9) the scale floor
    const ground = stageGroundY(H); // (C1)
    // (L-15) THE TORSO CLEARS THE PLATE. 0.885W let the leaning torso read
    // as standing ON the quotation's right edge; the column steps right one
    // register — the plate's edge stays clear, the reach still closes.
    const standX = W * 0.895; // (P3.2) the presenter column
    let fx = standX;
    let walkPhase: number | undefined;
    let landAt: number | undefined;
    {
      // (B24) the landing gates on the walk's OWN clock (walkMs)
      // (U5 MOTION PASS) the entry walk at the boardroom cap
      const w = walkIn(W * 1.05, standX, t, Math.max(950, Math.ceil((W * 1.05 - standX) / 0.29)));
      if (t < w.walkMs) {
        fx = w.x;
        walkPhase = w.phase;
      } else if (t < w.walkMs + 226) {
        landAt = t - w.walkMs;
      }
    }
    // (FRAME-AUDIT S15) THE TWO QUOTES DON'T SHARE A POSE. The odysseus
    // and museum quote cards both staged the same presentL reach — the
    // quill pose twice in one film, 'I have seen this frame'. The pose
    // keys to the beat: one presents from the column, the other leans in
    // over the line (the reader's pose, the far hand on the cane head).
    const quoteVariant = String(g.beat.scene.sceneKey ?? '').includes('museum') ? 'leanIn' : 'presentL';
    const pose = poseAt(t + 200, {
      gesture: walkPhase !== undefined ? 'walkPose' : quoteVariant,
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    // (SC-15 / THE PLATE'S AIR) the gesture cycle's openArms swing lands the
    // palm ~100px inside the plate's registered margin. The witness keeps
    // the present-register sweep: both arm angles clamp to the presentL
    // envelope, so the hands sweep beside the plate, never across it.
    pose.rAU = Math.min(pose.rAU ?? 0, 62);
    pose.rAL = Math.min(pose.rAL ?? 0, 40);
    pose.lAU = Math.min(pose.lAU ?? 0, 62);
    pose.lAL = Math.min(pose.lAL ?? 0, 40);
    subjectHalo(ctx, standX, H * 0.43, W * 0.15, 0.9);
    drawStickmanV3(ctx, fx, ground, rig, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.4,
      flip: true,
      walkPhase,
      landAt,
      // (SC-15) the palm never parks for the whole hold: it presents the
      // plate's edge through the quote, then RE-STAGES to the underline
      // strip once the ink underline draws (the hold's second act) — the
      // hand follows the beat's own emphasis.
      // (U5 / AD-2) the first act targets THE SEAL — the palm dims the
      // metaphor on arrival (the statement-beat rule, routed here too).
      pointAt: t > 1150
        ? (t > 6200
            ? { x: px + 90, y: qTopSafe + (qLines2 - 1) * qSizeSafe * 1.18 + qSizeSafe * 0.2 - 26, w: 210, h: 22, hand: 'palm' as const }
            : { x: sealQ.x, y: sealQ.y, w: sealQ.w, h: sealQ.h, hand: 'palm' as const })
        : undefined,
    });
    // (U5 / AD-2) the seal's seat events — the same stamps the bigText
    // pivots fire under the arriving palm.
    if (t >= 1150 && t < 1670) impactRing(ctx, sealQ.x + sealQ.w / 2, sealQ.y + sealQ.h / 2, t - 1150, 60, 340);
    if (t >= 1150 && t < 1850) sealRing(ctx, sealQ.x + sealQ.w / 2, sealQ.y + sealQ.h / 2, 250, t - 1150);
  }
}

// ── stampCard — the verdict stamp ───────────────────────────────────────────
export function stampCardScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  const s = g.s;
  const text = (s.stamp as string) ?? 'VERIFIED';
  const sub = (s.sub as string) ?? '';

  paintBg(ctx, W, H, t, g.chapterTone);
  // (gate 8) the verdict hold breathes on the cadence clock
  cadencePulse(ctx, W, H, t, 31);
  // (UX-6 THE SPARSE VERDICT) the old beat held 12.8s on one small red
  // stamp floating in an empty dark room — the sparsest long hold in the
  // film (brightness sample at beat start: 4-10% of frame mass). The
  // verdict now lands ON THE DOCUMENT it retires: the estate's ivory
  // plate seats under the stamp from the cut, the stamp slams onto the
  // paper, and the sub-line moves INTO the plate as ink. The frame
  // carries the film's document grammar even in its emptiest register.
  // (FRAME-AUDIT U7 / FLAW-15) THE STAGE GIVES THE WITNESS THE RIGHT
  // THIRD. The plate moved off center (0.5W → 0.44W): the presenter's
  // witness lane owns the right third, and the figure-vs-content depth
  // on the plate drops from the measured 18-29px (3× the touch pad — the
  // guard flagged 89 of 95 seconds) to inside the document pad. All
  // centered elements key to the plate's own center.
  const plateW6 = W * 0.46;
  const plateH6 = H * 0.36;
  const plateCx = W * 0.44;
  const plateX6 = plateCx - plateW6 / 2;
  const plateY6 = H * 0.28;
  estateCard(ctx, plateX6, plateY6, plateW6, plateH6, { tone: 'gold', shadow: 0.55 });
  registerText('stamp-plate', plateX6, plateY6, plateW6, plateH6, 0, 12); // (U7) doc plate: the palm's edge seat passes at the contact point, the body never does
  // (VFX-REVIEW FIX-V / F-25) THE WITNESS'S APPROACH LANE. The every-frame
  // sweep flagged ONE frame of the walk-in (172.467s measured): the swing
  // fingertip grazes the plate's right margin 17px deep for ~66ms. The
  // plate is THIS beat's presented object — the witness walks in to
  // present it and his palm seats on its edge for the hold — so the scene
  // publishes the plate as the guard's intent target: the 34px intent pad
  // covers the fingertip's edge seat only; a body parked on the paper
  // (deeper than the pad) still fails.
  registerGuardIntent({ x: plateX6, y: plateY6, w: plateW6, h: plateH6 }, 34);
  const stampAt = 350;
  const age = t - stampAt;
  const inP = clamp01(t / 400);
  // the dark moment — the frame holds its breath (C2: the veil thins so
  // the opening frame keeps the room + the rule, not a black plate)
  ctx.fillStyle = rgba('#04070E', 0.14 * inP);
  ctx.fillRect(0, 0, W, H);
  // (gate 7) the gold kicker rule — the frame's value accent survives the
  // dark beat (the composition law: one gold mass in every frame)
  drawRule(ctx, plateCx, H * 0.175, W * 0.16, 0.75);
  // (C2) the verdict's OWN sub-line is on the frame from t=0 — the
  // opening of the beat is never an empty navy plate with a caption
  // (UX-6) the sub now reads as INK ON THE DOCUMENT
  if (sub) {
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 600);
    ctx.fillStyle = rgba(PALETTE.ink, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sub, plateCx, H * 0.60);
    registerTextPair('stamp-sub', rgba(PALETTE.ink, 0.9), PALETTE.panel);
  }
  // (FIX-F10) THE LEAD IS NEVER EMPTY. The stamp fired at 350ms but the
  // lead-in before it rendered a near-empty navy room (the sparsest
  // statement register in the film — the audit's sweep measured std 16.7
  // on a mid-lead frame). The verdict now sits on the frame from t=0 as
  // an engraved ghost (the same fitted size the stamp draws, the same
  // tilt): the plate WAITS for the verdict, then the slam inks it. The
  // anticipation read is the classic pre-beat, and the sparsest frame
  // carries the beat's own information.
  {
    // (UPG-F07) THE GHOST WHISPERS. At 0.32 alpha the verdict was READABLE
    // half a second before the stamp — the reveal leaked its payoff. The
    // ghost keeps its pre-seat law as a whisper — and (SC-06) the whisper
    // must LAND: at 0.12 the ghost was invisible on the ivory plate, so the
    // anticipation read the code documents never reached the screen (the
    // lead-in was a blank document for ~2s). 0.26 is the audible whisper:
    // the double-rule frame and the verdict's shape read as SOMETHING
    // WAITING TO STAMP, while the word itself stays a guess.
    const ghostA = 0.26 * inP;
    if (ghostA > 0.01) {
      ctx.save();
      ctx.globalAlpha = ghostA;
      ctx.translate(plateCx, H * 0.46);
      ctx.rotate(-0.045 + (hash01(7) - 0.5) * 0.02);
      // (RET-FIX-B) THE STAMP FITS THE DOCUMENT. The old bound (W·0.62 =
      // 1190px of plain text + 8px/char of drawSpaced) made the stamp
      // ~1540px wide on an 883px plate — red bleeding 500px past the
      // paper on both sides (pixel-audited x90–1632 vs plate x404–1287).
      // The bound now subtracts the spacing allowance and the rule
      // margins, so the stamp box lands INSIDE the plate at every length.
      const gSize = fitText(ctx, text, plateW6 - 150 - 8 * text.length, FONT_UI, 86, 800);
      setFont(ctx, FONT_UI, Math.max(gSize, TYPE_FLOOR + 6), 800);
      const gtw = ctx.measureText(text).width + 8 * (text.length - 1); // (TEXT-03) the spaced width measured, not the raw one
      // (RET-FIX-B) the ghost obeys the same containment law
      const gContain = Math.min(1, (plateW6 - 44) / (gtw + 88));
      ctx.scale(gContain, gContain);
      // (L-05) THE STAMP READS RED AT COMPRESSION. The #C26253 family sat
      // muted against ivory — the stamp deepens to the pressed-ink red.
      ctx.strokeStyle = rgba('#A6392B', 0.95);
      ctx.lineWidth = 8 / gContain;
      roundRect(ctx, -gtw / 2 - 44, -66, gtw + 88, 132, 14);
      ctx.stroke();
      ctx.lineWidth = 3;
      roundRect(ctx, -gtw / 2 - 30, -52, gtw + 60, 104, 10);
      ctx.stroke();
      ctx.fillStyle = rgba('#A6392B', 0.95); // (L-05) pressed-ink red
      ctx.textBaseline = 'middle';
      drawSpaced(ctx, text, 0, 0, 8, 'center'); // (TEXT-03) drawSpaced
      ctx.restore();
    }
  }
  // (VFX-REVIEW FIX-N2 / F-12 / U-7) THE STAMP'S DATE LINE INKS ON AT
  // ACT 2. The verdict hold carried one composition (stamp + sub) for
  // 12–14s with only grain for motion. At cadence act 2 the stamp's
  // date line — the FILED rule every stamped ledger page carries —
  // wipes on through drawOnReveal at the document's top-right corner
  // (the filing corner, inside the plate — the panel round bounced the
  // first seat below the sub-line as clipped): the hold's second
  // composition, the document visibly completing its record.
  {
    const act2 = clamp01((t - 6200) / 700);
    if (act2 > 0) {
      const dlX = plateX6 + plateW6 - 250;
      const dlY = plateY6 + 40;
      const dlW = 218;
      drawOnReveal(ctx, dlX - 10, dlY - 16, dlW + 12, 36, act2, () => {
        setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
        ctx.fillStyle = rgba(PALETTE.ink, 0.72);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        drawSpaced(ctx, 'FILED', dlX, dlY, 3, 'left');
        ctx.strokeStyle = rgba(PALETTE.ink, 0.5);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([2, 7]);
        ctx.beginPath();
        ctx.moveTo(dlX + 76, dlY + 9);
        ctx.lineTo(dlX + dlW - 10, dlY + 9);
        ctx.stroke();
        ctx.setLineDash([]);
      });
    }
  }
  if (age > 0) {
    // (A2/U5 FIX) THE SLAM LANDS WITH IMPACT FURNITURE. The verdict stamp
    // — one of the film's three biggest slams — hit with no jolt and no
    // ring: microShake and impactRing were imported by this file since
    // the first cut and never invoked. The 220ms camera jolt + the gold
    // expansion ring fire exactly at stampAt.
    impactRing(ctx, plateCx, H * 0.46, age, 60, 340);
    const shake = microShake(t, stampAt, 7);
    sealRing(ctx, plateCx, H * 0.46, W * 0.13, age);
    const pop = easeOutExpo(clamp01(age / 340));
    const sh = Math.max(0, 1 - age / 240);
    ctx.save();
    ctx.translate(plateCx + shake.dx, H * 0.46 + shake.dy);
    ctx.rotate(-0.045 + (hash01(7) - 0.5) * 0.02);
    const punch = 1 + sh * 0.015;
    ctx.scale(punch, punch);
    // (RET-FIX-B) same plate-bound law as the ghost: fit minus the
    // spacing allowance so the drawn box stays on the paper. The 46px
    // floor clamp can still push a long stamp past the paper, so the
    // whole stamp box takes a final CONTAINMENT SCALE: the stamp never
    // leaves the plate, at any verdict length.
    const size = fitText(ctx, text, plateW6 - 150 - 8 * text.length, FONT_UI, 86, 800);
    setFont(ctx, FONT_UI, Math.max(size, TYPE_FLOOR + 6), 800);
    const tw = ctx.measureText(text).width + 8 * (text.length - 1); // (TEXT-03) the spaced width
    const stampW = tw + 88;
    const contain = Math.min(1, (plateW6 - 44) / stampW);
    ctx.scale(contain, contain);
    ctx.strokeStyle = rgba(PALETTE.fail, 0.95 * pop);
    ctx.lineWidth = 8 / contain;
    roundRect(ctx, -tw / 2 - 44, -66, stampW, 132, 14);
    ctx.stroke();
    ctx.lineWidth = 3 / contain;
    roundRect(ctx, -tw / 2 - 30, -52, tw + 60, 104, 10);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.fail, 0.96 * pop);
    ctx.textBaseline = 'middle';
    drawSpaced(ctx, text, 0, 0, 8, 'center'); // (TEXT-03) drawSpaced
    ctx.restore();
    if (sub) {
      setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 600);
      ctx.fillStyle = rgba(PALETTE.ink, 0.9 * pop); // (UX-6) ink on the document
      ctx.textAlign = 'center'; // (TEXT-03 fix) explicit — the slam's drawSpaced no longer leaves it
      ctx.textBaseline = 'middle';
      ctx.fillText(sub, plateCx, H * 0.60);
    }
  }
  // ── (B34) THE VERDICT HAS A WITNESS: stampCard ran its 15-45s verdict
  // hold on text alone — the presence rule's longest bypass. The
  // Counselor walks the right column, watches the stamp come down, and
  // on the slam his palm presents the verdict (the gesture answers the
  // beat: counsel while it is in the air, present on the slam).
  {
    const rig = 2.6; // (U9) the scale floor
    const ground = stageGroundY(H); // (C1)
    // (H16/A8) THE WITNESS WALKS INTO ARM'S REACH. The presenter column at
    // 0.885W sits beyond the arm's 220px reach for a wide stamp — the palm
    // could never touch the frame from there. The stance closes to 250px
    // off the stamp's edge (measured with the SAME fitted size the stamp
    // draws — the old fixed-86px measure mismatched the drawn frame),
    // clamped inside the frame, so the fingertip lands ON the double rule
    // like every honest touch in the film.
    // (RET-FIX-B) the witness standoff measures the SAME fitted size the
    // stamp draws (now the plate bound), not the old frame-wide bound.
    const stSize = Math.max(fitText(ctx, text, plateW6 - 150 - 8 * text.length, FONT_UI, 86, 800), TYPE_FLOOR + 6);
    setFont(ctx, FONT_UI, stSize, 800);
    const stampW = ctx.measureText(text).width + 8 * (text.length - 1); // (TEXT-03) the spaced width
    const plateRight = plateX6 + plateW6;
    // (FRAME-AUDIT U7 / FLAW-15) THE WITNESS TAKES THE RIGHT THIRD — the
    // report's exact lanes: standX clamps to [0.72W, 0.90W], 250px off
    // the PLATE's right edge (the plate moved off center with the
    // witness lane), so the body clears the plate's shadow band.
    let standX = clamp(plateRight + 250, W * 0.72, W * 0.90);
    let fx = standX;
    let walkPhase: number | undefined;
    let landAt: number | undefined;
    let walkMs = 0;
    {
      // (B24) the landing gates on the walk's OWN clock (walkMs)
      // (U5 MOTION PASS) the witness walk at the boardroom cap
      const w = walkIn(W * 1.05, standX, t, Math.max(900, Math.ceil((W * 1.05 - standX) / 0.29)));
      walkMs = w.walkMs;
      if (t < w.walkMs) {
        fx = w.x;
        walkPhase = w.phase;
      } else if (t < w.walkMs + 226) {
        landAt = t - w.walkMs;
      }
    }
    const pose = poseAt(t + 200, {
      gesture: walkPhase !== undefined ? 'walkPose' : (age > 0 ? 'presentL' : 'counsel'),
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    // (FRAME-AUDIT U5) THE FIGURE ANSWERS THE SLAM. The same three-line
    // reactK the claim cards fire at the hero landing: brow up, head
    // tilts off the impact, body lifts 2.5px — over 700ms, one breath.
    // The verdict was a mannequin beat; now the witness flinches with it.
    // (U5 TIMING) the reaction keys to the PLANT moment (max(slam, walk)):
    // the boardroom walk lands ~1.6s after the cut — a reaction keyed to
    // the 350ms slam fired on a mid-stride figure and read as nothing. The
    // witness arrives, plants, and ANSWERS the verdict he finds stamped.
    const reactAt = Math.max(stampAt, walkMs);
    const reactK = Math.sin(clamp01((t - reactAt) / 700) * Math.PI);
    if (reactK > 0) {
      pose.browRaise = Math.max(pose.browRaise, 0.7 * reactK);
      pose.headTilt += -3 * reactK;
      pose.rootY -= 2.5 * reactK;
    }
    subjectHalo(ctx, standX, H * 0.43, W * 0.15, 0.9);
    drawStickmanV3(ctx, fx, ground, rig, t, {
      pose,
      faceScale: 1 + 0.14 * reactK, // (U5) the face-pop law rides the reaction
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.4,
      flip: true,
      walkPhase,
      landAt,
      register: 'grave', // (U8/CD-1) the verdict witness reads grave
      // (U8) the intent publishes through the ARRIVAL — the palm's approach
      // graze passes under the intent pad, the seat stays honest.
      pointAt: t > 900 && age > 0
        ? { x: plateRight, y: H * 0.46 - 58, w: 10, h: 116, hand: 'palm' as const } // (U7) the palm seats ON the plate's right edge
        : undefined,
    });
  }
}
// ── auditCard — the five-question audit (the save artifact) ─────────────────
// (B12) The card was rebuilt: the old geometry (card bottom at 89% of
// frame height, the verdict banner at y≈926) put the film's whole verdict
// line — "Failed 2 or more? That is a governance problem" — fully behind
// the caption pill on the exact beat where the film lands its save
// artifact. The card now ends inside the safe band and the verdict is a
// red banner strip pinned above the caption zone, where nothing can take
// it off the frame.
export function auditCardScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  const s = g.s;
  const mode = (s.mode as string) ?? 'walk';
  const questions = (s.questions as { kicker: string; q: string }[]) ?? [];

  paintBg(ctx, W, H, t, g.chapterTone);
  // (FRAME-AUDIT BUG-2) THE AUDIT CLOSE RENDERS IN THE GOLD ESTATE STUDY.
  // The old cut dressed the audit chapter in the burgundy courtroom wash
  // with the chained-scales wall furniture (the cut re-indexed the
  // nine-chapter tables). The room now keys to the chapter id — and the
  // estate family's wall furniture hangs BEHIND the save artifact, the
  // study the film closes in (the report: "the gold estate study …
  // visible behind the audit card from 7:39 on").
  // (L-17) THE HANG LEAVES THE HEAD. The scene-keyed seat put the estate
  // wall hang directly behind the presenter's crest; the hang moves to the
  // pocket between the artifact and the figure lane.
  scenePlate(ctx, W, H, g.chapterTone, 0.9, 'estate', { seed: String(g.beat.scene.sceneKey ?? 'c8-audit'), seatX: 0.75, t });
  // (C4/U3) THE COMPLETION BAND IS RESERVED GEOMETRY: the card grows one
  // step and the last row's zone ends ABOVE a dedicated completion strip
  // — the foot rule and the AUDIT COMPLETE chip sit in their own band
  // (py + cardH − 52), where no question can ever print under them. The
  // old chip landed exactly on question five's first text line — two
  // layers of type interleaved on the film's most screenshot-able frame.
  const cardW = W * 0.56;
  // (RET-FIX-A) THE VERDICT DENSITY LAW: the five-row artifact needs real
  // row headroom. 0.62H gave ~88px per row; kicker (bottom ry+14) and
  // question line 1 (top ry+16) sat 2px apart and line 2 kissed the next
  // row's kicker — at delivery bitrate the film's most-saved frame
  // renders as interleaved garble. The card grows to 0.66H (top at
  // 0.06H, bottom 0.66H — inside the caption band) for ~97px rows.
  const cardH = H * 0.66;
  const cx = W * 0.44;
  const cy = H * 0.39;
  const px = cx - cardW / 2;
  const py = cy - cardH / 2;
  // (FRAME-AUDIT U8 / FLAW-24) THE ARTIFACT NEVER RE-SETTLES. The card's
  // seat keyed to the BEAT clock — every beat boundary (intro → walk →
  // verdict share one scene) reset t to 0, dissolved the card to alpha 0
  // and re-dropped it 30px: the film's most-saved beat visibly reset
  // itself 300ms after each cut. The seat now keys to the SCENE clock
  // (g.sceneT runs continuously across beats of the same group), so the
  // card holds its position and alpha through the whole artifact.
  const scT = g.sceneT ?? t;
  const inP = clamp01(scT / 500);
  const verdict = mode === 'verdict';
  // (UX-14 / F20 THE VERDICT LIVES INSIDE THE CARD) the red banner was a
  // free strip at 0.71H — wider than the card (measured ~0.66W vs 0.56W)
  // with its top crossing the card's bottom edge and its foot on the
  // desk: the save artifact's containment broke at its final moment.
  // Verdict mode now reserves the banner INSIDE the card's own bottom
  // margin: the question rows compress one step (13px per row, invisible
  // on fully-inked rows), the completion strip lifts into the freed
  // band, and the banner spans at most cardW-64 — its right edge inside
  // the card's right margin, its foot 16px above the card's bottom edge.
  // (gate 8) the audit walk breathes on the cadence clock — a 60s hold
  cadencePulse(ctx, W, H, t, 13);
  ctx.save();
  ctx.globalAlpha = inP;
  ctx.translate(0, (1 - easeOutExpo(inP)) * 30);
  // the document — the film's save artifact
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, px, py, cardW, cardH, 16);
  ctx.fill();
  // (U15 cal / QC-2) THE ARTIFACT KEEPS ITS OWN LIGHT. The audit chapter's
  // warm room grade washed the card's ivory to amber — at QA scale the
  // plate measured 60% of its area inside the warm-gold threshold (25%
  // of the frame: TWO bright masses, the card and the room). A self-lit
  // lift restores the panel toward its true ivory under the grade: the
  // card reads as the crisp document it is, the frame carries ONE bright
  // mass, and the material grammar holds (every other estate card reads
  // ivory; the save artifact read amber).
  ctx.fillStyle = rgba('#F7F0E0', 0.38);
  roundRect(ctx, px, py, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
  ctx.lineWidth = 2;
  roundRect(ctx, px + 1, py + 1, cardW - 2, cardH - 2, 16);
  ctx.stroke();
  cornerTicks(ctx, px + 16, py + 16, cardW - 32, cardH - 32, 26, 0.9);
  // the header — the seal + the title
  drawSeal(ctx, px + 74, py + 78, 34, 1);
  setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
  ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
  ctx.textBaseline = 'middle';
  drawSpaced(ctx, 'THE FIVE-QUESTION AUDIT', px + 128, py + 66, 5, 'left'); // (TEXT-03) drawSpaced
  setFont(ctx, FONT_DISPLAY, 34, 600);
  ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9);
  ctx.fillText('Run it at the next family meeting. Or dinner.', px + 128, py + 98);
  // the hairline
  ctx.strokeStyle = rgba(PALETTE.ink, 0.18);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px + 40, py + 126);
  ctx.lineTo(px + cardW - 40, py + 126);
  ctx.stroke();
  // the five questions — numbered, one per row. (D3) the rows reveal ON
  // THE NARRATION: question i pops when the VO reaches it, not in the
  // first second. (D1/D4) the hold-variety stepper: ONE question is the
  // active row (gold edge + lift) and the active index advances with the
  // sentences — a 62s hold now changes state every few seconds.
  const rowH = (cardH - 152 - 74 - (verdict ? 66 : 0)) / questions.length;
  const actQ = activeRow(g, questions.length);
  // (S48/U3 FIX) THE BLANK HALF IS GONE: rows that the VO has not reached
  // yet pre-draw as ghost rows — the card's geometry reads COMPLETE from
  // second one (a 5-question layout, not an empty parchment below one
  // row), while the ink still arrives on the VO.
  // (U8) THE GHOST CARRIES INFORMATION, NOT EMPTINESS. The old 0.18-alpha
  // blank plate read as an unloaded asset for ~10s on the save artifact —
  // the classic mid-video drop-off signature. The ghost now prints the
  // row's REAL number + kicker at waiting ink and hatches the question
  // area at 8% gold ("coming"), so every pixel of the card says content.
  const ghostRow = (gy: number, gi: number): void => {
    ctx.save();
    ctx.globalAlpha = inP;
    // (MG-4) THE NUMBERING IS LINING. Cormorant's old-style "1" read as
    // Roman "I" beside the arabic 2-5 — the film's most screenshot asset
    // carried a mixed numeral system at first glance. The rows number in
    // Manrope (lining figures), the same face the values and the chip use.
    setFont(ctx, FONT_UI, Math.max(36, rowH * 0.40), 800);
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.55);
    ctx.textBaseline = 'middle';
    ctx.fillText(String(gi + 1), px + 44, gy + rowH * 0.34);
    setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.26); // (UPG-F07) the ghost kicker whispers — geometry reads, words do not // (VFX-REVIEW F-18) lifted to the 28px content floor
    ctx.letterSpacing = '3px';
    ctx.fillText(questions[gi].kicker, px + 92, gy + 14);
    ctx.letterSpacing = '0px';
    ctx.strokeStyle = rgba(PALETTE.gold, 0.14);
    ctx.lineWidth = 6;
    for (let hy = gy + 30; hy < gy + rowH - 12; hy += 10) {
      ctx.beginPath(); ctx.moveTo(px + 92, hy); ctx.lineTo(px + 92 + (hy % 20 ? 22 : 34), hy); ctx.stroke();
    }
    ctx.restore();
  };
  questions.forEach((q, i) => {
    // (FIX-A) THE COMPLETED ARTIFACT NEVER UN-COMPLETES. The verdict beat
    // is a NEW beat with its own sentence clock, so narratedReveal reset
    // to 0 at the cut: the fully inked audit card from the walk beat
    // flashed back to ghost rows (Q4/Q5 blanks under the red banner —
    // on the film's most screenshot-able frame) and re-inked ~1.5s later.
    // The verdict beat carries the artifact COMPLETED; only the intro
    // and walk beats ink on the narration.
    const pop = mode === 'intro' && i > 0 ? 0 : mode === 'verdict' ? 1 : narratedReveal(g, i, questions.length);
    if (pop <= 0) { ghostRow(py + 136 + i * rowH, i); return; }
    const isActive = mode !== 'intro' && i === actQ;
    // (U4-2/H17) the active question re-lays out at +4% around its own
    // center; the idle questions dim one step — the save artifact
    // recomposes on every sentence onset
    // (S47 FIX) the 1.04 lift only fires when the row has HEADROOM
    // (rowH > 96) — at the five-question geometry the lift pushed the
    // active row's second text line INTO the next row's kicker.
    // (UPG-V9) THE LIFT FIRES AT THE FILM'S OWN GEOMETRY. The 96px gate
    // excluded the five-question rows (~89.5px), so the active row never
    // led visually on the close. 86 keeps the guard and restores the lift;
    // the -4px seat shift below already compensates the headroom.
    const liftK = rowH > 86 ? rowLiftK(g, i, questions.length) : 1;
    const dimK = rowDimA(g, i, questions.length);
    const ry = py + 136 + i * rowH - (isActive && liftK !== 1 ? 4 : 0);
    // (U20) the camera drifts to the question the VO is on
    if (isActive) setRevealFocus(px + cardW * 0.5, ry + rowH * 0.45, frameContext().t);
    ctx.save();
    ctx.globalAlpha = inP * dimK;
    if (liftK !== 1) {
      ctx.translate(px + cardW * 0.52, ry + rowH * 0.45);
      ctx.scale(liftK, liftK);
      ctx.translate(-(px + cardW * 0.52), -(ry + rowH * 0.45));
    }
    // (U4) THE QUESTION DRAWS ON. The old row popped as a fade — the
    // whiteboard mechanism that lifts retention is content that visibly
    // CONSTRUCTS in sync with the narration. The row's full ink is
    // unmasked left→right behind the gold pen tip on the beat-local
    // narratedReveal clock; the kicker/question bands (K4/K5) are
    // untouched inside the mask.
    drawOnReveal(ctx, px + 26, ry - 6, cardW - 52, rowH - 6, pop, () => {
    if (isActive) {
      // the active row's gold edge — the hold's staged change
      ctx.fillStyle = rgba(PALETTE.gold, 0.12);
      roundRect(ctx, px + 26, ry - 6, cardW - 52, rowH - 6, 10);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
      ctx.lineWidth = 1.6;
      roundRect(ctx, px + 26, ry - 6, cardW - 52, rowH - 6, 10);
      ctx.stroke();
    }
    // the numeral — (MG-4) lining figures in Manrope, matching the ghost
    // rows: one numeral system across the whole artifact
    setFont(ctx, FONT_UI, Math.max(36, rowH * 0.40), 800);
    ctx.fillStyle = rgba(PALETTE.goldDeep, isActive ? 1 : 0.9);
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), px + 44, ry + rowH * 0.34);
    // (FIX-K4) THE KICKER OWNS ITS OWN BAND. The old kicker baseline
    // (ry + rowH*0.18 ≈ ry+16 at the five-row geometry) sat inside the
    // question's first-line glyph band (top ≈ ry+16 at the 32px floor) —
    // kicker and question printed as one interleaved garble on the film's
    // save artifact. The kicker caps at ry+14; the question block starts
    // at ry+48, so the two registers never share a scanline.
    // (VFX-REVIEW F-18) THE AUDIT KICKER CLEARS THE 28PX CONTENT FLOOR —
    // the engine's own audit called 24px "smeared at 480p"; the film's
    // save artifact no longer ships in that class.
    setFont(ctx, FONT_UI, LABEL_FLOOR, 800);
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
    ctx.letterSpacing = '3px';
    ctx.fillText(q.kicker, px + 92, ry + 14);
    ctx.letterSpacing = '0px';
    // (FIX-K5 + UPGRADE-R6) THE QUESTION FITS ITS ROW — WITH MEASURED
    // CLEARANCE. The old budget (kicker at ry+14, question from ry+48,
    // 32px lead) needed ~132px per row; the five-row geometry only has
    // 88px — question 1's second line printed ON row 2's kicker (the
    // measured collision on the save artifact). The row budget now
    // drives the type: the block starts at ry+38, the lead derives from
    // rowH, and the size shrinks until lines × lead + descent clears
    // rowH − 8 — the tail can never reach the next row's kicker band.
    const qMaxW = cardW - 140;
    // (VFX-REVIEW FIX-G) MEASURE AT THE DRAWN SIZE. Every fit loop below
    // shrank qSize while setFont silently FLOORED the draw to 32px — the
    // wrap measured at 22–30px and the glyphs painted at 32px, so long
    // questions broke with orphan tails ("…exists | to…"?") and rows ran
    // tight. The fit now measures at max(qSize, 32) — the size the
    // glyphs actually draw at — and the floor is explicit.
    let qSize = 30;
    setFont(ctx, FONT_UI, Math.max(qSize, 32), 600);
    let wrap = wrapWords((s) => ctx.measureText(s).width, q.q, qMaxW, 99);
    while (wrap.length > 2 && qSize > 22) {
      qSize -= 2;
      setFont(ctx, FONT_UI, Math.max(qSize, 32), 600);
      wrap = wrapWords((s) => ctx.measureText(s).width, q.q, qMaxW, 99);
    }
    // (RET-FIX-A) the lead caps at 26 and the block starts at ry+46:
    // kicker bottom (ry+14) to question top (ry+46 - 0.78·qSize ≈ ry+23)
    // clears ≥9px, and line 2's descenders clear the next row's kicker
    // top by ≥8px at both the walk (rowH≈97) and verdict (rowH≈84)
    // densities. The clearance loop now targets rowH−16.
    const qLead = Math.max(20, Math.min(26, rowH * 0.28));
    // (UPG-F11 / R10c) THE HEIGHT FLOOR STEPS UP 20 -> 24. The 20px tail
    // class was the least legible surface on the film's save artifact; at
    // 24px the longest questions still fit their ~89.5px rows.
    while (wrap.length > 1 && 46 + (wrap.length - 1) * qLead + qSize * 0.42 > rowH - 16 && qSize > 24) {
      qSize -= 2;
      setFont(ctx, FONT_UI, Math.max(qSize, 32), 600);
      wrap = wrapWords((s) => ctx.measureText(s).width, q.q, qMaxW, 99);
    }
    ctx.fillStyle = PALETTE.ink;
    const qStart = ry + 46;
    // (BUG-B3) THE THIRD LINE IS NO LONGER SILENT. The old law dropped
    // any third wrapped line without a trace — a question could lose its
    // tail on the film's most-screenshot artifact. The copy cut (U-P5)
    // keeps questions to one line, the fit loop keeps two, and a third
    // line now DRAWS whenever the row's own geometry clears it — the
    // silent loss is gone.
    if (wrap.length > 3) {
      wrap = wrap.slice(0, 3);
      wrap[2] = wrap[2].replace(/\u2026?$/, '') + '\u2026';
    }
    wrap.forEach((ln, j) => {
      if (j > 1) {
        const thirdTop = qStart + j * qLead;
        if (thirdTop + qSize * 0.45 > ry + rowH - 6) return; // the fit law owns the row
        if (qSize < 32) setFont(ctx, FONT_UI, qSize, 600, 'audit-question', { raw: true });
        ctx.fillText(ln, px + 92, thirdTop);
        if (qSize < 32) setFont(ctx, FONT_UI, 32, 600);
        return;
      }
      if (qSize < 32) setFont(ctx, FONT_UI, qSize, 600, 'audit-question', { raw: true });
      ctx.fillText(ln, px + 92, qStart + j * qLead);
      if (qSize < 32) setFont(ctx, FONT_UI, 32, 600);
    });
    });
    ctx.restore();
  });
  ctx.restore();
  registerText('audit-card', px, py, cardW, cardH, 0, 36); // (FIX-A2) the save-beat palm wraps the card's edge — the sanctioned seat
  // (U18) the completed save artifact — when the VO has inked every
  // question, the card announces it: a gold foot rule and a completion
  // chip dock on the card. This is the frame viewers screenshot and
  // share — the finished audit, left on screen at the end.
  if (mode !== 'intro' && questions.length > 0) {
    let inked = 0;
    for (let i = 0; i < questions.length; i++) {
      if (mode === 'verdict' || narratedReveal(g, i, questions.length) > 0.95) inked++;
    }
    if (inked === questions.length) {
      const completeP = clamp01((t - 400) / 600);
      ctx.save();
      ctx.globalAlpha = completeP;
      // (C4) the completion strip — BELOW the question band, in its own
      // reserved geometry (py + cardH − 52); verdict mode lifts it into
      // the band the banner reservation freed (UX-14)
      const stripY = py + cardH - (verdict ? 108 : 52);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.8);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(px + 40, stripY);
      ctx.lineTo(px + cardW - 40, stripY);
      ctx.stroke();
      const completeText = 'AUDIT COMPLETE \u00b7 RUN IT AT THE NEXT FAMILY MEETING';
      // (FIX-K3) GOLD TEXT ON THE IVORY CARD IS THE B14 BUG CLASS: the
      // default chip register lands ~2.9:1 on the panel — the completion
      // chip printed as pale outline text on the film's screenshot frame.
      // inkText inverts to solid gold with navy ink (~7:1), and the seat
      // moves up 10px so the chip's full pill height stays on the card.
      chip(ctx, px + cardW - 44 - chipWidth(ctx, completeText, 26), stripY - 10, completeText, { tone: 'gold', size: 26, solid: true, inkText: true });
      ctx.restore();
          // (U2) THE LAW WIRED: the completion chip registers one layer
      // ABOVE the frame and the question band asserts itself — the K3
      // bug class (the chip printing onto Q5's line) fails the gate now.
      registerText('audit-complete', px + cardW - 560, stripY - 10, 520, 44, 1);
      assertNoOverlap('audit-question-band', px + 92, py + 136, cardW - 140, questions.length * rowH, 0);
    }
  }
  // the verdict banner — INSIDE the safe band (B12): a solid fail strip
  // pinned above the caption zone, unmissable, unpaintable
  // (UX-14 / F20) the banner now seats INSIDE the card: width capped at
  // cardW − 64 (fitText), foot 16px above the card's bottom edge — the
  // artifact's containment holds at its final moment.
  if (verdict) {
    const age = t - 200;
    const pop = clamp01(age / 500);
    const bannerH = 52;
    const bannerCy = py + cardH - 16 - bannerH / 2;
    const text = 'FAILED 2 OR MORE? THAT\u2019S A GOVERNANCE PROBLEM.';
    const textSize = fitText(ctx, text, cardW - 128, FONT_UI, 40, 800, 24);
    setFont(ctx, FONT_UI, textSize, 800);
    const bw = Math.min(ctx.measureText(text).width + 96, cardW - 64);
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.fillStyle = rgba(PALETTE.fail, 0.96);
    roundRect(ctx, cx - bw / 2, bannerCy - bannerH / 2, bw, bannerH, 12);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.fail, 0.5);
    ctx.lineWidth = 2;
    roundRect(ctx, cx - bw / 2 + 5, bannerCy - bannerH / 2 + 5, bw - 10, bannerH - 10, 9);
    ctx.stroke();
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '3px';
    ctx.fillText(text, cx, bannerCy);
    ctx.letterSpacing = '0px';
    ctx.restore();
    registerText('audit-verdict', cx - bw / 2, bannerCy - bannerH / 2, bw, bannerH);
    // geometry contract: the banner's foot = py + cardH − 16 — INSIDE
    // the card's bottom margin; its sides at ±(cardW−64)/2 from the
    // card's center — INSIDE the right/left margins (UX-14)
  }
  goldMotes(ctx, W, H, t, 0.55);
  // ── the interaction motif (3.1): he APPROACHES the document carrying
  // it, PLANTS it (the one allowed body squash — landAt), COUNTS the five
  // questions on count1-3 glyphs as the rows pop in sync with the VO's
  // enumeration, then on the save beat HANDS the artifact toward camera.
  {
    const rig = 2.6; // (U9) the scale floor
    const ground = stageGroundY(H); // (C1) above the caption band
    // (FIX-A2) THE SAVE-BEAT STANCE WALKS INTO ARM'S REACH — the H16/A8
    // pattern stampCard already uses. The fixed 0.885W column sits ~270px
    // from the verdict banner's right edge; the reach clamp answered with
    // a full-extension pole arm on the film's closing beat. On the save
    // beat the stance closes to 250px off the banner's measured edge
    // (clamped inside the frame and clear of the card's right edge).
    // (L-16) THE STANCE LEAVES THE BORDER. 0.885W parked the walker at the
    // crop guard — he read as queued at the frame's edge at 685–690s. The
    // column seats at 0.862W (the reach envelope still closes on the card).
    let standX = W * 0.862;
    if (mode === 'verdict') {
      // (FIX-A2 v2 — MEASURED) the stance closes to the ARTIFACT, not to
      // the banner. The banner's mid sits ~350px below the shoulder —
      // past the arm's ~307px envelope from the stage ground at ANY
      // stance (the shipped v2 stance still clamped the palm ~50px short
      // of the banner, which the panel caught). The save gesture
      // presents the COMPLETED ARTIFACT itself: the palm lands ON the
      // card's right edge with a bent elbow — the artifact is the save
      // object; the red banner speaks beneath it.
      standX = clamp(px + cardW + 250, W * 0.62, W * 0.885);
    }
    let fx = standX;
    let walkPhase: number | undefined;
    let landAt: number | undefined;
    {
      // (B24) the landing gates on the walk's OWN clock (walkMs)
      const w = walkIn(W * 1.04, standX, t, 900);
      if (t < w.walkMs) {
        fx = w.x;
        walkPhase = w.phase;
      } else if (t < w.walkMs + 226) {
        landAt = t - w.walkMs;
      }
    }
    // how many questions have popped — the count glyph tracks the VO
    let popped = 0;
    for (let i = 0; i < questions.length; i++) {
      if (mode === 'verdict' || narratedReveal(g, i, questions.length) > 0.4) popped++;
    }
    const counting = mode !== 'intro' && popped > 0;
    const saveBeat = verdict && t > 1900;
    let contact: { x: number; y: number; hand?: string; bend?: 1 | -1 } | undefined;
    let pointAt: { x: number; y: number; w: number; h: number; hand?: 'point' | 'palm' } | undefined;
    if (t >= 980 && t < 1450) {
      // the plant — his palm rides the card's settle onto the desk (the
      // palm center one hand-width off the card's right edge, B13)
      const settle = (1 - easeOutExpo(clamp01(t / 500))) * 30;
      contact = { x: px + cardW + 38, y: py + cardH * 0.5 + settle, hand: 'palm', bend: -1 };
    } else if (saveBeat) {
      // (FIX-A2 v4 — MEASURED) THE PALM LANDS ON THE ARTIFACT. The
      // pointAt path parks the palm outside the contact pad (the
      // panel's two rounds caught the hand floating 45-120px short of
      // every target: banner mid, then card edge). The save gesture
      // uses the CONTACT path — the same API as the bar grabs and the
      // desk rests, where the palm visibly wraps the object: the palm
      // seats ON the completed card's right edge, elbow bent, handing
      // the finished audit to the viewer. The banner speaks beneath.
      contact = { x: px + cardW + 6, y: py + cardH * 0.40, hand: 'palm', bend: -1 };
    } else if (counting) {
      // (P3.2 / audit B10) the count rides a strip just OUTSIDE the
      // card's right edge — the fingertips touch the margin beside the
      // active rows; the question text is never covered (frame 38)
      // (FRAME-AUDIT FLAW-25) THE TOUCH RIDES THE ACTIVE ROW. The strip
      // was ONE static coordinate per row band for ~50s — the palm parked
      // while the VO walked the questions. The strip now seats beside the
      // ACTIVE question's row (the same narration clock that inks the
      // rows), so the hand walks the artifact with the read; U6's orbit
      // adds the micro-life between moves.
      const actY = py + 136 + actQ * rowH;
      pointAt = { x: px + cardW + 28, y: actY - rowH * 0.55, w: 14, h: rowH * 1.1, hand: 'palm' };
    }
    const gesture = walkPhase !== undefined
      ? 'walkPose'
      : saveBeat ? 'openArms' : counting ? `count${Math.min(popped, 4)}` : 'counsel';
    let pose = poseAt(t + 200, {
      gesture,
      speaking: g.speaking,
      sentenceId: g.sentenceId,
      prevSentenceId: g.prevSentenceId,
      sentenceT: g.sentenceT,
      wordTimes: g.gWordTimes,
      pointBias: 'left',
    });
    if (t >= 900 && t < 1126) {
      // the plant squash is THE allowed body squash — landAt below drives it
      void pose;
    }
    subjectHalo(ctx, standX, H * 0.42, W * 0.15, 0.9);
    drawStickmanV3(ctx, fx, ground, rig, t, {
      pose,
      talk: g.speaking ? 1 : 0,
      wordTimes: g.gWordTimes,
      wordTexts: g.wordTexts,
      beatT: t,
      subject: true,
      figureTag: 'presenter',
      shadow: 0.4,
      flip: true,
      walkPhase,
      landAt,
      prop: t < 1050 ? 'document' : undefined,
      contact,
      pointAt,
    });
  }
}
