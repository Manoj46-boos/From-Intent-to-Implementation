/**
 * frame-dump.mjs — the offline evidence harness.
 *
 * Compiles the engine TS to .estate-build via tsc, renders ONE frame at
 * an absolute ms (or a beat/frac pair) through node-canvas, and saves it
 * as PNG. Companion to the studio render: same engine, same fonts.
 *
 * Usage:
 *   node tools/frame-dump.mjs --at 4200 --out f.png
 *   node tools/frame-dump.mjs --scene statCards --nth 0 --frac 0.55 --out f.png
 *   node tools/frame-dump.mjs --strip 0,3000,6000,... --out-dir evidence/
 *   node tools/frame-dump.mjs --sweep 4000 --out-dir evidence/   (full film)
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

const arg = (name, def = undefined) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const flag = (name) => process.argv.includes(`--${name}`);

// ── compile the engine (fresh if requested) ────────────────────────────────
if (flag('rebuild') || !fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'easing', 'theme', 'stage', 'collision', 'composition', 'effects', 'particles',
    'stickman', 'stickman-v3', 'charts', 'textfx', 'scene-context', 'scene-props',
    'score', 'timeline', 'script-data', 'scenes-host', 'scenes-data', 'scenes-text',
    'scene-registry', 'director',
  ].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(
    ['node_modules/.bin/tsc', ...files,
      '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
      '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--strict'].join(' '),
    { stdio: 'inherit', cwd: REPO }
  );
}

// ── fonts (the same OFL faces the studio bundles) ───────────────────────────
for (const [f, family, weight] of [
  ['CormorantGaramond-500.ttf', 'Cormorant Garamond', 500],
  ['CormorantGaramond-600.ttf', 'Cormorant Garamond', 600],
  ['CormorantGaramond-700.ttf', 'Cormorant Garamond', 700],
  ['Manrope-400.ttf', 'Manrope', 400],
  ['Manrope-600.ttf', 'Manrope', 600],
  ['Manrope-700.ttf', 'Manrope', 700],
  ['Manrope-800.ttf', 'Manrope', 800],
]) {
  const p = path.join(REPO, 'public', 'fonts', f);
  if (fs.existsSync(p)) registerFont(p, { family, weight: String(weight) });
}
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class {
  constructor(w, h) { return createCanvas(w, h); }
};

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
const OPTS = {
  captions: 'karaoke',
  channelName: 'The Estate Ledger',
  nextVideoTitle: 'The Trust Nobody Audits · Episode 6',
  watermark: true,
  progressBar: true,
};

const W = 1920;
const H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

function renderFrame(tMs) {
  collision.resetGuard('frame');
  collision.resetContrastPairs();
  collision.collisionGuard.enabled = true;
  drawFrame(ctx, tl, tMs, OPTS);
  if (flag('guard')) {
    const v = collision.collectViolations();
    if (v.length) {
      for (const vio of v) {
        console.error(
          `GUARD VIOLATION @ ${Math.round(tMs)}ms  ${vio.kind}  ${vio.id}  depth ${vio.depth}px  content[${Math.round(vio.pill.x)},${Math.round(vio.pill.y)},${Math.round(vio.pill.w)}x${Math.round(vio.pill.h)}]`
        );
      }
      process.exitCode = 1;
    }
  }
}

function save(p) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, canvas.toBuffer('image/png'));
  console.log(`saved ${p}`);
}

function beatTime(type, nth = 0, frac = 0.55) {
  const hits = tl.beats.filter((b) => String(b.beat.scene.type) === type);
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) throw new Error(`no beat of type ${type} — available: ${[...new Set(tl.beats.map((x) => String(x.beat.scene.type)))].join(', ')}`);
  return b.startMs + (b.endMs - b.startMs) * frac;
}

// ── modes ───────────────────────────────────────────────────────────────────
if (flag('strip')) {
  // a strip of absolute times → evidence dir
  const times = arg('strip').split(',').map(Number);
  const outDir = arg('out-dir', path.join(REPO, 'evidence'));
  for (const t of times) {
    ctx.clearRect(0, 0, W, H);
    renderFrame(t);
    save(path.join(outDir, `strip-${Math.round(t)}ms.png`));
  }
  console.log(`(timeline: ${(tl.durationMs / 60000).toFixed(1)} min)`);
} else if (flag('sweep')) {
  const step = Number(arg('sweep', 4000));
  const outDir = arg('out-dir', path.join(REPO, 'evidence'));
  const count = Math.floor(tl.durationMs / step);
  console.log(`sweeping ${count} frames at ${step}ms…`);
  for (let i = 0; i < Math.min(count, 240); i++) {
    const t = i * step;
    ctx.clearRect(0, 0, W, H);
    renderFrame(t);
    save(path.join(outDir, `sweep-${String(Math.round(t)).padStart(7, '0')}ms.png`));
    if (i % 20 === 0) process.stdout.write(`  ${Math.round(t / 1000)}s…\n`);
  }
  console.log(`(timeline: ${(tl.durationMs / 60000).toFixed(1)} min)`);
} else {
  const t = flag('at') ? Number(arg('at')) : beatTime(arg('scene', 'host'), Number(arg('nth', 0)), Number(arg('frac', 0.55)));
  renderFrame(t);
  save(arg('out', 'frame.png'));
  console.log(`(timeline: ${(tl.durationMs / 60000).toFixed(1)} min)`);
}
