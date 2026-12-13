/**
 * evidence-render.mjs — BEFORE/AFTER evidence renderer for the estate-ledger
 * FRAME AUDIT (the scene-by-scene debut-cut review).
 *
 * Renders the exact frame (or clip) each rubric check is judged on, named
 *   <VARIANT>_<ID>_<scene>.png / .mp4
 * into the evidence directory, so a reviewer can compare pairs 1:1.
 * Timestamps are BEAT-RELATIVE (sceneKey + occurrence + frac) so a pair
 * survives the debut cut's timeline shift (the frame-audit's Upgrade 1
 * inserts the trimmed 2026-data act into FIRST_UPLOAD_CUT).
 *
 * Usage:
 *   node tools/evidence-render.mjs --variant BEFORE --out-dir <dir>
 *   node tools/evidence-render.mjs --variant AFTER  --out-dir <dir>
 *   node tools/evidence-render.mjs --clip F01 --scene c0-reunion --nth 0 \
 *        --from 0 --to 5200 --fps 10 --variant BEFORE --out-dir <dir>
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

if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  console.error('no build — run frame-dump once first');
  process.exit(1);
}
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

const { SCRIPT, FIRST_UPLOAD_CUT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
const collision = require(path.join(BUILD, 'collision.js'));

// the debut cut is the audit's subject; --full renders the 26-min ledger
const which = process.argv.includes('--full') ? SCRIPT : FIRST_UPLOAD_CUT;
const manifest = { lines: {} };
which.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const words = text.split(/\s+/).filter(Boolean);
      let t = 0; const out = [];
      for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: Math.round(t), words: out };
    });
  });
});
const tl = buildTimeline(manifest, 30, which);
const OPTS = {
  captions: 'karaoke',
  channelName: 'The Estate Ledger',
  nextVideoTitle: 'The Trust Nobody Audits · Episode 6',
  watermark: true,
  progressBar: true,
};

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes(`--${n}`);

function renderFrame(tMs) {
  collision.resetGuard('frame');
  collision.resetContrastPairs();
  collision.collisionGuard.enabled = true;
  drawFrame(ctx, tl, tMs, OPTS);
}

function save(p) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, canvas.toBuffer('image/png'));
  console.log(`saved ${p}`);
}

// zoom crops (1920×1080 design space) — [x, y, w, h]
const CROPS = {
  plaque:   [520, 260, 1120, 360],
  headline: [790, 150, 860, 480],
  shoulder: [420, 230, 640, 360],
  note:     [220, 130, 980, 200],
  hand:     [1130, 190, 600, 420],
  head:     [1200, 220, 620, 420],
  chain:    [80, 340, 950, 420],
};

function saveVariant(p, cropName, down480) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  if (!cropName && !down480) {
    fs.writeFileSync(p, canvas.toBuffer('image/png'));
    console.log(`saved ${p}`);
    return;
  }
  let src = canvas;
  if (down480) {
    const small = createCanvas(480, 270);
    const sc = small.getContext('2d');
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(canvas, 0, 0, 480, 270);
    src = small;
  }
  if (cropName) {
    const [cx0, cy0, cw, ch] = CROPS[cropName];
    const k = down480 ? 0.25 : 1;
    const up = down480 ? 3 : 1.6; // zoom so the crop reads on a contact sheet
    const cw2 = Math.round(cw * up), ch2 = Math.round(ch * up);
    const out = createCanvas(cw2, ch2);
    const oc = out.getContext('2d');
    oc.imageSmoothingQuality = 'high';
    oc.drawImage(src, cx0 * k, cy0 * k, cw * k, ch * k, 0, 0, cw2, ch2);
    fs.writeFileSync(p, out.toBuffer('image/png'));
    console.log(`saved ${p} (crop ${cropName}${down480 ? '@480p' : ''})`);
    return;
  }
  fs.writeFileSync(p, src.toBuffer('image/png'));
  console.log(`saved ${p}`);
}

function beatTime(key, nth = 0, frac = 0.55) {
  const hits = tl.beats.filter((b) => String(b.beat.scene.sceneKey) === key);
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) throw new Error(`no beat with sceneKey ${key}`);
  return b.startMs + (b.endMs - b.startMs) * frac;
}

/** the chapter card that opens the chapter containing the FIRST beat with
 *  this sceneKey — rendered at wipe progress `wipe` (the card's own window). */
function cardTime(key, wipe = 0.5) {
  const b = tl.beats.find((x) => String(x.beat.scene.sceneKey) === key);
  if (!b) throw new Error(`no beat with sceneKey ${key}`);
  const card = tl.chapterCards.find((c) => c.chapter === b.chapter);
  if (!card) throw new Error(`no chapter card for chapter ${b.chapter}`);
  return card.startMs + (card.endMs - card.startMs) * wipe;
}

// ── the FRAME-AUDIT check table ──────────────────────────────────────────────
// Each shot: { id, scene, sceneKey, nth, frac | card | from..to, when, crop, lo }
// `when` defaults to 'both' — rendered in both variants.
const SHOTS = [
  // A. scene by scene (Part 2)
  { id: 'F01', scene: 'portraitwall', clip: true, sceneKey: 'c0-reunion', nth: 0, from: 0, to: 5200, fps: 10 },
  { id: 'F02', scene: 'portraitwall', sceneKey: 'c0-reunion', nth: 0, frac: 0.30 },
  { id: 'F03', scene: 'portraitwall', sceneKey: 'c0-reunion', nth: 1, frac: 0.15 },
  { id: 'F04', scene: 'portraitwall', sceneKey: 'c0-reunion', nth: 0, frac: 0.50, crop: 'plaque', lo: true },
  { id: 'F05a', scene: 'host', sceneKey: 'c0-host', nth: 0, frac: 0.50, when: 'before' },
  { id: 'F05b', scene: 'host-a', sceneKey: 'c0-host-a', nth: 0, frac: 0.50, when: 'after' },
  { id: 'F05c', scene: 'host-b', sceneKey: 'c0-host-b', nth: 0, frac: 0.50, when: 'after' },
  { id: 'F06', scene: 'host', sceneKey: 'c0-host', afterKey: 'c0-host-a', nth: 0, frac: 0.77, crop: 'headline' },
  { id: 'F07', scene: 'host', sceneKey: 'c0-host', afterKey: 'c0-host-a', nth: 0, frac: 0.50 },
  { id: 'F08', scene: 'host', sceneKey: 'c0-host', afterKey: 'c0-host-a', nth: 0, frac: 0.50, crop: 'shoulder' },
  { id: 'F09', scene: 'comment', clip: true, sceneKey: 'c8-comment', nth: 0, from: 16000, to: 17600, fps: 15 },
  { id: 'F10', scene: 'bigtext', sceneKey: 'c3-pivot', nth: 0, frac: 0.03 },
  { id: 'F11a', scene: 'proverb', sceneKey: 'c1-proverbs', nth: 0, frac: 0.30 },
  { id: 'F11b', scene: 'proverb', sceneKey: 'c1-proverbs', nth: 0, frac: 0.55 },
  { id: 'F11c', scene: 'proverb', sceneKey: 'c1-proverbs', nth: 0, frac: 0.45 },
  { id: 'F12', scene: 'statcards', sceneKey: 'c1-claim', nth: 0, frac: 0.03 },
  { id: 'F13', scene: 'cite', sceneKey: 'c1-collapse', nth: 0, frac: 0.44, crop: 'chain' },
  { id: 'F14', scene: 'cite', sceneKey: 'c1-collapse', nth: 0, frac: 0.62 },
  { id: 'F15', scene: 'stamp', sceneKey: 'c1-stamp', nth: 0, frac: 0.50 },
  { id: 'F16', scene: 'tree', sceneKey: 'c1-tree', nth: 0, frac: 0.055 },
  { id: 'F17a', scene: 'tree', sceneKey: 'c1-tree', nth: 0, frac: 0.42 },
  { id: 'F17b', scene: 'tree', sceneKey: 'c1-tree', nth: 0, frac: 0.55 },
  { id: 'F17c', scene: 'tree', sceneKey: 'c1-tree', nth: 0, frac: 0.75 },
  { id: 'F18', scene: 'tree', sceneKey: 'c1-tree', nth: 0, frac: 0.60, crop: 'note', lo: true },
  { id: 'F19a', scene: 'bars', sceneKey: 'c1-bars', nth: 0, frac: 0.45 },
  { id: 'F19b', scene: 'bars', sceneKey: 'c1-bars', nth: 0, frac: 0.62 },
  { id: 'F19c', scene: 'bars', sceneKey: 'c1-bars', nth: 0, frac: 0.80 },
  { id: 'F21', scene: 'gucci', sceneKey: 'c3-gucci', nth: 0, frac: 0.78 },
  { id: 'F22a', scene: 'h51', sceneKey: 'c3-lock', nth: 0, frac: 0.45 },
  { id: 'F22b', scene: 'h51', sceneKey: 'c3-lock', nth: 0, frac: 0.80 },
  { id: 'F23', scene: 'quote', sceneKey: 'c3-odyssseus', nth: 0, frac: 0.50 },
  { id: 'F24a', scene: 'audit-intro', sceneKey: 'c8-audit', nth: 0, frac: 0.97 },
  { id: 'F24b', scene: 'audit-walk', sceneKey: 'c8-audit', nth: 1, frac: 0.015 },
  { id: 'F25a', scene: 'audit-walk', sceneKey: 'c8-audit', nth: 1, frac: 0.30 },
  { id: 'F25b', scene: 'audit-walk', sceneKey: 'c8-audit', nth: 1, frac: 0.60 },
  { id: 'F25c', scene: 'audit-walk', sceneKey: 'c8-audit', nth: 1, frac: 0.85 },
  { id: 'F26a', scene: 'legacy', sceneKey: 'c0-reunion', nth: 2, frac: 0.25 },
  { id: 'F26b', scene: 'legacy', sceneKey: 'c0-reunion', nth: 2, frac: 0.80 },
  { id: 'F27', scene: 'comment', sceneKey: 'c8-comment', nth: 0, frac: 0.50 },
  { id: 'F28', scene: 'endscreen', sceneKey: 'c8-end', nth: 0, frac: 0.50 },
  // director bullet — the two gaps
  { id: 'FD1a1', scene: 'quote-pan', sceneKey: 'c3-odyssseus', nth: 0, frac: 0.12 },
  { id: 'FD1a2', scene: 'quote-pan', sceneKey: 'c3-odyssseus', nth: 0, frac: 0.55 },
  { id: 'FD1b1', scene: 'card-preview', card: ['c3-gucci', 'c2-citi'], wipe: 0.85 },
  { id: 'FD1b2', scene: 'card-preview', sceneKey: 'c3-gucci', nth: 0, frac: 0.008 },
  // host bullet — the gait
  { id: 'FG1', scene: 'gait', clip: true, sceneKey: 'c3-lock', nth: 0, from: 0, to: 3300, fps: 12 },
  { id: 'FR1', scene: 'statcards', sceneKey: 'c1-claim', nth: 0, frac: 0.20, crop: 'hand' },
  // bugs
  { id: 'BUG1a', scene: 'brokenloop', card: ['c2-citi', 'c3-gucci'], wipe: 0.55 },
  { id: 'BUG1b', scene: 'surveys', sceneKey: 'c2-citi', nth: 0, frac: 0.50, when: 'after' },
  { id: 'BUG2', scene: 'audit-room', sceneKey: 'c8-audit', nth: 0, frac: 0.12 },
  { id: 'BUG3', scene: 'guard', numeric: true },
  // upgrades (pairs beyond the flaw shots above)
  { id: 'U1', scene: 'surveys', sceneKey: 'c2-citi', nth: 0, frac: 0.50, when: 'after' },
  { id: 'U5a', scene: 'statcards-react', sceneKey: 'c1-claim', nth: 0, frac: 0.30 },
  { id: 'U5b', scene: 'statcards-react', sceneKey: 'c1-claim', nth: 0, frac: 0.62 },
  { id: 'U5c', scene: 'stamp-react', sceneKey: 'c1-stamp', nth: 0, frac: 0.157, crop: 'head' },
  { id: 'U5d', scene: 'h51-react', sceneKey: 'c3-lock', nth: 0, frac: 0.22 },
  { id: 'U6', scene: 'bars-orbit', clip: true, sceneKey: 'c1-bars', nth: 0, from: 21000, to: 24000, fps: 10 },
  { id: 'U8a', scene: 'endhold', numeric: true },
];

const variant = arg('variant', 'BEFORE');
const outDir = arg('out-dir', path.join(REPO, 'evidence', 'rubric'));
const only = arg('only') ? arg('only').split(',') : null;
const V = variant.toUpperCase();

if (flag('clip')) {
  const id = arg('clip');
  const [sc, nth] = [arg('scene'), Number(arg('nth', 0))];
  const from = Number(arg('from')), to = Number(arg('to'));
  const fps = Number(arg('fps', 30));
  const dir = path.join(outDir, `${V}_${id}_${sc}`);
  fs.mkdirSync(dir, { recursive: true });
  const frames = [];
  for (let t = from, i = 0; t <= to; t += 1000 / fps, i++) {
    renderFrame(t);
    const p = path.join(dir, `f${String(i).padStart(3, '0')}.png`);
    fs.writeFileSync(p, canvas.toBuffer('image/png'));
    frames.push(p);
  }
  const mp4 = path.join(outDir, `${V}_${id}_${sc}.mp4`);
  execSync(`ffmpeg -y -loglevel error -framerate ${fps} -i "${dir}/f%03d.png" -c:v libx264 -pix_fmt yuv420p -crf 20 "${mp4}"`, { stdio: 'inherit' });
  console.log(`saved ${mp4} (${frames.length} frames)`);
  process.exit(0);
}

if (flag('scan')) {
  const [ci, bi] = arg('scan').split('-').map(Number);
  const step = Number(arg('step', 500));
  const b = tl.beats.find((x) => x.chapter === ci && x.beatIndex === bi);
  console.log(`scan ch${ci} b${bi} ${b.startMs}..${b.endMs}`);
  for (let t = b.startMs; t < b.endMs; t += step) {
    renderFrame(t);
    save(path.join(outDir, `scan_${V}_${arg('scan')}_${String(Math.round(t)).padStart(7, '0')}.png`));
  }
  process.exit(0);
}

for (const shot of SHOTS) {
  if (only && !only.includes(shot.id)) continue;
  if (shot.when && shot.when !== variant.toLowerCase()) continue;
  if (shot.numeric) continue; // numeric checks run in the verifier script
  try {
    const sceneKey = (V === 'AFTER' && shot.afterKey) ? shot.afterKey : shot.sceneKey;
    const tMs = shot.card
      ? cardTime(shot.card.find((k) => tl.beats.some((b) => String(b.beat.scene.sceneKey) === k)) || shot.card[0], shot.wipe ?? 0.5)
      : beatTime(sceneKey, shot.nth ?? 0, shot.frac ?? 0.5);
    renderFrame(tMs);
    if (shot.clip) {
      const dir = path.join(outDir, `${V}_${shot.id}_${shot.scene}`);
      fs.mkdirSync(dir, { recursive: true });
      const frames = [];
      for (let t = tMs + shot.from, i = 0; t <= tMs + shot.to; t += 1000 / shot.fps, i++) {
        renderFrame(t);
        const p = path.join(dir, `f${String(i).padStart(3, '0')}.png`);
        fs.writeFileSync(p, canvas.toBuffer('image/png'));
        frames.push(p);
      }
      const mp4 = path.join(outDir, `${V}_${shot.id}_${shot.scene}.mp4`);
      execSync(`ffmpeg -y -loglevel error -framerate ${shot.fps} -i "${dir}/f%03d.png" -c:v libx264 -pix_fmt yuv420p -crf 20 "${mp4}"`, { stdio: 'inherit' });
      console.log(`saved ${mp4} (${frames.length} frames)`);
    } else {
      saveVariant(path.join(outDir, `${V}_${shot.id}_${shot.scene}.png`), shot.crop, shot.lo);
    }
  } catch (e) {
    console.error(`${shot.id} SKIP: ${e.message}`);
  }
}
console.log(`done ${variant} — timeline ${(tl.durationMs / 60000).toFixed(2)} min, beats ${tl.beats.length}, cuts ${tl.cutTimes.length}`);
