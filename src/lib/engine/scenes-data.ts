/**
 * scenes-data.ts — the document desk: every data scene in the film.
 *
 * All scenes share one material grammar (the ivory document plate on the
 * navy desk, gold hardware, ink data) so the film reads as ONE designed
 * object. Each drawer is compact and pure in (t, W, H).
 */

import { clamp01, easeOutExpo, easeOutCubic, easeOutBack, stagger as staggerFn, hash01, hashStr, lerp, seamArrival, fmtCountUp, wrapWords } from './easing';
import {
  PALETTE, rgba, hexMix, setFont, fitText, roundRect, drawSeal, cornerTicks,
  estateCard, chip, paintBg, scenePlate, drawChapterRoom,
  FONT_DISPLAY, FONT_UI, TYPE_FLOOR, LABEL_FLOOR, TONE,
} from './theme';
import { drawRule, lightSweep, sealRing, impactRing, goldMotes, inkDissolve } from './effects';
import { SceneCtx } from './scene-context';
import { registerHeroArea } from './composition';
import { documentPlate, sourceTag, lineChart, barRow, dotGrid, pieChart, gauge, statCard } from './charts';
import { drawStamp } from './textfx';

// ── helpers ─────────────────────────────────────────────────────────────────
function deskRoom(g: SceneCtx, family: string): void {
  const { ctx, W, H, t } = g;
  paintBg(ctx, W, H, t, g.chapterTone);
  scenePlate(ctx, W, H, g.chapterTone, 0.9, family as any);
  drawChapterRoom(ctx, W, H, family as any);
}

function displayNumeral(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color = PALETTE.ink,
  align: CanvasTextAlign = 'left'
): void {
  setFont(ctx, FONT_UI, size, 800);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

// ── portraitWall — the reunion (the cold open + the close callback) ─────────
export function portraitWallScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const s = g.s;
  const phase = (s.phase as string) ?? 'gather';
  const seedN = (s.seed as number) ?? 1;

  paintBg(ctx, W, H, t, 'gold');
  scenePlate(ctx, W, H, 'gold', 0.9, 'estate');
  // the portrait wall — a salon hang: 7 frames, different sizes
  const frameN = 7;
  const spans = [0.115, 0.085, 0.135, 0.10, 0.085, 0.115, 0.09];
  let fx = W * 0.10;
  const wallY = H * 0.20;
  for (let i = 0; i < frameN; i++) {
    const fw = W * spans[i % spans.length];
    const fh = fw * 1.28;
    const pop = staggerFn(t, i, 170, 800);
    const dim = phase === 'dim' ? 0.35 : phase === 'legacy' ? 0.85 : 1;
    ctx.save();
    ctx.globalAlpha = pop * dim;
    const fy = wallY + hash01(seedN * 9 + i * 3.1) * H * 0.06;
    // the frame
    ctx.fillStyle = rgba('#141F36', 0.92);
    roundRect(ctx, fx, fy, fw, fh, 6);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.5 + 0.3 * pop);
    ctx.lineWidth = Math.max(2, fw * 0.02);
    roundRect(ctx, fx + 2, fy + 2, fw - 4, fh - 4, 6);
    ctx.stroke();
    // the portrait — a ghost bust
    ctx.strokeStyle = rgba(PALETTE.ivory, 0.20);
    ctx.lineWidth = Math.max(1.6, fw * 0.016);
    const bx = fx + fw / 2;
    const by = fy + fh * 0.42;
    const br = fw * 0.17;
    ctx.beginPath();
    ctx.arc(bx, by, br, Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx - br * 1.4, by + br * 2.3);
    ctx.quadraticCurveTo(bx, by + br * 0.5, bx + br * 1.4, by + br * 2.3);
    ctx.stroke();
    ctx.restore();
    fx += fw + W * 0.022;
  }
  // the fortune meter — the dynasty's number, and its dimming
  const year = phase === 'legacy' ? 1973 : 1877;
  const money = phase === 'dim' ? 'DILUTED' : phase === 'legacy' ? 'NO SYSTEM' : '$100M';
  const inP = clamp01((t - 700) / 700);
  ctx.save();
  ctx.globalAlpha = inP;
  const mw = W * 0.30;
  const mh = H * 0.17;
  const mx = W / 2 - mw / 2;
  const my = H * 0.60;
  estateCard(ctx, mx, my, mw, mh, { tone: phase === 'dim' ? 'fail' : 'gold', shadow: 0.5 });
  setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 6), 800);
  ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '4px';
  ctx.fillText(`${year} \u00b7 THE COMMODOR\u0110E\u2019S FORTUNE`, mx + mw / 2, my + mh * 0.30);
  ctx.letterSpacing = '0px';
  setFont(ctx, FONT_DISPLAY, Math.max(52, mw * 0.14), 700);
  ctx.fillStyle = phase === 'dim' ? PALETTE.fail : PALETTE.ink;
  ctx.fillText(money, mx + mw / 2, my + mh * 0.62);
  setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 600);
  ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9);
  ctx.fillText(phase === 'legacy' ? '120 descendants \u00b7 not one millionaire' : 'the largest private fortune in America', mx + mw / 2, my + mh * 0.84);
  ctx.restore();
  goldMotes(ctx, W, H, t, 1.1);
  inkDissolve(ctx, W, H, t, 700);
}

// ── proverbRow — the three proverbs ─────────────────────────────────────────
export function proverbRowScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const proverbs = (g.s.proverbs as { text: string; lang: string }[]) ?? [];
  const inP = clamp01(t / 500);
  ctx.save();
  ctx.globalAlpha = inP;
  setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR), 800);
  ctx.fillStyle = rgba(PALETTE.gold, 0.95);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '5px';
  ctx.fillText('EVERY CULTURE HAS THE SAME PROVERB', W / 2, H * 0.175);
  ctx.letterSpacing = '0px';
  ctx.restore();
  const cw = W * 0.275;
  const ch = H * 0.34;
  const cy = H * 0.40;
  proverbs.forEach((pr, i) => {
    const pop = staggerFn(t, i, 220, 700);
    const cx = W * (0.23 + i * 0.27);
    const cy2 = cy - H * 0.17 + (1 - pop) * 24;
    ctx.save();
    ctx.globalAlpha = inP * pop;
    estateCard(ctx, cx - cw / 2, cy2, cw, ch, { tone: 'gold', shadow: 0.45 });
    cornerTicks(ctx, cx - cw / 2 + 16, cy2 + 16, cw - 32, ch - 32, 20, 0.7);
    setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 800);
    ctx.fillStyle = rgba(PALETTE.goldDeep, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '4px';
    ctx.fillText(pr.lang, cx, cy2 + ch * 0.24);
    ctx.letterSpacing = '0px';
    const size = fitText(ctx, pr.text, cw - 70, FONT_DISPLAY, 40, 600);
    setFont(ctx, FONT_DISPLAY, Math.max(size, 30), 600);
    ctx.fillStyle = PALETTE.ink;
    const lines = pr.text.length > 30 ? [pr.text.slice(0, 30), pr.text.slice(30)] : [pr.text];
    lines.forEach((ln, j) => {
      ctx.fillText(ln, cx, cy2 + ch * (0.5 + j * 0.16), cw - 60);
    });
    ctx.restore();
  });
}

// ── statCards — the big claim cards ──────────────────────────────────────────
export function statCardsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const cards = (g.s.cards as { big: string; label: string; tone: string }[]) ?? [];
  const kicker = (g.s.kicker as string) ?? '';
  const source = (g.s.source as string) ?? '';
  const n = cards.length;
  const gw = W * 0.13;
  const gap = W * 0.02;
  const ch = H * 0.42;
  const cy = H * 0.36;
  const totalW = n * gw + (n - 1) * gap;
  const x0 = W / 2 - totalW / 2;
  if (kicker) {
    ctx.save();
    ctx.globalAlpha = clamp01(t / 400);
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR), 800);
    ctx.fillStyle = rgba(PALETTE.gold, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '5px';
    ctx.fillText(kicker.toUpperCase(), W / 2, H * 0.185);
    ctx.letterSpacing = '0px';
    ctx.restore();
  }
  cards.forEach((c, i) => {
    const pop = staggerFn(t, i * 1, 200, 720);
    const cx = x0 + i * (gw + gap);
    const cy2 = cy + (1 - pop) * 26;
    ctx.save();
    ctx.globalAlpha = pop;
    estateCard(ctx, cx, cy2, gw, ch, { tone: c.tone as any, shadow: 0.5 });
    const bigSize = Math.min(128, gw * 0.26);
    displayNumeral(ctx, fmtCountUp(c.big, pop), cx + gw / 2, cy2 + ch * 0.48, bigSize, PALETTE.ink, 'center');
    setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 4), 600);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelLines = wrapWords((t) => ctx.measureText(t).width, c.label, gw - 56, 3);
    labelLines.forEach((ln, li) => {
      ctx.fillText(ln, cx + gw / 2, cy2 + ch * 0.62 + li * 32);
    });
    ctx.restore();
  });
  if (source) sourceTag(ctx, x0, cy + ch + 44, source, clamp01((t - 800) / 500));
}

// ── citeCollapse — the citation chain collapsing to 1987 ────────────────────
export function citeCollapseScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const chain = (g.s.chain as { label: string; sub: string }[]) ?? [];
  const n = chain.length;
  // the chain runs top → bottom; each link collapses into the next
  const linkH = H * 0.16;
  const linkW = W * 0.5;
  const cx = W * 0.36;
  const y0 = H * 0.22;
  chain.forEach((c, i) => {
    const pop = staggerFn(t, i, 500, 700);
    const cy = y0 + i * linkH * 1.24;
    const collapse = clamp01((t - 1400 - i * 500) / 500);
    const scale = 1 - collapse * 0.22;
    const alpha = pop * (i === n - 1 ? 1 : 1 - collapse * 0.6);
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.translate(cx + (linkW / 2) * (1 - scale), cy + (linkH / 2) * (1 - scale));
    ctx.scale(scale, scale);
    estateCard(ctx, 0, 0, linkW, linkH, { tone: i === n - 1 ? 'gold' : 'steel', shadow: 0.4 });
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 2), 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.label, 40, linkH * 0.34);
    setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 6), 500);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9);
    ctx.fillText(c.sub, 40, linkH * 0.68);
    ctx.restore();
    // the connector
    if (i < n - 1) {
      ctx.save();
      ctx.globalAlpha = clamp01(pop * 0.8);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx + linkW * 0.12, cy + linkH * 1.02);
      ctx.lineTo(cx + linkW * 0.12, cy + linkH * 1.2);
      ctx.stroke();
      ctx.restore();
    }
  });
  // the verdict — the stamp moment
  const stampAt = 1600 + n * 500;
  const age = t - stampAt;
  if (age > 0) {
    ctx.save();
    ctx.globalAlpha = clamp01(age / 400);
    setFont(ctx, FONT_UI, Math.max(30, LABEL_FLOOR + 4), 800);
    ctx.fillStyle = rgba(PALETTE.fail, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '4px';
    ctx.fillText('ONE STATE \u00b7 MANUFACTURERS \u00b7 1987', W * 0.74, H * 0.30);
    ctx.letterSpacing = '0px';
    drawRule(ctx, W * 0.74, H * 0.36, W * 0.16, 0.7);
    setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 4), 600);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
    ctx.fillText('30% survived \u2192 100 \u2212 30 = 70', W * 0.74, H * 0.42);
    ctx.restore();
  }
}

// ── treeCollapse — the 1→3→9 dilution ───────────────────────────────────────
export function treeCollapseScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const gens = (g.s.gens as { count: number; label: string; tone: string }[]) ?? [];
  const note = (g.s.note as string) ?? '';
  const y0 = H * 0.24;
  const rowH = H * 0.17;
  gens.forEach((gen, i) => {
    const pop = staggerFn(t, i, 550, 700);
    const rowW = W * 0.56;
    const cx0 = W * 0.12;
    const dotR = W * 0.013;
    const cx1 = cx0 + rowW * clamp01(i / Math.max(1, gens.length - 1));
    // the connecting lineage — one gold curve
    if (i > 0) {
      ctx.save();
      ctx.globalAlpha = pop;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx1 - rowW / (gens.length - 1), y0 + (i - 1) * rowH + rowH * 0.2);
      ctx.quadraticCurveTo(cx1 - rowW / (gens.length - 1) * 0.5, y0 + i * rowH - rowH * 0.2, cx1, y0 + i * rowH + rowH * 0.2);
      ctx.stroke();
      ctx.restore();
    }
    const { tone } = gen;
    const toneHex = tone === 'gold' ? PALETTE.gold : tone === 'fail' ? PALETTE.fail : PALETTE.steel;
    for (let k = 0; k < gen.count; k++) {
      const dp = staggerFn(t, i * 10 + k, 40, 420);
      const dx = cx1 - (gen.count - 1) * dotR * 1.8 + k * dotR * 3.6;
      const dy = y0 + i * rowH + rowH * 0.2;
      ctx.save();
      ctx.globalAlpha = dp;
      const g2 = ctx.createRadialGradient(dx, dy, dotR * 0.2, dx, dy, dotR);
      g2.addColorStop(0, toneHex);
      g2.addColorStop(1, hexMix(toneHex, '#0A1322', 0.4));
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(dx, dy, dotR * (0.6 + 0.4 * dp), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 700);
    ctx.fillStyle = rgba(PALETTE.ivory, 0.92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(gen.label.toUpperCase(), cx1 + dotR * gen.count * 3.6 + 22, y0 + i * rowH + rowH * 0.2);
  });
  // the dilution note
  const inP = clamp01((t - 1500) / 600);
  if (note && inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 600);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
    ctx.textAlign = 'left';
    ctx.fillText(note, W * 0.12, H * 0.76);
    ctx.restore();
  }
}

// ── failureBars — the 60/25/10/5 anatomy ────────────────────────────────────
export function failureBarsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const rows = (g.s.rows as { label: string; value: number; tone: string }[]) ?? [];
  const max = (g.s.max as number) ?? 100;
  const source = (g.s.source as string) ?? '';
  const plate = documentPlate(ctx, W, H, {
    title: 'Why transfers fail',
    kicker: 'THE ANATOMY OF THE FAILURE',
    tone: 'fail',
    entry: t,
  });
  const bx = plate.x + plate.w * 0.06;
  const bw = plate.w * 0.72;
  const by = plate.y + plate.h * 0.30;
  const rowH = plate.h * 0.13;
  rows.forEach((r, i) => {
    barRow(ctx, bx, by + i * rowH * 1.24, bw, rowH, r.label, r.value, max, {
      tone: TONE(r.tone).main,
      entry: t,
      idx: i,
      // (B11) the label column is widened so every failure label wraps
      // to two full lines — no tail dropped, no bar overpaint
      labelW: Math.min(300, bw * 0.32),
      valueText: `${Math.round(r.value * staggerFn(t, i, 170, 760))}%`,
    });
  });
  if (source) sourceTag(ctx, plate.x + 40, plate.y + plate.h - 30, source, clamp01((t - 1000) / 500));
  registerHeroArea(String(g.beat.scene.sceneKey ?? 'failureBars'), 'failureBars', plate.w, plate.h, W, H);
}

// ── gapBars — the two-number gap (Citi, Sun Life) ───────────────────────────
export function gapBarsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const left = (g.s.left as number) ?? 50;
  const right = (g.s.right as number) ?? 20;
  const leftLabel = (g.s.leftLabel as string) ?? '';
  const rightLabel = (g.s.rightLabel as string) ?? '';
  const kicker = (g.s.kicker as string) ?? '';
  // the two giant numerals — the gap IS the scene
  const c1x = W * 0.30;
  const c2x = W * 0.70;
  const numY = H * 0.42;
  const pair = (v: number, cx: number, col: string, i: number, label: string): void => {
    const pop = staggerFn(t, i, 260, 800);
    const val = Math.round(v * pop);
    displayNumeral(ctx, `${val}%`, cx, numY, Math.min(160, W * 0.085), col, 'center');
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 700);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), cx, numY + W * 0.045);
  };
  pair(left, c1x, PALETTE.fail, 0, leftLabel);
  pair(right, c2x, PALETTE.steel, 1, rightLabel);
  // the gap bridge — a red line with the delta
  const inP = clamp01((t - 1100) / 600);
  if (inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    ctx.strokeStyle = rgba(PALETTE.fail, 0.85);
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(c1x + W * 0.05, numY - W * 0.02);
    ctx.lineTo(c2x - W * 0.05, numY - W * 0.02);
    ctx.stroke();
    ctx.setLineDash([]);
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
    ctx.fillStyle = rgba(PALETTE.fail, 0.95);
    ctx.textAlign = 'center';
    ctx.fillText(`THE GAP: ${Math.max(0, left - right)} POINTS`, W / 2, numY - W * 0.035);
    ctx.restore();
  }
  if (kicker) {
    ctx.save();
    ctx.globalAlpha = clamp01(t / 400);
    setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 2), 800);
    ctx.fillStyle = rgba(PALETTE.gold, 0.95);
    ctx.textAlign = 'center';
    ctx.letterSpacing = '4px';
    ctx.fillText(kicker.toUpperCase(), W / 2, H * 0.20);
    ctx.letterSpacing = '0px';
    ctx.restore();
  }
}

// ── contrastColumns — investment ops vs governance ──────────────────────────
export function contrastColumnsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const left = g.s.left as { title: string; rows: [string, number][]; tone: string };
  const right = g.s.right as { title: string; rows: [string, number][]; tone: string };
  const source = (g.s.source as string) ?? '';
  const colW = W * 0.385;
  const colH = H * 0.56;
  const cy = H * 0.26;
  const cols = [
    { ...left, x: W * 0.075 },
    { ...right, x: W * 0.545 },
  ];
  cols.forEach((col, ci) => {
    const pop = clamp01((t - ci * 300) / 600);
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.translate(0, (1 - easeOutExpo(pop)) * 24);
    estateCard(ctx, col.x, cy, colW, colH, { tone: col.tone as any, shadow: 0.5 });
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(col.title.toUpperCase(), col.x + 36, cy + 52);
    ctx.strokeStyle = rgba(TONE(col.tone).main, 0.85);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(col.x + 36, cy + 72);
    ctx.lineTo(col.x + 36 + 120, cy + 72);
    ctx.stroke();
    const rowH = (colH - 110) / Math.max(1, col.rows.length);
    col.rows.forEach((rw, ri) => {
      const [label, value] = rw;
      const rp = staggerFn(t, ci * 3 + ri, 200, 800);
      const ry = cy + 100 + ri * rowH;
      setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 6), 600);
      ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
      ctx.fillText(label, col.x + 36, ry + rowH * 0.3);
      // the value bar
      const trackW = colW - 90;
      ctx.fillStyle = rgba(PALETTE.ink, 0.08);
      roundRect(ctx, col.x + 36, ry + rowH * 0.52, trackW, 18, 9);
      ctx.fill();
      const tw = trackW * clamp01(value / 100) * rp;
      const g2 = ctx.createLinearGradient(col.x + 36, 0, col.x + 36 + tw, 0);
      g2.addColorStop(0, rgba(TONE(col.tone).main, 0.8));
      g2.addColorStop(1, TONE(col.tone).main);
      ctx.fillStyle = g2;
      roundRect(ctx, col.x + 36, ry + rowH * 0.52, Math.max(3, tw), 18, 9);
      ctx.fill();
      displayNumeral(ctx, `${Math.round(value * rp)}%`, col.x + colW - 40, ry + rowH * 0.52 + 18, 34, PALETTE.ink, 'right');
    });
    ctx.restore();
  });
  // the verdict line between the columns
  const inP = clamp01((t - 1500) / 600);
  if (inP > 0 && source) sourceTag(ctx, W * 0.075, cy + colH + 44, source, inP);
}

// ── readinessSplit — the 9/14/45/25/7 stacked bar ───────────────────────────
export function readinessSplitScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const segments = (g.s.segments as { value: number; label: string; tone: string }[]) ?? [];
  const source = (g.s.source as string) ?? '';
  const total = segments.reduce((sm, sg) => sm + sg.value, 0) || 100;
  const barX = W * 0.10;
  const barW = W * 0.80;
  const barY = H * 0.44;
  const barH = H * 0.11;
  let sx = barX;
  segments.forEach((sg, i) => {
    const segW = (sg.value / total) * barW;
    const pop = staggerFn(t, i, 240, 700);
    const w = segW * pop;
    ctx.save();
    const g2 = ctx.createLinearGradient(sx, 0, sx + segW, 0);
    g2.addColorStop(0, rgba(TONE(sg.tone).main, 0.8));
    g2.addColorStop(1, TONE(sg.tone).main);
    ctx.fillStyle = g2;
    roundRect(ctx, sx + 1.5, barY + 1.5, Math.max(2, w - 3), barH - 3, 10);
    ctx.fill();
    ctx.restore();
    // the label — above or below the bar, alternating
    const cx = sx + segW / 2;
    const pop2 = clamp01((t - 600 - i * 200) / 500);
    if (pop2 > 0) {
      ctx.save();
      ctx.globalAlpha = pop2;
      setFont(ctx, FONT_UI, 40, 800);
      ctx.fillStyle = rgba(PALETTE.ivory, 0.95);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`${Math.round(sg.value)}%`, cx, barY - 22);
      setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 700);
      ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.9);
      const words = sg.label.split(' ');
      const lines = [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')];
      lines.forEach((ln, j) => {
        ctx.fillText(ln.toUpperCase(), cx, barY + barH + 30 + j * 26);
      });
      ctx.restore();
    }
    sx += segW;
  });
  if (source) sourceTag(ctx, barX, H * 0.78, source, clamp01((t - 1400) / 500));
}

// ── wealthRiver — the $124T transfer ────────────────────────────────────────
export function wealthRiverScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const total = (g.s.total as number) ?? 124;
  const flows = (g.s.flows as { value: number; label: string; tone: string }[]) ?? [];
  const apac = g.s.apac as number | undefined;
  const source = (g.s.source as string) ?? '';
  // the source pool — the giant numeral
  const pop = clamp01(t / 800);
  displayNumeral(ctx, fmtCountUp(`$${total}T`, pop), W * 0.5, H * 0.33, Math.min(150, W * 0.08), PALETTE.goldDisplay, 'center');
  setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 700);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
  ctx.textAlign = 'center';
  ctx.fillText('THE GREAT WEALTH TRANSFER \u00b7 US \u00b7 THROUGH 2048', W * 0.5, H * 0.365);
  // the two flows
  flows.forEach((f, i) => {
    const fpop = staggerFn(t, i + 1, 300, 800);
    const fx = W * (i === 0 ? 0.32 : 0.68);
    const fy = H * 0.56;
    // the flow ribbon
    ctx.save();
    ctx.globalAlpha = fpop * 0.9;
    ctx.strokeStyle = TONE(f.tone).main;
    ctx.lineWidth = H * 0.035 * (f.value / total);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W * 0.5, H * 0.40);
    ctx.quadraticCurveTo(fx, H * 0.47, fx, fy - H * 0.02);
    ctx.stroke();
    ctx.restore();
    displayNumeral(ctx, `$${Math.round(f.value * fpop)}T`, fx, fy, 74, TONE(f.tone).main, 'center');
    setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 4), 700);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
    ctx.fillText(f.label.toUpperCase(), fx, fy + 38);
  });
  // the APAC rider
  if (apac) {
    const ap = clamp01((t - 1500) / 600);
    if (ap > 0) {
      ctx.save();
      ctx.globalAlpha = ap;
      chip(ctx, W * 0.5, H * 0.70, `ASIA-PACIFIC \u00b7 EST. $${apac}T BY 2030`, { tone: 'gold', size: 30, align: 'center', solid: true });
      ctx.restore();
    }
  }
  if (source) sourceTag(ctx, W * 0.08, H * 0.795, source, clamp01((t - 1600) / 500));
}

// ── passRates — France vs Germany vs Italy ──────────────────────────────────
export function passRatesScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'ledger');
  const rows = (g.s.rows as { label: string; range: [number, number]; tone: string }[]) ?? [];
  const max = (g.s.max as number) ?? 80;
  const source = (g.s.source as string) ?? '';
  const plate = documentPlate(ctx, W, H, {
    title: 'Same continent. Different outcomes.',
    kicker: 'FAMILY PASS-THROUGH RATES',
    tone: 'gold',
    entry: t,
  });
  const bx = plate.x + plate.w * 0.07;
  const bw = plate.w * 0.66;
  const by = plate.y + plate.h * 0.32;
  const rowH = plate.h * 0.14;
  rows.forEach((r, i) => {
    const pop = staggerFn(t, i, 220, 700);
    const y = by + i * rowH * 1.2;
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 2), 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.label, bx, y + rowH * 0.5);
    const trackX = bx + 200;
    const trackW = bw - 260;
    ctx.fillStyle = rgba(PALETTE.ink, 0.07);
    roundRect(ctx, trackX, y + rowH * 0.36, trackW, rowH * 0.28, rowH * 0.14);
    ctx.fill();
    const w0 = trackW * clamp01(r.range[0] / max) * pop;
    const w1 = trackW * clamp01(r.range[1] / max) * pop;
    ctx.fillStyle = rgba(TONE(r.tone).main, 0.85);
    roundRect(ctx, trackX + w0 * 0.3, y + rowH * 0.36, Math.max(4, w1 - w0 * 0.3), rowH * 0.28, rowH * 0.14);
    ctx.fill();
    displayNumeral(ctx, `${Math.round(r.range[0] * pop)}\u2013${Math.round(r.range[1] * pop)}%`, trackX + trackW + 26, y + rowH * 0.5, 40, PALETTE.ink, 'left');
  });
  if (source) sourceTag(ctx, plate.x + 40, plate.y + plate.h - 28, source, clamp01((t - 1000) / 500));
  registerHeroArea(String(g.beat.scene.sceneKey ?? 'passRates'), 'passRates', plate.w, plate.h, W, H);
}

// ── caseTimeline — the case-file events ─────────────────────────────────────
export function caseTimelineScene(g: SceneCtx): void {
  const { ctx, W, H, t, d } = g;
  deskRoom(g, 'case');
  const brand = (g.s.brand as string) ?? 'CASE FILE';
  const events = (g.s.events as { year: string; text: string; tone?: string }[]) ?? [];
  const source = (g.s.source as string) ?? '';
  // the brand masthead
  ctx.save();
  ctx.globalAlpha = clamp01(t / 350);
  setFont(ctx, FONT_DISPLAY, Math.max(64, W * 0.032), 700);
  ctx.fillStyle = PALETTE.goldDisplay;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(brand, W * 0.09, H * 0.17);
  setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 6), 800);
  ctx.fillStyle = rgba(PALETTE.ivoryFaint, 0.9);
  ctx.letterSpacing = '6px';
  ctx.fillText('CASE FILE', W * 0.09 + ctx.measureText(brand).width / (W * 0.032) * W * 0.032 / 6, H * 0.125);
  ctx.letterSpacing = '0px';
  ctx.restore();
  // the spine
  const spineX = W * 0.16;
  const spineY0 = H * 0.24;
  const spineY1 = H * 0.78;
  const pop = clamp01(t / 600);
  ctx.save();
  ctx.globalAlpha = pop;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.4);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(spineX, spineY0);
  ctx.lineTo(spineX, spineY0 + (spineY1 - spineY0) * Math.min(1, t / 2200));
  ctx.stroke();
  ctx.restore();
  const rowH = (spineY1 - spineY0) / Math.max(1, events.length);
  events.forEach((ev, i) => {
    const epop = staggerFn(t, i, 380, 700);
    if (epop <= 0) return;
    const ey = spineY0 + rowH * (i + 0.5);
    const toneHex = ev.tone === 'endure' ? PALETTE.endure : ev.tone === 'fail' ? PALETTE.fail : ev.tone === 'gold' ? PALETTE.gold : PALETTE.steel;
    // the year marker
    ctx.save();
    ctx.globalAlpha = epop;
    ctx.fillStyle = toneHex;
    ctx.beginPath();
    ctx.arc(spineX, ey, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.ivory, 0.5);
    ctx.lineWidth = 2;
    ctx.stroke();
    // the card
    const cw = W * 0.58;
    const chh = rowH * 0.78;
    const cx = spineX + W * 0.06;
    const cy = ey - chh / 2;
    estateCard(ctx, cx, cy, cw, chh, { tone: ev.tone as any ?? 'steel', shadow: 0.35 * epop, tick: 0 });
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
    ctx.fillStyle = toneHex === PALETTE.steel ? PALETTE.goldDeep : toneHex === PALETTE.gold ? PALETTE.goldDeep : toneHex;
    ctx.fillText(ev.year, cx + 34, ey);
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 4), 600);
    ctx.fillStyle = PALETTE.ink;
    const lines = wrapWords((t) => ctx.measureText(t).width, ev.text, cw - 190, 2);
    lines.forEach((ln, j) => {
      ctx.fillText(ln, cx + 140, ey - 14 + j * 30);
    });
    ctx.restore();
  });
  if (source) sourceTag(ctx, spineX - W * 0.06, H * 0.92, source, clamp01((t - 2000) / 500));
}

// ── h51Lock — the Hermès H51 holding lock ───────────────────────────────────
export function h51LockScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'case');
  const pct = (g.s.pct as number) ?? 50.2;
  const years = (g.s.years as number) ?? 20;
  const heirs = (g.s.heirs as string) ?? '';
  const source = (g.s.source as string) ?? '';
  // the vault ring — the lock, drawn as a seal
  const cx = W * 0.36;
  const cy = H * 0.44;
  const r = H * 0.19;
  const pop = clamp01(t / 800);
  ctx.save();
  ctx.globalAlpha = pop;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(6, r * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(pct / 100) * pop);
  ctx.stroke();
  ctx.strokeStyle = rgba(PALETTE.steel, 0.5);
  ctx.lineWidth = Math.max(4, r * 0.05);
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2 + Math.PI * 2 * clamp01(pct / 100) * pop, Math.PI * 1.5);
  ctx.stroke();
  ctx.restore();
  // the center numeral
  const inP = clamp01((t - 500) / 500);
  displayNumeral(ctx, fmtCountUp(`${pct}%`, inP), cx, cy + 14, Math.min(96, r * 0.52), PALETTE.goldDisplay, 'center');
  setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 4), 700);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OF FAMILY SHARES LOCKED', cx, cy + r + 44);
  // the term chip
  const chipIn = clamp01((t - 900) / 500);
  if (chipIn > 0) {
    ctx.save();
    ctx.globalAlpha = chipIn;
    chip(ctx, cx, cy - r - 64, `${years}-YEAR LOCK \u00b7 RIGHT OF FIRST REFUSAL`, { tone: 'gold', size: 28, align: 'center', solid: true });
    ctx.restore();
  }
  // the heirs line
  const heirIn = clamp01((t - 1200) / 500);
  if (heirs && heirIn > 0) {
    ctx.save();
    ctx.globalAlpha = heirIn;
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 2), 700);
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(heirs, W * 0.58, H * 0.38);
    setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 4), 600);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
    const lines = [
      'signed away the right to sell',
      'to the highest bidder \u2014 together,',
      'in the document, before the war.',
    ];
    lines.forEach((ln, i) => {
      ctx.fillText(ln, W * 0.58, H * 0.44 + i * 42);
    });
    ctx.restore();
    drawRule(ctx, W * 0.58 + W * 0.14, H * 0.42, W * 0.1, 0.6);
  }
  if (source) sourceTag(ctx, W * 0.08, H * 0.9, source, clamp01((t - 1500) / 500));
}

// ── poolGrid — the eleven pools ─────────────────────────────────────────────
export function poolGridScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'case');
  const pools = (g.s.pools as number) ?? 11;
  const note = (g.s.note as string) ?? '';
  // the pile splits into pools — one grid of gold coins
  const cx = W * 0.30;
  const cy = H * 0.40;
  const pop = clamp01(t / 700);
  ctx.save();
  ctx.globalAlpha = pop;
  for (let i = 0; i < pools; i++) {
    const pp = staggerFn(t, i, 130, 600);
    const col = i % 4;
    const row = Math.floor(i / 4);
    const px = cx + (col - 1.5) * W * 0.055;
    const py = cy + (row - 1) * H * 0.075 + (1 - pp) * 30;
    ctx.save();
    ctx.globalAlpha = pp;
    const g2 = ctx.createRadialGradient(px, py - 6, 4, px, py, W * 0.021);
    g2.addColorStop(0, PALETTE.goldDisplay);
    g2.addColorStop(1, PALETTE.goldDeep);
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.ellipse(px, py, W * 0.019, W * 0.021, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba('#F5E3B0', 0.7);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  // the verdict
  const inP = clamp01((t - 1200) / 600);
  if (note && inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 700);
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const lines = note.split(' \u00b7 ');
    ctx.fillText(`${pools} POOLS \u00b7 ONE NAME`, W * 0.55, H * 0.34);
    lines.forEach((ln, i) => {
      setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 4), 600);
      ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.92);
      ctx.fillText(ln, W * 0.55, H * 0.41 + i * 44);
    });
    ctx.restore();
    drawRule(ctx, W * 0.55 + W * 0.11, H * 0.37, W * 0.1, 0.7);
  }
}

// ── threeCircle — Tagiuri & Davis ───────────────────────────────────────────
export function threeCircleScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'system');
  const circles = (g.s.circles as string[]) ?? ['FAMILY', 'OWNERSHIP', 'BUSINESS'];
  const notes = (g.s.notes as { at: string; text: string }[]) ?? [];
  const source = (g.s.source as string) ?? '';
  const r = H * 0.17;
  const cyy = H * 0.40;
  const centers = [
    { x: W * 0.40, y: cyy - r * 0.55 },
    { x: W * 0.545, y: cyy - r * 0.55 },
    { x: W * 0.4725, y: cyy + r * 0.55 },
  ];
  circles.forEach((label, i) => {
    const pop = staggerFn(t, i, 400, 700);
    ctx.save();
    ctx.globalAlpha = pop * 0.9;
    ctx.fillStyle = rgba([PALETTE.gold, PALETTE.steel, PALETTE.endure][i], 0.13);
    ctx.beginPath();
    ctx.arc(centers[i].x, centers[i].y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba([PALETTE.gold, PALETTE.steel, PALETTE.endure][i], 0.85);
    ctx.lineWidth = 3;
    ctx.stroke();
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 800);
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '3px';
    ctx.fillText(label, centers[i].x + (i === 0 ? -r * 0.62 : i === 1 ? r * 0.62 : 0), centers[i].y + (i === 2 ? r * 0.74 : 0));
    ctx.letterSpacing = '0px';
    ctx.restore();
  });
  // the overlap labels
  notes.forEach((nt, i) => {
    const pop = clamp01((t - 1200 - i * 300) / 500);
    if (pop <= 0) return;
    ctx.save();
    ctx.globalAlpha = pop;
    const nx = W * 0.71;
    const ny = H * 0.30 + i * H * 0.11;
    chip(ctx, nx, ny, nt.text, { tone: 'gold', size: 26 });
    ctx.restore();
  });
  if (source) sourceTag(ctx, W * 0.08, H * 0.80, source, clamp01((t - 1400) / 500));
}

// ── constitutionDoc — the constitution clauses ──────────────────────────────
export function constitutionDocScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'system');
  const clauses = (g.s.clauses as string[]) ?? [];
  const note = (g.s.note as string) ?? '';
  // the document — a tall parchment center-left
  const dw = W * 0.44;
  const dh = H * 0.64;
  const dx = W * 0.075;
  const dy = H * 0.19;
  const pop = clamp01(t / 500);
  ctx.save();
  ctx.globalAlpha = pop;
  ctx.translate(0, (1 - easeOutExpo(pop)) * 26);
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, dx, dy, dw, dh, 10);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.65);
  ctx.lineWidth = 2.4;
  roundRect(ctx, dx + 2, dy + 2, dw - 4, dh - 4, 10);
  ctx.stroke();
  drawSeal(ctx, dx + 62, dy + 62, 26, 1);
  setFont(ctx, FONT_DISPLAY, 40, 700);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('FAMILY CONSTITUTION', dx + 104, dy + 56);
  setFont(ctx, FONT_UI, Math.max(19, LABEL_FLOOR - 10), 700);
  ctx.fillStyle = rgba(PALETTE.goldDeep, 0.9);
  ctx.letterSpacing = '3px';
  ctx.fillText('NOT LEGALLY BINDING \u2014 AND THAT IS THE POINT', dx + 104, dy + 84);
  ctx.letterSpacing = '0px';
  // the clauses
  const rowH = (dh - 130) / Math.max(1, clauses.length);
  clauses.forEach((cl, i) => {
    const cpop = staggerFn(t, i, 240, 520);
    const cy = dy + 118 + i * rowH;
    ctx.save();
    ctx.globalAlpha = cpop;
    setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 6), 600);
    ctx.fillStyle = PALETTE.ink;
    const lines = cl.length > 44 ? [cl.slice(0, 42) + '\u2026'] : [cl];
    ctx.fillText(`${i + 1}.  ${lines[0]}`, dx + 40, cy + rowH * 0.4);
    ctx.strokeStyle = rgba(PALETTE.ink, 0.14);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(dx + 36, cy + rowH * 0.78);
    ctx.lineTo(dx + dw - 36, cy + rowH * 0.78);
    ctx.stroke();
    ctx.restore();
  });
  ctx.restore();
  // the side note
  const inP = clamp01((t - 1400) / 600);
  if (note && inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 700);
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const lines = note.length > 40 ? [note.slice(0, 40), note.slice(40)] : [note];
    lines.forEach((ln, i) => {
      ctx.fillText(ln, W * 0.56, H * 0.34 + i * 46);
    });
    ctx.restore();
    drawRule(ctx, W * 0.56 + W * 0.14, H * 0.30, W * 0.12, 0.8);
  }
}

// ── orgBodies — assembly / council / board ──────────────────────────────────
export function orgBodiesScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'system');
  const bodies = (g.s.bodies as { title: string; sub: string; tone: string }[]) ?? [];
  const test = (g.s.test as string) ?? '';
  const cw = W * 0.26;
  const ch = H * 0.30;
  const cy = H * 0.24;
  const gap = W * 0.03;
  const x0 = W / 2 - (bodies.length * cw + (bodies.length - 1) * gap) / 2;
  bodies.forEach((b, i) => {
    const pop = staggerFn(t, i, 280, 640);
    const bx = x0 + i * (cw + gap);
    const by = cy + (1 - pop) * 30;
    ctx.save();
    ctx.globalAlpha = pop;
    estateCard(ctx, bx, by, cw, ch, { tone: b.tone as any, shadow: 0.45 });
    drawSeal(ctx, bx + cw / 2, by + ch * 0.30, ch * 0.10, 1);
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 2), 800);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '3px';
    ctx.fillText(b.title, bx + cw / 2, by + ch * 0.52);
    ctx.letterSpacing = '0px';
    setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 600);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    const words = b.sub.split(' ');
    const lines: string[] = [''];
    for (const wd of words) {
      const trial = `${lines[lines.length - 1]} ${wd}`.trim();
      if (ctx.measureText(trial).width > cw - 60) lines.push(wd);
      else lines[lines.length - 1] = trial;
    }
    lines.forEach((ln, j) => {
      ctx.fillText(ln, bx + cw / 2, by + ch * (0.66 + j * 0.09));
    });
    ctx.restore();
    // the connector
    if (i < bodies.length - 1) {
      ctx.save();
      ctx.globalAlpha = pop * 0.7;
      ctx.strokeStyle = rgba(PALETTE.gold, 0.45);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx + cw, by + ch * 0.5);
      ctx.lineTo(bx + cw + gap, by + ch * 0.5);
      ctx.stroke();
      ctx.restore();
    }
  });
  // the test line
  const inP = clamp01((t - 1300) / 600);
  if (test && inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 700);
    ctx.fillStyle = PALETTE.ivory;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(test.split('\u2014')[0], W / 2, H * 0.68);
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 600);
    ctx.fillStyle = rgba(PALETTE.gold, 0.95);
    ctx.fillText(`\u2014${test.split('\u2014')[1] ?? ''}`, W / 2, H * 0.73);
    ctx.restore();
  }
}

// ── decisionMatrix — the decision-rights matrix ─────────────────────────────
export function decisionMatrixScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'system');
  const rows = (g.s.rows as { decision: string; who: string; tone: string }[]) ?? [];
  const note = (g.s.note as string) ?? '';
  const plate = documentPlate(ctx, W, H, {
    title: 'Decision rights \u2014 one name per row',
    kicker: 'LAYER THREE',
    tone: 'endure',
    entry: t,
  });
  const colX = plate.x + plate.w * 0.06;
  const colW = plate.w * 0.88;
  const rowY = plate.y + plate.h * 0.34;
  const rowH = plate.h * 0.115;
  rows.forEach((r, i) => {
    const pop = staggerFn(t, i, 220, 560);
    const y = rowY + i * rowH * 1.18;
    ctx.save();
    ctx.globalAlpha = pop;
    estateCard(ctx, colX, y, colW, rowH, { tone: null, shadow: 0.22, tick: 0, r: 8 });
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 4), 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.decision, colX + 30, y + rowH * 0.5);
    // the ONE accountable owner — gold chip
    chip(ctx, colX + colW - 220, y + rowH * 0.24, r.who, { tone: 'gold', size: 24, solid: true });
    ctx.restore();
  });
  const inP = clamp01((t - 1200) / 600);
  if (note && inP > 0) sourceTag(ctx, colX + 30, rowY + rows.length * rowH * 1.18 + 34, note, inP);
}

// ── ruleCards — the Lee Kum Kee rule cards ──────────────────────────────────
export function ruleCardsScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'system');
  const brand = (g.s.brand as string) ?? '';
  const rules = (g.s.rules as { rule: string }[]) ?? [];
  const note = (g.s.note as string) ?? '';
  const source = (g.s.source as string) ?? '';
  // the masthead
  ctx.save();
  ctx.globalAlpha = clamp01(t / 350);
  setFont(ctx, FONT_DISPLAY, Math.max(56, W * 0.028), 700);
  ctx.fillStyle = PALETTE.goldDisplay;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`THE ${brand} RULEBOOK`, W * 0.09, H * 0.17);
  ctx.restore();
  rules.forEach((r, i) => {
    const pop = staggerFn(t, i, 320, 640);
    const cw = W * 0.50;
    const ch = H * 0.13;
    const cx = W * (i % 2 === 0 ? 0.10 : 0.44);
    const cy = H * (0.26 + i * 0.155) + (1 - pop) * 24;
    ctx.save();
    ctx.globalAlpha = pop;
    estateCard(ctx, cx, cy, cw, ch, { tone: 'endure', shadow: 0.4 });
    setFont(ctx, FONT_DISPLAY, Math.max(34, ch * 0.42), 700);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1}. ${r.rule}`, cx + 40, cy + ch / 2, cw - 80);
    ctx.restore();
  });
  // the note + source
  const inP = clamp01((t - 1300) / 600);
  if (note && inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 4), 600);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
    ctx.textAlign = 'left';
    ctx.fillText(note, W * 0.09, H * 0.76);
    ctx.restore();
  }
  if (source) sourceTag(ctx, W * 0.09, H * 0.82, source, inP);
}

// ── purposeSentence — "what is the capital for?" ────────────────────────────
export function purposeSentenceScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  const sentence = (g.s.sentence as string) ?? 'What is the capital for?';
  const data = (g.s.data as string) ?? '';
  paintBg(ctx, W, H, t, 'endure');
  // the sentence — engraved, huge, alone
  const inP = clamp01(t / 700);
  ctx.save();
  ctx.globalAlpha = inP;
  const size = fitText(ctx, sentence, W * 0.6, FONT_DISPLAY, 110, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR + 16), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sentence.toUpperCase(), W / 2, H * 0.44);
  drawRule(ctx, W / 2, H * 0.56, W * 0.18, 0.85);
  if (data) {
    const dp = clamp01((t - 900) / 600);
    ctx.globalAlpha = dp;
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR), 600);
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
    ctx.fillText(data, W / 2, H * 0.63);
  }
  ctx.restore();
  goldMotes(ctx, W, H, t, 1.2);
}

// ── heirsLadder — the four rungs ────────────────────────────────────────────
export function heirsLadderScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'heirs');
  const rungs = (g.s.rungs as { title: string; sub: string }[]) ?? [];
  const n = rungs.length;
  const lw = W * 0.44;
  const lh = H * 0.13;
  const lx = W * 0.30;
  const y1 = H * 0.20;
  // the rails
  const railPop = clamp01(t / 600);
  ctx.save();
  ctx.globalAlpha = railPop;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(lx - 26, y1 + n * lh * 1.05 + 20);
  ctx.lineTo(lx - 26, y1);
  ctx.moveTo(lx + lw + 26, y1 + n * lh * 1.05 + 20);
  ctx.lineTo(lx + lw + 26, y1);
  ctx.stroke();
  ctx.restore();
  rungs.forEach((r, i) => {
    const pop = staggerFn(t, i, 340, 620);
    const ly = y1 + i * lh * 1.05 + (1 - pop) * 26;
    ctx.save();
    ctx.globalAlpha = pop;
    estateCard(ctx, lx, ly, lw, lh, { tone: i === n - 1 ? 'gold' : 'endure', shadow: 0.4 });
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR), 800);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '2px';
    ctx.fillText(`${i + 1} \u00b7 ${r.title}`, lx + 36, ly + lh * 0.32);
    ctx.letterSpacing = '0px';
    setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 600);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
    ctx.fillText(r.sub, lx + 36, ly + lh * 0.66);
    ctx.restore();
  });
}

// ── wiringGap — scarcity vs abundance ───────────────────────────────────────
export function wiringGapScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'heirs');
  const left = g.s.left as { title: string; sub: string; tone: string };
  const right = g.s.right as { title: string; sub: string; tone: string };
  const colW = W * 0.38;
  const colH = H * 0.46;
  const cy = H * 0.27;
  [ { ...left, x: W * 0.085 }, { ...right, x: W * 0.535 } ].forEach((col, ci) => {
    const pop = clamp01((t - ci * 320) / 650);
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.translate(0, (1 - easeOutExpo(pop)) * 24);
    estateCard(ctx, col.x, cy, colW, colH, { tone: col.tone as any, shadow: 0.5 });
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR), 800);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '4px';
    ctx.fillText(col.title, col.x + 36, cy + 64);
    ctx.letterSpacing = '0px';
    ctx.strokeStyle = rgba(TONE(col.tone).main, 0.9);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(col.x + 36, cy + 88);
    ctx.lineTo(col.x + 36 + 110, cy + 88);
    ctx.stroke();
    setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 600);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.96);
    const words = col.sub.split(' ');
    const lines: string[] = [''];
    for (const wd of words) {
      const trial = `${lines[lines.length - 1]} ${wd}`.trim();
      if (ctx.measureText(trial).width > colW - 72) lines.push(wd);
      else lines[lines.length - 1] = trial;
    }
    lines.forEach((ln, j) => {
      ctx.fillText(ln, col.x + 36, cy + 130 + j * 40);
    });
    ctx.restore();
  });
  // the bridge — "neither is wrong"
  const inP = clamp01((t - 1200) / 600);
  if (inP > 0) {
    ctx.save();
    ctx.globalAlpha = inP;
    setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR), 800);
    ctx.fillStyle = PALETTE.goldDisplay;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEITHER IS WRONG \u2014 MAKE THE DIFFERENCE EXPLICIT', W / 2, cy + colH + 56);
    ctx.restore();
  }
}

// ── tailChart — governance as insurance (the truncated left tail) ───────────
export function tailChartScene(g: SceneCtx): void {
  const { ctx, W, H, t } = g;
  deskRoom(g, 'court');
  const note = (g.s.note as string) ?? '';
  const plate = documentPlate(ctx, W, H, {
    title: 'Insurance, not alpha',
    kicker: 'WHAT GOVERNANCE BUYS',
    tone: 'steel',
    entry: t,
  });
  // the return distribution — two curves: ungoverned (long tail) vs governed
  const gx = plate.x + plate.w * 0.10;
  const gy = plate.y + plate.h * 0.72;
  const gw = plate.w * 0.80;
  const gh = plate.h * 0.40;
  const drawCurve = (skew: number, color: string, trunc: boolean, pop: number) => {
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    const N = 60;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      // a skewed bell: peak at 0.62
      const mu = 0.62;
      const sigma = skew;
      let y = Math.exp(-((u - mu) ** 2) / (2 * sigma * sigma));
      if (trunc && u < 0.30) y = 0.06;
      const px = gx + gw * u;
      const py = gy - gh * y * 0.92;
      ctx.lineTo(px, py);
    }
    ctx.lineTo(gx + gw, gy);
    ctx.closePath();
    ctx.fillStyle = rgba(color, 0.14);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  };
  const popA = clamp01(t / 700);
  drawCurve(0.24, PALETTE.fail, false, popA);
  const popB = clamp01((t - 700) / 700);
  drawCurve(0.20, PALETTE.endure, true, popB);
  // the axis
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.ink, 0.4);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(gx, gy + 4);
  ctx.lineTo(gx + gw, gy + 4);
  ctx.stroke();
  setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 700);
  ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9);
  ctx.textAlign = 'left';
  ctx.fillText('RUIN', gx, gy + 30);
  ctx.textAlign = 'right';
  ctx.fillText('FORTUNE', gx + gw, gy + 30);
  ctx.restore();
  // the legend
  const lgP = clamp01((t - 1100) / 600);
  if (lgP > 0) {
    ctx.save();
    ctx.globalAlpha = lgP;
    chip(ctx, plate.x + plate.w * 0.58, plate.y + plate.h * 0.20, 'UNGOVERNED \u00b7 THE LEFT TAIL STAYS LIVE', { tone: 'fail', size: 24, align: 'left' });
    chip(ctx, plate.x + plate.w * 0.58, plate.y + plate.h * 0.28, 'GOVERNED \u00b7 THE TAIL IS TRUNCATED', { tone: 'endure', size: 24, align: 'left' });
    ctx.restore();
  }
  if (note) sourceTag(ctx, plate.x + 40, plate.y + plate.h - 26, note, clamp01((t - 1400) / 500));
}
