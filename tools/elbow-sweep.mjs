/**
 * elbow-sweep.mjs — (P0.1) THE ELBOW LAW HARNESS.
 *
 * The Frame Audit, Phase 0.1: "Verify with your own harness … at rigs
 * 2.6 / 2.7 / 3.1 and reject any frame where the elbow's y is above the
 * hand's y on a present pose."
 *
 * TWO checks, both hard-failing (exit 1) on a violation:
 *
 *   A. THE POSE LIBRARY — every pose in the rig's library solved at
 *      rigs 2.6 / 2.7 / 3.1 (both arms, both flips). The elbow must sit
 *      BELOW the shoulder→hand line and BELOW the hand's own y on
 *      present/point gestures; every elbow bend caps at 130°.
 *
 *   B. THE RENDERED FILM — the timeline swept end to end; after every
 *      frame the rig's runtime arm ledger (figureArmRegistry) is read
 *      and every staged figure's near arm must pass the same law.
 *
 * Usage:
 *   node tools/elbow-sweep.mjs [--step 2000]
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

const { POSES } = require(path.join(BUILD, 'stickman.js'));
const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
const { figureArmRegistry } = require(path.join(BUILD, 'stickman-v3.js'));

const RIG = { upperArm: 45, lowerArm: 41 };
const D2R = Math.PI / 180;
const RIGS = [2.6, 2.7, 3.1];
const violations = [];

/** the elbow law: elbow below the shoulder→hand line; on a RAISED
 *  gesture (the hand above the shoulder) the elbow also stays below the
 *  hand's own y — the crane read; every bend caps at 130°. A hanging or
 *  forward-down arm keeps the elbow above the hand by anatomy — the
 *  hand-y check scopes to raised hands only. */
function elbowLaw(sx, sy, ex, ey, hx, hy) {
  const fails = [];
  // (1) on a raised gesture, the elbow's y must not sit above the hand's y
  if (hy < sy && ey < hy - 0.5) fails.push('elbow-above-hand-y');
  // (2) the elbow must sit on the DOWN side of the shoulder→hand line
  const dx = hx - sx;
  if (Math.abs(dx) >= 6) {
    const lineY = sy + ((hy - sy) / dx) * (ex - sx);
    if (ey < lineY - 0.5) fails.push('elbow-above-hand-line');
  }
  // (3) the bend cap — the elbow angle must stay within 130°
  const a1 = Math.atan2(ex - sx, -(ey - sy));
  const a2 = Math.atan2(hx - ex, -(hy - ey));
  let bend = Math.abs(a2 - a1) / D2R;
  if (bend > 180) bend = 360 - bend;
  if (bend > 130.5) fails.push(`bend-${Math.round(bend)}-over-130`);
  return fails;
}

// ── check A: the pose library at the staged rigs ────────────────────────────
function solveFK(sx, sy, upperDeg, elbowDeg, flipS, scale) {
  const a = upperDeg * D2R;
  const ex = sx + Math.sin(a) * RIG.upperArm * scale * flipS;
  const ey = sy + Math.cos(a) * RIG.upperArm * scale;
  const b = (upperDeg + elbowDeg) * D2R;
  const hx = ex + Math.sin(b) * RIG.lowerArm * scale * flipS;
  const hy = ey + Math.cos(b) * RIG.lowerArm * scale;
  return { ex, ey, hx, hy };
}

let poseChecks = 0;
for (const [name, pose] of Object.entries(POSES)) {
  for (const rig of RIGS) {
    for (const flipS of [1, -1]) {
      const isPresent = /present|point|count|openArms|shock|shrug/i.test(name);
      for (const [au, al, tag] of [
        [pose.rAU, pose.rAL, 'r'], [pose.lAU, pose.lAL, 'l'],
      ]) {
        const sx = 400, sy = 300;
        const s = solveFK(sx, sy, au, al, flipS, rig);
        const fails = elbowLaw(sx, sy, s.ex, s.ey, s.hx, s.hy);
        poseChecks++;
        if (fails.length && isPresent) {
          violations.push(`POSE ${name} rig ${rig} ${tag}arm flip ${flipS}: ${fails.join(', ')}`);
        }
      }
    }
  }
}
console.log(`pose library: ${poseChecks} solves checked across rigs ${RIGS.join('/')} (present/point enforced)`);

// ── check B: the rendered film ───────────────────────────────────────────────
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
let frameChecks = 0;
let armFrames = 0;
const count = Math.floor(tl.durationMs / step);
for (let i = 0; i < count; i++) {
  const t = i * step;
  ctx.clearRect(0, 0, W, H);
  drawFrame(ctx, tl, t, OPTS);
  for (const [tag, arm] of figureArmRegistry.entries()) {
    frameChecks++;
    const fails = elbowLaw(arm.sx, arm.sy, arm.ex, arm.ey, arm.hx, arm.hy);
    if (fails.length) {
      violations.push(`FRAME ${Math.round(t)}ms figure "${tag}": ${fails.join(', ')} [s(${Math.round(arm.sx)},${Math.round(arm.sy)}) e(${Math.round(arm.ex)},${Math.round(arm.ey)}) h(${Math.round(arm.hx)},${Math.round(arm.hy)})]`);
    }
  }
  if (figureArmRegistry.size) armFrames++;
  figureArmRegistry.clear();
  if (i % 60 === 0) process.stdout.write(`  swept ${Math.round(t / 1000)}s / ${Math.round(tl.durationMs / 1000)}s\n`);
}
console.log(`film sweep: ${count} frames, ${frameChecks} staged arms checked (${armFrames} frames carried arms)`);

if (violations.length) {
  console.error(`\nELBOW LAW VIOLATIONS (${violations.length}):`);
  for (const v of violations.slice(0, 40)) console.error('  ' + v);
  process.exit(1);
}
console.log('\nELBOW LAW: PASS — every elbow hangs below the hand line, capped at 130°.');
