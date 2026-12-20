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
 *   node tools/frame-dump.mjs --thumb 3 --out public/thumbnail-v3.png
 *     (P4.2) thumbnail candidates FROM THE ENGINE: the fixed figure + one
 *      hero numeral + a three-word kicker — NO caption pill, NO chrome.
 *      `npm run thumb:variants` exports v0..v5 for the pick.
 */

import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { tscArgs } from './engine-files.mjs';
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
  // (F-40) the compile list lives in ONE place — tools/engine-files.mjs
  execSync(
    ['node_modules/.bin/tsc', ...tscArgs(REPO, BUILD)].join(' '),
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
  ['NotoSansSC-proverb-subset.ttf', 'Noto Sans SC', 400],
]) {
  const p = path.join(REPO, 'public', 'fonts', f);
  if (fs.existsSync(p)) registerFont(p, { family, weight: String(weight) });
}
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class {
  constructor(w, h) { return createCanvas(w, h); }
};

const { SCRIPT, FIRST_UPLOAD_CUT } = require(path.join(BUILD, 'script-data.js'));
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

// (PACE-03 / QA-vs-PRODUCTION DRIFT) the harness used to render its
// evidence on the ESTIMATED word clock while the shipped MP4 keyed reveals
// to the MEASURED Edge-TTS onsets (±5% drift) — the QA evidence could not
// prove the shipped cut's onsets frame-exactly. --manifest <path> now
// feeds the SAME measured manifest schema the production path builds
// ({ lines: { key: { durationMs, words } } }), so a probe rendered with
// the production manifest judges the production cut. Without the flag the
// estimator still runs (offline QA stays self-contained).
let manifest = { lines: {} };
// (U7 / F-54 / F-56) THE QA HARNESS PAIRS TO THE SHIPPED CLOCK BY
// DEFAULT. The production render writes .estate-manifest.json (the
// measured Edge-TTS word clock) next to the film; when that file exists
// the probe renders on IT unless --manifest names another — the evidence
// chain and the upload share one clock, no ±5% estimator drift. Without
// the file the estimator still runs (offline QA stays self-contained).
let manifestPath = arg('manifest');
if (!manifestPath && fs.existsSync(path.join(REPO, '.estate-manifest.json'))) {
  manifestPath = path.join(REPO, '.estate-manifest.json');
  console.log('(frame-dump) measured manifest default: .estate-manifest.json');
}
if (manifestPath) {
  const measured = JSON.parse(fs.readFileSync(path.resolve(manifestPath), 'utf8'));
  manifest = measured?.lines ? measured : { lines: measured };
  console.log(`(frame-dump) measured manifest: ${manifestPath} (${Object.keys(manifest.lines).length} lines)`);
} else {
  SCRIPT.forEach((chapter, ci) => {
    chapter.beats.forEach((beat, bi) => {
      splitSentences(beat.vo).forEach((text, si) => {
        const { words, durMs } = estWords(text);
        manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
      });
    });
  });
}
// (U1 QA PAIRING) the measured manifest schema is the PRODUCTION path's
// own dump (kaggle-render builds it from the debut cut's chapter list),
// so a --manifest run MUST build its timeline from the matching cut —
// the old hard-wired SCRIPT mis-mapped the line ids and the QA probe
// judged a timeline the production render never made. --cut first|full
// selects the chapter list; a --manifest run defaults to `first`.
const CUT_NAME = arg('cut', manifestPath ? 'first' : 'full');
const tl = buildTimeline(manifest, 30, CUT_NAME === 'first' ? FIRST_UPLOAD_CUT : SCRIPT);
const OPTS = {
  captions: 'karaoke',
  channelName: 'The Estate Ledger',
  // (STANDALONE) the film ships as a standalone video — no series/episode
  // numbering anywhere in the packaging or the end screen.
  nextVideoTitle: 'The Trust Nobody Audits',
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

// (U1 / QC-1) THUMBNAILS KEY TO THE BEAT'S OWN IDENTITY. The old variant
// table matched by scene TYPE, and type 'h51Lock' beat 0 is c2-gap-ring
// — the 33% Citi readiness ring — while the kicker promised the Hermès
// 50.2% ring (beat 1). The packaging lied about its own number.
// Variants now name the beat's sceneKey (unique per beat) and the
// kicker's number is DERIVED-CHECKED against the beat's own scene data
// before the pill draws: a mismatched thumbnail fails the render.
function beatByKey(key, frac) {
  const b = tl.beats.find((x) => String(x.beat.scene.sceneKey) === key);
  if (!b) throw new Error('no beat with sceneKey ' + key);
  return b.startMs + (b.endMs - b.startMs) * frac;
}
function assertKickerMatches(kicker, beat, key) {
  const m = kicker.match(/(\d+(?:\.\d+)?)/);
  if (!m) return; // no number in the kicker — nothing to check
  const sceneJson = JSON.stringify(beat.beat.scene);
  if (sceneJson.includes(m[1])) return;
  // the gap class: a kicker may name the DIFFERENCE of two numbers the
  // beat owns (78 vs 26 → "52-POINT") — the frame shows both operands
  const nums = (sceneJson.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  const target = Number(m[1]);
  for (let i = 0; i < nums.length; i++) {
    for (let j = 0; j < nums.length; j++) {
      if (i !== j && Math.abs(nums[i] - nums[j]) === target) return;
    }
  }
  throw new Error('THUMB KICKER MISMATCH: "' + m[1] + '" not in beat ' + key + ' — fix the variant table');
}

// ── modes ───────────────────────────────────────────────────────────────────
if (flag('thumb')) {
  // (P4.2) THUMBNAIL CANDIDATES FROM THE ENGINE — the film's own frames
  // make the thumbnail: the fixed figure + one hero numeral + a
  // three-word kicker, at YouTube legibility (1280×720), NO caption
  // pill, NO chrome (no watermark, no progress rail, no captions).
  // Variant N picks the beat + the numeral + the kicker from a fixed
  // candidate table; the frame time sits where the numeral has landed.
  // (UPGRADE-R10 / F-3) THE THUMB RIGS CARRY THE CREST MARK. The
  // hat-band silhouette hook is gated to scale <= 2.0 in the rig — a
  // rig no scene stages — so the thumbnail candidates rendered a
  // generic suited figure. The flag turns the mark ON for this render
  // only (the film's staged rigs are untouched).
  globalThis.__ESTATE_THUMB__ = true;
  const { registerFont: rf2 } = await import('canvas');
  // (UPG-10a / U1 REWRITE) THE DEFAULT THUMBNAIL IS TRUTHFUL. Variant 0
  // keys to the c3-lock beat by sceneKey — the Hermès 50.2% ring — and
  // the kicker's number is asserted against the beat's own scene data
  // before the pill draws (assertKickerMatches). The rest of the table
  // keeps its A/B order.
  const variants = [
    { key: 'c3-lock', frac: 0.75, kicker: 'THE 50.2% LOCK' },     // Hermès ring — the number lives on the frame
    { key: 'c1-claim', frac: 0.62, kicker: 'THE 70% FABLE' },     // the 70% / 90% hero pair
    { key: 'c2-gap-ring', frac: 0.75, kicker: '1 IN 5 FEEL READY' }, // the readiness ring — kicker matches the chip
    { key: 'c2-asia', frac: 0.62, kicker: 'THE 52-POINT GAP' },   // 78% vs 26% pair — the gap is the story
  ];
  const v = variants[Math.min(Number(arg('thumb', 0)) | 0, variants.length - 1)] ?? variants[0];
  const beatObj = tl.beats.find((x) => String(x.beat.scene.sceneKey) === v.key);
  if (!beatObj) throw new Error('no beat with sceneKey ' + v.key);
  assertKickerMatches(v.kicker, beatObj, v.key);
  const TW = 1280, TH = 720;
  const tThumb = beatByKey(v.key, v.frac);
  collision.resetGuard('thumb');
  collision.resetContrastPairs();
  drawFrame(ctx, tl, tThumb, { ...OPTS, captions: 'off', watermark: false, progressBar: false });
  // re-frame to 1280×720 around the figure + the numeral: a 1.0 scale
  // crop of the design frame through the same canvas
  const thumb = createCanvas(TW, TH);
  const tc = thumb.getContext('2d');
  tc.imageSmoothingQuality = 'high';
  // crop toward the content band + the presenter column (right-weighted)
  // (FRAME-AUDIT U9) THE HEAD MOVES TOWARD ONE-THIRD WIDTH. The crop's x
  // moves 220 → 320 — the report's exact lever. The head lands at ~0.41
  // of the thumbnail width (the report's "one-third" is its own
  // approximation); pushing to a true 0.33 crops the scene's term chip —
  // the packaging text wins that trade. --cropx overrides for A/B.
  // (U1) THE CROP KEEPS EVERY WORD WHOLE. The 120px re-frame kept the
  // source dock but clipped the heirs column mid-word ("generati",
  // "togeth") — a panel-bounce on the film's own packaging. The default
  // is now the FULL design frame scaled to 1280×720 (same 16:9, nothing
  // cut); --cropx still re-frames for the tighter A/B set.
  const cropX = Number(arg('cropx', 0)), cropY = 0;
  tc.drawImage(canvas, cropX, cropY, 1920, 1080, 0, 0, TW, TH);
  // the three-word kicker — the film's own gold kicker register
  tc.save();
  rf2(path.join(REPO, 'public', 'fonts', 'Manrope-800.ttf'), { family: 'ManropeX', weight: '800' });
  tc.font = '800 44px ManropeX, Manrope, sans-serif';
  tc.letterSpacing = '6px';
  tc.textAlign = 'center';
  tc.textBaseline = 'middle';
  // (U6) the pill seats in the BOTTOM band, over the desk's clear air —
  // the scene's own kickers/chips live in the top band and the old top
  // seat printed the variant tag ON them (v4/v5/v6 collisions).
  const kx = TW / 2, ky = TH - 56;
  const kw = tc.measureText(v.kicker).width + 56;
  tc.fillStyle = 'rgba(6,11,20,0.78)';
  tc.beginPath();
  tc.roundRect(kx - kw / 2, ky - 30, kw, 60, 30);
  tc.fill();
  tc.strokeStyle = 'rgba(212,175,55,0.9)';
  tc.lineWidth = 2;
  tc.stroke();
  tc.fillStyle = '#F5E3B0';
  tc.fillText(v.kicker, kx, ky + 1);
  tc.restore();
  fs.mkdirSync(path.dirname(arg('out', 'public/thumbnail.png')), { recursive: true });
  fs.writeFileSync(arg('out', 'public/thumbnail.png'), thumb.toBuffer('image/png'));
  console.log(`thumbnail v${arg('thumb', 0)} → ${arg('out', 'public/thumbnail.png')}  (beat ${v.key} @ ${Math.round(tThumb)}ms, kicker "${v.kicker}")`);
} else if (flag('strip')) {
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
  // (H18) THE SWEEP COVERS THE WHOLE FILM. The old cap of 240 frames
  // ≈ 16 minutes hid the film's tail — exactly the zone where the C1
  // canvas death froze the last 5 minutes, and why the author's own QA
  // never saw it. The cap is the film's real frame count now.
  for (let i = 0; i < count; i++) {
    const t = i * step;
    ctx.clearRect(0, 0, W, H);
    renderFrame(t);
    save(path.join(outDir, `sweep-${String(Math.round(t)).padStart(7, '0')}ms.png`));
    if (i % 20 === 0) process.stdout.write(`  ${Math.round(t / 1000)}s…\n`);
  }
  console.log(`(timeline: ${(tl.durationMs / 60000).toFixed(1)} min)`);
} else if (flag('key')) {
  // (EVIDENCE PAIRS) address a beat by its sceneKey + frac — the evidence
  // harness needs timeline-drift-proof addressing: a pacing fix shifts
  // absolute ms, but a beat's sceneKey + 0..1 position is stable across
  // before/after renders. `--key c3-lock --frac 0.5 --out f.png`.
  const key = arg('key');
  const frac = Number(arg('frac', 0.5));
  const hits = tl.beats.filter((b) => String(b.beat.scene.sceneKey) === key);
  if (!hits.length) throw new Error(`no beat with sceneKey ${key} — available: ${[...new Set(tl.beats.map((x) => String(x.beat.scene.sceneKey)))].join(', ')}`);
  const b = hits[Math.min(Number(arg('nth', 0) | 0), hits.length - 1)];
  const t = b.startMs + (b.endMs - b.startMs) * frac;
  renderFrame(t);
  save(arg('out', 'frame.png'));
  console.log(`(key ${key} @ ${Math.round(t)}ms, beat ${Math.round(b.startMs)}-${Math.round(b.endMs)}ms, timeline ${(tl.durationMs / 60000).toFixed(2)} min)`);
} else {
  const t = flag('at') ? Number(arg('at')) : beatTime(arg('scene', 'host'), Number(arg('nth', 0)), Number(arg('frac', 0.55)));
  renderFrame(t);
  save(arg('out', 'frame.png'));
  console.log(`(timeline: ${(tl.durationMs / 60000).toFixed(1)} min)`);
}
