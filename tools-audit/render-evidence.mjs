/**
 * render-evidence.mjs — the B1..B11 audit evidence harness.
 * Renders named frames at fixed timeline points, with optional zoom crops
 * composited beside the full frame, plus 320px thumbnail-scale renders.
 *
 * Usage:
 *   node tools-audit/render-evidence.mjs --phase before --out evidence/audit/before
 *   node tools-audit/render-evidence.mjs --phase after  --out evidence/audit/after
 */

import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont, loadImage } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.estate-build');

const arg = (name, def = undefined) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};

// ── compile the engine fresh ─────────────────────────────────────────────────
execSync(
  ['node_modules/.bin/tsc', 'src/lib/engine/*.ts',
    '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--strict'].join(' '),
  { stdio: 'inherit', cwd: REPO }
);

for (const [f, family, weight] of [
  ['CormorantGaramond-500.ttf', 'Cormorant Garamond', 500],
  ['CormorantGaramond-600.ttf', 'Cormorant Garamond', 600],
  ['CormorantGaramond-700.ttf', 'Cormorant Garamond', 700],
  ['Manrope-400.ttf', 'Manrope', 400],
  ['Manrope-600.ttf', 'Manrope', 600],
  ['Manrope-700.ttf', 'Manrope', 700],
  ['Manrope-800.ttf', 'Manrope', 800],
]) {
  registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
}
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = [];
  let t = 0;
  for (const w of words) {
    const d = Math.min(650, 180 + w.length * 38);
    out.push({ t: Math.round(t), d: Math.round(d), w });
    t += d + 45;
  }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
const OPTS = {
  captions: 'karaoke',
  channelName: 'The Estate Ledger',
  nextVideoTitle: 'The Trust Nobody Audits · Episode 6',
  watermark: true,
  progressBar: true,
};

const W = 1920, H = 1080;

// ── the evidence shot list ───────────────────────────────────────────────────
const SHOTS = [
  { name: 'B01_pointAt',       at: 55000,  crops: [[60, 250, 1100, 640]] },
  { name: 'B02_walkPhase',     at: 1285890, crops: [[860, 200, 1000, 800]] },
  { name: 'B03_blockTeleport', at: 241460,  crops: [[60, 160, 900, 760]], pair: 241600, pairName: 'B03b' },
  { name: 'B05_noPrinciples',  at: 242240,  crops: [[60, 160, 760, 800]] },
  { name: 'B04_variantClone',  at: 816785,  crops: [[250, 130, 1500, 720]] },
  { name: 'B04b_skepticCast',  at: 1198000, crops: [[60, 130, 1700, 820]] },
  { name: 'B06_farArm',        at: 477109,  crops: [[1020, 240, 700, 620]] },
  { name: 'B07_hands',         at: 477109,  crops: [[780, 330, 900, 560]] },
  { name: 'B08_feet',          at: 1198000, crops: [[330, 740, 1300, 300]] },
  { name: 'B09_face',          at: 55000,   crops: [[260, 90, 500, 380]] },
  { name: 'B10_silhouette',    at: 55000,   crops: [[260, 90, 500, 380]], thumb: true },
  { name: 'B11_chartLabels',   at: 257717,  crops: [[150, 300, 1350, 560]] },
];

const phase = arg('phase', 'before');
const outDir = arg('out', path.join(REPO, 'evidence', 'audit', phase));
fs.mkdirSync(outDir, { recursive: true });

// shots that must be caption-free (the karaoke plate covers the feet)
const NO_CAPTION = new Set(['B08_feet']);

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

function renderAt(tMs, shotName) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0A1220';
  ctx.fillRect(0, 0, W, H);
  drawFrame(ctx, tl, tMs, shotName && NO_CAPTION.has(shotName)
    ? { ...OPTS, captions: 'off' }
    : OPTS);
}

async function main() {
  for (const shot of SHOTS) {
    renderAt(shot.at, shot.name);
    const buf = canvas.toBuffer('image/png');
    fs.writeFileSync(path.join(outDir, `before_${shot.name}.png`.replace('before_', phase === 'after' ? 'after_' : 'before_')), buf);
    fs.writeFileSync(path.join(outDir, `_raw_${shot.name}.png`), buf);

    if (shot.crops) {
      const src = await loadImage(buf);
      for (let ci = 0; ci < shot.crops.length; ci++) {
        const [cx, cy, cw, ch] = shot.crops[ci];
        const z = createCanvas(cw * 2, ch * 2);
        const zc = z.getContext('2d');
        zc.imageSmoothingEnabled = true;
        zc.imageSmoothingQuality = 'high';
        zc.drawImage(src, cx, cy, cw, ch, 0, 0, cw * 2, ch * 2);
        fs.writeFileSync(path.join(outDir, `zoom_${shot.name}_${ci}.png`), z.toBuffer('image/png'));
      }
    }

    if (shot.pair !== undefined) {
      renderAt(shot.pair, shot.pairName);
      fs.writeFileSync(path.join(outDir, `_raw_${shot.pairName}.png`), canvas.toBuffer('image/png'));
    }

    if (shot.thumb) {
      const src = await loadImage(buf);
      const th = createCanvas(320, 180);
      const tc = th.getContext('2d');
      tc.imageSmoothingEnabled = true;
      tc.imageSmoothingQuality = 'high';
      tc.drawImage(src, 0, 0, 320, 180);
      fs.writeFileSync(path.join(outDir, `thumb320_${shot.name}.png`), th.toBuffer('image/png'));
    }
    console.log(`shot ${shot.name} @ ${shot.at}ms done`);
  }
  console.log(`phase ${phase} → ${outDir}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
