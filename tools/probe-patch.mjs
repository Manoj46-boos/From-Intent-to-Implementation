/**
 * probe-patch.mjs — diagnose the desk footwell patch seam: renders the
 * duo scene and samples the walnut surface inside vs outside the patch.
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
execSync(
  ['node_modules/.bin/tsc', 'src/lib/engine/*.ts',
    '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--strict'].join(' '),
  { stdio: 'inherit', cwd: REPO }
);
for (const [f, family, weight] of [
  ['CormorantGaramond-500.ttf', 'Cormorant Garamond', 500],
  ['Manrope-400.ttf', 'Manrope', 400],
  ['Manrope-600.ttf', 'Manrope', 600],
  ['Manrope-700.ttf', 'Manrope', 700],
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
const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
drawFrame(ctx, tl, tl.beats.find((b) => b.beat.scene.sceneKey === 'c6-roles').startMs + 2000, {
  captions: 'karaoke', channelName: 'The Estate Ledger',
  nextVideoTitle: 'x', watermark: true, progressBar: true,
});
const hex = (d) => '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
// the skeptic stands at 0.62W = 1190; his patch spans roughly 1100-1290.
// sample rows across the surface (713-864) and the front face (864-1080)
for (const y of [720, 760, 800, 840, 870, 920, 1000]) {
  const row = [];
  for (const x of [940, 1000, 1060, 1120, 1190, 1260, 1320, 1420, 1520]) {
    row.push(`${x}:${hex(ctx.getImageData(x, y, 1, 1).data)}`);
  }
  console.log(`y=${y}  ${row.join('  ')}`);
}
