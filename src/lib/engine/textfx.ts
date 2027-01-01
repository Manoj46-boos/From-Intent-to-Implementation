/**
 * textfx.ts — the film's text layer.
 *
 * Captions: an ivory-on-navy pill with the estate's serif — karaoke
 * word-lift synced to the voice. Chapter cards: the estate plate with
 * the seal, the roman numeral and the silk wipe. The progress rail: a
 * gold hairline with chapter diamonds. All on the lower caption zone,
 * clear of the figures.
 */

import { clamp01, easeOutExpo, easeOutCubic, easeInOutSine, hash01, lerp } from './easing';
import { PALETTE, rgba, setFont, fitText, wrapText, roundRect, drawSeal, FONT_DISPLAY, FONT_UI, CAPTION_ZONE_TOP, TYPE_FLOOR, LABEL_FLOOR, drawSpaced } from './theme';
import { registerCaptionPill } from './collision';

export interface CaptionWord {
  t: number; d: number; w: string;
}
export interface CaptionLine {
  start: number; end: number;
  words: CaptionWord[];
}

// (FIX-K2) THE PILL AND THE WATERMARK SHARE THE FOOT BAND. At 0.62W the
// pill's right edge reached ≈1555px while the seal wordmark's breathing
// dot sits at ≈1520px — long captions printed their translucent glass
// OVER "THE ESTATE LEDGER". 0.54W caps the pill's worst-case right edge
// at ≈1510px, clear of the lockup at every caption length.
const CAPTION_MAX_W = 0.54;

/**
 * drawCaptions — the karaoke pill. The active word lifts to ivory-gold
 * while its siblings stay muted; the pill keeps a soft navy glass so it
 * reads over any scene, and a gold hairline caps it.
 */
export function drawCaptions(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  lines: CaptionLine[],
  tMs: number,
  opts: { scale?: number; style?: 'karaoke' | 'plain' } = {}
): void {
  const active = lines.find((l) => tMs >= l.start && tMs <= l.end + 240);
  if (!active) return;
  const scale = opts.scale ?? 1;
  const enter = clamp01((tMs - active.start) / 260);
  const exit = tMs > active.end ? clamp01(1 - (tMs - active.end) / 240) : 1;
  const alpha = Math.min(enter, exit);
  const words = active.words;
  // (FIX-F18) THE PILL NEVER REACHES THE WATERMARK LOCKUP. The lockup
  // (seal + wordmark + breathing dot) occupies ~450px of the bottom-right
  // corner (measured from the render: the breathing dot reaches ~x 1470
  // at 1920); a full-width pill's right end sat inside its column and
  // the wordmark grazed the pill's corner on long caption segments. The
  // width budget now reserves the lockup column: the pill's right edge
  // stays ~45px clear of the brand, whatever the sentence does.
  const maxW = Math.min(W * CAPTION_MAX_W, W * (1 - 990 / 1920)); // (R-A) the lockup reserve scales with the canvas - the old W-990 was a 1920-only constant and collapsed captions to 2-word pills below 1080p
  // (H9/U5) THE CAPTION MEETS THE FILM'S OWN FLOOR: the pill ran 36px —
  // under the engine's own 40px "nothing the viewer must read" law, on
  // the most-consumed text in the film (sound-off feeds, accessibility,
  // non-native viewers in DE/Nordics). 40px by construction now — AT THE
  // 1080p MASTER. (U13) THE PILL SCALES WITH THE CANVAS: 40px was a
  // 1080p-authored absolute, so at 1280x720 the pill's relative size
  // grew 1.5x — its two-row form reached up into H-relative content (the
  // legacy beat's NO SYSTEM card) and the wrap segmented differently
  // from the master. The size now rides the canvas height (floored at
  // 24px so a small preview canvas never ships unreadable text): every
  // canvas size wraps, seats and reads like the 1080p master.
  const SIZE = Math.max(24, Math.round(40 * (H / 1080)));
  setFont(ctx, FONT_UI, SIZE, 700);
  const spaceW = ctx.measureText(' ').width;
  const rowH = SIZE * 1.36;
  // ── the caption contract (3.5 + E5): TWO LINES MAXIMUM per pill. A
  // sentence that wraps wider splits into sequential pill segments, each
  // ≤2 rows, timed to its own words' windows — the karaoke runs across
  // the handoff. (E5/C1) ONE LAW OWNS THE BOTTOM BAND: the pill is
  // compacted (36px text, tight padding) and pinned to the frame's foot
  // (bottom edge ≈1044, above the progress rail), so the caption band
  // starts at ≈916 — the stage's ground line (0.80H) and every figure's
  // feet clear it with real air. The pill is layout, not overlay.
  const segs: { rows: CaptionWord[][]; t0: number; t1: number }[] = [];
  {
    // (H9) THE SEGMENTER BREAKS AT CLAUSES, NOT AT WIDTH. The old flush
    // fired wherever the row width ran out — pills opened mid-clause
    // ("conversation feel like disrespect…", "banker has probably put in
    // front of you…"). When a segment must flush, the break rewinds to
    // the nearest CLAUSE BOUNDARY inside the current segment (a word
    // ending in .!? or , ; : — —) so each pill opens where the sentence
    // breathes. Width still wins when no boundary exists in the window.
    const isBreak = (w: string): boolean => /[.!?,;:\u2014\u2013\u2026]\s*$/.test(w);
    let cur: CaptionWord[] = [];
    let curW = 0;
    let rowCount = 1;
    const flush = (): void => {
      if (!cur.length) return;
      const entry = { rows: [] as CaptionWord[][], t0: cur[0].t, t1: cur[cur.length - 1].t + cur[cur.length - 1].d };
      let row: CaptionWord[] = [];
      let rw = 0;
      for (const w of cur) {
        const ww = ctx.measureText(w.w).width;
        if (rw + ww + spaceW > maxW && row.length) {
          entry.rows.push(row);
          row = [];
          rw = 0;
        }
        row.push(w);
        rw += ww + spaceW;
      }
      // (H9) BALANCE THE ROWS — a lone dangling word on the last row
      // reads as a broken line: if the last row carries a single word and
      // the previous row is much wider, one word walks down to it (the
      // pill still keeps every row inside the width cap).
      if (entry.rows.length > 1 && entry.rows[entry.rows.length - 1].length === 1) {
        const last = entry.rows[entry.rows.length - 1];
        const prev = entry.rows[entry.rows.length - 2];
        const prevW = prev.reduce((sm, w) => sm + ctx.measureText(w.w).width, 0) + spaceW * (prev.length - 1);
        if (prev.length > 2 && prevW > maxW * 0.62) {
          const moved = prev.pop() as CaptionWord;
          last.unshift(moved);
        }
      }
      if (row.length) entry.rows.push(row);
      segs.push(entry);
      cur = [];
      curW = 0;
    };
    for (let wi = 0; wi < words.length; wi++) {
      const w = words[wi];
      const ww = ctx.measureText(w.w).width;
      if (curW + ww + spaceW > maxW && cur.length) {
        rowCount += 1;
        if (rowCount > 2) {
          // rewind to the last clause break INSIDE the current segment
          // (never the word that caused the overflow; keep ≥ 2 words).
          // (M-5) THE BUFFER'S OWN LAST WORD COUNTS. The old scan started
          // at cur.length - 2 — it could never cut at the buffer's last
          // word, so a buffer ending on a natural boundary (the em-dash
          // in "…one hundred million dollars —") was skipped and the
          // rewind landed on an EARLIER comma: the next pill opened
          // mid-clause ("million dollars — the largest private fortune…"
          // opened the cold open's second segment). Starting the scan at
          // the buffer's last word lands the cut where the sentence
          // breathes; the overflow word still leads the next segment
          // (FIX-K1's verbatim law is untouched).
          let cut = -1;
          for (let b = cur.length - 1; b >= 1; b--) {
            if (isBreak(cur[b].w)) { cut = b + 1; break; }
          }
          if (cut > 0) {
            // (FIX-K1) THE OVERFLOW WORD MUST SURVIVE THE REWIND. The old
            // `continue` skipped cur.push(w), so the word that triggered
            // the segment break was never pushed into any segment — the
            // karaoke pill silently dropped it ("a change heart" printed
            // for "a change of heart").
            // (M-5) AND IT MUST SURVIVE IN SENTENCE ORDER. The old carry
            // `[w, ...rest]` PREPENDED the overflow word to the carried
            // words — but `w` is the NEXT word of the sentence while
            // `rest` holds the words BEFORE it, so every rewind scrambled
            // the pill's reading order (the cold open's second segment
            // literally read "leaving the Commodore had died roughly one
            // hundred"). The carry is `[...rest, w]`: the buffered words
            // in order, then the overflow word — verbatim AND in order.
            const rest = cur.slice(cut);
            cur = cur.slice(0, cut);
            flush();
            cur = [...rest, w];
            curW = cur.reduce((s, x) => s + ctx.measureText(x.w).width + spaceW, 0);
            rowCount = 1 + Math.floor(curW / maxW);
            continue;
          }
          flush();
          rowCount = 1;
        }
      }
      cur.push(w);
      curW += ww + spaceW;
    }
    flush();
  }
  const seg = segs.find((s) => tMs >= s.t0 && tMs <= s.t1 + 240) ?? segs[segs.length - 1];
  if (!seg || !seg.rows.length) return;
  const rows = seg.rows;
  const widthOf = (rs: CaptionWord[][]): number => Math.min(maxW, Math.max(...rs.map((r) => r.reduce((s, w) => s + ctx.measureText(w.w).width, 0) + spaceW * (r.length - 1)))) + 64;
  const pillW0 = widthOf(rows);
  const pillH0 = rowH * rows.length + 30;
  // (F-MG3) THE PILL CROSSFADES ITS OWN GEOMETRY. Width and row count used
  // to change in one frame at every segment handoff (a visible pop on the
  // most-watched element in the film). The new segment's pill now eases
  // from the previous segment's width/height over 160 ms — pure f(t), so
  // scrubbing and parallel frame dumps stay deterministic.
  const segIdx = segs.indexOf(seg);
  const prev = segIdx > 0 ? segs[segIdx - 1] : null;
  const morphK = prev ? easeInOutSine(clamp01((tMs - seg.t0) / 220)) : 1; // 220 ms = 6.6 frames at 30 fps, eased both ends so no single frame carries the change
  const prevW = prev && prev.rows.length ? widthOf(prev.rows) : pillW0;
  const prevH = prev && prev.rows.length ? rowH * prev.rows.length + 30 : pillH0;
  const pillW = prev ? prevW + (pillW0 - prevW) * morphK : pillW0;
  const pillH = prev ? prevH + (pillH0 - prevH) * morphK : pillH0;
  const cx = W / 2;
  // (M-1) THE PILL KEEPS THE RAIL'S AIR. The pill pinned 36px off the
  // foot — its glass foot and the progress rail (y = H-26) sat ~10px
  // apart at 480p, two furniture layers fused into one band. 50px of
  // foot air gives the two layers a real seam while the pill stays in
  // the caption zone.
  const baseY = H - pillH - 50; // (E5) pinned to the foot, under the stage ground
  const py = baseY + (1 - easeOutCubic(enter)) * 14;
  const px = cx - pillW / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  // the glass pill
  ctx.fillStyle = rgba('#060B16', 0.74);
  roundRect(ctx, px, py, pillW, pillH, 18);
  ctx.fill();
  // the gold cap hairline
  ctx.strokeStyle = rgba(PALETTE.gold, 0.55);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(px + 26, py + 1);
  ctx.lineTo(px + pillW - 26, py + 1);
  ctx.stroke();
  // the words — karaoke word-lift, only the live segment's words on screen
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const sc = scale;
  registerCaptionPill(px / sc, py / sc, pillW / sc, pillH / sc);
  let ry = py + 15 + rowH * 0.5;
  for (const row of rows) {
    const rowW = row.reduce((s, w) => s + ctx.measureText(w.w).width, 0) + spaceW * (row.length - 1);
    let rx = cx - rowW / 2;
    for (const w of row) {
      const spoken = tMs >= w.t;
      const justSpoken = tMs >= w.t && tMs < w.t + 200;
      ctx.fillStyle = spoken
        ? rgba(PALETTE.gold, justSpoken ? 1 : 0.86)
        : rgba(PALETTE.ivorySoft, 0.72);
      ctx.fillText(w.w, rx, ry + (justSpoken ? -2.4 : 0));
      rx += ctx.measureText(w.w).width + spaceW;
    }
    ry += rowH;
  }
  ctx.restore();
}

/**
 * drawChapterCard — the estate chapter plate: the seal, the roman
 * numeral, the chapter title in engraved serif, the gold hairlines.
 * Rises with the silk wipe (the director runs the wipe; this card holds).
 */
export function drawChapterCard(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  idx: number,
  title: string,
  tMs: number,
  durMs: number,
  channelName: string
): void {
  const p = clamp01(tMs / durMs);
  const inP = clamp01(tMs / 320); // (UPGRADE-R3) quicker in
  const outP = clamp01((durMs - tMs) / 280); // (UPGRADE-R3) quicker out
  const alpha = Math.min(inP, outP);
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  // the plate
  const cw = W * 0.46;
  const ch = H * 0.36;
  const cx = W / 2;
  const cy = H * 0.46;
  const px = cx - cw / 2;
  const py = cy - ch / 2 + (1 - easeOutExpo(inP)) * 26;
  // (AR-1 — the rendered-evidence review) DARK BUT NEVER BLACK. The plate
  // filled #0A1322 @ 0.94 over a 0.45-veiled room — at 676.3-677.3s the
  // frame fell to near-black with only the card and the watermark
  // legible; on a phone at low brightness the chapter turn read as a
  // player glitch. The plate lifts to the warm navy register and one
  // alpha step down: the room's lamplight breathes through, the card
  // reads as furniture, not a blackout.
  ctx.fillStyle = rgba('#1B2B4D', 0.92); // (F-CO1) a lit navy plate: the turn's darkest frame stays ≥60% of the outgoing scene's luminance
  roundRect(ctx, px, py, cw, ch, 20);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.gold, 0.7);
  ctx.lineWidth = 2.2;
  roundRect(ctx, px + 1, py + 1, cw - 2, ch - 2, 20);
  ctx.stroke();
  // corner ticks
  ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
  ctx.lineWidth = 2.6;
  const tk = 26;
  ctx.beginPath();
  ctx.moveTo(px, py + tk); ctx.lineTo(px, py); ctx.lineTo(px + tk, py);
  ctx.moveTo(px + cw - tk, py); ctx.lineTo(px + cw, py); ctx.lineTo(px + cw, py + tk);
  ctx.moveTo(px + cw, py + ch - tk); ctx.lineTo(px + cw, py + ch); ctx.lineTo(px + cw - tk, py + ch);
  ctx.moveTo(px + tk, py + ch); ctx.lineTo(px, py + ch); ctx.lineTo(px, py + ch - tk);
  ctx.stroke();
  // the seal
  drawSeal(ctx, cx, py + ch * 0.24, ch * 0.13, 1);
  // (EP) NO NUMERAL. The film is a standalone piece, not an episode of a
  // series: the card carried a Roman numeral (I–V) that read as episode
  // numbering. The seal, the title and the hairline rule carry the card.
  // the hairline rule
  ctx.strokeStyle = rgba(PALETTE.gold, 0.5);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 110, py + ch * 0.48);
  ctx.lineTo(cx + 110, py + ch * 0.48);
  ctx.stroke();
  // the title — engraved serif, lifted one register so the 1.4s card is
  // legible at mobile bitrate (UPGRADE-R3: the old 0.88 plate + 52px cap
  // measured 13.5% mean frame brightness — a dark blink between chapters)
  const size = fitText(ctx, title, cw - 100, FONT_DISPLAY, 60, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR + 6), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText(title, cx, py + ch * 0.62);
  // the channel line
  setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.95);
  ctx.fillText(channelName.toUpperCase(), cx, py + ch * 0.78);
  ctx.restore();
}

/**
 * drawProgressBar — the film's rail: a gold hairline along the foot with
 * a chapter diamond at the active chapter.
 */
export function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tMs: number,
  durationMs: number,
  chapterRanges: { startMs: number; index: number }[]
): void {
  const y = H - 26;
  const x0 = W * 0.08;
  const x1 = W * 0.92;
  const p = clamp01(tMs / Math.max(1, durationMs));
  ctx.save();
  // (L3) THE RAIL MUST READ AT 480p: the track rises from ivoryFaint
  // 0.30 to 0.5, the chapter diamonds from 0.5 to 0.85 — orientation
  // furniture the viewer can actually see under compression.
  ctx.strokeStyle = rgba(PALETTE.ivoryFaint, 0.5);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  // the filled rail — gold
  ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x0 + (x1 - x0) * p, y);
  ctx.stroke();
  // the head — a small gold lozenge
  const hx = x0 + (x1 - x0) * p;
  ctx.fillStyle = rgba(PALETTE.goldDisplay, 1);
  ctx.beginPath();
  ctx.moveTo(hx, y - 6);
  ctx.lineTo(hx + 5, y);
  ctx.lineTo(hx, y + 6);
  ctx.lineTo(hx - 5, y);
  ctx.closePath();
  ctx.fill();
  // the chapter diamonds
  for (const ch of chapterRanges.slice(1)) {
    const cx = x0 + (x1 - x0) * clamp01(ch.startMs / Math.max(1, durationMs));
    ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.85);
    ctx.beginPath();
    ctx.moveTo(cx, y - 4);
    ctx.lineTo(cx + 4, y);
    ctx.lineTo(cx, y + 4);
    ctx.lineTo(cx - 4, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** drawChapterLabel — the small running kicker, top-left. */
export function drawChapterLabel(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  kicker: string,
  tMs: number
): void {
  const alpha = clamp01(tMs / 400) * clamp01((2400 - tMs) / 800);
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  setFont(ctx, FONT_UI, LABEL_FLOOR, 700);
  ctx.fillStyle = rgba(PALETTE.gold, 0.9);
  ctx.textBaseline = 'middle';
  // (M12) letter-spacing draws through the shared helper — identical on
  // node-canvas and browser (ctx.letterSpacing is browser-only and was
  // silently ignored by the offline harness, so the two targets painted
  // different kickers).
  drawSpaced(ctx, kicker.toUpperCase(), W * 0.08, H * 0.105, 4);
  ctx.restore();
}

/**
 * drawEndScreen — the closing plate: the seal, the next-film pointer,
 * the subscribe line, the source-ledger note. 6.5s hold.
 */
export function drawEndScreen(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tMs: number,
  channelName: string,
  nextTitle: string
): void {
  const alpha = clamp01(tMs / 600);
  ctx.save();
  ctx.globalAlpha = alpha;
  const cy = H * 0.42;
  drawSeal(ctx, W / 2, cy - H * 0.16, H * 0.11, 1);
  setFont(ctx, FONT_UI, Math.max(26, LABEL_FLOOR), 800);
  ctx.fillStyle = rgba(PALETTE.gold, 0.95);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '5px';
  ctx.fillText('THE ESTATE LEDGER', W / 2, cy + 10);
  ctx.letterSpacing = '0px';
  const size = fitText(ctx, nextTitle, W * 0.5, FONT_DISPLAY, 54, 600);
  setFont(ctx, FONT_DISPLAY, Math.max(size, TYPE_FLOOR), 600);
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText(nextTitle, W / 2, cy + H * 0.10);
  setFont(ctx, FONT_UI, LABEL_FLOOR, 600);
  ctx.fillStyle = rgba(PALETTE.ivorySoft, 0.9);
  ctx.fillText('Sources for every figure are in the description — check my footnotes.', W / 2, cy + H * 0.17);
  ctx.restore();
}

