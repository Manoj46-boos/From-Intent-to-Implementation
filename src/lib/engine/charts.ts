/**
 * charts.ts — the document desk's chart library.
 *
 * Every chart in this film is a DOCUMENT: an ivory estate panel with gold
 * hardware, drawn on the estateCard plate, with ink data. Charts never
 * float naked on the navy — the paper IS the chart.
 */

import { clamp, clamp01, easeOutExpo, easeOutCubic, hash01, stagger as staggerFn, fmtCountUp, lerp, wrapWords } from './easing';
import {
  PALETTE, rgba, estateCard, cornerTicks, setFont, fitText, FONT_DISPLAY,
  FONT_UI, roundRect, TYPE_FLOOR, LABEL_FLOOR, CAPTION_ZONE_TOP, wrapText,
  PANEL_INK, contrastRatio,
} from './theme';
import { registerText, registerTextPair } from './collision';

// ── the document plate (every chart sits on one) ────────────────────────────
export interface PlateOpts {
  x?: number; y?: number; w?: number; h?: number;
  title?: string; kicker?: string;
  tone?: 'gold' | 'endure' | 'fail' | 'steel' | null;
  entry?: number;         // ms since arrival (drives the slide+settle)
  seal?: boolean;         // the estate seal watermark inside the paper
}

export function documentPlate(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  o: PlateOpts
): { x: number; y: number; w: number; h: number } {
  const x = o.x ?? W * 0.115;
  const y = o.y ?? H * 0.155;
  const w = o.w ?? W * 0.77;
  // (U8) the document plate STANDS ON the ledger desk — its foot at
  // 0.655H (the old 0.66 height ran the plate to 0.815H, floating through
  // the desk band and into the caption zone)
  const h = o.h ?? H * 0.50;
  const entry = o.entry ?? 9999;
  const slide = (1 - easeOutExpo(clamp01(entry / 700))) * 34;
  const alpha = clamp01(entry / 300);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(0, slide);
  estateCard(ctx, x, y, w, h, { tone: o.tone ?? 'gold', shadow: 0.6 });
  // the seal watermark — ghosted into the paper, bottom-right
  if (o.seal !== false) {
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.strokeStyle = PALETTE.goldDeep;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + w - 92, y + h - 92, 46, 0, Math.PI * 2);
    ctx.arc(x + w - 92, y + h - 92, 37, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (o.kicker) {
    setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
    // (gate 4) the kicker is text ON the document — the bronze panel ink,
    // not the hardware gold (goldDeep on ivory lands ~2.9:1)
    ctx.fillStyle = PANEL_INK.bronze;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(o.kicker.toUpperCase(), x + 40, y + 46);
    registerTextPair('plate-kicker', PANEL_INK.bronze, PALETTE.panel);
    // the kicker rule
    ctx.strokeStyle = rgba(PALETTE.gold, 0.6);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 40, y + 66);
    ctx.lineTo(x + 40 + Math.min(180, ctx.measureText(o.kicker.toUpperCase()).width), y + 66);
    ctx.stroke();
  }
  if (o.title) {
    const size = fitText(ctx, o.title, w - 110, FONT_DISPLAY, 58, 600);
    setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR), 600);
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(o.title, x + 40, y + 118);
    registerTextPair('plate-title', PALETTE.ink, PALETTE.panel);
  }
  ctx.restore();
  return { x, y, w, h };
}

/**
 * sourceDock — the fixed citation dock (B12). Scenes were parking source
 * tags and side notes at 76–92% of frame height — inside the caption
 * pill's reserved band (CAPTION_ZONE_TOP = 800) — where the karaoke pill
 * painted over them. Every citation now docks at ONE fixed edge, just
 * above the band, so the caption can never take it. Registers its rect
 * with the guard (B22).
 *
 * (B18 FIX) THE SINGLE-SURFACE LAW: a citation must sit on ONE surface
 * at 4.5:1+ — never straddling a card edge. When `y` seats the dock on
 * the walnut desk (below the plate bottoms, above the ground line) the
 * ink switches to warm ivory — dark inkSoft on walnut was 1.2:1. The
 * statCards row now files its citation on the desk surface, where the
 * card row cannot reach it.
 */
export function sourceDock(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  text: string,
  alpha = 1,
  x?: number,
  opts: { y?: number; onDesk?: boolean } = {}
): void {
  if (!text || alpha <= 0.01) return;
  // (U8) the citation rests ON the ledger desk edge — one fixed line the
  // whole film files its sources on, clear of the desk surface below and
  // the caption band under it
  const onDesk = opts.onDesk ?? false;
  const dockY = opts.y ?? (onDesk ? H * 0.718 : H * 0.645);
  const dockX = x ?? W * 0.075;
  ctx.save();
  ctx.globalAlpha = alpha;
  // (FIX-F19) THE CITATION LIFTS OFF THE SUB-FLOOR. 20-22px raw on the
  // walnut died at 480p compression — the first text class the floor law
  // exists to protect. The dock draws at 24px minimum, and on navy the
  // ink rises a step (0.62 → 0.72): legible at playback size, still
  // quieter than content. (UPGRADE-R10) the chrome budget law's "dim or
  // lift" resolves to LIFT for the film's footnotes promise.
  // (TEXT-02) the floor steps to 28px raw: 24px was the exact class the
  // 480p transcode smeared on high-motion moments — the film's "check my
  // footnotes" promise must survive the phone.
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR - 2), 600, 'source-dock');
  // (U6 / AR-2 FIX) THE DESK BAND'S CONTRAST PAIR IS REGISTERED. The
  // citation now files under its own site id and declares its ivory-on-
  // walnut pair to the contrast gate — the film's footnotes promise is
  // a measured 4.5:1 fact, not an accident. (The size keeps the S22
  // 28px seat — already above the report's 26px floor.)
  // (H11/U5) THE DOCK'S INK FOLLOWS ITS SURFACE — INCLUDING NAVY. The old
  // non-desk seat painted inkSoft (dark navy) directly on the navy room:
  // the film's "check my footnotes" promise rendered at ~1.5–2.2:1 —
  // effectively invisible on readinessSplit / wealthRiver / h51Lock. On
  // navy the dock now draws ivory at 0.72 alpha (≥4.5:1 at playback
  // size); on the desk it keeps the warm ivory ink.
  ctx.fillStyle = onDesk ? rgba(PALETTE.ivory, 0.82) : rgba(PALETTE.ivory, 0.72);
  // (U6) the desk band's contrast pair — ivory ink on the walnut top —
  // is registered for the contrast gate at both seats.
  registerTextPair('source-dock', rgba(PALETTE.ivory, 0.82), '#3B2A1D');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // one hairline tick marks the dock — the citation reads as filed, not floating
  ctx.strokeStyle = rgba(PALETTE.gold, onDesk ? 0.75 : 0.5);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(dockX, dockY - 22);
  ctx.lineTo(dockX, dockY + 6);
  ctx.stroke();
  // (U5 wrap gate) a LONG citation no longer runs one line across the
  // whole desk — it wraps to two lines inside a 0.42W dock column (the
  // one-line 1450px rect crossed the junction figure's lane and the flow
  // labels in wealthRiver, and the layout engine cascaded the figure
  // trying to escape it). Two docked lines, same ink, same tick.
  let dockW: number;
  if (ctx.measureText(text).width > W * 0.42) {
    const maxLine = W * 0.42 - 14;
    const words = text.split(/\s+/);
    const lines: string[] = [''];
    for (const wd of words) {
      const trial = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${wd}` : wd;
      if (ctx.measureText(trial).width > maxLine && lines[lines.length - 1]) lines.push(wd);
      else lines[lines.length - 1] = trial;
    }
    const draw = lines.slice(0, 2);
    if (lines.length > 2) {
      draw[1] = `${draw[1].replace(/[,\s]+$/, '')}\u2026`;
    }
    draw.forEach((ln, i) => {
      ctx.fillText(ln, dockX + 14, dockY - (draw.length - 1 - i) * 26);
    });
    dockW = Math.min(Math.max(...draw.map((ln) => ctx.measureText(ln).width)) + 24, W * 0.42);
  } else {
    ctx.fillText(text, dockX + 14, dockY);
    dockW = Math.min(ctx.measureText(text).width + 24, W - dockX - 20);
  }
  ctx.restore();
  registerText('source-dock', dockX, dockY - 56, dockW, 62, 0, 26); // (TEXT-02) the taller dock keeps its sanctioned presentation air
  registerTextPair(
    'source-dock',
    onDesk ? rgba(PALETTE.ivory, 0.82) : rgba(PALETTE.ivory, 0.62),
    onDesk ? '#3B2A1D' : '#13273F'
  );
}

// ── Bar row ─────────────────────────────────────────────────────────────────
export function barRow(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  label: string, value: number, max: number,
  opts: {
    tone?: string; entry?: number; idx?: number; valueText?: string;
    track?: boolean; labelW?: number; big?: boolean; suffix?: string;
    /** (SC-08) a 0..1 progress clock — when provided the bar's own growth
     *  rides it (the scene's narratedReveal) instead of the stagger. */
    progress?: number;
  } = {}
): void {
  const tone = opts.tone ?? PALETTE.steel;
  const entry = opts.entry ?? 9999;
  const idx = opts.idx ?? 0;
  const grow = opts.progress !== undefined ? clamp01(opts.progress) : staggerFn(entry, idx, 170, 760);
  ctx.save();
  // ── the label (B11) — measured, wrapped to two lines inside its own
  // reserved column. The old cut drew the label at a fixed 250px column
  // with no wrap and no clip, so the bar track painted over its own
  // label tail — the film's thesis chart presented as unfinished.
  // (VFX-REVIEW F-18) the bar-row label clears the 28px content floor in
  // both registers — the review's own audit called 24px "smeared at 480p".
  setFont(ctx, FONT_UI, Math.max(28, LABEL_FLOOR), 700);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const labelSize = Math.max(28, LABEL_FLOOR); // (VFX-REVIEW F-18) one register, the 28px floor
  const lw = opts.labelW ?? 250;
  const fullW = ctx.measureText(label).width;
  let labelLines: string[];
  if (fullW <= lw) {
    labelLines = [label];
  } else {
    labelLines = wrapWords((s) => ctx.measureText(s).width, label, lw, 2);
    // a single unbreakable token longer than the column: clamp with an ellipsis
    if (labelLines.length === 1 && ctx.measureText(labelLines[0]).width > lw) {
      let clamped = labelLines[0];
      while (clamped.length > 1 && ctx.measureText(clamped + '\u2026').width > lw) clamped = clamped.slice(0, -1);
      labelLines = [clamped + '\u2026'];
    }
  }
  labelLines.forEach((ln, i) => {
    const ly = labelLines.length === 1
      ? y + h / 2
      : y + h / 2 + (i - (labelLines.length - 1) / 2) * labelSize * 1.12;
    ctx.fillText(ln, x, ly);
  });
  registerTextPair('bar-label', PALETTE.ink, PALETTE.panel);
  // the track — reserved at the label column plus the 24px gutter, so
  // the bar can never paint its own label again
  const bx = x + lw + 24;
  const bw = Math.max(40, w - lw - 24);
  if (opts.track !== false) {
    ctx.fillStyle = rgba(PALETTE.ink, 0.07);
    roundRect(ctx, bx, y + h * 0.18, bw, h * 0.64, h * 0.32);
    ctx.fill();
  }
  // the bar — ink fill with a gold value head + the machined top edge
  const target = bw * clamp01(value / Math.max(0.0001, max));
  const bwc = target * grow;
  const g = ctx.createLinearGradient(bx, 0, bx + bwc, 0);
  g.addColorStop(0, rgba(tone, 0.85));
  g.addColorStop(1, tone);
  ctx.fillStyle = g;
  roundRect(ctx, bx, y + h * 0.18, Math.max(2, bwc), h * 0.64, h * 0.32);
  ctx.fill();
  // (B35) the machined edge — a highlight line on the bar's crown and a
  // tick rule the value stops at: the bar reads as a drawn OBJECT, not a
  // flat rectangle pasted on the paper
  if (bwc > 8) {
    ctx.strokeStyle = rgba('#FFFFFF', 0.30);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx + h * 0.18, y + h * 0.24);
    ctx.lineTo(bx + Math.max(2, bwc) - h * 0.18, y + h * 0.24);
    ctx.stroke();
  }
  // the measure ticks under the track — the bar's own ruler
  ctx.strokeStyle = rgba(PALETTE.ink, 0.22);
  ctx.lineWidth = 1.2;
  for (let i = 0; i <= 4; i++) {
    const tx = bx + (bw * i) / 4;
    ctx.beginPath();
    ctx.moveTo(tx, y + h * 0.86);
    ctx.lineTo(tx, y + h * 0.86 + 6);
    ctx.stroke();
  }
  // the value — (SI FIX) THE NUMERAL NEVER COLLIDES WITH THE PANEL EDGE.
  // The old draw clamped the value to x + w - 10: a bar reaching the
  // track's end printed its value glyph INTO the plate's right edge. The
  // value now measures itself — with room right of the tip it sits after
  // the bar (as designed); without room it moves INSIDE the bar's head
  // in ivory ink, the standard bar-chart reversal, always fully inside.
  setFont(ctx, FONT_UI, opts.big ? 44 : 40, 800); // (UX-19b / F15) the numeral rises a size class — the report: "the numbers are small against the ivory"
  ctx.textAlign = 'left';
  const vt = opts.valueText ?? `${Math.round(value)}${opts.suffix ?? ''}`;
  const shown = grow > 0.05 ? fmtCountUp(parseFloat(vt.replace(/[^0-9.]/g, '')) || 0, grow, { suffix: opts.suffix ?? '' }) : vt;
  const valueW = ctx.measureText(shown).width;
  if (bx + bwc + 16 + valueW <= x + w - 14) {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(shown, bx + bwc + 16, y + h / 2);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.textAlign = 'right';
    ctx.fillText(shown, Math.max(bx + bwc - 12, x + lw + 40), y + h / 2);
  }
  ctx.restore();
}
