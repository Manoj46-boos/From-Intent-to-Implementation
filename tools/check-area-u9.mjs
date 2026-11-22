/**
 * check-area-u9.mjs — the U9 occupancy verification.
 * Sweeps every data/statement beat that stages the presenter at several
 * fractions and reports AREA_FLOORS violations (figure + hero floors).
 */
import path from 'node:path';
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
  ['CormorantGaramond-600.ttf', 'Cormorant Garamond', 600],
  ['Manrope-600.ttf', 'Manrope', 600],
  ['Manrope-800.ttf', 'Manrope', 800],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
const { occupancyViolations, areaRegistry } = require(path.join(BUILD, 'composition.js'));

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
const OPTS = { captions: 'off', channelName: 'The Estate Ledger', nextVideoTitle: '', watermark: false, progressBar: false, guard: true };

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

const FRACS = [0.25, 0.45, 0.65, 0.85];
const violations = [];
const samples = [];
for (const b of tl.beats) {
  const type = String(b.beat.scene.type);
  for (const f of FRACS) {
    const t = Math.round(b.startMs + (b.endMs - b.startMs) * f);
    ctx.clearRect(0, 0, W, H);
    drawFrame(ctx, tl, t, OPTS);
    const regs = areaRegistry().filter((r) => r.kind === 'figure');
    for (const r of regs) samples.push({ type, t, label: r.label, pct: r.pctArea });
    for (const v of occupancyViolations()) violations.push({ type, t, ...v });
  }
}
// report the worst figure sample per scene type
const worst = new Map();
for (const s of samples) {
  const k = `${s.type}:${s.label}`;
  if (!worst.has(k) || worst.get(k).pct < s.pct) worst.set(k, s);
}
console.log('── figure area samples (max per type:label) ──');
for (const [k, s] of [...worst.entries()].sort((a, b) => a[1].pct - b[1].pct)) {
  console.log(`${s.pct.toFixed(1).padStart(6)}%  ${k}`);
}
console.log(`\nviolations: ${violations.length}`);
for (const v of violations.slice(0, 24)) console.log(`  ${v.type} @${v.t} ${v.label}: ${v.reason}`);
