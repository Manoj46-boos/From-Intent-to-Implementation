// check_head.mjs — print the drawn head/ground positions after the patch.
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.estate-build');
for (const [f, family, weight] of [
  ['CormorantGaramond-600.ttf', 'Cormorant Garamond', '600'],
  ['Manrope-700.ttf', 'Manrope', '700'], ['Manrope-800.ttf', 'Manrope', '800'],
]) {
  const p = path.join(REPO, 'public', 'fonts', f);
  if (fs.existsSync(p)) registerFont(p, { family, weight });
}
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
const { figureHeadRegistry } = require(path.join(BUILD, 'stickman-v3.js'));
const { stageGroundY } = require(path.join(BUILD, 'scenes-host.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => {
  splitSentences(beat.vo).forEach((text, si) => {
    const { words, durMs } = estWords(text);
    manifest.lines[`${ci}-${bi}-${si}`] = { key: 'k', durationMs: durMs, words };
  });
}));
const tl = buildTimeline(manifest, 30);
const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
drawFrame(ctx, tl, 50000, { captions: 'karaoke', channelName: 'x', watermark: true, progressBar: true });
console.log('stageGroundY(1080) =', stageGroundY(1080).toFixed(1), '(before patch: 762.5)');
for (const [tag, h] of figureHeadRegistry) {
  console.log(`head[${tag}] y=${h.y.toFixed(0)} r=${h.r.toFixed(0)} head-top=${(h.y - h.r).toFixed(0)} (${((h.y - h.r) / 1080).toFixed(3)}H)`);
}
