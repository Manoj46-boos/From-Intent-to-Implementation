/**
 * theme.ts — the ESTATE design system.
 *
 * "MIDNIGHT TRUST": the visual identity of the Family Governance film.
 * Where the previous film was an ivory newsroom at noon, this film is the
 * estate study at dusk — deep navy walls, warm pools of lamplight, ivory
 * documents on a dark desk, champagne-gold hardware. Dark, but never
 * black: every frame carries a warm key light, a floor sheen and colored
 * atmosphere so the register reads "private bank at evening", not "video
 * in the dark".
 *
 * The three material planes the whole film is built from:
 *   1. THE WALLS — a navy vertical gradient + one warm key pool + one
 *      cool counter-pool + a slow chapter wash (the color journey).
 *   2. THE DOCUMENTS — ivory panels with gold hairline borders, soft
 *      outer shadow and a paper-warm fill. All data lives on these.
 *   3. THE HARDWARE — champagne-gold rules, seals, ticks and numerals.
 *      Gold is the ONE bright mass per frame; ink on ivory is the dark.
 */

import { clamp, clamp01, drift, easeOutCubic, hash01, hashStr, mix } from './easing';
import { drawStageWorld } from './stage';

// ── Palette ─────────────────────────────────────────────────────────────────
export interface Palette {
  /** the navy walls — top / mid / foot of the gradient */
  bgTop: string;
  bgMid: string;
  bgFoot: string;
  /** the warm key light + its cooler counter (painted as radial pools) */
  key: string;
  counter: string;
  /** ivory document planes */
  panel: string;
  panelSoft: string;
  panelEdge: string;
  /** ink on ivory */
  ink: string;
  inkSoft: string;
  inkFaint: string;
  /** text on navy */
  ivory: string;
  ivorySoft: string;
  ivoryFaint: string;
  /** the gold hardware register */
  gold: string;
  goldDisplay: string;
  goldDeep: string;
  goldWash: string;
  goldHair: string;
  /** data tones */
  endure: string;
  endureSoft: string;
  fail: string;
  failSoft: string;
  steel: string;
  steelSoft: string;
  /** neutrals */
  shadow: string;
  grid: string;
  track: string;
  white: string;
}

export const PALETTE: Palette = {
  // the walls — a NAVY register, three stops, deliberately not black:
  // at its darkest the foot is #0C1828, and the key pool lifts the
  // reading zone to ~#1B2C46. Warm-lit dusk, never a void. (C3: the old
  // stops crushed to mud at 480p mobile bitrate — lifted one step so
  // the register survives compression while staying midnight.)
  bgTop: '#0E1B34',
  bgMid: '#13273F',
  bgFoot: '#0C1828',
  // the lights — a warm lamp key (upper-left, where the host stands) and
  // a cooler window counter-pool (lower-right). These two pools are the
  // difference between "dark" and "evening".
  key: '#C9A25A',
  counter: '#3D5E86',
  // documents
  panel: '#F2EBDB',
  panelSoft: '#EAE2CE',
  panelEdge: '#D8CDB2',
  // ink on documents
  ink: '#152238',
  inkSoft: '#3D4C68',
  inkFaint: '#66738C',
  // text on navy
  ivory: '#EFE7D3',
  ivorySoft: '#C9C3B0',
  ivoryFaint: '#8E8D7E',
  // gold hardware
  gold: '#D9B25F',
  goldDisplay: '#E4C478',
  goldDeep: '#A9822C',
  goldWash: '#4A3B1E',
  goldHair: '#D9B25F',
  // data tones
  endure: '#3E9C77',
  endureSoft: '#274A3E',
  fail: '#C26253',
  // (F-34 / CO-1) THE CHAPTER JOURNEY REGISTERS ON A PHONE. The ledger
  // acts (steelSoft) and the case acts (failSoft) sat within a few
  // percent of luminance — the "room changes" story never landed at
  // mobile bitrate. The two families now sit a visible step apart: the
  // ledger walls lift one cooler step, the case walls sink one warmer
  // plum step — both stay inside the never-black, always-warm law and
  // BOTH raise contrast for the ivory ink they carry.
  failSoft: '#3D1F22',
  steel: '#7E93B8',
  steelSoft: '#31415F',
  // neutrals
  shadow: '#060B14',
  grid: '#2A3A56',
  track: '#1C2A42',
  white: '#FFFFFF',
};

// ── Type floors (the phone-gate rule) ───────────────────────────────────────
/** Nothing the viewer must READ renders below this (design px, 1920×1080). */
export const TYPE_FLOOR = 40;
/** Kickers, axis tags, source tags, chip labels. */
export const LABEL_FLOOR = 32;
/** The caption zone: captions live above y=800 (the safe lower band). */
export const CAPTION_ZONE_TOP = 800;

// ── the contrast gate (gate 4, 3.7) ──────────────────────────────────────────
/**
 * WC-ish relative-luminance contrast ratio. The harness asserts every
 * registered text pair on a panel clears 4.5:1 — gold-on-ivory fails by
 * default, which is exactly the bug class B14 shipped for years.
 */
export function contrastRatio(fg: string, bg: string): number {
  const lum = (hex: string): number => {
    const h = hex.replace('#', '');
    const c = [0, 2, 4].map((i) => {
      const v = parseInt(h.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const l1 = lum(fg);
  const l2 = lum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * PANEL_INK — the ink-safe hardware tones for text ON the ivory document.
 * The gold hardware register (D9B25F / A9822C) is for RULES and SEALS, not
 * for reading text: on the panel it lands ~2.9:1. These are the same hues
 * pulled dark enough to clear 4.5:1 on F2EBDB — the gate-4 palette.
 */
export const PANEL_INK = {
  /** the bronze that replaces goldDeep for kickers on documents */
  bronze: '#7A5C16',
  /** the fail tone that survives on ivory */
  failInk: '#9C3E30',
  /** the endure tone that survives on ivory */
  endureInk: '#2C6E54',
  /** the steel tone that survives on ivory */
  steelInk: '#3D4C68',
} as const;

export function typeFloorWarn(site: string, size: number): void {
  // (F-39 / QC-3) THE FLOOR LOG IS A SUMMARY, NOT SPAM. The default render
  // printed one stdout line per clamp per frame — thousands of lines a
  // film — while ESTATE_STRICT users got hard throws. The counter records
  // per site; typeFloorSummary() prints ONE line at render end, and
  // ESTATE_TYPE_LOG=1 restores the per-hit verbose log for debugging.
  TYPE_FLOOR_HITS.set(site, (TYPE_FLOOR_HITS.get(site) ?? 0) + 1);
  if (process.env.ESTATE_TYPE_LOG && typeof console !== 'undefined') {
    console.warn(`[theme] TYPE_FLOOR clamp at ${site}: text wanted <${size}px>`);
  }
}

const TYPE_FLOOR_HITS = new Map<string, number>();
export function typeFloorSummary(): string {
  let total = 0;
  TYPE_FLOOR_HITS.forEach((n) => { total += n; });
  if (!total) return 'type-floor clamps: 0';
  const sites: string[] = [];
  TYPE_FLOOR_HITS.forEach((n, s) => sites.push(`${s}×${n}`));
  return `type-floor clamps: ${total} (${sites.join(', ')})`;
}

// (U6 / AR-2 / QC-2) THE FLOOR BECOMES LAW. The dev warning the engine
// already prints is now the enforcement signal: with ESTATE_STRICT=1
// (the QA render mode) any text that ASKS for a sub-26px size fails the
// render instead of logging — the same way the collision guard fails
// it. The soft path (experiments) keeps the warn.
export function typeFloorEnforce(site: string, size: number): void {
  if (size < 26 && process.env.ESTATE_STRICT) { throw new Error('TYPE_FLOOR breach at ' + site + ': ' + size + 'px'); }
  else typeFloorWarn(site, size);
}

// ── Fonts ───────────────────────────────────────────────────────────────────
// The estate register: CORMORANT GARAMOND (an engraved high-contrast serif)
// for display, MANROPE (a precise geometric sans) for labels and numerals.
// Both SIL OFL, bundled in /public/fonts, @font-face'd in globals.css —
// renders are pixel-identical everywhere, offline included.
export const FONT_DISPLAY =
  '"Cormorant Garamond", "Fraunces", Georgia, "Times New Roman", serif';
export const FONT_UI =
  '"Manrope", "Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const FONT_UI_SEMI =
  '"Manrope", "Inter", "Segoe UI Semibold", "Segoe UI", Roboto, sans-serif';

// ── Color helpers ───────────────────────────────────────────────────────────
export function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${clamp01(a).toFixed(3)})`;
}

export function hexMix(a: string, b: string, t: number): string {
  const pa = a.replace('#', '');
  const pb = b.replace('#', '');
  const r = Math.round(mix(parseInt(pa.slice(0, 2), 16), parseInt(pb.slice(0, 2), 16), t));
  const g = Math.round(mix(parseInt(pa.slice(2, 4), 16), parseInt(pb.slice(2, 4), 16), t));
  const bl = Math.round(mix(parseInt(pa.slice(4, 6), 16), parseInt(pb.slice(4, 6), 16), t));
  const to = (v: number) => v.toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(bl)}`;
}

export function inkStroke(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

export const LINE_WEIGHTS = { hairline: 2, fine: 3, mid: 5, bold: 8 };

/**
 * (U11 — the rendered-evidence review) THE STYLE SYSTEM AS CONTRACT.
 * The style system existed as convention (palette, type floors, panel
 * ink, line weights); the review's ask is to promote it to DATA so a
 * second engineer can reproduce the film's look and the sweeps can
 * ENFORCE it. One exported object carries the law; tools/qa-sweep.mjs
 * reads the gold-mass budget and the dock contrast from here.
 */
export const STYLE_LAW = {
  /** nothing the viewer must read renders below this (design px) */
  typeFloor: TYPE_FLOOR,
  /** kickers, axis tags, source tags, chip labels */
  labelFloor: LABEL_FLOOR,
  /** the four stroke weights the film is allowed */
  lineWeights: LINE_WEIGHTS,
  /** ONE bright mass per frame: the gold hardware share of a 1920x1080
   *  frame may not exceed 16% of its pixels (the "one hero" law) */
  goldMassBudgetPx: 0.16 * 1920 * 1080,
  /** reading ink on the ivory document (gate-4 palette, >= 4.5:1) */
  panelInk: PANEL_INK,
  /** the dock's ink alpha on its two seats (>= 4.5:1 on both) */
  dockInk: { onPanel: 0.78, onDesk: 0.82 },
} as const;

// ── Primitives ──────────────────────────────────────────────────────────────
export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | { tl?: number; tr?: number; bl?: number; br?: number }
): void {
  const rad =
    typeof r === 'number'
      ? { tl: r, tr: r, bl: r, br: r }
      : { tl: r.tl ?? 0, tr: r.tr ?? 0, bl: r.bl ?? 0, br: r.br ?? 0 };
  ctx.beginPath();
  ctx.moveTo(x + rad.tl, y);
  ctx.lineTo(x + w - rad.tr, y);
  ctx.arcTo(x + w, y, x + w, y + rad.tr, rad.tr);
  ctx.lineTo(x + w, y + h - rad.br);
  ctx.arcTo(x + w, y + h, x + w - rad.br, y + h, rad.br);
  ctx.lineTo(x + rad.bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad.bl, rad.bl);
  ctx.lineTo(x, y + rad.tl);
  ctx.arcTo(x, y, x + rad.tl, y, rad.tl);
  ctx.closePath();
}

/**
 * (U5) THE FLOORS ARE ENFORCED AT DRAW TIME. Reading text may never draw
 * below TYPE_FLOOR (40) and labels never below LABEL_FLOOR (32) — the
 * clamp lives inside setFont so the floors stop being documentation and
 * become behavior: captions, chips, source docks and every scene label
 * inherit the law by construction.
 *
 * (A7 FIX) THE FLOORS STOP REWRITING MEASURED LAYOUTS SILENTLY. The old
 * clamp silently rewrote designed 19–28px sub-lines to 32–40px, crowding
 * the stacks that were measured at the designed size (readinessSplit's
 * value+label+source dock, orgBodies' card sub-lines). A caller whose
 * layout was MEASURED at its designed size passes { raw: true } and gets
 * exactly the size it asked for — the floor stays the default for
 * everything the viewer must read at arm's length, the rewrite stops
 * being silent, and the warn fires once per site, not per frame.
 */
const floorWarned = new Set<string>();
// (U-P5) THE READING-SURFACE REGISTER. raw:true meant "I measured my
// layout at this size" — and it silently waived the floor exactly where
// text matters most (the audit card's questions, the readiness split's
// sub-labels, the org cards' descriptions). A registered reading
// surface now CLAMPS to LABEL_FLOOR even when raw is set, and logs
// once: the phone gate becomes behavior, not documentation. The copy
// must FIT the floor by cutting words, not by shrinking type (the
// script carries the cut copy).
const READING_SURFACES = new Set([
  'audit-question', 'readiness-sublabel', 'org-desc', 'org-sub',
  'matrix-row', 'source-tag', 'magnifier-src',
]);
export function setFont(
  ctx: CanvasRenderingContext2D,
  font: string,
  size: number,
  weight: number | string = 400,
  site = '',
  opts: { raw?: boolean } = {}
): void {
  if (opts.raw && !READING_SURFACES.has(site)) {
    ctx.font = `${weight} ${size}px ${font}`;
    return;
  }
  // the UI stack carries the LABEL floor; the display stack (and any CJK
  // fallback list) carries the TYPE floor
  const isUi = font === FONT_UI || font === FONT_UI_SEMI || font.includes('Manrope');
  const floor = isUi ? LABEL_FLOOR : TYPE_FLOOR;
  const s = Math.max(size, floor);
  if (s !== size) {
    const key = site || font;
    if (process.env.ESTATE_STRICT) {
      // (U6) STRICT QA: every breach fails, never deduped — the first
      // throw kills the render with the site's name in the message.
      typeFloorEnforce(key, size);
    } else if (!floorWarned.has(key)) {
      floorWarned.add(key);
      typeFloorWarn(key, size);
    }
  }
  ctx.font = `${weight} ${s}px ${font}`;
}

/**
 * (M12) drawSpaced — letter-spacing that paints IDENTICALLY on node-canvas
 * and in the browser. ctx.letterSpacing is a browser-only property: the
 * offline harness silently ignored it, so letter-spaced kickers drew at
 * different widths per target (audit M12). One helper owns the behavior:
 * per-character advance = measure(ch) + spacing, identical everywhere.
 * Returns the drawn width so callers can size chips/plates off the truth.
 */
export function drawSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: CanvasTextAlign = 'left'
): number {
  const chars = Array.from(text);
  const total = chars.reduce((w, ch) => w + ctx.measureText(ch).width + spacing, 0) - (chars.length ? spacing : 0);
  let cx = x;
  if (align === 'center') cx = x - total / 2;
  else if (align === 'right') cx = x - total;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const ch of chars) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = prevAlign;
  return total;
}

/** Shrink-to-fit: the longest string still on one line at `size`. */
export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string,
  size: number,
  weight: number | string = 400,
  minSize = 20
): number {
  let s = size;
  // (FIX-F19) THE FIT PROBE MEASURES AT THE TRUE SIZE. The old probe went
  // through setFont's label floor: every measurement below 32px was taken
  // AT 32px, so any string wider than its box at the floor degenerated
  // the loop to minSize — the end-screen watch-next titles drew RAW at
  // 16px (the exact sub-floor class F-19 names). The probe now measures
  // raw; the caller's own raw/clamp law decides the drawn floor.
  setFont(ctx, font, s, weight, 'fitText-probe', { raw: true });
  while (ctx.measureText(text).width > maxWidth && s > minSize) {
    s -= 2;
    setFont(ctx, font, s, weight, 'fitText-probe', { raw: true });
  }
  return s;
}

export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string,
  size: number,
  weight: number | string = 400,
  maxLines = 4
): string[] {
  setFont(ctx, font, size, weight);
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(trial).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = trial;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

// ── The estate hardware ─────────────────────────────────────────────────────
/**
 * cornerTicks — the engraved corner marks every document panel carries.
 * The identity detail of the film: four short gold hairlines, each with a
 * 1px dot, drawn at the panel's corners. Reads as pressed foil, not UI.
 */
export function cornerTicks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len = 22,
  alpha = 0.75,
  color = PALETTE.gold,
  /** (U6 / F-10) THE ACT-INDEXED ORNAMENT SET. The report: identical
   *  chips/ticks/corners on every plate read as a template by minute 26 —
   *  premium explainer plates vary the ornament BY ACT. style 0 keeps the
   *  classic bracket (the default every existing caller keeps); 1 draws
   *  double-rule ledger corners; 2 draws dot-and-dash museum corners. */
  style = 0
): void {
  ctx.save();
  ctx.strokeStyle = rgba(color, alpha);
  ctx.fillStyle = rgba(color, alpha);
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  const t = len;
  const corners: [number, number, number, number][] = [
    // [corner x, corner y, inward dx, inward dy]
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x + w, y + h, -1, -1],
    [x, y + h, 1, -1],
  ];
  if (style === 1) {
    // the ledger double rule: two parallel strokes of different length
    for (const [cx2, cy2, dx2, dy2] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx2, cy2 + dy2 * t); ctx.lineTo(cx2, cy2); ctx.lineTo(cx2 + dx2 * t, cy2);
      ctx.stroke();
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx2, cy2 + dy2 * t * 1.55); ctx.lineTo(cx2, cy2 + dy2 * t * 0.5); ctx.lineTo(cx2 + dx2 * t * 0.5, cy2);
      ctx.stroke();
      ctx.lineWidth = 2.5;
    }
    ctx.restore();
    return;
  }
  if (style === 2) {
    // the museum dot-and-dash: a short dash + a dot seat
    for (const [cx2, cy2, dx2, dy2] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx2 + dx2 * t * 0.35, cy2 + dy2 * t * 0.35); ctx.lineTo(cx2 + dx2 * t, cy2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx2, cy2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  // TL
  ctx.beginPath();
  ctx.moveTo(x, y + t); ctx.lineTo(x, y); ctx.lineTo(x + t, y);
  // TR
  ctx.moveTo(x + w - t, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + t);
  // BR
  ctx.moveTo(x + w, y + h - t); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - t, y + h);
  // BL
  ctx.moveTo(x + t, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - t);
  ctx.stroke();
  ctx.restore();
}

/**
 * estateCard — the DOCUMENT plane. Ivory panel, soft outer shadow, gold
 * hairline frame, corner ticks. Every piece of data in the film lives on
 * one of these. `tone` tints the top rule; `flat` drops the shadow for
 * panels drawn inside other panels.
 */
export function estateCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    r?: number;
    alpha?: number;
    shadow?: number;
    tick?: number;
    tone?: 'gold' | 'endure' | 'fail' | 'steel' | 'ink' | 'ivory' | null;
    rule?: boolean;
    plate?: boolean;
  } = {}
): void {
  const { r = 14, alpha = 1, shadow = 0.55, tick = 0.7, tone = null, rule = true, plate = false } = opts;
  ctx.save();
  // (M1 FIX) MULTIPLY the caller's alpha — never clobber it. The old
  // assignment overrode whatever reveal envelope the scene was inside:
  // citeCollapse's un-revealed links painted as FULL BLANK IVORY bars
  // (the audit's "blank paper for several seconds") while their text
  // correctly stayed at the scene's alpha. Every gated reveal of an
  // estateCard inherits this fix.
  ctx.globalAlpha = ctx.globalAlpha * alpha;
  // the soft outer shadow — cool navy, wide, gentle
  if (shadow > 0 && !plate) {
    ctx.save();
    const g = ctx.createLinearGradient(0, y + h, 0, y + h + 46);
    g.addColorStop(0, rgba(PALETTE.shadow, 0.45 * shadow));
    g.addColorStop(1, rgba(PALETTE.shadow, 0));
    ctx.fillStyle = g;
    ctx.filter = 'none';
    ctx.fillRect(x + 10, y + h, w - 20, 46);
    ctx.restore();
  }
  // the panel itself
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  // the faint inner paper warmth — top-left lighter (the key light)
  const pg = ctx.createLinearGradient(x, y, x + w * 0.7, y + h);
  pg.addColorStop(0, rgba('#FFFBEF', 0.5));
  pg.addColorStop(1, rgba('#D9CFB4', 0.18));
  ctx.fillStyle = pg;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  // the gold hairline frame
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  ctx.lineWidth = 1.6;
  roundRect(ctx, x + 0.8, y + 0.8, w - 1.6, h - 1.6, r);
  ctx.stroke();
  // the tone rule — one colored band at the panel's top edge
  if (rule && tone) {
    const c =
      tone === 'gold' ? PALETTE.gold
      : tone === 'endure' ? PALETTE.endure
      : tone === 'fail' ? PALETTE.fail
      : tone === 'steel' ? PALETTE.steel
      : PALETTE.ink;
    ctx.fillStyle = rgba(c, 0.9);
    ctx.fillRect(x + 18, y, w - 36, 4);
  }
  // corner ticks
  if (tick > 0) cornerTicks(ctx, x + 12, y + 12, w - 24, h - 24, 20, tick);
  ctx.restore();
}

/**
 * chip — the small label pill (gold hairline, navy glass). Returns its
 * width so callers can compose label rows.
 *
 * B14: on an ivory document a tinted chip with gold text lands at
 * ~1.6:1 — illegible. opts.inkText inverts the chip the way the film's
 * hardware register works everywhere else: SOLID gold fill, NAVY INK
 * text (~7:1). Use it for every chip that sits on a document plate.
 */
export function chip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  opts: {
    tone?: 'gold' | 'brass' | 'ivory' | 'endure' | 'fail' | 'steel';
    size?: number;
    solid?: boolean;
    /** B14: solid gold fill + navy ink text — for chips on ivory documents */
    inkText?: boolean;
    /** B15: legend chips may render below the LABEL_FLOOR clamp */
    allowSmall?: boolean;
    align?: 'left' | 'center';
    alpha?: number;
  } = {}
): number {
  const { tone = 'gold', size = 30, solid = false, inkText = false, allowSmall = false, align = 'left', alpha = 1 } = opts;
  // (U1 / F-03) THE BRASS REGISTER — chip hardware that is not the frame's
  // payload (kicker chips, term tags) steps down to goldDeep so the
  // payoff's goldDisplay stays the only bright accent in its frame.
  const family = tone === 'gold' ? PALETTE.gold
    : tone === 'brass' ? PALETTE.goldDeep
    : tone === 'endure' ? PALETTE.endure
    : tone === 'fail' ? PALETTE.fail
    : tone === 'steel' ? PALETTE.steel
    : PALETTE.ivory;
  // (FIX-C) allowSmall MUST bypass setFont's own label floor, not only
  // chip's own Math.max. The old flag was defeated by setFont's isUi
  // 32px clamp: every lane-budgeted chip measured at its fitted size and
  // then DREW 20-40% wider (the wealthRiver APAC chip ran 85px past the
  // frame edge for the beat's whole 40s hold). raw:true when allowSmall.
  setFont(ctx, FONT_UI, allowSmall ? size : Math.max(size, LABEL_FLOOR), 700, 'chip', { raw: allowSmall });
  const padX = size * 0.78;
  const w = ctx.measureText(text.toUpperCase()).width + padX * 2;
  const h = size * 1.9;
  const px = align === 'center' ? x - w / 2 : x;
  ctx.save();
  // (M1 FIX) multiply the caller's reveal alpha — see estateCard.
  ctx.globalAlpha = ctx.globalAlpha * alpha;
  if (inkText) {
    // the inverted chip — solid hardware gold, navy ink text (B14)
    ctx.fillStyle = family;
    roundRect(ctx, px, y, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.goldDeep, 0.9);
    // (F-07 / CA-2) THE 1.4PX GOLD HAIRLINE CLASS IS GONE. At CRF 18
    // mobile bitrate the 1.1–1.4px hardware lines shimmered/aliased. Every
    // gold hardware hairline now floors at 1.7px — the line reads as one
    // continuous stroke at 1080p and survives the transcode.
    ctx.lineWidth = 1.8;
    roundRect(ctx, px + 0.8, y + 0.8, w - 1.6, h - 1.6, h / 2 - 0.8);
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
  } else {
    ctx.fillStyle = solid ? rgba(family, 0.16) : rgba('#0A1424', 0.5);
    roundRect(ctx, px, y, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = rgba(family, solid ? 0.85 : 0.55);
    ctx.lineWidth = 1.6;
    roundRect(ctx, px + 0.8, y + 0.8, w - 1.6, h - 1.6, h / 2 - 0.8);
    ctx.stroke();
    ctx.fillStyle = solid ? PALETTE.ivory : family;
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.toUpperCase(), px + padX, y + h / 2 + 1);
  ctx.restore();
  return w;
}

export function chipWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  size = 30
): number {
  setFont(ctx, FONT_UI, Math.max(size, LABEL_FLOOR), 700);
  return ctx.measureText(text.toUpperCase()).width + size * 0.78 * 2;
}

// ── Room tones (the chapter color journey) ──────────────────────────────────
export type RoomTone = 'gold' | 'endure' | 'fail' | 'steel' | 'ink';

export const TONE: (tone?: RoomTone | string) => { main: string; soft: string } = (
  tone?: RoomTone | string
) => {
  switch (tone) {
    case 'endure':
      return { main: PALETTE.endure, soft: PALETTE.endureSoft };
    case 'fail':
      return { main: PALETTE.fail, soft: PALETTE.failSoft };
    case 'gold':
      return { main: PALETTE.gold, soft: PALETTE.goldWash };
    case 'steel':
      return { main: PALETTE.steel, soft: PALETTE.steelSoft };
    default:
      return { main: PALETTE.steel, soft: PALETTE.steelSoft };
  }
};

// ── The chapter system ──────────────────────────────────────────────────────
/** The film's chapter families — each owns a room tone + a motif. */
export type ChapterFamily =
  | 'estate'   // the cold open + the close — gold, the portrait wall
  | 'ledger'   // the data acts — steel-blue, the document desk
  | 'case'     // the case files — burgundy, the courtroom of history
  | 'system'   // the operating system — emerald, the blueprint bench
  | 'heirs'    // preparing heirs — warm gold, the nursery of capital
  | 'court'    // the case against — steel, the skeptic's bench
  | null;

let chapterFamily: ChapterFamily = null;
export function setChapterFamily(f: ChapterFamily): void { chapterFamily = f; }
export function getChapterFamily(): ChapterFamily { return chapterFamily; }

export function chapterFamilyFor(chapterIdx: number): ChapterFamily {
  const table: ChapterFamily[] = [
    'estate',   // ch0 cold open
    'ledger',   // ch1 the broken statistic
    'ledger',   // ch2 the 2026 data
    'case',     // ch3 case files
    'case',     // ch4 the exception
    'system',   // ch5 the operating system
    'heirs',    // ch6 preparing heirs
    'court',    // ch7 the case against
    'estate',   // ch8 the audit + close
  ];
  return table[Math.min(chapterIdx, table.length - 1)];
}

let washChapter = 0;
export function setWashChapter(i: number): void { washChapter = i; }

/**
 * (U5) ghostPass — THE NEVER-EMPTY-STAGE LAW, one helper any plate can
 * call. A data beat must never OPEN on an empty room: from the group's
 * first frame the plate renders a 30%-alpha GHOST of its full layout
 * (geometry present, numerals withheld) so the eye reads the document
 * before its content counts up. `drawContent` runs under the ghost
 * alpha; the scene's own reveal clock draws the real content on top.
 */
export function ghostPass(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  alpha: number,
  drawContent: () => void
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalAlpha = Math.min(ctx.globalAlpha, alpha);
  drawContent();
  ctx.restore();
}

// ── Light ───────────────────────────────────────────────────────────────────
/**
 * glowPool — a soft radial pool of warm light. THE core lighting
 * primitive of the film: the key lamp, the counter window, the desk
 * highlight, the hero halo — all are pools with different centers,
 * radii and alphas. Painted with 'screen' so light adds light.
 */
export function glowPool(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  alpha: number
): void {
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, r));
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.55, rgba(color, alpha * 0.4));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

/** The room ink set for text on navy. */
export function roomInk(): { ink: string; inkSoft: string; inkFaint: string } {
  return { ink: PALETTE.ivory, inkSoft: PALETTE.ivorySoft, inkFaint: PALETTE.ivoryFaint };
}

/** The desk plate — where data scenes sit. */
export function deskPlate(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tone: RoomTone = 'steel',
  strength = 1
): void {
  const { main, soft } = TONE(tone);
  const y0 = H * 0.10;
  // (AR-2 — the rendered-evidence review) THE TINT STOPS AT THE DESK.
  // The band used to run to 0.92H — the tone wash painted OVER the desk's
  // top and front face and stopped at a hard 0.92H edge, so every case-
  // chapter beat shipped sharp-edged maroon rectangles on the desk front
  // (604.0s zoom, ~644s): unexplained artifacts that read as render
  // errors. The desk owns its own walnut below the gold edge; the plate
  // tint now fades out INTO the desk edge (0.66H) and never touches the
  // front face.
  const y1 = H * 0.66;
  ctx.save();
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, rgba(soft, 0.0));
  g.addColorStop(0.5, rgba(soft, 0.42 * strength));
  g.addColorStop(0.86, rgba(soft, 0.30 * strength));
  g.addColorStop(1, rgba(soft, 0.0));
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, W, y1 - y0);
  // the document desk's top edge — one gold hairline with end dots
  ctx.strokeStyle = rgba(PALETTE.gold, 0.30 * strength);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(W * 0.05, y0);
  ctx.lineTo(W * 0.95, y0);
  ctx.stroke();
  ctx.fillStyle = rgba(PALETTE.gold, 0.55 * strength);
  ctx.beginPath();
  ctx.arc(W * 0.05, y0, 3.2, 0, Math.PI * 2);
  ctx.arc(W * 0.95, y0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  // the tone's accent pool — light from the data side, kept ABOVE the
  // desk edge (the pool's lower falloff never paints the walnut)
  glowPool(ctx, W * 0.82, y0 + H * 0.14, W * 0.42, main, 0.14 * strength);
  ctx.restore();
}

/**
 * scenePlate — the per-family room furniture: the framed wall piece, the
 * low console, the desk surface. Larger-area, low-alpha, screen-space
 * structure that makes every scene a ROOM.
 *
 * (B31) THE WALL OWNS ESTATE ARCHITECTURE, NOT A PLACEHOLDER CARD: the
 * old piece was one generic gold frame at the same 0.845W seat in every
 * scene — a gold rectangle with 3-4 grey lines inside, reading as an
 * unfinished UI card (visible in 12+ frames). The wall piece is now
 * ARCHITECTURE: a double-mat frame with an inner bevel and an engraved
 * brass caption plaque, hung at a scene-keyed seat (three hang points,
 * two scales — the room re-dresses per scene), with a smaller companion
 * frame beside it on a hash gate, and a real family interior — the
 * ledger's ruled columns with a wax seal, the case's chained scales, the
 * system's dimensioned blueprint, the heirs' grafted tree, the estate's
 * engraved founder plate.
 */
export function scenePlate(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tone: RoomTone,
  strength: number,
  family: ChapterFamily,
  opts: { furniture?: boolean; seed?: string | number; seatX?: number; t?: number } = {}
): void {
  const { furniture = true, seed, seatX: seatXOverride, t: plateT } = opts;
  deskPlate(ctx, W, H, tone, strength);
  if (!furniture || !family) return;
  ctx.save();
  // (L-03) THE FURNITURE OBEYS THE PLATE STRENGTH — a scene can detune the
  // wall hang (citeCollapse: the ledger panel recedes behind the evidence).
  ctx.globalAlpha = strength; // (L-03) the furniture obeys the plate strength directly
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // the scene-keyed hang — three seats, two scales, deterministic per seed
  // (VFX-REVIEW FIX-R / F-18) THE WALL ARCHITECTURE SITS IN THE PERCEPTIBLE
  // BAND. On the data beats the hang measured 12 brightness points DARKER
  // than its own wall (38 vs 51 avg) — the "architecture" read as a hole,
  // not as furniture, exactly where the room needs depth (the report's
  // F-18). The hang now seats in the lit band: a key-light pool behind the
  // frame (the L-01 counter-pool class the film already ships), the canvas
  // lifted one value step ABOVE the wall, the gold stroke at the hardware
  // register and the engraving up one alpha step. The furniture reads —
  // and still never competes with the data column.
  const h1 = hashStr(String(seed ?? family));
  const h2 = hashStr(String(seed ?? family) + '\u00b7y');
  const h3 = hashStr(String(seed ?? family) + '\u00b7s');
  // (BP-1) THE ROOM GETS ITS SECOND LIGHT. One key pool lit every chapter
  // room; the review measured the room's depth with a ceiling — "no
  // second light source, no depth dressing beyond the hang". A low warm
  // floor pool on the far wall (opposite the key, chapter-toned) gives
  // every room a second source, and (below, after the hang draws) the
  // canvas breathes under a slow 11s sheen — furniture that moves, at
  // lamplight cadence.
  glowPool(ctx, W * 0.14, H * 0.72, W * 0.30, TONE(tone).main, 0.10 * strength);
  const seatX = seatXOverride ?? [0.845, 0.825, 0.865][Math.floor(h1 * 3) % 3];
  const seatY = 0.185 + (h2 - 0.5) * 0.06;
  const scaleK = 0.9 + h3 * 0.3;
  const wx = W * seatX, wy = H * seatY, ww = W * 0.10 * scaleK, wh = H * 0.24 * scaleK;
  glowPool(ctx, wx + ww / 2, wy + wh / 2, Math.max(ww, wh) * 1.9, PALETTE.key, 0.22 * strength);
  // the companion frame — a salon wall, not a lone card
  const hasMate = h3 > 0.45;
  // (U6) the hang's KEEP-OUT footprint, measured before any drawing so
  // text columns can file BESIDE the art instead of through it. The
  // companion frame (when hung) extends the union's left edge; the brass
  // caption plaque extends its bottom by 26px.
  const mateX = wx - ww * 0.78;
  lastPlateFoot = {
    x: hasMate ? mateX : wx,
    y: wy,
    w: hasMate ? wx + ww - mateX : ww,
    h: wh + 26,
  };
  // The generic ruled "document" plates read as wireframe placeholders next
  // to real data (review F-AD4). The wall keeps its lamp pool and the room
  // furniture (stage.ts); the footprint stays registered so the layouts
  // that measure against it are unchanged.
  ctx.restore();
  return;
  if (hasMate) {
    const mx = wx - ww * 0.78, my = wy + wh * (0.35 + h1 * 0.2);
    const mw = ww * 0.5, mh = wh * 0.52;
    ctx.fillStyle = rgba(PALETTE.bgMid, 0.6);
    roundRect(ctx, mx, my, mw, mh, 5);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.4);
    ctx.lineWidth = 1.8;
    roundRect(ctx, mx, my, mw, mh, 5);
    ctx.stroke();
    // the companion's engraving — three ledger rules
    ctx.strokeStyle = rgba(PALETTE.ivory, 0.20);
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const ry = my + mh * (0.3 + i * 0.2);
      ctx.beginPath();
      ctx.moveTo(mx + mw * 0.18, ry);
      ctx.lineTo(mx + mw * 0.82, ry);
      ctx.stroke();
    }
  }
  // the frame — the double mat: outer gilded band, inner bevel, canvas
  // (FIX-R / F-18) the canvas lifts one value step above the wall and the
  // gold stroke carries the hardware register — the hang reads as lit
  // architecture, not a recessed slot.
  ctx.fillStyle = rgba(hexMix(PALETTE.bgMid, PALETTE.key, 0.30), 0.88);
  roundRect(ctx, wx, wy, ww, wh, 6);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.8);
  ctx.lineWidth = 3.2;
  roundRect(ctx, wx, wy, ww, wh, 6);
  ctx.stroke();
  // the inner bevel — the mat's shadow line
  ctx.strokeStyle = rgba('#060B14', 0.5);
  ctx.lineWidth = 2.4;
  roundRect(ctx, wx + 7, wy + 7, ww - 14, wh - 14, 4);
  ctx.stroke();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.3);
  ctx.lineWidth = 1.7; // (F-07) the plate border hairline floors at 1.7px
  roundRect(ctx, wx + 9.5, wy + 9.5, ww - 19, wh - 19, 3);
  ctx.stroke();
  // the family's own engraving inside the mat
  ctx.strokeStyle = rgba(PALETTE.ivory, 0.42);
  ctx.lineWidth = 3;
  const cx = wx + ww / 2, cy = wy + wh / 2;
  if (family === 'estate') {
    // the founder's engraved plate — bust, name cartouche, ribbon
    const g2 = ctx.createLinearGradient(cx, cy - ww * 0.16, cx, cy + wh * 0.26);
    g2.addColorStop(0, rgba(PALETTE.ivory, 0.34));
    g2.addColorStop(1, rgba(PALETTE.ivory, 0.15));
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(cx, cy - wh * 0.055, ww * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - ww * 0.24, cy + wh * 0.245);
    ctx.quadraticCurveTo(cx - ww * 0.2, cy + wh * 0.03, cx, cy + wh * 0.025);
    ctx.quadraticCurveTo(cx + ww * 0.2, cy + wh * 0.03, cx + ww * 0.24, cy + wh * 0.245);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.ivory, 0.22);
    ctx.beginPath();
    ctx.arc(cx, cy - wh * 0.115, ww * 0.145, Math.PI * 1.02, Math.PI * 2.05);
    ctx.quadraticCurveTo(cx + ww * 0.1, cy - wh * 0.09, cx - ww * 0.1, cy - wh * 0.075);
    ctx.closePath();
    ctx.fill();
    // the ribbon cartouche under the bust — the plate reads as ENGRAVED
    ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - ww * 0.22, cy + wh * 0.30);
    ctx.lineTo(cx + ww * 0.22, cy + wh * 0.30);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - ww * 0.22, cy + wh * 0.30);
    ctx.lineTo(cx - ww * 0.26, cy + wh * 0.345);
    ctx.moveTo(cx + ww * 0.22, cy + wh * 0.30);
    ctx.lineTo(cx + ww * 0.26, cy + wh * 0.345);
    ctx.stroke();
  } else if (family === 'ledger' || family === 'court') {
    // the ruled ledger — columns, a margin rule, the wax seal, the brass rail
    ctx.strokeStyle = rgba(PALETTE.ivory, 0.16);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.30, wy + wh * 0.14);
    ctx.lineTo(wx + ww * 0.30, wy + wh * 0.86);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const ry = wy + wh * (0.24 + i * 0.18);
      ctx.strokeStyle = rgba(PALETTE.ivory, 0.28);
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.16, ry);
      ctx.lineTo(wx + ww * 0.84, ry);
      ctx.stroke();
    }
    // the wax seal — the ledger is EXECUTED
    ctx.strokeStyle = rgba('#C26253', 0.55);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(wx + ww * 0.74, wy + wh * 0.74, ww * 0.09, 0, Math.PI * 2);
    ctx.stroke();
  } else if (family === 'case') {
    // the scale of justice — beam, chains, pans, the case plaque
    ctx.strokeStyle = rgba(PALETTE.ivory, 0.30);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - ww * 0.24, cy - wh * 0.12);
    ctx.lineTo(cx + ww * 0.24, cy - wh * 0.12);
    ctx.stroke();
    // the chains
    ctx.lineWidth = 1.8; // (F-07) hardware hairline floor
    for (const [pxx, pxx2] of [[cx - ww * 0.24, cx - ww * 0.24], [cx + ww * 0.24, cx + ww * 0.24]] as [number, number][]) {
      ctx.beginPath();
      ctx.moveTo(pxx, cy - wh * 0.12);
      ctx.lineTo(pxx2, cy - wh * 0.02);
      ctx.stroke();
    }
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - wh * 0.12);
    ctx.lineTo(cx, cy + wh * 0.14);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - ww * 0.24, cy - wh * 0.02, ww * 0.08, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + ww * 0.24, cy - wh * 0.02, ww * 0.08, 0, Math.PI);
    ctx.stroke();
  } else if (family === 'system') {
    // the blueprint — dimensioned nodes on a grid
    ctx.strokeStyle = rgba(PALETTE.ivory, 0.14);
    ctx.lineWidth = 1.2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.12, wy + wh * (0.12 + i * 0.19));
      ctx.lineTo(wx + ww * 0.88, wy + wh * (0.12 + i * 0.19));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(PALETTE.ivory, 0.32);
    ctx.lineWidth = 2.6;
    const nodes: [number, number][] = [
      [cx - ww * 0.2, cy + wh * 0.14], [cx + ww * 0.2, cy + wh * 0.14], [cx, cy - wh * 0.16],
    ];
    ctx.beginPath();
    ctx.moveTo(nodes[0][0], nodes[0][1]); ctx.lineTo(nodes[1][0], nodes[1][1]);
    ctx.lineTo(nodes[2][0], nodes[2][1]); ctx.closePath();
    ctx.stroke();
    for (const [nx, ny] of nodes) {
      ctx.beginPath();
      ctx.arc(nx, ny, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // the dimension tick — the blueprint is MEASURED
    ctx.strokeStyle = rgba(PALETTE.gold, 0.45);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - ww * 0.2, cy + wh * 0.20);
    ctx.lineTo(cx + ww * 0.2, cy + wh * 0.20);
    ctx.stroke();
  } else if (family === 'heirs') {
    // the grafted tree — trunk, three branches, leaf clusters
    ctx.strokeStyle = rgba(PALETTE.ivory, 0.30);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy + wh * 0.26);
    ctx.quadraticCurveTo(cx + ww * 0.02, cy, cx, cy - wh * 0.10);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    for (const [dx, dy] of [[-0.18, -0.20], [0.18, -0.20], [0, -0.30]] as [number, number][]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - wh * 0.08);
      ctx.quadraticCurveTo(cx + ww * dx * 0.5, cy + wh * dy * 0.5, cx + ww * dx, cy + wh * dy);
      ctx.stroke();
      ctx.fillStyle = rgba(PALETTE.endure, 0.30);
      ctx.beginPath();
      ctx.arc(cx + ww * dx, cy + wh * dy - 4, ww * 0.075, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // (BP-1) THE HANG BREATHES. A slow 11s sheen sweeps the canvas —
  // lamplight moving over the estate's art — so the wall furniture is
  // never a static sticker (the review's "furniture never animates").
  // Deterministic in the caller's scene clock; inert when no t is passed.
  if (plateT !== undefined) {
    const sheenP = (((plateT ?? 0) / 11000) % 1);
    const sx0 = wx - ww * 0.35 + sheenP * ww * 1.7;
    const sg = ctx.createLinearGradient(sx0 - ww * 0.35, wy, sx0 + ww * 0.35, wy + wh);
    sg.addColorStop(0, rgba('#F2D99A', 0.0));
    sg.addColorStop(0.5, rgba('#F2D99A', 0.18));
    sg.addColorStop(1, rgba('#F2D99A', 0.0));
    ctx.save();
    ctx.beginPath();
    ctx.rect(wx - 4, wy - 4, ww + 8, wh + 8);
    ctx.clip();
    ctx.fillStyle = sg;
    ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
    ctx.restore();
  }
  // the engraved brass caption plaque — the piece is LABELLED architecture
  const plaqueW = ww * 0.62;
  const plaqueY = wy + wh + 8;
  ctx.fillStyle = rgba(PALETTE.gold, 0.16);
  roundRect(ctx, cx - plaqueW / 2, plaqueY, plaqueW, 16, 3);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.42);
  ctx.lineWidth = 1.7; // (F-07) the brass plaque border floors at 1.7px
  roundRect(ctx, cx - plaqueW / 2, plaqueY, plaqueW, 16, 3);
  ctx.stroke();
  ctx.restore();
}

// ── (U6) THE PLATE KEEP-OUT API ────────────────────────────────────────────
/** The wall hang's occupied rect, published by the most recent scenePlate
 *  call. Text seats (the h51 heirs column, the constitution side note,
 *  the reckoning title band) measure against it and file RIGHT of the
 *  hang — text files beside the art, never through it, from one source
 *  of truth instead of three hand-tuned offsets. */
export interface PlateFootprint { x: number; y: number; w: number; h: number }
let lastPlateFoot: PlateFootprint | null = null;
export function plateFootprint(): PlateFootprint | null { return lastPlateFoot; }
/**
 * paintBg — the WALLS. Called by every scene first. The stack:
 *   1. the navy vertical gradient (three stops, bled 96px past the frame
 *      so camera drift never exposes an edge)
 *   2. the warm KEY pool (upper-left, breathing on a 9s clock — slower
 *      than the old film's 6s: this is lamplight, not a screen)
 *   3. the cool COUNTER pool (lower-right)
 *   4. the chapter wash — a per-chapter tinted pool that makes the color
 *      journey a narrative event
 *   5. the stage world (floor sheen + colonnade + desk edge) from stage.ts
 */
// (F-MG2) DEPTH OF FIELD. The room used to draw at full sharpness on every
// plane — walls, panels, furniture, desk and figure all on one focal
// length, which is the "painted backdrop" look the report flags. node-canvas
// ignores ctx.filter, so the blur is optical: the room is painted at 1/4
// resolution and enlarged with high-quality smoothing (≈4px of defocus at
// 1080p). The desk (below the desk edge) stays sharp — the surface the
// cards sit on is the plane the viewer reads — with a short blend band.
let bgCanvas: CanvasRenderingContext2D | null = null;
let bgCanvasW = 0, bgCanvasH = 0;
const DOF_K = 0.25;
export function paintBg(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t = 0,
  chapterTone: RoomTone = 'steel'
): void {
  const sw = Math.max(2, Math.round(W * DOF_K)), sh = Math.max(2, Math.round(H * DOF_K));
  if (!bgCanvas || bgCanvasW !== sw || bgCanvasH !== sh) {
    const mk: (w: number, h: number) => CanvasRenderingContext2D = typeof OffscreenCanvas !== 'undefined'
      ? (w, h) => {
          const c = new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement;
          return c.getContext('2d') as CanvasRenderingContext2D;
        }
      : (w, h) => {
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          return c.getContext('2d') as CanvasRenderingContext2D;
        };
    bgCanvas = mk(sw, sh); bgCanvasW = sw; bgCanvasH = sh;
  }
  const sctx = bgCanvas!;
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.clearRect(0, 0, sw, sh);
  sctx.setTransform(DOF_K, 0, 0, DOF_K, 0, 0);
  paintBgSharp(sctx, W, H, t, chapterTone);
  const deskY = deskEdgeY(H);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sctx.canvas as unknown as CanvasImageSource, 0, 0, W, H);
  // the desk plane stays sharp: full-strength below deskY + 24, half in the 24px band
  ctx.beginPath(); ctx.rect(0, deskY + 24, W, H - deskY - 24); ctx.clip();
  paintBgSharp(ctx, W, H, t, chapterTone);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.beginPath(); ctx.rect(0, deskY, W, 24); ctx.clip();
  paintBgSharp(ctx, W, H, t, chapterTone);
  ctx.restore();
}
function paintBgSharp(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t = 0,
  chapterTone: RoomTone = 'steel'
): void {
  // 1. the navy walls
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, PALETTE.bgTop);
  g.addColorStop(0.55, PALETTE.bgMid);
  g.addColorStop(1, PALETTE.bgFoot);
  ctx.fillStyle = g;
  ctx.fillRect(-96, -96, W + 192, H + 192);

  // 2. the key lamp — warm, upper-left, breathing slowly.
  // (C3) the old 0.075 alpha was measured invisible at 480p mobile
  // bitrate — the warm register the design promised was not on screen.
  // The pools now sit in the perceptible band: the key reads as LAMPLIGHT.
  const breathe = 0.5 + 0.5 * Math.sin(t / 9000);
  glowPool(ctx, W * 0.24 + drift(t, 1) * 8, H * 0.14, W * 0.52, PALETTE.key, 0.30 + 0.05 * breathe);

  // 3. the counter window — cool, lower-right
  glowPool(ctx, W * 0.85, H * 0.80, W * 0.40, PALETTE.counter, 0.16 + 0.03 * (1 - breathe));

  // 4. the chapter wash — the color journey (each chapter tints its own
  // room; the wash rises into the perceptible band)
  const { main: washMain } = TONE(chapterTone);
  const tint: Record<number, string> = {
    0: PALETTE.key,
    1: PALETTE.steel,
    2: PALETTE.steel,
    3: PALETTE.fail,
    4: PALETTE.gold,
    5: PALETTE.endure,
    6: PALETTE.key,
    7: PALETTE.steel,
    8: PALETTE.key,
  };
  const washColor = tint[washChapter] ?? washMain;
  // (F-34 / CO-1) THE WASH CARRIES THE CHAPTER JOURNEY AT DELIVERY
  // BITRATE. Every act washed at one 0.16 alpha — the ledger acts and the
  // case acts measured within a few percent of luminance, so the "room
  // changes" story never registered on a phone. The wash is now
  // family-weighted: the case files sink one full warm-plum step deeper
  // (1.35×), the broken-statistic/2026-data acts run cooler and quieter
  // (0.72×) — the journey reads at 480p while every tone stays inside the
  // never-black, always-warm law (the case wash LIFTS red, never crushes).
  const WASH_K: Record<number, number> = { 0: 1.0, 1: 0.72, 2: 0.72, 3: 1.35, 4: 1.0, 5: 1.0, 6: 1.0, 7: 0.9, 8: 1.0 };
  const washA = 0.16 * (WASH_K[washChapter] ?? 1);
  glowPool(ctx, W * 0.72, H * 0.28 + drift(t, 2) * 20, W * 0.44, washColor, washA);
  glowPool(ctx, W * 0.12, H * 0.88, W * 0.32, washColor, washA * 0.69);

  // 5. the stage world
  drawStageWorld(ctx, W, H, t);

  // 6. (B16 FIX) THE LEDGER DESK — the study's furniture is BACKDROP.
  // The desk used to be painted in screen space AFTER the camera-scoped
  // scene, so its walnut surface (0.66H→0.80H) overwrote everything that
  // sat below the desk line: the figure's legs ("man sunk waist-deep
  // behind a counter"), the cold open's $100M meter card (cut mid-glyph
  // in the first 15 seconds), every citation and note that docked on the
  // surface. The desk now paints HERE — behind every plate, every figure,
  // every numeral — so the room's content stands ON the walnut instead of
  // being erased by it. The gold hairline edge at 0.66H keeps its law:
  // objects land on it, hands rest on it, and now nothing is buried by it.
  drawChapterRoom(ctx, W, H, chapterFamily, t);
}

// ── The room rail (the estate's fixed architecture) ─────────────────────────
/**
 * drawRoomRail — the fixed screen-space architecture band the camera
 * never moves: a hairline picture rail with the film's monogram at the
 * right edge. Drawn AFTER the scene, OUTSIDE the camera transform, so
 * its relationship to the frame edges is permanent.
 */
export function drawRoomRail(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  family: ChapterFamily,
  alphaK = 1
): void {
  if (!family || alphaK <= 0.02) return;
  ctx.save();
  const y = H * 0.052;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.34 * alphaK);
  ctx.lineWidth = 1.8; // (F-07) the room rail's gold hairline floors at 1.8px
  ctx.beginPath();
  ctx.moveTo(W * 0.17, y);
  ctx.lineTo(W * 0.86, y);
  ctx.stroke();
  // the rail's end rosettes
  ctx.fillStyle = rgba(PALETTE.gold, 0.55 * alphaK);
  ctx.beginPath();
  ctx.arc(W * 0.17, y, 3, 0, Math.PI * 2);
  ctx.arc(W * 0.86, y, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * drawChapterRoom — the estate study's own furniture, one designed room
 * per chapter family. (B16 FIX) painted from paintBg — BEHIND the scene
 * content — so plates, figures and numerals stand ON the desk instead of
 * being overwritten by it. The front face below 0.80H is opaque walnut:
 * shoes and legs that reach the ground line render OVER the wood (B17 —
 * no more half-erased composite under the translucent front).
 *
 * (U8) THE LEDGER DESK — the single biggest identity upgrade: one warm
 * walnut plane the camera looks over, at 0.66H→0.80H, with the gold
 * hairline edge every data object lands on (bottoms at 0.64–0.66H) and
 * the presenter rests his hands on, a soft contact shadow where objects
 * meet the surface, a lamp sheen across the grain, and the front edge at
 * 0.80H. The presenter stands AT his desk — the banker owns the room
 * without being buried by its furniture.
 */
export function drawChapterRoom(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  family: ChapterFamily,
  t = 0
): void {
  if (!family) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // the desk's geometry — the camera looks over it
  const deskTop = H * 0.66;   // the far edge: objects land here, hands rest here
  const deskFoot = H * 0.80;  // the front edge (the shared stage ground line)
  // the front face — the desk continues below its front edge to the foot
  // of the frame, grounding the composition under the caption band.
  // (B17 FIX) OPAQUE WALNUT: the old 0.40→0.20 alpha let the figure's
  // shoes at the 0.80H ground line smear through the wood — a half-erased
  // composite. The front face is now solid (the lamp falls off toward the
  // foot), so anything standing at the ground line reads cleanly ON it.
  const fg = ctx.createLinearGradient(0, deskFoot, 0, H);
  fg.addColorStop(0, '#191320');
  fg.addColorStop(0.5, '#150F1B');
  fg.addColorStop(1, '#110C16');
  ctx.fillStyle = fg;
  ctx.fillRect(0, deskFoot, W, H - deskFoot);
  // the top surface — warm walnut, flaring toward the camera in
  // perspective. The lamp catches the surface: warm bronze-brown,
  // lightest at the far edge where the key light strikes, deepening
  // toward the camera. Every plate, numeral and figure paints OVER this
  // plane (B16) — the content of the film stands ON the desk.
  const g = ctx.createLinearGradient(0, deskTop, 0, deskFoot);
  g.addColorStop(0, rgba('#4A3524', 0.90));
  g.addColorStop(0.4, rgba('#3B2A1D', 0.88));
  g.addColorStop(1, rgba('#241A13', 0.90));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, deskFoot);
  ctx.lineTo(W * 0.055, deskTop);
  ctx.lineTo(W * 0.945, deskTop);
  ctx.lineTo(W, deskFoot);
  ctx.closePath();
  ctx.fill();
  // the lamp sheen — two warm pools across the grain, breathing with t
  // (U15 cal / QC-2) THE SHEEN KEEPS THE GOLD BUDGET. The desk plane at
  // deep camera pushes measured 25% of frame over the warm-gold
  // threshold — the sheen pools pushed the walnut's top band past r>150
  // across a third of the frame. The pools drop two steps (0.20/0.13 →
  // 0.14/0.09): the lamp story stays, the desk reads as WOOD under
  // light instead of a second gold mass, and every desk frame gains
  // margin under the one-bright-mass law.
  const sheenT = 0.5 + 0.5 * Math.sin(t / 9000);
  glowPool(ctx, W * 0.26, deskTop + (deskFoot - deskTop) * 0.38, W * 0.26, PALETTE.key, 0.14 + 0.045 * sheenT);
  glowPool(ctx, W * 0.72, deskTop + (deskFoot - deskTop) * 0.52, W * 0.19, PALETTE.key, 0.09 + 0.03 * (1 - sheenT));
  // the contact shadow band — where objects and hands meet the surface
  const cs = ctx.createLinearGradient(0, deskTop, 0, deskTop + 34);
  cs.addColorStop(0, rgba('#05030A', 0.34));
  cs.addColorStop(1, rgba('#05030A', 0));
  ctx.fillStyle = cs;
  ctx.fillRect(W * 0.04, deskTop, W * 0.92, 34);
  // the gold hairline edge — THE desk edge: data objects land on it,
  // the presenter's hands rest on it
  ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(W * 0.055, deskTop);
  ctx.lineTo(W * 0.945, deskTop);
  ctx.stroke();
  // the edge's lamp glint — brighter on the key side
  ctx.strokeStyle = rgba('#F2D99A', 0.65);
  ctx.lineWidth = 1.8; // (F-07) the desk-edge glint floors at 1.8px
  ctx.beginPath();
  ctx.moveTo(W * 0.055, deskTop);
  ctx.lineTo(W * 0.40, deskTop);
  ctx.stroke();
  // the desk's front edge — one gold hairline with a soft end glow
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W * 0.02, deskFoot);
  ctx.lineTo(W * 0.98, deskFoot);
  ctx.stroke();
  ctx.restore();
}

/**
 * snapshotDeskBand (P0.6) — captures the desk band's CURRENT pixels
 * (the backdrop, the halos, everything the scene painted before the
 * figure). Called by the rig at the TOP of every figure draw, so the
 * footwell pass restores exactly what surrounded him — halo light
 * included — with zero seam. Pixel copy: transform-proof, scrub-safe.
 */
export function snapshotDeskBand(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const bandTop = H * 0.66 - 3;
  const bandH = Math.ceil(H - bandTop);
  if (!deskBandSnap || deskBandSnap.width !== W || deskBandSnap.height !== bandH) {
    deskBandSnap = new OffscreenCanvas(W, bandH);
  }
  const sctx = deskBandSnap.getContext('2d') as unknown as CanvasRenderingContext2D | null;
  if (!sctx) return;
  sctx.clearRect(0, 0, W, bandH);
  sctx.drawImage(ctx.canvas, 0, bandTop, W, bandH, 0, 0, W, bandH);
}

/** the desk band's per-frame backdrop snapshot (P0.6). */
let deskBandSnap: OffscreenCanvas | null = null;

// ── The value planes (plate tones per beat family) ──────────────────────────
/**
 * deskEdgeY (P0.6) — the desk's far edge, the presenter's VISIBLE ground
 * line: objects land on it, hands rest on it, feet hide below it.
 */
export function deskEdgeY(H: number): number {
  return H * 0.66;
}

/**
 * drawDeskFootwell (P0.6) — the desk law's compositing pass. A figure
 * staged at the desk's far edge stands BEHIND the walnut plane: the rig
 * draws his legs, then THIS pass repaints the desk over them (clipped
 * to the figure's own leg footprint), then the arms and hands paint —
 * so the feet are hidden BY THE DESK, by design, and the hands work ON
 * the gold edge. The colors/geometry are identical to drawChapterRoom's
 * surface so the patch is seamless with the backdrop plane.
 */
export function drawDeskFootwell(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  x0: number,
  x1: number,
  t = 0
): void {
  // (A10 FIX) THE BLIT IS CLAMPED INSIDE THE ENGINE. The duoCounsel
  // leave walk hands the footwell a leg footprint that runs off the
  // right edge (target W*1.02+80 ≈ 2038 at 1920): a negative/empty clip
  // rect here is what corrupted the node-canvas context and froze the
  // film's last five minutes. The kaggle harness quarantined the damage
  // with one fresh canvas per frame; any OTHER headless consumer of the
  // engine was still exposed. The band now normalizes its own inputs —
  // an empty band returns before the clip is ever created.
  x0 = clamp(x0, 0, W);
  x1 = clamp(x1, 0, W);
  if (x1 - x0 < 1) return;
  const deskTop = deskEdgeY(H);
  const bandTop = deskTop - 3;
  const bandH = H - bandTop;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, bandTop, x1 - x0, bandH);
  ctx.clip();
  // (P0.6) THE SNAPSHOT BLIT — the band's own backdrop, captured in
  // drawChapterRoom before the figure drew. Pixel-identical to the
  // plane around it: no seam, no color math, legs fully hidden.
  if (deskBandSnap && deskBandSnap.width === W) {
    ctx.drawImage(deskBandSnap, x0, 0, x1 - x0, Math.ceil(bandH), x0, bandTop, x1 - x0, Math.ceil(bandH));
    ctx.restore();
    return;
  }
  // fallback paint (no snapshot yet — the first frame of a scene)
  const deskFoot = H * 0.80;
  const fg = ctx.createLinearGradient(0, deskFoot, 0, H);
  fg.addColorStop(0, '#191320');
  fg.addColorStop(0.5, '#150F1B');
  fg.addColorStop(1, '#110C16');
  ctx.fillStyle = fg;
  ctx.fillRect(x0, deskFoot, x1 - x0, H - deskFoot);
  // the top surface — OPAQUE, pre-composited over the navy wall: the
  // patch paints OVER the figure's legs, so any transparency would let
  // them bleed through the plane (the backdrop's 0.9 alpha reads
  // identically once composited, so the seam is invisible).
  const g = ctx.createLinearGradient(0, deskTop, 0, deskFoot);
  g.addColorStop(0, '#443226');
  g.addColorStop(0.4, '#362B21');
  g.addColorStop(1, '#221B17');
  ctx.fillStyle = g;
  ctx.fillRect(x0, deskTop, x1 - x0, deskFoot - deskTop);
  // the lamp sheen — BOTH pools, continuous with the backdrop's grain
  // (a patch that misses the pool its region sits in reads as a dark band)
  const sheenT = 0.5 + 0.5 * Math.sin(t / 9000);
  glowPool(ctx, W * 0.26, deskTop + (deskFoot - deskTop) * 0.38, W * 0.26, PALETTE.key, 0.20 + 0.06 * sheenT);
  glowPool(ctx, W * 0.72, deskTop + (deskFoot - deskTop) * 0.52, W * 0.19, PALETTE.key, 0.13 + 0.04 * (1 - sheenT));
  // the contact shadow band — where the figure's body meets the edge
  const cs = ctx.createLinearGradient(0, deskTop, 0, deskTop + 34);
  cs.addColorStop(0, rgba('#05030A', 0.34));
  cs.addColorStop(1, rgba('#05030A', 0));
  ctx.fillStyle = cs;
  ctx.fillRect(x0, deskTop, x1 - x0, 34);
  // the gold hairline edge — solid over the legs: the edge is IN FRONT
  // of the figure by definition (P0.6)
  ctx.strokeStyle = rgba(PALETTE.gold, 0.95);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x0, deskTop);
  ctx.lineTo(x1, deskTop);
  ctx.stroke();
  // the edge's lamp glint
  ctx.strokeStyle = rgba('#F2D99A', 0.65);
  ctx.lineWidth = 1.8; // (F-07) the desk-edge glint floors at 1.8px
  ctx.beginPath();
  ctx.moveTo(x0, deskTop);
  ctx.lineTo(Math.min(x1, W * 0.40), deskTop);
  ctx.stroke();
  // the desk's front edge hairline
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, deskFoot);
  ctx.lineTo(x1, deskFoot);
  ctx.stroke();
  ctx.restore();
}

export function roomFill(tone: RoomTone): string {
  return TONE(tone).soft;
}

// ── The estate seal (the film's monogram) ───────────────────────────────────
/**
 * drawSeal — the film's wax-seal monogram: a double gold ring, the serif
 * "F" of the family, two laurel dots. Used on chapter cards, the audit
 * card, the watermark and the end screen.
 */
export function drawSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  alpha = 1
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
  ctx.lineWidth = Math.max(2, r * 0.09);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, r * 0.045);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  // the laurel dots — east and west
  ctx.fillStyle = rgba(PALETTE.gold, 0.9);
  ctx.beginPath();
  ctx.arc(cx - r * 0.94, cy, r * 0.05, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.94, cy, r * 0.05, 0, Math.PI * 2);
  ctx.fill();
  // the serif F
  ctx.fillStyle = rgba(PALETTE.gold, 0.92);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // (U6) the seal's serif monogram is a PROP GLYPH scaled with the seal
  // itself (the film's own law: the floors protect reading text, not
  // prop engravings — the doc-prop precedent). It rides the raw path
  // under its own site id, so the strict gate never polices it.
  setFont(ctx, FONT_DISPLAY, r * 0.95, 600, 'seal-glyph', { raw: true });
  ctx.fillText('F', cx, cy + r * 0.05);
  ctx.restore();
}

/**
 * sealWatermark — the tiny fixed monogram bottom-right (always visible,
 * never loud). The channel lockup lives here.
 */
export function sealWatermark(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  channelName: string,
  alphaK = 1
): void {
  if (alphaK <= 0.02) return;
  const s = 30;
  const x = W - 52;
  const y = H - 52;
  // (L3) THE LOCKUP MUST SURVIVE 480p: the old 0.5/0.55 alphas sat at
  // ~1.6:1 on the dark foot band — branding that cannot be read is
  // decoration, not identity. The seal draws at 0.72 and the wordmark on
  // ivorySoft at 0.9: legible at compression, still quieter than content.
  drawSeal(ctx, x, y, s, 0.72 * alphaK);
  ctx.save();
  ctx.globalAlpha = 0.9 * alphaK;
  ctx.fillStyle = PALETTE.ivorySoft;
  ctx.textBaseline = 'middle';
  setFont(ctx, FONT_UI, LABEL_FLOOR, 600); // (F-QC2) the wordmark requests the 32px floor the clamp already drew
  // (M12) the wordmark letter-spaces through the shared helper — the
  // harness and the browser paint the same lockup width
  const nameW = drawSpaced(ctx, channelName.toUpperCase(), x - s - 14, y, 3, 'right');
  // the breathing dot — the only animated thing in the lockup
  const p = 0.5 + 0.5 * Math.sin(t / 2400);
  ctx.fillStyle = rgba(PALETTE.gold, (0.35 + 0.3 * p) * alphaK);
  ctx.beginPath();
  ctx.arc(x - s - 14 - nameW - 14, y, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ── The vignette ────────────────────────────────────────────────────────────
/**
 * vignette — the film's final optical grade: an oval darkening that
 * keeps the walls at the edges deep and the reading zone lit. Warm-tinted
 * so the darkness stays navy-brown, never grey-black.
 */
export function vignette(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  strength = 1
): void {
  ctx.save();
  const g = ctx.createRadialGradient(
    W * 0.5, H * 0.46, Math.min(W, H) * 0.32,
    W * 0.5, H * 0.5, Math.max(W, H) * 0.74
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.72, rgba('#04070D', 0.10 * strength));
  g.addColorStop(1, rgba('#030509', 0.24 * strength)); // (UPG-F30) 0.33 -> 0.24: the corners keep their last register under the chrome band
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ── (U4) THE DRAW-ON REVEAL ─────────────────────────────────────────────────
/**
 * drawOnReveal — the progressive construction pass (the proven whiteboard
 * mechanism, PMC 2023 2x2 study: content that visibly constructs in sync
 * with the narration lowers cognitive load and lifts retention vs fade/slide
 * plates). The plate's CONTENT is unmasked left-to-right behind a gold pen
 * tip with a hairline build edge; p is the beat-local 0..1 reveal clock.
 *
 * The caller keeps its own content code untouched — the helper only owns
 * the mask + the pen furniture, so any existing plate body becomes a
 * draw-on without a rewrite:
 *   drawOnReveal(ctx, plate.x, plate.y, plate.w, plate.h,
 *                clamp01((t - 300) / 1100), () => { ...existing content... });
 */
export function drawOnReveal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  p: number,
  drawContent: () => void
): void {
  const e = easeOutCubic(clamp01(p));
  // (guard) before the reveal starts nothing draws — the old clip math
  // would still leak a 4px sliver of content at the left edge.
  if (e <= 0.001) return;
  const cut = x + w * e;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 4, y - 4, cut - x + 4, h + 8);
  ctx.clip();
  drawContent();
  ctx.restore();
  // the pen tip + build edge — visible only while the construction is live
  if (e > 0.02 && e < 0.995) {
    glowPool(ctx, cut, y + h * 0.5, 26, PALETTE.gold, 0.5);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cut, y + 6);
    ctx.lineTo(cut, y + h - 6);
    ctx.stroke();
  }
}

/** Legacy alias used by older scene code paths. */
export const card = estateCard;
export { hash01 as hash01 };
