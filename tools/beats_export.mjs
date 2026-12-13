// beats_export.mjs — dump the timeline's beats as JSON for the sheet labels.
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
const beats = tl.beats.map((b) => ({
  t0: b.startMs, t1: b.endMs,
  type: String(b.beat.scene.type),
  key: String(b.beat.scene.sceneKey ?? b.beat.scene.type),
}));
fs.writeFileSync('/home/z/my-project/work/f-evidence/beats.json', JSON.stringify(beats));
console.log('beats:', beats.length, 'duration:', (tl.durationMs / 60000).toFixed(1), 'min');
