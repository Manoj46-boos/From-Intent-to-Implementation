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

/** The source tag — every number carries its citation, bottom-left. */
export function sourceTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  alpha = 1
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 6), 600);
  ctx.fillStyle = rgba(PALETTE.inkFaint, 0.85);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
  ctx.restore();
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
  setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 2), 600);
  // (H11/U5) THE DOCK'S INK FOLLOWS ITS SURFACE — INCLUDING NAVY. The old
  // non-desk seat painted inkSoft (dark navy) directly on the navy room:
  // the film's "check my footnotes" promise rendered at ~1.5–2.2:1 —
  // effectively invisible on readinessSplit / wealthRiver / h51Lock. On
  // navy the dock now draws ivory at 0.72 alpha (≥4.5:1 at playback
  // size); on the desk it keeps the warm ivory ink.
  ctx.fillStyle = onDesk ? rgba(PALETTE.ivory, 0.82) : rgba(PALETTE.ivory, 0.72);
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
  registerText('source-dock', dockX, dockY - 56, dockW, 62);
  registerTextPair(
    'source-dock',
    onDesk ? rgba(PALETTE.ivory, 0.82) : rgba(PALETTE.ivory, 0.62),
    onDesk ? '#3B2A1D' : '#13273F'
  );
}

// ── Line chart ──────────────────────────────────────────────────────────────
export interface LineSeries {
  points: number[];
  color: string;
  label?: string;
  fill?: boolean;
  width?: number;
  dashed?: boolean;
}
export interface LineChartOpts {
  x: number; y: number; w: number; h: number;
  series: LineSeries[];
  labels?: string[];
  grid?: boolean;
  yMin?: number;
  yMax?: number;
  progress?: number;      // 0..1 draw-on
  entry?: number;         // ms
  lineWidth?: number;
  areaAlpha?: number;
  endDot?: boolean;
}

export function lineChart(ctx: CanvasRenderingContext2D, o: LineChartOpts): void {
  const { x, y, w, h } = o;
  const entry = o.entry ?? 9999;
  const alpha = clamp01(entry / 350);
  const prog = clamp01(o.progress ?? Math.min(1, entry / 1400));
  ctx.save();
  ctx.globalAlpha = alpha;
  // ── (B35) THE AXIS CHOREOGRAPHY — the document draws the way a ledger
  // is RULED: the baseline strikes first (0-250ms), the gridline hairlines
  // and the tick marks rule in behind it (150-600ms), and only then does
  // the ink of the data arrive. The old cut stamped a finished frame —
  // bare strokes on paper with no axis grammar at all.
  const baseP = clamp01(entry / 250);
  const gridP = clamp01((entry - 150) / 450);
  // the baseline — the chart's first mark
  ctx.strokeStyle = rgba(PALETTE.ink, 0.5 * baseP);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x + w * baseP, y + h);
  ctx.stroke();
  // the tick marks — five hairlines off the baseline
  if (baseP > 0.4) {
    ctx.strokeStyle = rgba(PALETTE.ink, 0.4 * gridP);
    ctx.lineWidth = 1.2;
    for (let i = 0; i <= 4; i++) {
      const tx = x + (w * i) / 4;
      ctx.beginPath();
      ctx.moveTo(tx, y + h);
      ctx.lineTo(tx, y + h + 7);
      ctx.stroke();
    }
  }
  // the ink frame — one hairline box, the document's plot area
  ctx.strokeStyle = rgba(PALETTE.grid, 0.55 * gridP);
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x, y, w, h);
  // the grid — quarter rules
  if (o.grid !== false) {
    ctx.strokeStyle = rgba(PALETTE.grid, 0.30 * gridP);
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gy = y + (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }
  }
  // bounds
  let lo = o.yMin ?? Infinity;
  let hi = o.yMax ?? -Infinity;
  if (o.yMin === undefined || o.yMax === undefined) {
    for (const s of o.series) {
      for (const v of s.points) {
        if (o.yMin === undefined) lo = Math.min(lo, v);
        if (o.yMax === undefined) hi = Math.max(hi, v);
      }
    }
    if (!isFinite(lo)) lo = 0;
    if (!isFinite(hi)) hi = lo + 1;
    const pad = (hi - lo) * 0.12;
    lo -= pad;
    hi += pad;
  }
  const px = (i: number, n: number): number => x + (w * i) / Math.max(1, n - 1);
  const py = (v: number): number => y + h - ((v - lo) / (hi - lo)) * h;

  // the draw-on reveal
  const drawP = easeOutCubic(prog);
  // (B35) THE EMPHASIS STATE — the last series is the HERO: it draws last
  // under a warm glow, its end dot carries a halo, and a gold value flag
  // pins the number the viewer must leave with. The old chart gave every
  // series the same weight — no emphasis state beyond color.
  const heroIdx = o.series.length - 1;
  o.series.forEach((s, si) => {
    const n = s.points.length;
    const pts = s.points;
    const vis = 1 + (n - 1) * drawP;
    const lastIdx = Math.min(n - 1, vis);
    const whole = Math.floor(lastIdx);
    const li = whole;
    const frac = lastIdx - li;
    ctx.save();
    const hero = si === heroIdx && o.series.length > 1;
    if (hero) {
      ctx.shadowColor = rgba(PALETTE.gold, 0.55);
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 0;
    }
    // area fill
    if (s.fill) {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, rgba(s.color, hero ? 0.22 : 0.16));
      g.addColorStop(1, rgba(s.color, 0.02));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(px(0, n - 1), py(pts[0]));
      for (let i = 1; i <= whole; i++) ctx.lineTo(px(i, n - 1), py(pts[i]));
      if (li < n - 1 && frac > 0) {
        const v = lerp(pts[li], pts[li + 1], frac);
        ctx.lineTo(px(lastIdx, n - 1), py(v));
      }
      ctx.lineTo(px(lastIdx, n - 1), y + h);
      ctx.lineTo(px(0, n - 1), y + h);
      ctx.closePath();
      ctx.fill();
    }
    // the line — ink over the paper, in the series tone
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width ?? (hero ? 6 : 5);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (s.dashed) ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.moveTo(px(0, n - 1), py(pts[0]));
    for (let i = 1; i <= whole; i++) ctx.lineTo(px(i, n - 1), py(pts[i]));
    if (li < n - 1 && frac > 0) {
      const v = lerp(pts[li], pts[li + 1], frac);
      ctx.lineTo(px(lastIdx, n - 1), py(v));
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    // the end dot + the hero's halo + value flag
    if (o.endDot !== false && prog >= 0.999) {
      const ex = px(n - 1, n - 1);
      const ey = py(pts[n - 1]);
      if (hero) {
        ctx.fillStyle = rgba(PALETTE.gold, 0.22);
        ctx.beginPath();
        ctx.arc(ex, ey, 15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(ex, ey, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba('#F2EBDB', 0.9);
      ctx.lineWidth = 3;
      ctx.stroke();
      if (hero) {
        // the gold value flag — the number pinned at the line's end
        const label = `${Math.round(pts[n - 1] * 10) / 10}`;
        setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 6), 700);
        const fw = ctx.measureText(label).width + 18;
        const fxp = Math.min(ex + 14, x + w - fw);
        const fyp = clamp(ey - 12, y, y + h - 22);
        ctx.fillStyle = rgba(PALETTE.ink, 0.88);
        roundRect(ctx, fxp, fyp, fw, 24, 5);
        ctx.fill();
        ctx.fillStyle = PALETTE.goldDisplay;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, fxp + 9, fyp + 12.5);
      }
    }
    ctx.restore();
  });
  // labels
  if (o.labels) {
    setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 6), 600);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    o.labels.forEach((lb, i) => {
      const tx = px(i, (o.labels?.length ?? 1) - 1);
      ctx.textAlign = i === 0 ? 'left' : i === o.labels!.length - 1 ? 'right' : 'center';
      ctx.fillText(lb, clamp(tx, x, x + w - 30), y + h + 12);
    });
  }
  ctx.restore();
}

// ── Bar row ─────────────────────────────────────────────────────────────────
export function barRow(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  label: string, value: number, max: number,
  opts: {
    tone?: string; entry?: number; idx?: number; valueText?: string;
    track?: boolean; labelW?: number; big?: boolean; suffix?: string;
  } = {}
): void {
  const tone = opts.tone ?? PALETTE.steel;
  const entry = opts.entry ?? 9999;
  const idx = opts.idx ?? 0;
  const grow = staggerFn(entry, idx, 170, 760);
  ctx.save();
  // ── the label (B11) — measured, wrapped to two lines inside its own
  // reserved column. The old cut drew the label at a fixed 250px column
  // with no wrap and no clip, so the bar track painted over its own
  // label tail — the film's thesis chart presented as unfinished.
  setFont(ctx, FONT_UI, opts.big ? Math.max(28, LABEL_FLOOR) : Math.max(24, LABEL_FLOOR - 4), 700);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const labelSize = opts.big ? Math.max(28, LABEL_FLOOR) : Math.max(24, LABEL_FLOOR - 4);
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

// ── Dot grid (the population register) ──────────────────────────────────────
export function dotGrid(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  cols: number, rows: number,
  filled: number, total: number,
  opts: { tone?: string; entry?: number; r?: number; tone2?: string } = {}
): void {
  const tone = opts.tone ?? PALETTE.gold;
  const tone2 = opts.tone2 ?? rgba(PALETTE.ink, 0.14);
  const entry = opts.entry ?? 9999;
  const r = opts.r ?? Math.min(w / cols / 2.6, h / rows / 2.6);
  const dx = w / cols;
  const dy = h / rows;
  ctx.save();
  for (let i = 0; i < cols * rows; i++) {
    const cxi = i % cols;
    const ryi = Math.floor(i / cols);
    const pop = staggerFn(entry, i, 12, 380);
    const isHot = i < Math.round((filled / Math.max(1, total)) * cols * rows);
    const px = x + dx * (cxi + 0.5);
    const py = y + dy * (ryi + 0.5);
    ctx.fillStyle = isHot ? rgba(tone, 0.28 + 0.62 * pop) : tone2;
    ctx.beginPath();
    ctx.arc(px, py, r * (isHot ? 0.62 + 0.3 * pop : 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── Pie (the split register) ────────────────────────────────────────────────
export function pieChart(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, r: number,
  wedges: { value: number; color: string; label?: string; pop?: number }[],
  opts: { entry?: number; hole?: number; startAngle?: number } = {}
): void {
  const entry = opts.entry ?? 9999;
  const sweep = easeOutExpo(clamp01(entry / 1500));
  const hole = opts.hole ?? 0.42;
  const start = opts.startAngle ?? -Math.PI / 2;
  const total = wedges.reduce((s, wd) => s + wd.value, 0) || 1;
  let angle = start;
  ctx.save();
  for (const wd of wedges) {
    const a0 = angle;
    const a1 = angle + (wd.value / total) * Math.PI * 2 * sweep;
    angle = a0 + (wd.value / total) * Math.PI * 2;
    if (a1 <= a0) continue;
    ctx.beginPath();
    if (hole > 0) {
      ctx.arc(cx, cy, r, a0, a1);
      ctx.arc(cx, cy, r * hole, a1, a0, true);
    } else {
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
    }
    const pop = wd.pop ?? 1;
    const mid = (a0 + a1) / 2;
    const off = pop < 1 ? (1 - pop) * 14 : 0;
    ctx.fillStyle = rgba(wd.color, 0.92);
    ctx.translate(Math.cos(mid) * off, Math.sin(mid) * off);
    ctx.fill();
    ctx.translate(-Math.cos(mid) * off, -Math.sin(mid) * off);
    // the gold seam
    ctx.strokeStyle = rgba('#F2EBDB', 0.85);
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();
}

// ── Gauge (the readiness register) ──────────────────────────────────────────
export function gauge(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, r: number,
  value: number,   // 0..1
  opts: { entry?: number; tone?: string; label?: string; sub?: string } = {}
): void {
  const entry = opts.entry ?? 9999;
  const sweep = easeOutExpo(clamp01(entry / 1200));
  const tone = opts.tone ?? PALETTE.gold;
  const a0 = Math.PI * 0.78;
  const a1 = Math.PI * 2.22;
  ctx.save();
  // (B35) THE DIAL CHOREOGRAPHY — the fail zone rules in first (the
  // threshold the needle must clear), then the track, then the ticks
  // stagger around the dial, then the value arc sweeps under a warm glow.
  // The old dial was a flat arc with no zone, no glow, no grammar.
  const zoneP = clamp01(entry / 400);
  // the fail zone — the band below 40% the gauge warns about
  ctx.strokeStyle = rgba(PALETTE.fail, 0.30 * zoneP);
  ctx.lineWidth = r * 0.16;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a0 + (a1 - a0) * 0.4 * zoneP);
  ctx.stroke();
  // the track
  ctx.strokeStyle = rgba(PALETTE.ink, 0.10);
  ctx.lineWidth = r * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
  ctx.stroke();
  // the ticks — staggered around the dial
  const tickP = clamp01((entry - 250) / 450);
  ctx.strokeStyle = rgba(PALETTE.ink, 0.45);
  ctx.lineWidth = 2.4;
  const tickN = Math.round(10 * tickP);
  for (let i = 0; i <= tickN; i++) {
    const ta = a0 + ((a1 - a0) * i) / 10;
    const r0 = r * 0.82;
    const r1 = r * (i % 5 === 0 ? 0.72 : 0.78);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ta) * r0, cy + Math.sin(ta) * r0);
    ctx.lineTo(cx + Math.cos(ta) * r1, cy + Math.sin(ta) * r1);
    ctx.stroke();
  }
  // the value arc — under a warm glow, with the needle head
  ctx.shadowColor = rgba(tone, 0.6);
  ctx.shadowBlur = 14;
  ctx.strokeStyle = tone;
  ctx.lineWidth = r * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a0 + (a1 - a0) * clamp01(value) * sweep);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // the needle head — the dial's moving part
  if (sweep > 0.15) {
    const na = a0 + (a1 - a0) * clamp01(value) * sweep;
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(na) * r, cy + Math.sin(na) * r, r * 0.075, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba('#F2EBDB', 0.9);
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  // the numeral
  setFont(ctx, FONT_UI, Math.max(44, r * 0.34), 800);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(opts.label ?? `${Math.round(value * 100)}%`, cx, cy + r * 0.05);
  if (opts.sub) {
    setFont(ctx, FONT_UI, Math.max(22, LABEL_FLOOR - 6), 600);
    ctx.fillStyle = rgba(PALETTE.inkSoft, 0.9);
    ctx.fillText(opts.sub, cx, cy + r * 0.42);
  }
  ctx.restore();
}

// ── Stat card ───────────────────────────────────────────────────────────────
export function statCard(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  big: string, label: string,
  opts: { tone?: 'gold' | 'endure' | 'fail' | 'steel'; entry?: number; idx?: number; sub?: string } = {}
): void {
  const entry = opts.entry ?? 9999;
  const idx = opts.idx ?? 0;
  const pop = staggerFn(entry, idx, 160, 640);
  const tone = opts.tone ?? 'gold';
  const toneHex =
    tone === 'endure' ? PALETTE.endure
    : tone === 'fail' ? PALETTE.fail
    : tone === 'steel' ? PALETTE.steel
    : PALETTE.gold;
  ctx.save();
  ctx.globalAlpha = pop;
  ctx.translate(0, (1 - pop) * 26);
  estateCard(ctx, x, y, w, h, { tone, shadow: 0.4 * pop });
  // the numeral — the gold display register
  setFont(ctx, FONT_UI, Math.min(84, w * 0.22), 800);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const countText = fmtCountUp(big, pop, { decimals: big.includes('.') ? 1 : 0 });
  ctx.fillText(countText, x + 30, y + h * 0.52);
  // the label
  setFont(ctx, FONT_UI, Math.max(24, LABEL_FLOOR - 4), 600);
  ctx.fillStyle = rgba(PALETTE.inkSoft, 0.95);
  wrapText(ctx, label, w - 60, FONT_UI, Math.max(24, LABEL_FLOOR - 4), 600, 2).forEach((ln, i) => {
    ctx.fillText(ln, x + 30, y + h * 0.70 + i * 34);
  });
  // the tone hairline at the numeral's foot
  ctx.strokeStyle = rgba(toneHex, 0.9);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + 30, y + h * 0.58);
  ctx.lineTo(x + 30 + 64, y + h * 0.58);
  ctx.stroke();
  if (opts.sub) {
    setFont(ctx, FONT_UI, Math.max(20, LABEL_FLOOR - 8), 600);
    ctx.fillStyle = rgba(PALETTE.inkFaint, 0.9);
    ctx.fillText(opts.sub, x + 30, y + h * 0.88);
  }
  ctx.restore();
}
