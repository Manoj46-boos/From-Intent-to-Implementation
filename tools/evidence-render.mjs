/**
 * evidence-render.mjs — BEFORE/AFTER evidence renderer for the estate-ledger review.
 *
 * Renders the exact frame (or clip) each rubric check is judged on, named
 *   <VARIANT>_<ID>_<scene>.png / .mp4
 * into the evidence directory, so a reviewer can compare pairs 1:1.
 *
 * Usage:
 *   node tools/evidence-render.mjs --variant BEFORE --out-dir evidence/rubric --only F1,F2
 *   node tools/evidence-render.mjs --variant AFTER  --out-dir evidence/rubric
 *   node tools/evidence-render.mjs --clip F9 --scene host --nth 0 --from 68000 --to 69000 \
 *        --variant BEFORE --out-dir evidence/rubric
 *   node tools/evidence-render.mjs --scan 8 1 --step 500 --out-dir /tmp/scan   (caption hunt)
 */

import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.estate-build');

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  console.error('no build — run frame-dump once first');
  process.exit(1);
}
for (const [f, family, weight] of [
  ['CormorantGaramond-500.ttf', 'Cormorant Garamond', 500],
  ['CormorantGaramond-600.ttf', 'Cormorant Garamond', 600],
  ['CormorantGaramond-700.ttf', 'Cormorant Garamond', 700],
  ['Manrope-400.ttf', 'Manrope', 400],
  ['Manrope-600.ttf', 'Manrope', 600],
  ['Manrope-700.ttf', 'Manrope', 700],
  ['Manrope-800.ttf', 'Manrope', 800],
  ['NotoSansSC-proverb-subset.ttf', 'Noto Sans SC', 400],
]) {
  const p = path.join(REPO, 'public', 'fonts', f);
  if (fs.existsSync(p)) registerFont(p, { family, weight: String(weight) });
}
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
const collision = require(path.join(BUILD, 'collision.js'));

const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const words = text.split(/\s+/).filter(Boolean);
      let t = 0; const out = [];
      for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: Math.round(t), words: out };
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
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes(`--${n}`);

function beatTime(type, nth = 0, frac = 0.55) {
  const hits = tl.beats.filter((b) => String(b.beat.scene.type) === type);
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) throw new Error(`no beat of type ${type}`);
  return b.startMs + (b.endMs - b.startMs) * frac;
}
function beatSpan(type, nth = 0) {
  const hits = tl.beats.filter((b) => String(b.beat.scene.type) === type);
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) throw new Error(`no beat of type ${type}`);
  return [b.startMs, b.endMs];
}

function renderFrame(tMs, opts = OPTS) {
  collision.resetGuard('frame');
  collision.resetContrastPairs();
  collision.collisionGuard.enabled = true;
  drawFrame(ctx, tl, tMs, opts);
}

function save(p) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, canvas.toBuffer('image/png'));
  console.log(`saved ${p}`);
}

// ── the rubric check table: id → [sceneType, nth, frac] ─────────────────────
const CHECKS = {
  // rig (2.1)
  F1: ['duoCounsel', 0, 0.50],
  F2: ['host', 0, 0.50],
  F3: ['ruleCards', 0, 0.60],
  F4: ['duoCounsel', 0, 0.50],
  F5: ['duoCounsel', 0, 0.50],
  F6: ['commentPrompt', 0, 0.62],
  F6b: ['wealthRiver', 0, 0.35],
  F7: ['auditCard', 1, 0.50],
  F8: ['statCards', 4, 0.40],
  // scene-level (2.2)
  SA: ['portraitWall', 0, 0.60],
  SC: ['proverbRow', 0, 0.50],
  SD: ['statCards', 0, 0.62],
  SE: ['citeCollapse', 0, 0.78],
  SF: ['treeCollapse', 0, 0.50],
  SG: ['treeCollapse', 0, 0.58],
  SH: ['failureBars', 0, 0.45],
  SI: ['failureBars', 0, 0.35],
  SJ: ['contrastColumns', 0, 0.50],
  SK: ['readinessSplit', 0, 0.55],
  SL: ['wealthRiver', 0, 0.55],
  SM: ['wealthRiver', 0, 0.35],
  SN: ['wealthRiver', 0, 0.45],
  SP: ['duoCounsel', 0, 0.30],
  SQ: ['bigText', 3, 0.50],
  SR: ['caseTimeline', 0, 0.50],
  ST: ['threeCircle', 0, 0.50],
  SU: ['constitutionDoc', 0, 0.50],
  SV: ['ruleCards', 0, 0.30],
  SW: ['ruleCards', 0, 0.85],
  SX: ['purposeSentence', 0, 0.50],
  SY: ['heirsLadder', 0, 0.50],
  SZ: ['wiringGap', 0, 0.50],
  SAA: ['decisionMatrix', 0, 0.50],
  SAB: ['tailChart', 0, 0.55],
  SAC: ['auditCard', 1, 0.75],
  SAD: ['commentPrompt', 0, 0.62],
  SAE: ['endScreen', 0, 0.50],
  // text/chrome (2.3)
  T3: ['auditCard', 2, 0.62],
  T4: ['auditCard', 1, 0.40],
  T5: ['auditCard', 1, 0.50],
};

const variant = arg('variant', 'BEFORE');
const outDir = arg('out-dir', path.join(REPO, 'evidence', 'rubric'));
const only = arg('only') ? arg('only').split(',') : null;

if (flag('clip')) {
  const id = arg('clip');
  const [sc, nth] = [arg('scene'), Number(arg('nth', 0))];
  const from = Number(arg('from')), to = Number(arg('to'));
  const fps = Number(arg('fps', 30));
  const dir = path.join(outDir, `${variant}_${id}_${sc}`);
  fs.mkdirSync(dir, { recursive: true });
  const frames = [];
  for (let t = from, i = 0; t <= to; t += 1000 / fps, i++) {
    renderFrame(t);
    const p = path.join(dir, `f${String(i).padStart(3, '0')}.png`);
    fs.writeFileSync(p, canvas.toBuffer('image/png'));
    frames.push(p);
  }
  const mp4 = path.join(outDir, `${variant}_${id}_${sc}.mp4`);
  execSync(`ffmpeg -y -loglevel error -framerate ${fps} -i "${dir}/f%03d.png" -c:v libx264 -pix_fmt yuv420p -crf 20 "${mp4}"`, { stdio: 'inherit' });
  console.log(`saved ${mp4} (${frames.length} frames)`);
  process.exit(0);
}

if (flag('scan')) {
  const [ci, bi] = arg('scan').split('-').map(Number);
  const step = Number(arg('step', 500));
  const b = tl.beats.find((x) => x.chapter === ci && x.beatIndex === bi);
  console.log(`scan ch${ci} b${bi} ${b.startMs}..${b.endMs}`);
  for (let t = b.startMs; t < b.endMs; t += step) {
    renderFrame(t);
    save(path.join(outDir, `scan_${variant}_${arg('scan')}_${String(Math.round(t)).padStart(7, '0')}.png`));
  }
  process.exit(0);
}

for (const [id, [type, nth, frac]] of Object.entries(CHECKS)) {
  if (only && !only.includes(id)) continue;
  try {
    renderFrame(beatTime(type, nth, frac));
    save(path.join(outDir, `${variant}_${id}_${type}.png`));
  } catch (e) {
    console.error(`${id} FAILED: ${e.message}`);
  }
}
console.log('done', variant);
