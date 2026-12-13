/**
 * render-evidence.mjs — the BEFORE/AFTER evidence harness.
 *
 * Renders the audit's cited frames through the SAME engine the studio
 * uses (frame-dump path), names each file by fix-id + scene + timestamp,
 * and prints the registered figure-area % per frame so the staging floors
 * are measurable, not asserted.
 *
 * Usage: node tools/render-evidence.mjs --fix-dir before|after --out-dir <dir>
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = new URL('..', import.meta.url).pathname; // (UPG-X09) checkout-relative, not a sandbox absolute path
const BUILD = path.join(REPO, '.estate-build');

const arg = (name, def = undefined) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};

// ── compile the engine fresh every run (evidence must match source) ─────────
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
const { areaRegistry } = require(path.join(BUILD, 'composition.js'));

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

// ── the evidence shot list (fix-id, scene, absolute ms, note) ────────────────
const SHOTS = [
  ['A1_A3_data-presenter-scale_failureBars', 268000, '4:28 — the 4:08-4:48 data beat, presenter rig 1.9'],
  ['A1_A3_data-presenter-scale_constitutionDoc', 940000, '15:40 — the 15:16-16:01 data beat, presenter rig 1.7'],
  ['A2_citation-chain-reach_citeCollapse', 165000, '2:45 — the citation chain, arm toward rows 400-600px away'],
  ['A2_GUCCI-chain-reach_caseTimeline', 575000, '9:35 — GUCCI case file, hand parks off the rows'],
  ['A2_PRITZKER-chain-reach_caseTimeline', 740000, '12:20 — Pritzker case file, hand parks off the rows'],
  ['A4_cold-open-ancestors_portraitWall', 6000, '0:06 — cold open, walk done, hand engages the wall'],
  ['A5_124T-staging_wealthRiver', 430000, '7:10 — the $124T hero, figure + kicker collisions'],
  ['A6_caption-covers-head_duoCounsel-defer', 480000, '8:00 — duo defer, caption card over the host head'],
  ['A7_stamp-on-thighs_reckoning', 795000, '13:15 — synthesis stamp on the figure'],
  ['A8_B1-B5_host-figure-build_host', 55000, '0:55 — host beat: hover pointAt + full-res figure build'],
  ['B7_walk-secondary-motion_portraitWall', 1400, '0:01.4 — mid-stride on the cold open walk'],
  ['B8_duo-casting_duoCounsel-roles', 1210000, '20:10 — duo roles: skeptic vs principal casting'],
];

const W = 1920;
const H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const outDir = arg('out-dir', path.join(REPO, 'evidence', arg('fix-dir', 'before')));
fs.mkdirSync(outDir, { recursive: true });

const report = [];
for (const [name, tMs, note] of SHOTS) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0C1830';
  ctx.fillRect(0, 0, W, H);
  drawFrame(ctx, tl, tMs, OPTS);
  const file = path.join(outDir, `${arg('fix-dir', 'before').toUpperCase()}_${name}.png`);
  fs.writeFileSync(file, canvas.toBuffer('image/png'));
  const figs = areaRegistry().filter((a) => a.kind === 'figure');
  report.push({
    name, tMs, note,
    figures: figs.map((f) => ({ label: f.label, pct: f.pctArea, x: f.x, y: f.y, w: f.wPx, h: f.hPx })),
  });
  console.log(`saved ${path.basename(file)}  figures: ${figs.map((f) => `${f.label}=${f.pctArea}%@(${f.x},${f.y})`).join(', ') || 'none'}`);
}
fs.writeFileSync(path.join(outDir, '_area-report.json'), JSON.stringify(report, null, 2));
console.log(`(timeline: ${(tl.durationMs / 60000).toFixed(1)} min) → ${outDir}`);
