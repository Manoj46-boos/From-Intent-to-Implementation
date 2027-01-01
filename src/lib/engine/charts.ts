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
 * at 4.5:1+ — never straddling a card edge.
 *
 * (U7 / MG-2 / MG-3 — the rendered-evidence review) THE SOURCE-DOCK LAW:
 * (1) the dock SITS INSIDE ITS PANEL when the caller passes panelBottom —
 * the seat clamps above the plate's bottom edge and the ink switches to
 * the 4.5:1 panel register, so a dock can never render ivory-on-ivory
 * (the shipped failure-bars card printed "Williams & P..." as a ghost
 * under the plate's own shadow); (2) the gold tick marks ONE line only —
 * the old tick crossed both wrapped lines and read as a stray leading
 * bar ("| 2030"); (3) two-line wraps BALANCE around the midpoint instead
 * of orphaning a single short token on line 2.
 */
export function sourceDock(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  text: string,
  alpha = 1,
  x?: number,
  opts: { y?: number; onDesk?: boolean; panelBottom?: number; panelInk?: boolean } = {}
): void {
  if (!text || alpha <= 0.01) return;
  const onDesk = opts.onDesk ?? false;
  const inPanel = opts.panelBottom !== undefined || opts.panelInk === true;
  // (U8/U7) the seat: desk surface (0.72H), navy wall (0.645H), or clamped
  // INSIDE the owning plate when the caller passes its bottom edge.
  const dockY0 = opts.y ?? (onDesk ? H * 0.72 : H * 0.645); // (F-LY7) seated on the desk surface between the edge line (0.66H) and the caption zone (0.74H)
  const dockY = opts.panelBottom !== undefined
    ? Math.min(dockY0, opts.panelBottom - 8)   // the dock's foot (tick +4) stays inside the plate
    : dockY0;
  const dockX = x ?? W * 0.075;
  ctx.save();
  ctx.globalAlpha = alpha;
  // (U11 / F-36) THE CITATION READS AT THE CONTENT FLOOR. The dock drew
  // at 30px — the 480p-compression cliff the report's data pass flags
  // ("the film's own TYPE_FLOOR law admits 40px is the read floor for
  // content text, yet docks ship at 32px"). The citation is content the
  // viewer must read: it draws at the 40px TYPE_FLOOR (fit-guarded by
  // the wrap below, which already re-flows to the same measured width).
  setFont(ctx, FONT_UI, Math.max(TYPE_FLOOR, 40), 600, 'source-dock');
  // (U7) THE INK FOLLOWS ITS SURFACE — 4.5:1 ON ALL THREE:
  //   panel (ivory #F2EBDB): inkSoft #3D4C68 @ 0.9 → ~4.8:1
  //   desk  (walnut #3B2A1D): ivory @ 0.82          → ~4.9:1
  //   navy  (#13273F): ivory @ 0.72                 → ~4.6:1
  const panelInk = rgba(PALETTE.inkSoft, 0.9);
  ctx.fillStyle = inPanel ? panelInk : onDesk ? rgba(PALETTE.ivory, 0.82) : rgba(PALETTE.ivory, 0.72);
  registerTextPair('source-dock', inPanel ? panelInk : rgba(PALETTE.ivory, 0.82), inPanel ? PALETTE.panel : '#3B2A1D');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // (U7 / MG-3 round 2) THE TICK IS A FILED RULE ABOVE THE BLOCK. A
  // vertical tick beside wrapped text read as a stray leading bar
  // ("| 2030") no matter which line it spanned. A short horizontal rule
  // above the citation reads as a filing mark and can never collide.
  ctx.strokeStyle = rgba(PALETTE.gold, inPanel ? 0.55 : onDesk ? 0.75 : 0.5);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(dockX + 14, dockY - 46);
  ctx.lineTo(dockX + 14 + 24, dockY - 46);
  ctx.stroke();
  let dockW: number;
  if (ctx.measureText(text).width > W * 0.42) {
    const maxLine = W * 0.42 - 14;
    const words = text.split(/\s+/);
    // (U7 / MG-3) THE WRAP BALANCES: the split lands at the space
    // boundary nearest the text's midpoint — no lone token strands on
    // line 2 beside the tick.
    let cut = Math.ceil(words.length / 2);
    let bestDiff = Infinity;
    for (let c = 1; c < words.length; c++) {
      const l1 = words.slice(0, c).join(' ');
      const l2 = words.slice(c).join(' ');
      const w1 = ctx.measureText(l1).width;
      const w2 = ctx.measureText(l2).width;
      if (w1 > maxLine || w2 > maxLine) continue;
      const diff = Math.abs(w1 - w2);
      if (diff < bestDiff) { bestDiff = diff; cut = c; }
    }
    const draw = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')].filter(Boolean).slice(0, 2);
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
  // (U8 / F-21) THE BAR SITS ON THE PAPER. Contact shadows — the engine's
  // own deskContactShadow law scaled to the chart row: a soft dark ellipse
  // under the track's base and a tighter one under the filled bar's tip,
  // so the hero data objects read as material ON the document (the
  // report's premium-feel upgrade), not as flat fills pasted on it.
  if (opts.track !== false) {
    ctx.save();
    ctx.globalAlpha = 0.5 * grow;
    ctx.fillStyle = rgba(PALETTE.ink, 0.10);
    ctx.beginPath();
    ctx.ellipse(bx + bw / 2, y + h * 0.845, bw * 0.52, h * 0.115, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (opts.track !== false) {
    ctx.fillStyle = rgba(PALETTE.ink, 0.07);
    roundRect(ctx, bx, y + h * 0.18, bw, h * 0.64, h * 0.32);
    ctx.fill();
  }
  // the bar — ink fill with a gold value head + the machined top edge
  const target = bw * clamp01(value / Math.max(0.0001, max));
  const bwc = target * grow;
  if (bwc > 8) {
    // the tip's own contact shadow (U8) — the bar head grounds on the plate
    ctx.save();
    ctx.globalAlpha = 0.5 * grow;
    ctx.fillStyle = rgba(tone, 0.16);
    ctx.beginPath();
    ctx.ellipse(bx + bwc - h * 0.1, y + h * 0.83, h * 0.30, h * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (bwc >= 3) {
    // (AR-4) THE UN-REVEALED ROW DRAWS NO GLYPH. The Math.max(2, bwc)
    // floor painted a 2px-wide full-height pill with a half-height radius
    // — a lens/hourglass shape in the row's tone at the head of every
    // un-revealed row (240.0s zoom): decorative glyphs that invite a
    // decoding that never pays off. Below 3px of fill the TRACK alone
    // carries the read; the bar grows in clean.
    const g = ctx.createLinearGradient(bx, 0, bx + bwc, 0);
    g.addColorStop(0, rgba(tone, 0.85));
    g.addColorStop(1, tone);
    ctx.fillStyle = g;
    roundRect(ctx, bx, y + h * 0.18, bwc, h * 0.64, h * 0.32);
    ctx.fill();
  }
  // (B35) the machined edge — a highlight line on the bar's crown and a
  // tick rule the value stops at: the bar reads as a drawn OBJECT, not a
  // flat rectangle pasted on the paper.
  // (U8 / F-21 round 2) THE BAR CARRIES MATERIAL. The 0.30-alpha crown
  // line measured invisible at playback scale (the panel: "flat uniform
  // fills, no edge highlight"). The machined read now runs three cues:
  // a bright crown at 0.5/2.4px, a warm key-side vertical at the bar's
  // head (the lit edge), and a shade line under the crown — the fill
  // reads as a solid with light ON it, not a paste.
  if (bwc > 8) {
    ctx.strokeStyle = rgba('#FFFFFF', 0.50);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(bx + h * 0.18, y + h * 0.24);
    ctx.lineTo(bx + Math.max(2, bwc) - h * 0.18, y + h * 0.24);
    ctx.stroke();
    // the key-side lit edge (the head's left shoulder, upper half)
    ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
    ctx.lineWidth = Math.max(2, h * 0.075);
    ctx.beginPath();
    ctx.moveTo(bx + h * 0.26, y + h * 0.30);
    ctx.lineTo(bx + h * 0.26, y + h * 0.62);
    ctx.stroke();
    // the crown's shade line (the underside of the top face)
    ctx.strokeStyle = rgba(PALETTE.shadow, 0.28);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx + h * 0.18, y + h * 0.30);
    ctx.lineTo(bx + Math.max(2, bwc) - h * 0.18, y + h * 0.30);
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
  if (!shown) {
    ctx.restore();
    return;
  }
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

// ── flowArc (U4 / MG-1) — one helper owns the film's flow arcs ──────────────
/**
 * flowArc — THE ENDPOINT LAW. Every flow arc in the film begins and ends
 * ON a labeled anchor, never in mid-air: the tip's landing dot rides the
 * arc as it draws, so the diagram closes by construction (the shipped
 * wealth river stopped mid-air on the desk edge, floated an unanchored
 * steel fork, and stranded its $18T label — the film's largest numeral
 * rode a broken diagram). Returns the tip's coordinates so the figure's
 * hand can grip the arc it pours.
 *
 * The drawn length follows easeOutCubic(p); the dot appears only once the
 * arc has length; the landing cap (a short perpendicular tick) seats the
 * arc ON its label when p reaches 1.
 */
// (U11 / QC-2) THE DIAGRAM-ENDPOINT LEDGER. Every flowArc call that
// declares its labeled anchor logs the landing truth here; the QA sweep
// fails any arc whose tip did not land INSIDE its anchor (the broken-
// diagram class the review caught at 416.0s).
export const flowAnchorLog: { anchor: string; inside: boolean; ex: number; ey: number }[] = [];

export function flowArc(
  ctx: CanvasRenderingContext2D,
  x0: number, y0: number, x1: number, y1: number,
  sag: number,
  color: string,
  alpha: number,
  p: number,
  width: number,
  taper = 0.62,
  anchor?: { id: string; x: number; y: number; w: number; h: number }
): { ex: number; ey: number } {
  const e = easeOutCubic(clamp01(p));
  const cx = (x0 + x1) / 2;
  // (U4 round 2) POSITIVE SAG ARCS UP. The first pass dropped the control
  // point below both endpoints — the pour rendered as a U dipping under
  // the desk (the BEFORE river arched OVER the hump). The control now
  // rises above the higher endpoint for positive sag; a negative sag
  // droops below (the fork's falling branch).
  const cy = Math.min(y0, y1) - sag;
  const pt = (t: number): [number, number] => {
    const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c2 = t * t;
    return [a * x0 + b * cx + c2 * x1, a * y0 + b * cy + c2 * y1];
  };
  ctx.save();
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineCap = 'round';
  // the drawn length follows e — the arc grows toward its anchor
  const steps = 48;
  const segs = 3;
  for (let s = 0; s < segs; s++) {
    const tA = (s / segs) * e;
    const tB = (Math.min(1, (s + 1) / segs)) * e;
    const w0 = width * (1 - taper * (tA / Math.max(0.0001, e || 1)));
    const w1 = width * (1 - taper * (tB / Math.max(0.0001, e || 1)));
    ctx.lineWidth = Math.max(2, (w0 + w1) / 2);
    ctx.beginPath();
    const [ax, ay] = pt(tA);
    ctx.moveTo(ax, ay);
    for (let i = 1; i <= 8; i++) {
      const [px, py] = pt(tA + ((tB - tA) * i) / 8);
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  const [ex, ey] = pt(e);
  if (e > 0.04) {
    // the landing anchor rides the tip
    ctx.fillStyle = rgba(color, alpha);
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(4, width * 0.24), 0, Math.PI * 2);
    ctx.fill();
    // the landing cap — the arc SEATS on its label when it arrives
    if (e >= 0.999) {
      const cap = Math.max(6, width * 0.5);
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = Math.max(2, width * 0.16);
      ctx.beginPath();
      ctx.moveTo(ex - cap, ey + cap * 0.4);
      ctx.lineTo(ex + cap, ey + cap * 0.4);
      ctx.stroke();
    }
  }
  ctx.restore();
  // (U11) the landing truth — logged once the arc has fully drawn
  if (anchor && p >= 1) {
    const inside = ex >= anchor.x - 8 && ex <= anchor.x + anchor.w + 8
      && ey >= anchor.y - 8 && ey <= anchor.y + anchor.h + 8;
    flowAnchorLog.push({ anchor: anchor.id, inside, ex, ey });
  }
  return { ex, ey };
}
