/**
 * stage.ts — THE STAGE WORLD.
 *
 * Every frame of the film stands in one place: the estate study. This
 * module paints the room's architecture — the floor the figures stand
 * on, the horizon, the colonnade of wall panels behind them, the desk
 * edge the camera looks over. It is called from paintBg so EVERY scene
 * inherits the room; the family tables below tune how much architecture
 * each frame family carries (host beats get the full colonnade; data
 * beats quiet it so the documents own the frame).
 *
 * VALUE DISCIPLINE: every element is large-area, low-alpha structure —
 * nothing here forms a competing dark or bright mass. Scrub-safe: every
 * position is a pure function of (W, H) and a family-seeded hash.
 */

import { rgba, PALETTE } from './theme';
import { hash01 } from './easing';
import { frameContext, type FrameFamily } from './composition';
import { camState } from './effects';

/** per-family stage tuning — (C4) the room architecture was painted at
 *  alpha 0.06–0.14 and measured INVISIBLE at 480p mobile bitrate: the
 *  "estate study" shipped as a void with floating cards. The colonnade,
 *  the floor sheen and the perspective lines now sit in the perceptible
 *  band while staying large-area, low-contrast structure. */
const STAGE_TABLE: Record<FrameFamily, {
  horizonY: number;      // fraction of H where the floor begins
  panels: number;        // wall panel count (the colonnade)
  panelAlpha: number;    // wall structure alpha ceiling
  floorAlpha: number;    // desk surface sheen
  floorLines: number;    // perspective lines on the floor
}> = {
  host:      { horizonY: 0.68, panels: 4, panelAlpha: 0.30, floorAlpha: 0.40, floorLines: 4 },
  data:      { horizonY: 0.70, panels: 3, panelAlpha: 0.24, floorAlpha: 0.32, floorLines: 3 },
  statement: { horizonY: 0.72, panels: 2, panelAlpha: 0.20, floorAlpha: 0.28, floorLines: 2 },
};

const STAGE_SCENE_OVERRIDES: Record<string, Partial<{ floorLines: number; floorAlpha: number; horizonY: number }>> = {
  treeCollapse: { floorLines: 0, floorAlpha: 0.12 },
  wealthRiver: { floorLines: 2 },
  h51lock: { floorLines: 0, floorAlpha: 0.10 },
};

export function drawStageWorld(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number
): void {
  const family = frameContext().family;
  const sceneType = frameContext().sceneType;
  const ov = STAGE_SCENE_OVERRIDES[sceneType] ?? {};
  const base = STAGE_TABLE[family];
  const st = {
    horizonY: ov.horizonY ?? base.horizonY,
    panels: base.panels,
    panelAlpha: base.panelAlpha,
    floorAlpha: ov.floorAlpha ?? base.floorAlpha,
    floorLines: ov.floorLines ?? base.floorLines,
  };
  const horizonY = H * st.horizonY;

  // ── 1. THE FLOOR — the polished parquet under the pool of light ────────
  let g = ctx.createLinearGradient(0, horizonY - H * 0.02, 0, H);
  g.addColorStop(0, rgba(PALETTE.key, 0));
  g.addColorStop(0.30, rgba(PALETTE.key, st.floorAlpha * 0.5));
  g.addColorStop(1, rgba(PALETTE.key, st.floorAlpha * 0.85));
  ctx.fillStyle = g;
  ctx.fillRect(0, horizonY - H * 0.02, W, H - horizonY + H * 0.02);

  // the horizon crest — a soft 16px band (a plane, never a hard line)
  g = ctx.createLinearGradient(0, horizonY - H * 0.014, 0, horizonY + H * 0.004);
  g.addColorStop(0, rgba(PALETTE.gold, 0));
  g.addColorStop(0.6, rgba(PALETTE.gold, 0.14));
  g.addColorStop(1, rgba(PALETTE.gold, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, horizonY - H * 0.014, W, H * 0.018);

  // perspective floor lines converging to the vanishing point
  // (C4) 0.055 alpha was invisible — the floor read as empty black
  const vpx = W * 0.5;
  ctx.strokeStyle = rgba(PALETTE.gold, 0.17);
  ctx.lineWidth = Math.max(6, W * 0.004);
  for (let i = 0; i < st.floorLines; i++) {
    const spread = 0.24 + hash01(i * 7.3 + 11) * 0.92;
    const footX = W * (0.04 + spread * 0.92);
    ctx.beginPath();
    ctx.moveTo(vpx + (footX - vpx) * 0.16, horizonY + H * 0.006);
    ctx.lineTo(footX, H);
    ctx.stroke();
  }

  // ── 1b. THE PARQUET — plank seams and tone variation (U7 / F-24) ───────
  // The floor was one gradient + 3-4 perspective lines — a large-area
  // fill for 26 minutes. Real plank structure: horizontal seams at
  // perspective spacing (denser near the horizon) and three wide tone
  // bands, all low-alpha so the value law holds.
  {
    ctx.save();
    // (U7 / F-24 round 2) THE PLANKS MUST READ. 0.05-alpha seams vanished
    // under the panel's contrast stretch — the floor still read as one
    // gradient. Seams rise to the perceptible band (0.10–0.16), the rows
    // STAGGER (perspective-pitched, alternating butt joints), and the
    // plank tone bands ride under them: the floor reads as laid parquet.
    for (let i = 0; i < 7; i++) {
      const p01 = (i + 0.5) / 7;
      const py = horizonY + (H - horizonY) * Math.pow(p01, 1.5);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.10 + 0.06 * (1 - p01));
      ctx.lineWidth = Math.max(1.8, H * 0.0035);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(W, py);
      ctx.stroke();
      // the row's butt joints — vertical seams staggered per row
      const joints = 4 + (i % 2);
      for (let j = 0; j < joints; j++) {
        const jx = W * ((j + 0.25 + hash01(i * 9.1 + j) * 0.5) / joints);
        const jh = (H - horizonY) * Math.pow(p01, 1.5) * 0.16;
        ctx.beginPath();
        ctx.moveTo(jx, py - jh * 0.5);
        ctx.lineTo(jx, py + jh * 0.5);
        ctx.stroke();
      }
    }
    for (let b = 0; b < 3; b++) {
      const bx = W * (0.14 + b * 0.30);
      const bw = W * 0.17;
      const band = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      // (U7/F-24 cal) the plank tone bands read against the gold-mass
      // budget: 0.16 alpha over 16% of frame pushed warm floors past the
      // r>150 gold threshold at QA scale. 0.06 keeps the plank variation
      // visible without spending the bright-mass budget.
      band.addColorStop(0, rgba(PALETTE.key, 0));
      band.addColorStop(0.5, rgba(PALETTE.key, st.floorAlpha * 0.08));
      band.addColorStop(1, rgba(PALETTE.key, 0));
      ctx.fillStyle = band;
      ctx.fillRect(bx, horizonY, bw, H - horizonY);
    }
    ctx.restore();
  }

  // ── 2. THE COLONNADE — tall wall panels behind every scene ────────────
  // Wainscoted panels, wider than tall, framed by gold hairlines that
  // fade at the top and foot. The room's architecture.
  // (U6 / F-20) THE BACK WALL IS A PLANE. The colonnade now counter-
  // moves against the camera by 35% of the push (read from the published
  // camState): at a 1.05 push the wall panels shift ~1.8% while the
  // foreground content shifts the full 5% — the room reads as DEPTH (two
  // planes with different motion), not as one zoomed photograph.
  const bandTop = H * 0.10;
  const bandBottom = horizonY - H * 0.03;
  ctx.save();
  {
    const sCam = Math.max(0.2, camState.scale);
    // (U6/F-20 QA toggle) ESTATE_NO_PARALLAX=1 renders the wall at full
    // camera speed — the A/B control the parallax measurement uses.
    const bgScale = process.env.ESTATE_NO_PARALLAX ? 1 : Math.pow(1 / sCam, process.env.ESTATE_PARALLAX_K ? Number(process.env.ESTATE_PARALLAX_K) : 0.5);
    const bgDx = process.env.ESTATE_NO_PARALLAX ? 0 : -camState.dx * (process.env.ESTATE_PARALLAX_K ? Number(process.env.ESTATE_PARALLAX_K) : 0.5);
    ctx.translate(W * 0.5, horizonY);
    ctx.scale(bgScale, 1);
    ctx.translate(-W * 0.5, -horizonY);
    ctx.translate(bgDx, 0);
  }
  for (let i = 0; i < st.panels; i++) {
    const u = hash01(i * 13.7 + 3);
    const wBand = W * (0.07 + hash01(i * 5.1 + 29) * 0.05);
    const x = W * (0.08 + u * 0.84) - wBand / 2;
    const a = st.panelAlpha * (0.7 + hash01(i * 3.3) * 0.5);
    const breathe = Math.sin(t / 9000 + i * 2.1) * 0.012;
    // the panel wash
    g = ctx.createLinearGradient(0, bandTop, 0, bandBottom);
    g.addColorStop(0, rgba(PALETTE.steel, 0));
    g.addColorStop(0.35, rgba(PALETTE.steel, Math.max(0, a * 0.55 + breathe)));
    g.addColorStop(0.85, rgba(PALETTE.steel, a * 0.3));
    g.addColorStop(1, rgba(PALETTE.steel, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x, bandTop, wBand, bandBottom - bandTop);
    // the panel's gold frame — two vertical hairlines, top/bottom fade
    ctx.strokeStyle = rgba(PALETTE.gold, a * 0.5);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, bandTop + (bandBottom - bandTop) * 0.16);
    ctx.lineTo(x, bandBottom - (bandBottom - bandTop) * 0.1);
    ctx.moveTo(x + wBand, bandTop + (bandBottom - bandTop) * 0.16);
    ctx.lineTo(x + wBand, bandBottom - (bandBottom - bandTop) * 0.1);
    ctx.stroke();
  }

  // ── 2b. THE CHAPTER'S OWN PIECE — ownable room identity (U6 / F-01) ────
  // The report's director pass: chapter rooms differed by one wall-tint
  // step a viewer cannot feel — 26 minutes in one register. Each chapter
  // now owns ONE furniture silhouette at the wall band's right third,
  // keyed to the sceneKey's chapter digit. Low-alpha structure (the
  // value law holds), but at 480p the room finally says WHICH act you
  // are watching.
  {
    const chM = /^c(\d+)/.exec(frameContext().sceneKey);
    const ch = chM ? parseInt(chM[1], 10) : 0;
    const fx = W * (0.80 + hash01(ch * 3.7) * 0.06);
    const fa = 0.32; // (AD-H) the act furniture reads on a phone (0.13 was invisible)
    ctx.strokeStyle = rgba(PALETTE.gold, fa);
    ctx.fillStyle = rgba(PALETTE.steel, fa * 0.8);
    ctx.lineWidth = 2;
    const fy = horizonY;
    if (ch === 0 || ch === 1) {
      // the grandfather clock — the estate study's staple
      const cw = W * 0.028;
      ctx.fillRect(fx, fy - H * 0.30, cw, H * 0.30);
      ctx.beginPath();
      ctx.moveTo(fx - cw * 0.15, fy - H * 0.30);
      ctx.lineTo(fx + cw * 0.5, fy - H * 0.355);
      ctx.lineTo(fx + cw * 1.15, fy - H * 0.30);
      ctx.stroke();
      ctx.strokeRect(fx + cw * 0.18, fy - H * 0.27, cw * 0.64, H * 0.10);
    } else if (ch === 2) {
      // the ledger shelf — a row of bound volumes
      const sw = W * 0.006;
      for (let b = 0; b < 9; b++) {
        const bh = H * (0.085 + hash01(b * 5.3) * 0.05);
        ctx.fillRect(fx + b * sw * 1.35, fy - H * 0.20 - bh, sw, bh);
      }
      ctx.strokeRect(fx - W * 0.008, fy - H * 0.205, W * 0.075, H * 0.205);
    } else if (ch === 3) {
      // the vitrine — a glass display case on a plinth
      const vw = W * 0.055;
      ctx.strokeRect(fx, fy - H * 0.26, vw, H * 0.26);
      ctx.beginPath();
      ctx.moveTo(fx, fy - H * 0.26);
      ctx.lineTo(fx + vw, fy - H * 0.30);
      ctx.moveTo(fx + vw, fy - H * 0.26);
      ctx.lineTo(fx + vw * 0.5, fy - H * 0.30);
      ctx.stroke();
      ctx.fillRect(fx - W * 0.006, fy - H * 0.035, vw + W * 0.012, H * 0.035);
    } else if (ch === 4) {
      // the salon pair — two small portrait frames
      const fw = W * 0.026;
      ctx.strokeRect(fx, fy - H * 0.30, fw, H * 0.13);
      ctx.strokeRect(fx + fw * 1.4, fy - H * 0.26, fw * 0.9, H * 0.10);
    } else if (ch === 5) {
      // the constitution cabinet — a tall chest with a key plate
      const chw = W * 0.034;
      ctx.fillRect(fx, fy - H * 0.24, chw, H * 0.24);
      ctx.strokeRect(fx + chw * 0.3, fy - H * 0.15, chw * 0.4, H * 0.05);
    } else if (ch === 6) {
      // the heir's ladder rack — hooks and a rail
      ctx.beginPath();
      ctx.moveTo(fx - W * 0.01, fy - H * 0.22);
      ctx.lineTo(fx + W * 0.05, fy - H * 0.22);
      ctx.stroke();
      for (let hk = 0; hk < 4; hk++) {
        const hxk = fx + hk * W * 0.014;
        ctx.beginPath();
        ctx.moveTo(hxk, fy - H * 0.22);
        ctx.lineTo(hxk, fy - H * 0.175);
        ctx.stroke();
      }
    } else if (ch === 7) {
      // the theater door — a tall panel with a lintel
      const dw = W * 0.03;
      ctx.strokeRect(fx, fy - H * 0.28, dw, H * 0.28);
      ctx.fillRect(fx - W * 0.008, fy - H * 0.295, dw + W * 0.016, H * 0.016);
    } else {
      // the globe on its stand — the closing study
      ctx.beginPath();
      ctx.arc(fx + W * 0.012, fy - H * 0.24, W * 0.013, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(fx + W * 0.012, fy - H * 0.227);
      ctx.lineTo(fx + W * 0.012, fy - H * 0.10);
      ctx.stroke();
      ctx.fillRect(fx - W * 0.006, fy - H * 0.10, W * 0.036, H * 0.02);
    }
  }
  ctx.restore(); // the wall plane

  // ── 3. THE DESK EDGE — the foreground rail the camera looks over ──────
  g = ctx.createLinearGradient(0, H - H * 0.085, 0, H);
  g.addColorStop(0, rgba('#04070E', 0));
  g.addColorStop(1, rgba('#04070E', 0.4));
  ctx.fillStyle = g;
  ctx.fillRect(0, H - H * 0.085, W, H * 0.085);
  // the edge's gold trim — one whisper line (C4: visible on the desk plane)
  ctx.strokeStyle = rgba(PALETTE.gold, 0.20);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, H - H * 0.082);
  ctx.lineTo(W, H - H * 0.082);
  ctx.stroke();
}
