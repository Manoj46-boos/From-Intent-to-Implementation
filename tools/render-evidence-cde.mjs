/**
 * render-evidence-cde.mjs — the C/D/E evidence harness.
 *
 * Renders the C-domain (composition/light), D-domain (pace/motion) and
 * E-domain (detail/credibility) audit frames through the SAME engine the
 * studio uses, names each file by fix-id + scene + timestamp, and writes
 * a metrics ledger (mean luminance, lit fraction, figure bboxes, caption
 * pill rect, camera scale) so every verdict is measured, not asserted.
 *
 * Usage: node tools/render-evidence-cde.mjs --fix-dir before|after --out-dir <dir>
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

// ── compile the engine fresh every run (evidence must match source) ─────────
const files = [
  'easing', 'theme', 'stage', 'collision', 'composition', 'effects', 'particles',
  'stickman', 'stickman-v3', 'charts', 'textfx', 'scene-context', 'scene-props',
  'narration', 'score', 'timeline', 'script-data', 'scenes-host', 'scenes-data',
  'scenes-text', 'scenes-cast', 'scene-registry', 'director',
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
const { guardRects } = require(path.join(BUILD, 'collision.js'));
const { camState } = require(path.join(BUILD, 'effects.js'));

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
  nextVideoTitle: 'The Trust Nobody Audits \u00b7 Episode 6',
  watermark: true,
  progressBar: true,
};

// ── the evidence shot list (fix-id, scene, absolute ms, note) ────────────────
const SHOTS = [
  ['C1_caption-band_host', 55000, '0:55 host — feet vs the karaoke pill band'],
  ['C1_caption-band_duoCounsel', 480000, '8:00 duo defer — ground 0.86H under the pill'],
  ['C2_dead-frame_frame0', 0, 'frame 0 — the hover-preview surface'],
  ['C2_dead-frame_stampCard', 186500, '3:06.5 stampCard opening'],
  ['C2_dead-frame_quoteCard', 703500, '11:43.5 quoteCard (Odysseus)'],
  ['C2_dead-frame_host-start', 396500, '6:36.5 host beat start'],
  ['C3_luminance_host', 58000, '0:58 host — mean luminance sample'],
  ['C3_luminance_data', 268000, '4:28 failureBars — mean luminance sample'],
  ['C4_room-architecture_data', 950000, '15:50 constitution — colonnade visibility'],
  ['C5_dialogue-staging_roles', 1210000, '20:10 duo roles — speaker cues/tails'],
  ['C5_dialogue-staging_speed', 1370000, '22:50 duo speed — speaker cues/tails'],
  ['C6_crop_decisionMatrix', 1030000, '17:10 decision matrix presenter bbox'],
  ['C6_crop_decisionMatrix-late', 1065000, '17:45 decision matrix presenter bbox'],
  ['C6_crop_constitution', 940000, '15:40 constitution presenter bbox'],
  ['C7_kicker-contrast', 30000, '0:30 cold open meter kicker (also E1 typo)'],
  ['D1_holds_auditCard', 1480000, '24:40 audit card mid-hold'],
  ['D1_holds_auditCard-late', 1515000, '25:15 audit card late-hold (diff pair)'],
  ['D1_holds_heirsLadder', 1255000, '20:55 ladder mid-hold'],
  ['D1_holds_GUCCI', 575000, '9:35 GUCCI case timeline mid-hold'],
  ['D2_flat-window_host', 400000, '6:40 flat-window sample'],
  ['D3_reveals-narration_statCards', 110000, '1:50 claim cards vs narration'],
  ['D3_reveals-narration_ladder', 1258000, '20:58 ladder rungs vs narration'],
  ['D4_idle-motion', 60500, '1:00.5 host idle (diff pair with +300ms)'],
  ['D4_idle-motion-plus', 63500, '1:03.5 host idle +300ms'],
  ['D5_camera_early', 560000, '9:20 GUCCI group early (camera scale)'],
  ['D5_camera_late', 590000, '9:50 GUCCI group late (camera scale)'],
  ['E2_end-screen', 1585000, '26:25 end screen'],
  ['E3_comment-prompt', 1550000, '25:50 comment prompt'],
];

const W = 1920;
const H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const outDir = arg('out-dir', path.join(REPO, 'evidence', arg('fix-dir', 'before')));
fs.mkdirSync(outDir, { recursive: true });

// ── metrics ──────────────────────────────────────────────────────────────────
function frameMetrics(label) {
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  let sum = 0;
  let lit = 0;
  const n = W * H;
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    sum += l;
    if (l > 34) lit++;
  }
  const figs = areaRegistry().filter((a) => a.kind === 'figure');
  const pill = guardRects().find((r) => r.id === 'caption-pill');
  return {
    label,
    meanLum: Math.round((sum / n) * 10) / 10,
    litFrac: Math.round((lit / n) * 1000) / 1000,
    camScale: Math.round(camState.scale * 10000) / 10000,
    figures: figs.map((f) => ({ label: f.label, pct: f.pctArea, x: f.x, y: f.y, w: f.wPx, h: f.hPx })),
    pill: pill ? { x: pill.x, y: pill.y, w: pill.w, h: pill.h } : null,
    figureMaxY: figs.length ? Math.max(...figs.map((f) => f.y + f.hPx)) : null,
    bboxOverflowsFrame: figs.some((f) => f.x < 4 || f.x + f.wPx > W - 4),
  };
}

function diffFrames(a, b) {
  // mean absolute difference over RGB, 0..255 — the motion metric
  let sum = 0;
  const n = a.length / 4;
  for (let i = 0; i < a.length; i += 16) {
    sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  }
  return Math.round((sum / (n / 4)) * 100) / 100;
}

const fixDir = arg('fix-dir', 'before');
const report = { fixDir, shots: [], probes: {} };

for (const [name, tMs, note] of SHOTS) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0C1830';
  ctx.fillRect(0, 0, W, H);
  drawFrame(ctx, tl, tMs, OPTS);
  const file = path.join(outDir, `${fixDir.toUpperCase()}_${name}.png`);
  fs.writeFileSync(file, canvas.toBuffer('image/png'));
  report.shots.push({ name, tMs, note, ...frameMetrics(name) });
  console.log(`saved ${path.basename(file)}  lum=${report.shots[report.shots.length - 1].meanLum}  lit=${report.shots[report.shots.length - 1].litFrac}  cam=${report.shots[report.shots.length - 1].camScale}  figs=${report.shots[report.shots.length - 1].figures.map((f) => `${f.label}=${f.pct}%@${f.x}+${f.w}`).join(',') || 'none'}`);
}

// ── probes ───────────────────────────────────────────────────────────────────
// C2 probe: the audit's dead-frame windows — lit fraction at their open
const deadWindows = [0, 186500, 703500, 396500, 861000, 1405000];
report.probes.deadFrames = deadWindows.map((t) => {
  ctx.clearRect(0, 0, W, H);
  drawFrame(ctx, tl, t, OPTS);
  const m = frameMetrics(`dead@${t}`);
  return { tMs: t, litFrac: m.litFrac, meanLum: m.meanLum };
});

// D2 probe: the quietest window 6:18-6:54 — mean pixel change per second
{
  const steps = [];
  let prev = null;
  for (let t = 378000; t <= 414000; t += 1000) {
    ctx.clearRect(0, 0, W, H);
    drawFrame(ctx, tl, t, OPTS);
    const cur = ctx.getImageData(0, 0, W, H).data;
    if (prev) steps.push(diffFrames(prev, cur));
    prev = cur;
  }
  report.probes.flatWindow = { window: '6:18-6:54', meanStepDiff: Math.round((steps.reduce((s, v) => s + v, 0) / steps.length) * 100) / 100, steps };
}

// D5 probe: the camera dolly spread across the GUCCI group
{
  ctx.clearRect(0, 0, W, H); drawFrame(ctx, tl, 556000, OPTS); const s0 = camState.scale;
  ctx.clearRect(0, 0, W, H); drawFrame(ctx, tl, 592000, OPTS); const s1 = camState.scale;
  report.probes.cameraDolly = { groupStart: s0, groupLate: s1, spreadPct: Math.round((s1 - s0) * 100000) / 1000 };
}

// C1 probe: pill top vs the deepest figure ground across the film's beats
{
  const spots = [55000, 480000, 795000, 1210000, 1550000, 575000, 268000, 940000];
  report.probes.captionBand = spots.map((t) => {
    ctx.clearRect(0, 0, W, H);
    drawFrame(ctx, tl, t, OPTS);
    const m = frameMetrics(`band@${t}`);
    return { tMs: t, pillTop: m.pill ? m.pill.y : null, figureMaxY: m.figureMaxY, feetUnderPill: m.pill && m.figureMaxY ? m.figureMaxY > m.pill.y : null };
  });
}

fs.writeFileSync(path.join(outDir, '_cde-metrics.json'), JSON.stringify(report, null, 2));
console.log(`(timeline ${(tl.durationMs / 60000).toFixed(1)} min) probes: dead=${report.probes.deadFrames.map((d) => d.litFrac).join(',')} flatStep=${report.probes.flatWindow.meanStepDiff} dolly=${report.probes.cameraDolly.spreadPct}% → ${outDir}`);
