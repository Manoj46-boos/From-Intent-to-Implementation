/**
 * qa-sweep.mjs — the retention QA gate for the Estate Ledger (and any
 * engine-built film). Free tools, runs headless on Kaggle CPU in the same
 * session that renders the MP4 (add ~4-6 min for a 10-minute cut).
 *
 * It catches the five flaw classes that survived every prior audit round
 * because no automated check measured the FRAME:
 *   1. SPARSE FRAMES  — any rendered frame whose bright-mass fraction
 *      stays under its FAMILY's floor for a beat-length stretch. The
 *      floor is family-aware (host/statement rooms are allowed to be
 *      darker than data scenes; audit F12's "12.8s empty verdict room"
 *      and F4's "dark host open" were both below the data floor while
 *      statement-class scenes pass at a lower one). Chapter-card beats
 *      are exempt (the silk wipe carries its own art).
 *   2. FROZEN RUNS — consecutive windows with near-zero inter-frame
 *      change (the "this is a still" decay the pacing contract exists for).
 *   3. OCCLUSION (--guard) — the engine's own collision guard (registered
 *      content vs caption pill + the caption-zone law), collected per
 *      sampled frame from drawFrame's return value. A new violation fails
 *      the build instead of shipping (upgrade U1's gate).
 *   4. PACE AUDIT (--pace) — groupLengthStats over the cut against the
 *      report's retention contract (median shot ≤ 12s) — upgrade U10's
 *      per-cut audit.
 *   5. CONTACT SHEETS — 4x3 JPEG sheets per 12 sampled frames for the
 *      human pass (the sheet is the thumbnail-level read a reviewer judges).
 *
 * Usage (inside the repo, engine compiled):
 *   node tools/qa-sweep.mjs --cut first --step 4000 --out evidence/qa
 *   node tools/qa-sweep.mjs --cut full  --step 6000 --out evidence/qa
 *   node tools/qa-sweep.mjs --cut first --guard --pace   # both gates
 * On Kaggle: run AFTER kaggle-render.mjs in the same cell (or before it —
 * the sweep costs ~4 min and saves the render budget when it fails).
 * Exit code 1 if sparse-frame, frozen-run or guard thresholds are breached —
 * wire it into the render cell so a bad cut never ships silently.
 */

import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
// (U9 FIX) the draft read `fileURLToPath` without importing it — the tool
// threw ReferenceError on launch. The import above closes that gap.
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.estate-build');

const arg = (n, d = undefined) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
const flag = (name) => process.argv.includes(`--${name}`);

for (const [f, family, weight] of [
  ['CormorantGaramond-600.ttf', 'Cormorant Garamond', '600'],
  ['Manrope-400.ttf', 'Manrope', '400'],
  ['Manrope-700.ttf', 'Manrope', '700'],
  ['Manrope-800.ttf', 'Manrope', '800'],
]) registerFont(path.join(REPO, 'public/fonts', f), { family, weight: String(weight) });

globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT, FIRST_UPLOAD_CUT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame, groupLengthStats, collisionGuard } = require(path.join(BUILD, 'director.js'));
const { familyOf } = require(path.join(BUILD, 'composition.js'));

// the estimator manifest keeps QA deterministic without network TTS —
// frame-mass and freeze checks are threshold-based, so ±5% pacing drift
// between estimator and measured TTS does not change the verdicts.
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

const cut = arg('cut', 'first') === 'full' ? SCRIPT : FIRST_UPLOAD_CUT;
const manifest = { lines: {} };
cut.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => {
  splitSentences(beat.vo).forEach((text, si) => {
    const { words, durMs } = estWords(text);
    manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
  });
}));
const tl = buildTimeline(manifest, 30, cut);
const OUT = arg('out', 'evidence/qa');
fs.mkdirSync(OUT, { recursive: true });

// ── thresholds (tuned on the first-upload cut; see the audit report) ──────
// (U9) the sparse floor is FAMILY-AWARE and calibrated on the audit's own
// measurements: the report's flaw class measured 1-2.7% bright mass on the
// stampCard void and the healthy navy-room data scenes (h51Lock's gold ring
// on navy) sit at 6-7%, while ivory-document scenes run 15%+. Floors:
// data 5%, host/statement 3% (their navy register is design, not emptiness;
// healthy navy-data scenes measure 5.7-8%).
// Chapter-card beats are exempt (the silk wipe carries its own art).
const SPARSE_FLOOR = { data: 5.0, host: 3.0, statement: 3.0 };
const SPARSE_MIN_MS = 2000;  // a sparse streak shorter than this is a transition, not a flaw
const FROZEN_MIN_MS = 3000;  // a real "this is a still" decay holds 3s+; shorter is camera micro-life
// (U9 CALIBRATION) the freeze threshold was measured at 500ms sampling
// (motion-metrics: 0.6 gray-levels mean diff per 500ms window). Wider
// steps accumulate MORE change per sample, so the threshold scales with
// the step — otherwise a 2000ms sweep reads every caption-only frame as
// "frozen" and the gate fails the whole cut.
const FROZEN_DIFF = 0.6 * Math.max(1, Number(arg('step', 1000)) / 500); // mean gray-level delta, 500ms-equivalent
const STEP = Number(arg('step', 1000));  // sample step (ms)
const RUN_GUARD = flag('guard');
const RUN_PACE = flag('pace');

const W = 960, H = 540;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
const OPTS = { captions: 'karaoke', channelName: 'The Estate Ledger', nextVideoTitle: 'The Trust Nobody Audits · Episode 6', watermark: true, progressBar: true };

// chapter-card windows are exempt from the sparse/frozen laws — the silk
// wipe + card art is its own composition and always reads.
const cardWindows = tl.chapterCards.map((c) => [c.startMs - 400, c.endMs + 400]);
const inCard = (t) => cardWindows.some(([a, b]) => t >= a && t <= b);

const rows = [];
const guardHits = [];
let prevGray = null;
collisionGuard.enabled = RUN_GUARD;
for (let t = 0; t < tl.durationMs; t += STEP) {
  ctx.clearRect(0, 0, W, H);
  const violations = drawFrame(ctx, tl, t, OPTS);
  if (RUN_GUARD && violations && violations.length) {
    guardHits.push({ t, v: violations.slice(0, 4).map((x) => `${x.id}:${x.kind}@${x.depth}px`) });
  }
  const rgba = ctx.getImageData(0, 0, W, H).data;
  let bright = 0;
  const gray = new Float32Array(W * H);
  for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    if (r + g + b > 240) bright++;
    gray[p] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  const brightPct = (100 * bright) / (W * H);
  let diff = null;
  if (prevGray) {
    let s = 0;
    for (let p = 0; p < gray.length; p++) s += Math.abs(gray[p] - prevGray[p]);
    diff = s / gray.length;
  }
  prevGray = gray;
  const beat = tl.beats.find((b) => t >= b.startMs && t < b.endMs);
  rows.push({ t, brightPct, diff, family: beat ? familyOf(String(beat.beat.scene.type)) : 'data', exempt: inCard(t) });
  if (rows.length % 60 === 0) process.stdout.write(`  ${(t / 1000).toFixed(0)}s…\n`);
}

// ── 1. sparse streaks (family-aware floor, chapter-card exempt) ───────────
const sparseStreaks = [];
let s0 = -1;
for (const r of rows) {
  const under = !r.exempt && r.brightPct < SPARSE_FLOOR[r.family];
  if (under) {
    if (s0 < 0) s0 = r.t;
  } else if (s0 >= 0) {
    if (r.t - s0 >= SPARSE_MIN_MS) {
      const win = rows.filter((x) => x.t >= s0 && x.t <= r.t);
      sparseStreaks.push({ from: s0, to: r.t, minPct: Math.min(...win.map((x) => x.brightPct)), family: win[0].family });
    }
    s0 = -1;
  }
}
if (s0 >= 0 && tl.durationMs - s0 >= SPARSE_MIN_MS) {
  const win = rows.filter((x) => x.t >= s0);
  sparseStreaks.push({ from: s0, to: tl.durationMs, minPct: Math.min(...win.map((x) => x.brightPct)), family: win[0].family });
}

// ── 2. frozen runs (chapter-card exempt) ──────────────────────────────────
const frozen = [];
let f0 = -1;
for (const r of rows) {
  const cold = !r.exempt && r.diff !== null && r.diff < FROZEN_DIFF;
  if (cold) {
    if (f0 < 0) f0 = r.t;
  } else if (f0 >= 0) {
    if (r.t - f0 >= FROZEN_MIN_MS) frozen.push({ from: f0, to: r.t });
    f0 = -1;
  }
}

// ── 3. contact sheets ─────────────────────────────────────────────────────
const SHEET_STEP = Number(arg('sheet-step', 4000));
const frames = [];
for (let t = 0; t < tl.durationMs; t += SHEET_STEP) {
  ctx.clearRect(0, 0, W, H);
  drawFrame(ctx, tl, t, OPTS);
  frames.push({ t, buf: canvas.toBuffer('image/png') });
}
const COLS = 4, ROWS = 3, CW = 480, CH = 270;
const { loadImage } = await import('canvas');
for (let s = 0; s < frames.length; s += COLS * ROWS) {
  const sheet = createCanvas(COLS * CW, ROWS * (CH + 18));
  const sc = sheet.getContext('2d');
  for (let i = 0; i < COLS * ROWS && s + i < frames.length; i++) {
    const img = frames[s + i];
    const im = await loadImage(img.buf);
    const r = Math.floor(i / COLS), c = i % COLS;
    sc.drawImage(im, c * CW, r * (CH + 18), CW, CH);
    sc.fillStyle = '#FFD278';
    sc.font = '14px Manrope';
    sc.fillText(`${(img.t / 1000).toFixed(0)}s`, c * CW + 6, r * (CH + 18) + CH + 14);
  }
  fs.writeFileSync(path.join(OUT, `sheet-${String(Math.floor(s / (COLS * ROWS))).padStart(2, '0')}.jpg`), sheet.toBuffer('image/jpeg', 82));
}

// ── 4. pace audit (U10) ───────────────────────────────────────────────────
const pace = groupLengthStats(tl);
const paceOk = pace.medianMs <= 12000;

// ── 5. report ─────────────────────────────────────────────────────────────
const withDiff = rows.filter((r) => r.diff !== null);
const lines = [
  `QA SWEEP — ${cut === SCRIPT ? 'full ledger' : 'first-upload cut'} — ${(tl.durationMs / 60000).toFixed(2)} min @ ${STEP}ms samples`,
  `bright-mass: mean ${(rows.reduce((s, r) => s + r.brightPct, 0) / rows.length).toFixed(1)}%  min ${Math.min(...rows.map((r) => r.brightPct)).toFixed(1)}%  (floors: data ${SPARSE_FLOOR.data}%, host/statement ${SPARSE_FLOOR.host}%, chapter cards exempt)`,
  `inter-frame diff: mean ${(withDiff.reduce((s, r) => s + r.diff, 0) / withDiff.length).toFixed(2)}`,
  '',
  `SPARSE STREAKS (family floor for ≥ ${(SPARSE_MIN_MS / 1000).toFixed(1)}s): ${sparseStreaks.length}`,
  ...sparseStreaks.map((s) => `  ${(s.from / 1000).toFixed(1)}s → ${(s.to / 1000).toFixed(1)}s  (${s.family} family, min ${(s.minPct ?? 0).toFixed(1)}%)`),
  '',
  `FROZEN RUNS (diff < ${FROZEN_DIFF} for ≥ ${(SPARSE_MIN_MS / 1000).toFixed(1)}s): ${frozen.length}`,
  ...frozen.slice(0, 20).map((f) => `  ${(f.from / 1000).toFixed(1)}s → ${(f.to / 1000).toFixed(1)}s`),
  '',
  `PACE AUDIT (U10): shots ${pace.count}, median ${(pace.medianMs / 1000).toFixed(1)}s (contract ≤ 12s: ${paceOk ? 'PASS' : 'FAIL'}), p90 ${(pace.p90Ms / 1000).toFixed(1)}s, max ${(pace.maxMs / 1000).toFixed(1)}s`,
];
if (RUN_GUARD) {
  lines.push('', `OCCLUSION GUARD (U1): ${guardHits.length} frames with violations`,
    ...guardHits.slice(0, 30).map((h) => `  ${(h.t / 1000).toFixed(1)}s  ${h.v.join(', ')}`));
}
const bad = sparseStreaks.length > 0 || frozen.length > 0 || (RUN_GUARD && guardHits.length > 0) || (RUN_PACE && !paceOk);
if (bad) {
  lines.push('', 'QA GATE: FAILED — fix the findings above before upload.');
} else {
  lines.push('', 'QA GATE: PASSED');
}
fs.writeFileSync(path.join(OUT, 'qa-report.txt'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
if (bad) {
  console.error('QA GATE: FAILED — fix the findings above before upload.');
  process.exitCode = 1;
} else {
  console.log('QA GATE: PASSED');
}
