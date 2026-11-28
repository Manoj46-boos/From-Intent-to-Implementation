/**
 * reach-sweep.mjs — (P3.2) THE REACH LAW HARNESS.
 *
 * The Frame Audit, Phase 3.2: "the presenter owns 0.86W→1.0W … The
 * figure stands beside the data and reaches INTO it — never on top of
 * it." An arm is only honest while it is the length the rig gave it:
 * the sweep walks the film end to end and REJECTS any rendered frame
 * where a staged figure's near arm draws longer than the rig's own
 * segments — the stretched 'pole arm' the old cut drew when a contact
 * target sat beyond the shoulder→hand arc (the gapBars push painted a
 * 400px forearm).
 *
 * Two bounds, per staged arm per frame:
 *   forearm:  |hand − elbow| ≤ lowerArm·scale·1.06
 *   total:    |hand − shoulder| ≤ (upperArm + lowerArm)·scale·1.06
 *             + the torso's 30%-spine reach-lean allowance (32·scale)
 *
 * Usage:
 *   node tools/reach-sweep.mjs [--step 2000]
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

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};

// ── compile fresh ────────────────────────────────────────────────────────────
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
const { figureArmRegistry } = require(path.join(BUILD, 'stickman-v3.js'));

const RIG = { upperArm: 45, lowerArm: 41 };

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
const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
const OPTS = {
  captions: 'karaoke',
  channelName: 'The Estate Ledger',
  nextVideoTitle: 'The Trust Nobody Audits · Episode 6',
  watermark: true,
  progressBar: true,
};

const step = Number(arg('step', 2000));
const violations = [];
let frameChecks = 0;
let armFrames = 0;
const count = Math.floor(tl.durationMs / step);
for (let i = 0; i < count; i++) {
  const t = i * step;
  ctx.clearRect(0, 0, W, H);
  drawFrame(ctx, tl, t, OPTS);
  for (const [tag, arm] of figureArmRegistry.entries()) {
    frameChecks++;
    const s = arm.scale ?? 1;
    const foreArm = Math.hypot(arm.hx - arm.ex, arm.hy - arm.ey);
    const total = Math.hypot(arm.hx - arm.sx, arm.hy - arm.sy);
    const foreMax = RIG.lowerArm * s * 1.06;
    const totalMax = (RIG.upperArm + RIG.lowerArm) * s * 1.06 + 32 * s;
    if (foreArm > foreMax) {
      violations.push(`FRAME ${Math.round(t)}ms "${tag}": forearm ${Math.round(foreArm)}px > ${Math.round(foreMax)}px (pole arm)`);
    }
    if (total > totalMax) {
      violations.push(`FRAME ${Math.round(t)}ms "${tag}": reach ${Math.round(total)}px > ${Math.round(totalMax)}px (beyond the arc)`);
    }
  }
  if (figureArmRegistry.size) armFrames++;
  figureArmRegistry.clear();
  if (i % 60 === 0) process.stdout.write(`  swept ${Math.round(t / 1000)}s / ${Math.round(tl.durationMs / 1000)}s\n`);
}
console.log(`film sweep: ${count} frames, ${frameChecks} staged arms checked (${armFrames} frames carried arms)`);

if (violations.length) {
  console.error(`\nREACH LAW VIOLATIONS (${violations.length}):`);
  for (const v of violations.slice(0, 40)) console.error('  ' + v);
  process.exit(1);
}
console.log('\nREACH LAW: PASS — every arm draws at its own length; the hand reaches INTO the data, never teleports onto it.');
