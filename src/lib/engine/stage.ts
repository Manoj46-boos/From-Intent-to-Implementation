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

  // ── 2. THE COLONNADE — tall wall panels behind every scene ────────────
  // Wainscoted panels, wider than tall, framed by gold hairlines that
  // fade at the top and foot. The room's architecture.
  const bandTop = H * 0.10;
  const bandBottom = horizonY - H * 0.03;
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
