/**
 * build-sheets-p01.mjs — one side-by-side sheet per Phase 0/1 fix:
 * BEFORE | AFTER with the fix code as the title. Reads
 * evidence/auditP/{before,after}.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createCanvas, registerFont, loadImage } from 'canvas';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BEFORE = path.join(REPO, 'evidence', 'auditP', 'before');
const AFTER = path.join(REPO, 'evidence', 'auditP', 'after');
const OUT = path.join(REPO, 'evidence', 'auditP', 'sheets');
fs.mkdirSync(OUT, { recursive: true });

for (const [f, family, weight] of [
  ['Manrope-700.ttf', 'Manrope', 700],
  ['Manrope-800.ttf', 'Manrope', 800],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });

const SHOTS = [
  ['P01_elbowLaw', 'P0.1 — the elbow law: the forearm RISES to the hand, bend capped at 130° (sweep: tools/elbow-sweep.mjs)'],
  ['P02_handMitt', 'P0.2 — the hand built off the wrist: trapezoid mitt at wrist × 1.15, finger lines, thumb nub, wedge ≤ 0.8 × headRX'],
  ['P03_faceV2', 'P0.3 — face v2: temples end at the ear arc, mouth caps at 0.5 / 0.6 alpha, pupils centered, brows +20%'],
  ['P04_proportions', 'P0.4 — the proportion pass: head × 0.85 adult skull, shoulders +12%, tailored throat'],
  ['P05_lapelPocket', 'P0.5 — filled notch lapel + the pocket square seated in a welt at 60% width, tilt ≤ 8°'],
  ['P06_deskLaw_host', 'P0.6 — the desk law (a): the presenter at the far edge, feet hidden BY the desk, hands on the gold edge'],
  ['P06b_deskLaw_duo', 'P0.6 — the desk law in the duo: both figures behind the walnut, the document on the plane'],
  ['P06c_deskLaw_skeptic', 'P0.6 — the desk law with the skeptic: no more figure-on-desk staging'],
  ['P11_cane', 'P1.1 — the Principal\u2019s gold-headed cane, planted, weight on the cadence clock'],
  ['P11_satchel', 'P1.1 — the Skeptic\u2019s ledger satchel: strap + brass clasp'],
  ['P11_tube', 'P1.1 — the Heir\u2019s document tube: gold caps'],
  ['P12_tailoring', 'P1.2 — the tailored coat: filled lapel, cuff hairlines at both wrists, hem step, under-arm wedges'],
  ['P13_contactRim', 'P1.3 — the contact rim: 3px dark junction + a 5%-brighter rim where the hand meets its object'],
  ['P14_portraits', 'P1.4 — the portraits: one gold accessory per ancestor, engraved lineage plates'],
];

async function pairCanvas(name, title) {
  // prefer the anchored ZOOM crop when it exists (detail fixes read at
  // 2×); the full frame stays the fallback (layout fixes)
  const zb = path.join(BEFORE, `BEFORE_${name}_zoom.png`);
  const za = path.join(AFTER, `AFTER_${name}_zoom.png`);
  const b = await loadImage(fs.existsSync(zb) ? zb : path.join(BEFORE, `BEFORE_${name}.png`));
  const a = await loadImage(fs.existsSync(za) ? za : path.join(AFTER, `AFTER_${name}.png`));
  const tw = 940, th = Math.round(540 * (b.height / b.width));
  const canvas = createCanvas(tw * 2 + 36, th + 110);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0A1220';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const dot = name.indexOf('_');
  ctx.fillStyle = '#D9B25F';
  ctx.font = '800 30px Manrope';
  ctx.textAlign = 'left';
  ctx.fillText(`FIX ${name.slice(0, dot > 0 ? dot + 3 : 3)}  ·  ${title}`, 18, 40, tw * 2 + 10);
  ctx.font = '700 22px Manrope';
  ctx.fillStyle = '#C26253';
  ctx.fillText('BEFORE', 18, 78);
  ctx.fillStyle = '#3E9C77';
  ctx.fillText('AFTER', tw + 54, 78);
  ctx.drawImage(b, 18, 90, tw, th);
  ctx.drawImage(a, tw + 54, 90, tw, th);
  ctx.strokeStyle = '#D9B25F';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 90, tw, th);
  ctx.strokeRect(tw + 54, 90, tw, th);
  return canvas;
}

for (const [name, title] of SHOTS) {
  try {
    const canvas = await pairCanvas(name, title);
    const p = path.join(OUT, `SHEET_${name}.png`);
    fs.writeFileSync(p, canvas.toBuffer('image/png'));
    console.log(`sheet ${p}`);
  } catch (e) {
    console.error(`SKIP ${name}: ${e.message}`);
  }
}
console.log('done');
