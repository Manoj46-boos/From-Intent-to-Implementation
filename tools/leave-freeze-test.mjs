/**
 * leave-freeze-test.mjs — (A10) the engine-level canvas-survival test.
 *
 * The film's original death: the duoCounsel leave walk handed the
 * footwell blit off-canvas coordinates and the shared node-canvas
 * context silently stopped accepting draws — every later frame froze.
 * The kaggle harness quarantined it with one fresh canvas per frame.
 *
 * This test renders frames IN SEQUENCE ON ONE SHARED CANVAS across the
 * leave walk (beat c6-leave), then renders a LATE frame on the same
 * canvas and diffs it against a fresh-canvas render of the same time.
 * PASS = the buffers are identical (the engine survives its own walk).
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.estate-build');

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

// find the duoCounsel leave beat
const leave = tl.beats.find((b) => String(b.beat.scene.type) === 'duoCounsel'
  && String(b.beat.scene.mode ?? b.beat.scene.sceneKey ?? '').includes('leave'));
const leaveBeat = leave ?? tl.beats.filter((b) => String(b.beat.scene.type) === 'duoCounsel').slice(-1)[0];
console.log(`leave beat: ${Math.round(leaveBeat.startMs)}-${Math.round(leaveBeat.endMs)}ms`);

const W = 1280, H = 720;
const shared = createCanvas(W, H);
const sctx = shared.getContext('2d');

// walk the beat in 200ms steps ON THE SHARED CANVAS
for (let t = leaveBeat.startMs; t <= leaveBeat.endMs; t += 200) {
  sctx.clearRect(0, 0, W, H);
  drawFrame(sctx, tl, t, OPTS);
}
// +2s past the walk's end — the frame the old engine froze on
const probeT = leaveBeat.endMs + 2000;
sctx.clearRect(0, 0, W, H);
drawFrame(sctx, tl, probeT, OPTS);
const sharedBuf = shared.toBuffer('image/png');

// the same frame on a FRESH canvas
const fresh = createCanvas(W, H);
const fctx = fresh.getContext('2d');
drawFrame(fctx, tl, probeT, OPTS);
const freshBuf = fresh.toBuffer('image/png');

const a = sharedBuf, b = freshBuf;
let diff = 0;
for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) diff++;
const pct = (100 * diff / Math.min(a.length, b.length)).toFixed(4);
const pass = diff === 0;
console.log(`shared-canvas render vs fresh render: ${diff} differing bytes (${pct}%)`);
fs.mkdirSync(path.join(REPO, 'evidence', 'after'), { recursive: true });
fs.writeFileSync(path.join(REPO, 'evidence', 'after', 'A10-freeze-test-late-frame.png'), sharedBuf);
console.log(pass ? 'A10 PASS — the shared canvas survives the leave walk' : 'A10 FAIL — the canvas diverges after the leave walk');
process.exitCode = pass ? 0 : 1;
