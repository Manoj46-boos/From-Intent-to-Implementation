// strip_render.mjs — render consecutive frames for motion inspection.
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.estate-build');

for (const [f, family, weight] of [
  ['CormorantGaramond-600.ttf', 'Cormorant Garamond', '600'],
  ['Manrope-700.ttf', 'Manrope', '700'],
  ['Manrope-800.ttf', 'Manrope', '800'],
  ['NotoSansSC-proverb-subset.ttf', 'Noto Sans SC', '400'],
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
const collision = require(path.join(BUILD, 'collision.js'));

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
const OPTS = { captions: 'karaoke', channelName: 'The Estate Ledger', nextVideoTitle: 'x', watermark: true, progressBar: true };

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

function render(tMs, out) {
  collision.resetGuard('frame');
  collision.resetContrastPairs();
  drawFrame(ctx, tl, tMs, OPTS);
  fs.writeFileSync(out, canvas.toBuffer('image/png'));
}

// strip A: host c1-host walk-in (beat starts ~129146ms)
const A0 = 129250, ASTEP = 250, AN = 10;
for (let i = 0; i < AN; i++) render(A0 + i * ASTEP, `/home/z/my-project/work/f-evidence/stripA-${String(i).padStart(2, '0')}.png`);
// strip B: duoCounsel defer hand-off (beat starts ~456163ms per beats.json? use 456500)
const B0 = 456500, BSTEP = 250, BN = 10;
for (let i = 0; i < BN; i++) render(B0 + i * BSTEP, `/home/z/my-project/work/f-evidence/stripB-${String(i).padStart(2, '0')}.png`);
console.log('strips done');
