/**
 * build-sheets.mjs — the panel review sheets: one PNG per bug (B01..B11),
 * BEFORE on top, AFTER below, zoom panels beside the full frames.
 * Output: /home/z/my-project/download/audit-fix-B0X_*.png
 */

import path from 'node:path';
import fs from 'node:fs';
import { createCanvas, loadImage } from 'canvas';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BEFORE = path.join(REPO, 'evidence', 'audit', 'before');
const AFTER = path.join(REPO, 'evidence', 'audit', 'after');
const OUT = '/home/z/my-project/download';
fs.mkdirSync(OUT, { recursive: true });

const INK = '#0E1830';
const GOLD = '#D9B25F';

const SHEETS = [
  {
    name: 'B01_pointAt', title: 'B1 — The character never interacts with anything',
    fix: 'pointAt wired to the hero rect: the near hand takes the headline — point wedge / palm parks on the copy (c1-host2: the host POINTS at the headline).',
    before: { full: 'before_B01_pointAt.png', zoom: 'zoom_B01_pointAt_0.png' },
    after: { full: 'after_B01_pointAt.png', zoom: 'zoom_B01_pointAt_0.png' },
    afterFull: 'after_B05_noPrinciples.png',
    afterZoom: 'zoom_B05_noPrinciples_0.png',
  },
  {
    name: 'B02_walkPhase', title: 'B2 — The walk is a frozen stride sliding across the floor',
    fix: 'walkPhase consumed in the rig: walkPoseAt(phase) blended over the pose — the stride plants at the coded 155px/cycle (leave beat: live gait).',
    before: { full: 'before_B02_walkPhase.png', zoom: 'zoom_B02_walkPhase_0.png' },
    after: { full: 'after_B02_walkPhase.png', zoom: 'zoom_B02_walkPhase_0.png' },
  },
  {
    name: 'B03_blockTeleport', title: 'B3 — The presenter teleports between sentence blocks',
    fix: 'the block change is staged: walk the gap (or 600ms easeInOutCubic tween) + land squash. 125ms after the boundary the host is MID-WALK between blocks, not snapped.',
    pairMode: true,
  },
  {
    name: 'B04_variantClone', title: 'B4 — The second character is a clone of the first',
    fix: 'the variant branches for real: the Heir in softer brass with a fuller crest, the Skeptic cut steel with rolled sleeves and a flat block — three palette swaps.',
    before: { full: 'before_B04_variantClone.png', zoom: 'zoom_B04_variantClone_0.png' },
    after: { full: 'after_B04_variantClone.png', zoom: 'zoom_B04b_skepticCast_0.png' },
  },
  {
    name: 'B05_noPrinciples', title: 'B5 — No squash / anticipation / follow-through on the body',
    fix: 'body land-squash + knee fold on arrival (landAt), 120ms counter-pose before every gesture change, wrist follow-through spring on word strikes, accent amplitude made visible.',
    before: { full: 'before_B05_noPrinciples.png', zoom: 'zoom_B05_noPrinciples_0.png' },
    after: { full: 'after_B05_noPrinciples.png', zoom: 'zoom_B05_noPrinciples_0.png' },
  },
  {
    name: 'B06_farArm', title: 'B6 — The far arm vanishes — both figures read one-armed',
    fix: 'far arm rim-lit at 0.3 alpha exactly like the far leg — the arm survives the silhouette at full frame and at thumbnail size.',
    before: { full: 'before_B06_farArm.png', zoom: 'zoom_B06_farArm_0.png' },
    after: { full: 'after_B06_farArm.png', zoom: 'zoom_B06_farArm_0.png' },
  },
  {
    name: 'B07_hands', title: 'B7 — Hands are glowing gold ovals',
    fix: 'two-shape mitt: palm ellipse + one explicit finger wedge for point/pinch/count; the far hand darkened to the variant ink with a faint rim — no more lamps.',
    before: { full: 'before_B07_hands.png', zoom: 'zoom_B07_hands_0.png' },
    after: { full: 'after_B07_hands.png', zoom: 'zoom_B07_hands_0.png' },
  },
  {
    name: 'B08_feet', title: 'B8 — Feet read as skis, legs as pegs',
    fix: 'footLen 16 → 11 with a heel notch and arch shear; resting legs at 6-10° with one visible knee break per leg; the pelvis auto-plants on the pose\u2019s own leg reach.',
    before: { full: 'before_B08_feet.png', zoom: 'zoom_B08_feet_0.png' },
    after: { full: 'after_B08_feet.png', zoom: 'zoom_B08_feet_0.png' },
  },
  {
    name: 'B09_face', title: 'B9 — The face is line eyes — the figure looks asleep',
    fix: 'almond eye shapes with a hard lid line, pupil, soft lower lid; brow travel doubled (0.14 → 0.28 of ry). The face is awake.',
    before: { full: 'before_B09_face.png', zoom: 'zoom_B09_face_0.png' },
    after: { full: 'after_B09_face.png', zoom: 'zoom_B09_face_0.png' },
  },
  {
    name: 'B10_silhouette', title: 'B10 — No silhouette hook — the brand figure is generic',
    fix: 'one readable hook in three shapes: swept-back hair + round glasses (Principal); flat block + heavy brow (Skeptic); fuller crest (Heir). Pocket square enlarged.',
    before: { full: 'before_B10_silhouette.png', zoom: 'zoom_B10_silhouette_0.png', thumb: 'thumb320_B10_silhouette.png' },
    after: { full: 'after_B10_silhouette.png', zoom: 'zoom_B10_silhouette_0.png', thumb: 'thumb320_B10_silhouette.png' },
  },
  {
    name: 'B11_chartLabels', title: 'B11 — Chart labels overwritten by their own bars',
    fix: 'labels measured and wrapped to two lines inside a reserved column; the track starts at label width + 24px — the bar can never paint its own label again.',
    before: { full: 'before_B11_chartLabels.png', zoom: 'zoom_B11_chartLabels_0.png' },
    after: { full: 'after_B11_chartLabels.png', zoom: 'zoom_B11_chartLabels_0.png' },
  },
];

function label(ctx, text, x, y, size, color, weight = '800') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Manrope`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x, y);
}

async function composeSheet(spec) {
  const W = 1640;
  const margin = 24;
  const colW = 780;
  const fullH = Math.round(colW * 1080 / 1920); // 438
  const zoomW = (W - margin * 3 - colW);        // 788
  let rowB = 0, rowA = 0;
  if (!spec.pairMode) {
    const bZoom = await loadImage(path.join(BEFORE, spec.before?.zoom ?? spec.before?.full));
    const zoomH1 = Math.round(zoomW * bZoom.height / bZoom.width);
    rowB = Math.max(fullH, Math.min(zoomH1, 500)) + 70;
    const aZoom = await loadImage(path.join(AFTER, spec.after?.zoom ?? spec.after?.full));
    const zoomH2 = Math.round(zoomW * aZoom.height / aZoom.width);
    rowA = Math.max(fullH, Math.min(zoomH2, 500)) + 70;
  }
  const headerH = 96;
  const verdictH = 60;
  const H = spec.pairMode
    ? headerH + 470 + 14 + 470 + verdictH + margin
    : headerH + rowB + 14 + rowA + verdictH + margin;

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  // background
  ctx.fillStyle = '#0A1220';
  ctx.fillRect(0, 0, W, H);
  // header
  label(ctx, spec.title, margin, 40, 30, '#EFE7D3');
  label(ctx, 'THE ESTATE LEDGER · VISUAL AUDIT · BEFORE / AFTER', margin, 72, 16, 'rgba(217,178,95,0.9)', '700');

  let y = headerH;
  const drawRow = async (tag, dir, row, rowY, color) => {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(margin, rowY, W - margin * 2, row);
    label(ctx, tag, margin + 14, rowY + 26, 22, color);
    const full = await loadImage(path.join(dir, row.full));
    ctx.drawImage(full, margin, rowY + 48, colW, fullH);
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.strokeRect(margin, rowY + 48, colW, fullH);
    if (row.zoom) {
      const zoom = await loadImage(path.join(dir, row.zoom));
      const zh = Math.round(zoomW * zoom.height / zoom.width);
      const zc = Math.min(zh, 500);
      ctx.drawImage(zoom, margin * 2 + colW, rowY + 48, zoomW, zc);
      ctx.strokeRect(margin * 2 + colW, rowY + 48, zoomW, zc);
      label(ctx, '2× ZOOM', margin * 2 + colW + 12, rowY + 62, 13, 'rgba(239,231,211,0.75)', '700');
      if (row.thumb) {
        const th = await loadImage(path.join(dir, row.thumb));
        const tw = 240;
        const thh = Math.round(tw * th.height / th.width);
        ctx.drawImage(th, margin * 2 + colW + 12, rowY + 48 + zc + 14, tw, thh);
        ctx.strokeStyle = color; ctx.lineWidth = 2;
        ctx.strokeRect(margin * 2 + colW + 12, rowY + 48 + zc + 14, tw, thh);
        label(ctx, '320px THUMBNAIL TEST', margin * 2 + colW + 12, rowY + 48 + zc + 14 + thh + 16, 13, 'rgba(239,231,211,0.75)', '700');
      }
    }
    ctx.restore();
  };

  if (spec.pairMode) {
    // B3: two boundary halves per phase
    const half = (W - margin * 2 - 20) / 2;
    const halfH = Math.round(half * 1080 / 1920);
    const rowH2 = halfH + 78;
    const drawPair = async (tag, dir, y0, color) => {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fillRect(margin, y0, W - margin * 2, rowH2);
      label(ctx, tag, margin + 14, y0 + 26, 22, color);
      const f1 = await loadImage(path.join(dir, '_raw_B03_blockTeleport.png'));
      const f2 = await loadImage(path.join(dir, '_raw_B03b.png'));
      ctx.drawImage(f1, margin, y0 + 48, half, halfH);
      ctx.drawImage(f2, margin + half + 20, y0 + 48, half, halfH);
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.strokeRect(margin, y0 + 48, half, halfH);
      ctx.strokeRect(margin + half + 20, y0 + 48, half, halfH);
      label(ctx, 'SENTENCE N END', margin + 12, y0 + 62, 13, 'rgba(239,231,211,0.75)', '700');
      label(ctx, '+140ms (NEXT SENTENCE)', margin + half + 32, y0 + 62, 13, 'rgba(239,231,211,0.75)', '700');
      ctx.restore();
      return rowH2;
    };
    y += await drawPair('BEFORE — the snap: one frame, 125px sideways, mid-scene', BEFORE, y, '#E08574');
    y += 14;
    y += await drawPair('AFTER — the walk: mid-stride between blocks at +140ms', AFTER, y, '#7FC79B');
  } else {
    await drawRow('BEFORE', BEFORE, spec.before, y, '#E08574');
    y += rowB + 14;
    const afterRow = { full: spec.afterFull ?? spec.after.full, zoom: spec.afterZoom ?? spec.after.zoom, thumb: spec.after.thumb };
    await drawRow('AFTER', AFTER, afterRow, y, '#7FC79B');
    y += rowA;
  }

  // verdict strip
  ctx.fillStyle = 'rgba(217,178,95,0.10)';
  ctx.fillRect(margin, H - verdictH - 8, W - margin * 2, verdictH);
  ctx.strokeStyle = 'rgba(217,178,95,0.4)';
  ctx.strokeRect(margin, H - verdictH - 8, W - margin * 2, verdictH);
  ctx.fillStyle = GOLD;
  ctx.font = '600 17px Manrope';
  ctx.textBaseline = 'middle';
  wrapVerdict(ctx, spec.fix, margin + 16, H - verdictH - 8 + verdictH / 2, W - margin * 2 - 32);

  const out = path.join(OUT, `audit-fix-${spec.name}.png`);
  fs.writeFileSync(out, canvas.toBuffer('image/png'));
  console.log('sheet', out);
}

function wrapVerdict(ctx, text, x, y, maxW) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(trial).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = trial;
  }
  if (cur) lines.push(cur);
  const y0 = y - (lines.length - 1) * 11;
  lines.forEach((ln, i) => ctx.fillText(ln, x, y0 + i * 22));
}

(async () => {
  for (const spec of SHEETS) await composeSheet(spec);
  console.log('done');
})().catch((e) => { console.error(e); process.exit(1); });
