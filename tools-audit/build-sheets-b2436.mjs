/**
 * build-sheets-b2436.mjs — one side-by-side sheet per defect: BEFORE | AFTER
 * with the defect code as the title. Reads evidence/auditB/{before,after}.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createCanvas, registerFont, loadImage } from 'canvas';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BEFORE = path.join(REPO, 'evidence', 'auditB', 'before');
const AFTER = path.join(REPO, 'evidence', 'auditB', 'after');
const OUT = path.join(REPO, 'evidence', 'auditB', 'sheets');
fs.mkdirSync(OUT, { recursive: true });

for (const [f, family, weight] of [
  ['Manrope-700.ttf', 'Manrope', 700],
  ['Manrope-800.ttf', 'Manrope', 800],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });

const SHOTS = [
  ['B24', ['B24_walkSkate_f0', 'B24_walkSkate_f1', 'B24_walkSkate_f2', 'B24_walkSkate_f3', 'B24b_statCardsWalk']],
  ['B25', ['B25_landSquash']],
  ['B26', ['B26_strikeStretch']],
  ['B27', ['B27_wristFollow']],
  ['B28', ['B28_anticipation']],
  ['B29', ['B29_smearGhost']],
  ['B30', ['B30_coatOnWall']],
  ['B31', ['B31_wallPlate']],
  ['B32', ['B32_ancestorPortraits']],
  ['B33', ['B33_chromeStack']],
  ['B34', ['B34_quoteCard_noFigure', 'B34_stampCard_noFigure']],
  ['B35', ['B35_tailChart', 'B35_barRow', 'B35_gauge']],
  ['B36', ['B36_chapterCard_hold']],
];

async function pairCanvas(name) {
  const b = await loadImage(path.join(BEFORE, `BEFORE_${name}.png`));
  const a = await loadImage(path.join(AFTER, `AFTER_${name}.png`));
  const tw = 960, th = 540;
  const canvas = createCanvas(tw * 2 + 36, th + 96);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0A1220';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#D9B25F';
  ctx.font = '800 30px Manrope';
  ctx.textAlign = 'left';
  ctx.fillText(`DEFECT ${name.slice(0, 3)}  ·  ${name}`, 18, 38);
  ctx.font = '700 22px Manrope';
  ctx.fillStyle = '#C26253';
  ctx.fillText('BEFORE — the audit\u2019s charge', 18, 74);
  ctx.fillStyle = '#3E9C77';
  ctx.fillText('AFTER — the fix on screen', tw + 54, 74);
  ctx.drawImage(b, 18, 86, tw, th);
  ctx.drawImage(a, tw + 54, 86, tw, th);
  ctx.strokeStyle = '#D9B25F';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 86, tw, th);
  ctx.strokeRect(tw + 54, 86, tw, th);
  return canvas;
}

for (const [code, names] of SHOTS) {
  for (const name of names) {
    const canvas = await pairCanvas(name);
    const p = path.join(OUT, `SHEET_${name}.png`);
    fs.writeFileSync(p, canvas.toBuffer('image/png'));
    console.log(`sheet ${path.basename(p)}`);
  }
}
console.log(`done → ${OUT}`);
