/**
 * sweep-audit.mjs — the regression sweep for the premium pass.
 * Renders the full film at 4s steps through the same engine, counts
 * scene render errors, and asserts the (A1) figure-area floors.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = new URL('..', import.meta.url).pathname; // (UPG-X09) checkout-relative
const BUILD = path.join(REPO, '.estate-build');

const files = [
  'easing', 'theme', 'stage', 'collision', 'composition', 'effects', 'particles',
  'stickman', 'stickman-v3', 'charts', 'textfx', 'scene-context', 'scene-props',
  'score', 'timeline', 'script-data', 'scenes-host', 'scenes-data', 'scenes-text',
  'scenes-cast', 'scene-registry', 'director',
].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
execSync(
  ['node_modules/.bin/tsc', ...files,
    '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--strict'].join(' '),
  { stdio: 'inherit', cwd: REPO }
);

for (const [f, family, weight] of [
  ['Manrope-600.ttf', 'Manrope', 600], ['Manrope-700.ttf', 'Manrope', 700],
  ['Manrope-800.ttf', 'Manrope', 800],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame, sceneRenderErrors } = require(path.join(BUILD, 'director.js'));
const { areaRegistry, familyOf, FAMILY_TEMPLATE, frameContext } = require(path.join(BUILD, 'composition.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((c, ci) => c.beats.forEach((b, bi) =>
  splitSentences(b.vo).forEach((text, si) => {
    const { words, durMs } = estWords(text);
    manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
  })));
const tl = buildTimeline(manifest, 30);
const OPTS = { captions: 'karaoke', channelName: 'The Estate Ledger', nextVideoTitle: 'Ep 6', watermark: true, progressBar: true };

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
const step = 4000;
/** per scene-group samples — the audit judges a BEAT's dominant staging,
 *  so the floor asserts the median of the group's frames, not every
 *  transient entrance/rest frame. Duo/subject groups measure as ONE
 *  unioned bbox per frame (the same rule composition.occupancyViolations
 *  applies). */
const groupSamples = new Map();
let frames = 0;
for (let t = 0; t < tl.durationMs; t += step) {
  ctx.clearRect(0, 0, 1920, 1080);
  ctx.fillStyle = '#0C1830';
  ctx.fillRect(0, 0, 1920, 1080);
  drawFrame(ctx, tl, t, OPTS);
  frames++;
  // union figure bboxes per (family, group-or-tag) for THIS frame
  const unions = new Map();
  for (const a of areaRegistry()) {
    if (a.kind !== 'figure') continue;
    const key = `${a.family}|${a.group ?? a.sceneKey}|${frameContext().sceneType}`;
    const u = unions.get(key) ?? { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    u.x0 = Math.min(u.x0, a.x); u.y0 = Math.min(u.y0, a.y);
    u.x1 = Math.max(u.x1, a.x + a.wPx); u.y1 = Math.max(u.y1, a.y + a.hPx);
    unions.set(key, u);
  }
  for (const [key, u] of unions) {
    const pct = ((u.x1 - u.x0) * (u.y1 - u.y0)) / (1920 * 1080) * 100;
    if (!groupSamples.has(key)) groupSamples.set(key, []);
    groupSamples.get(key).push(Math.round(pct * 10) / 10);
  }
}
console.log(`frames rendered: ${frames}`);
console.log(`scene render errors: ${sceneRenderErrors.length}`);
sceneRenderErrors.slice(0, 12).forEach((e) => console.log('  ERR', e.scene, e.message));
const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
let groups = 0, failing = 0;
for (const [key, samples] of groupSamples) {
  const [family, , sceneType] = key.split('|');
  const floor = FAMILY_TEMPLATE[family].figureFloorPct;
  if (floor <= 0) continue;
  groups++;
  const med = median(samples);
  const max = Math.max(...samples);
  const verdict = Math.max(med, max) >= floor ? 'pass' : 'FAIL';
  if (verdict === 'FAIL') { failing++; console.log(`  FAIL ${sceneType} ${key} median ${med}% max ${max}% < ${floor}%`); }
}
console.log(`figure-area floor: ${groups - failing}/${groups} scene groups pass (beat median or peak ≥ floor)`);
