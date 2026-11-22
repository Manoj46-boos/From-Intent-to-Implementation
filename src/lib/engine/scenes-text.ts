/**
 * scenes-text.ts — the statement register: the film's big display
 * moments. bigText (the serif display over letterbox), quoteCard (the
 * engraved quotation plate), stampCard (the verdict stamp), auditCard
 * (the five-question save artifact).
 */

import { clamp01, easeOutExpo, easeOutCubic, stagger as staggerFn, hash01, wrapWords } from './easing';
import {
  PALETTE, rgba, setFont, fitText, roundRect, drawSeal, cornerTicks,
  FONT_DISPLAY, FONT_UI, TYPE_FLOOR, LABEL_FLOOR, paintBg, TONE,
} from './theme';
import { drawRule, letterbox, sealRing, goldMotes } from './effects';
import { SceneCtx } from './scene-context';
import { registerHeroArea } from './composition';

// ── bigText — the display statement ─────────────────────────────────────────
export function bigTextScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  const s = g.s;
  const tone = (s.tone as string) ?? 'gold';
  const lines = (s.lines as string[]) ?? [''];
  const stamp = s.stamp !== false;

  paintBg(ctx, W, H, t, g.chapterTone);
  // the statement frame — the cinema bars slide in
  const barsP = clamp01(t / 500) * clamp01((d - t) / 500);
  letterbox(ctx, W, H, barsP, 0.085);

  const kicker = (s.kicker as string) ?? null;
  ctx.save();
  const inP = clamp01(t / 700);
  ctx.globalAlpha = inP;
  const cy = H * 0.47 + (1 - easeOutExpo(inP)) * 30;
  // the kicker
  if (kicker) {
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 4), 800);
    ctx.fillStyle = rgba(PALETTE.gold, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '6px';
    ctx.fillText(kicker.toUpperCase(), W / 2, H * 0.28);
    ctx.letterSpacing = '0px';
  }
  // the display lines — engraved serif, one gold
  setFont(ctx, FONT_DISPLAY, 84, 600);
  let size = 84;
  for (const ln of lines) {
    size = Math.min(size, fitText(ctx, ln, W * 0.72, FONT_DISPLAY, 92, 600));
  }
  size = Math.max(size, TYPE_FLOOR + 8);
  setFont(ctx, FONT_DISPLAY, size, 600);
  lines.forEach((ln, i) => {
    const ly = cy + (i - (lines.length - 1) / 2) * size * 1.24;
    const pop = staggerFn(t, i, 190, 760);
    ctx.save();
    ctx.globalAlpha = inP * pop;
    ctx.fillStyle = i === (tone === 'gold' ? Math.min(1, lines.length - 1) : -1)
      ? PALETTE.goldDisplay
      : PALETTE.ivory;
    ctx.translate(0, (1 - pop) * 18);
    ctx.fillText(ln, W / 2, ly);
    ctx.restore();
  });
  // the underline rule
  drawRule(ctx, W / 2, cy + size * 0.9 + 30, W * 0.16, 0.75);
  ctx.restore();

  goldMotes(ctx, W, H, t, 0.7);
}

// ── quoteCard — the engraved quotation plate ────────────────────────────────
export function quoteCardScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  const s = g.s;
  const quote = (s.quote as string) ?? '';
  const attribution = (s.attribution as string) ?? '';

  paintBg(ctx, W, H, t, g.chapterTone);
  const plateW = W * 0.58;
  const plateH = H * 0.44;
  const px = W * 0.21;
  const py = H * 0.24;
  const inP = clamp01(t / 600);
  ctx.save();
  ctx.globalAlpha = inP;
  ctx.translate(0, (1 - easeOutExpo(inP)) * 24);
  // the plate — dark glass with gold frame
  ctx.fillStyle = rgba('#0A1322', 0.9);
  roundRect(ctx, px, py, plateW, plateH, 18);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
  ctx.lineWidth = 1.8;
  roundRect(ctx, px + 1, py + 1, plateW - 2, plateH - 2, 18);
  ctx.stroke();
  cornerTicks(ctx, px + 14, py + 14, plateW - 28, plateH - 28, 24, 0.8);
  // the quote mark — the engraved serif
  ctx.save();
  ctx.font = `700 ${plateH * 0.42}px ${FONT_DISPLAY}`;
  ctx.fillStyle = rgba(PALETTE.gold, 0.22);
  ctx.fillText('\u201C', px + 26, py + plateH * 0.36);
  ctx.restore();
  // the quote
  const qSize = fitText(ctx, quote, plateW - 150, FONT_DISPLAY, 56, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(qSize, TYPE_FLOOR), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const qLines = quote.split('\n');
  qLines.forEach((ln, i) => {
    const pop = staggerFn(t, i, 150, 700);
    ctx.save();
    ctx.globalAlpha = inP * pop;
    ctx.fillText(ln, px + 90, py + plateH * 0.40 + i * qSize * 1.18);
    ctx.restore();
  });
  // the attribution
  setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 700);
  ctx.fillStyle = rgba(PALETTE.gold, 0.95);
  ctx.letterSpacing = '3px';
  ctx.fillText(attribution.toUpperCase(), px + 90, py + plateH * 0.82);
  ctx.letterSpacing = '0px';
  ctx.restore();
  goldMotes(ctx, W, H, t, 0.5);
}

// ── stampCard — the verdict stamp ───────────────────────────────────────────
export function stampCardScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  const s = g.s;
  const text = (s.stamp as string) ?? 'VERIFIED';
  const sub = (s.sub as string) ?? '';

  paintBg(ctx, W, H, t, g.chapterTone);
  const stampAt = 350;
  const age = t - stampAt;
  const inP = clamp01(t / 400);
  // the dark moment — the frame holds its breath
  ctx.fillStyle = rgba('#04070E', 0.25 * inP);
  ctx.fillRect(0, 0, W, H);
  if (age > 0) {
    sealRing(ctx, W / 2, H * 0.46, W * 0.13, age);
    const pop = easeOutExpo(clamp01(age / 340));
    const sh = Math.max(0, 1 - age / 240);
    ctx.save();
    ctx.translate(W / 2, H * 0.46);
    ctx.rotate(-0.045 + (hash01(7) - 0.5) * 0.02);
    const punch = 1 + sh * 0.015;
    ctx.scale(punch, punch);
    const size = fitText(ctx, text, W * 0.62, FONT_UI, 86, 800);
    setFont(ctx, FONT_UI, Math.max(size, TYPE_FLOOR + 6), 800);
    ctx.letterSpacing = '8px';
    const tw = ctx.measureText(text).width;
    ctx.strokeStyle = rgba(PALETTE.fail, 0.95 * pop);
    ctx.lineWidth = 8;
    roundRect(ctx, -tw / 2 - 44, -66, tw + 88, 132, 14);
    ctx.stroke();
    ctx.lineWidth = 3;
    roundRect(ctx, -tw / 2 - 30, -52, tw + 60, 104, 10);
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.fail, 0.96 * pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.letterSpacing = '0px';
    ctx.restore();
    if (sub) {
      setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR), 600);
      ctx.fillStyle = rgba(PALETTE.ivorySoft, pop);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sub, W / 2, H * 0.60);
    }
  }
}

// ── auditCard — the five-question audit (the save artifact) ─────────────────
export function auditCardScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  const s = g.s;
  const mode = (s.mode as string) ?? 'walk';
  const questions = (s.questions as { kicker: string; q: string }[]) ?? [];

  paintBg(ctx, W, H, t, g.chapterTone);
  const cardW = W * 0.60;
  const cardH = H * 0.685;
  const cx = W * 0.5;
  const cy = H * 0.465;
  const px = cx - cardW / 2;
  const py = cy - cardH / 2;
  const inP = clamp01(t / 500);
  ctx.save();
  ctx.globalAlpha = inP;
  ctx.translate(0, (1 - easeOutExpo(inP)) * 30);
  // the document — the film's save artifact
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, px, py, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
  ctx.lineWidth = 2;
  roundRect(ctx, px + 1, py + 1, cardW - 2, cardH - 2, 16);
  ctx.stroke();
  cornerTicks(ctx, px + 16, py + 16, cardW - 32, cardH - 32, 26, 0.9);
  // the header — the seal + the title
  drawSeal(ctx, px + 74, py + 78, 34, 1);
  setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 2), 800);
  ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '5px';
  ctx.fillText('THE FIVE-QUESTION AUDIT', px + 128, py + 66);
  ctx.letterSpacing = '0px';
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
  // the five questions — numbered, one per row, the verdict mode tints
  const rowH = (cardH - 152) / questions.length;
  const verdict = mode === 'verdict';
  questions.forEach((q, i) => {
    const pop = mode === 'intro' && i > 0 ? 0 : clamp01((t - 300 - i * 420) / 500);
    if (pop <= 0) return;
    const ry = py + 136 + i * rowH;
    ctx.save();
    ctx.globalAlpha = inP * pop;
    // the numeral — gold display
    setFont(ctx, FONT_DISPLAY, Math.max(40, rowH * 0.42), 700);
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.9);
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), px + 44, ry + rowH * 0.34);
    // the kicker
    setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 800);
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
    ctx.letterSpacing = '3px';
    ctx.fillText(q.kicker, px + 92, ry + rowH * 0.2);
    ctx.letterSpacing = '0px';
    // the question
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 4), 600);
    ctx.fillStyle = PALETTE.ink;
    const wrap = wrapWords((t) => ctx.measureText(t).width, q.q, cardW - 140, 3);
    wrap.forEach((ln, j) => {
      ctx.fillText(ln, px + 92, ry + rowH * (0.42 + j * 0.2));
    });
    ctx.restore();
  });
  ctx.restore();
  // the verdict banner
  if (verdict) {
    const age = t - 200;
    const pop = clamp01(age / 500);
    ctx.save();
    ctx.globalAlpha = pop;
    setFont(ctx, FONT_UI, 44, 800);
    ctx.fillStyle = rgba(PALETTE.fail, 0.98);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '4px';
    ctx.fillText('FAILED 2 OR MORE? THAT\u2019S A GOVERNANCE PROBLEM.', cx, py + cardH + 54);
    ctx.letterSpacing = '0px';
    ctx.restore();
  }
}
