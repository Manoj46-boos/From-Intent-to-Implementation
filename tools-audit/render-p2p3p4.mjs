/**
 * render-p2p3p4.mjs — the Phase 2 / Phase 3 / Phase 4 evidence harness
 * (The Frame Audit: the motion pass, the staging laws, the retention pack).
 *
 * --phase before renders the PRE-fix engine (HEAD before this pass) with
 * BEFORE_ prefixes; --phase after renders the fixed engine with AFTER_
 * prefixes. One anchored shot per prescription so the panel can verify
 * each fix pixel against pixel.
 *
 * Usage:
 *   node tools-audit/render-p2p3p4.mjs --phase before --out evidence/auditP2/before
 *   node tools-audit/render-p2p3p4.mjs --phase after  --out evidence/auditP2/after
 */

import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont, loadImage } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.estate-build');

const arg = (name, def = undefined) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};

// ── compile the engine fresh ─────────────────────────────────────────────────
execSync(
  ['node_modules/.bin/tsc', 'src/lib/engine/*.ts',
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
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
const { figureHeadRegistry, figureArmRegistry } = require(path.join(BUILD, 'stickman-v3.js'));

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

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

function renderAt(tMs) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0A1220';
  ctx.fillRect(0, 0, W, H);
  drawFrame(ctx, tl, tMs, OPTS);
}

const beatsOf = (type) => tl.beats.filter((b) => String(b.beat.scene.type) === type);
const beatByKey = (key) => tl.beats.find((b) => String(b.beat.scene.sceneKey ?? '') === key);
function wordTimesOf(beat) {
  const out = [];
  for (const s of beat.sentences) {
    for (const w of s.words) out.push(s.startMs + w.t);
  }
  return out;
}

const outDir = arg('out', path.join(REPO, 'evidence', 'auditP2', arg('phase', 'before')));
const phase = arg('phase', 'before');
const prefix = phase === 'after' ? 'AFTER_' : 'BEFORE_';
fs.mkdirSync(outDir, { recursive: true });

const saved = [];
async function save(name, crop) {
  const buf = canvas.toBuffer('image/png');
  fs.writeFileSync(path.join(outDir, `${prefix}${name}.png`), buf);
  saved.push(name);
  if (crop) {
    let [cx, cy, cw, ch] = crop;
    cx = Math.max(0, Math.min(W - 2, Math.round(cx)));
    cy = Math.max(0, Math.min(H - 2, Math.round(cy)));
    cw = Math.min(cw, W - cx); ch = Math.min(ch, H - cy);
    const src = await loadImage(buf);
    const z = createCanvas(Math.min(cw * 2, 1500), Math.min(ch * 2, 1500));
    const zc = z.getContext('2d');
    zc.imageSmoothingEnabled = true;
    zc.imageSmoothingQuality = 'high';
    const k = Math.min(1500 / cw, 1500 / ch, 2);
    zc.drawImage(src, cx, cy, cw, ch, 0, 0, cw * k, ch * k);
    fs.writeFileSync(path.join(outDir, `${prefix}${name}_zoom.png`), z.toBuffer('image/png'));
    saved.push(`${name}_zoom`);
  }
  console.log(`shot ${name} done`);
}

/** a figure crop anchored to the rig's TRUE drawn head (registry). */
function headCrop(tag, w = 860, h = 820, dy = -140) {
  const head = figureHeadRegistry.get(tag);
  if (!head) return null;
  const cx = head.x, cy = head.y + dy + h * 0.28;
  return [cx - w / 2, cy - h / 2, w, h];
}

async function main() {
  // ── P2.1 the walk pace — mid-stride on the statCards walk-in ──────────────
  {
    const b = beatByKey('c1-claim') ?? beatsOf('statCards')[0];
    renderAt(b.startMs + 430);   // the walk is live (walkMs ≥ 600ms at both paces)
    await save('P21_walkStride', headCrop('presenter', 780, 1000, 200));
  }

  // ── P2.2 the landing — pelvis sink + the heel-first toe roll ──────────────
  {
    const b = beatByKey('c1-claim') ?? beatsOf('statCards')[0];
    // the land window opens at walkMs; ride 55ms into it (the roll reads)
    renderAt(b.startMs + 935);
    const head = figureHeadRegistry.get('presenter');
    await save('P22_landToeRoll', head ? [head.x - 420, 560, 840, 470] : [1200, 560, 840, 470]);
  }

  // ── P2.3 / P2.4 the strike — stretch, compression, smear, wrist ───────────
  {
    const b = beatByKey('c1-claim') ?? beatsOf('statCards')[0];
    const wts = wordTimesOf(b).filter((w) => w >= b.startMs + 3600);
    const wt = wts[Math.floor(wts.length / 2)] ?? b.startMs + 5200;
    renderAt(wt + 128);   // the stretch peak (1.09)
    const arm = figureArmRegistry.get('presenter');
    await save('P23_strikeStretch', arm ? [arm.hx - 380, arm.hy - 320, 760, 640] : headCrop('presenter', 760, 640));
    renderAt(wt + 318);   // two frames after the peak — the 0.98 compression
    const arm2 = figureArmRegistry.get('presenter');
    await save('P23_strikeCompress', arm2 ? [arm2.hx - 380, arm2.hy - 320, 760, 640] : headCrop('presenter', 760, 640));
    renderAt(wt + 228);   // the wrist spring's first overshoot (P2.4)
    const arm3 = figureArmRegistry.get('presenter');
    await save('P24_wristSpring', arm3 ? [arm3.hx - 240, arm3.hy - 200, 480, 400] : headCrop('presenter', 480, 400));
  }

  // ── P2.5 the silk wipe — the three-sine hem, the gold bloom, the veil ─────
  {
    const card = tl.chapterCards[1] ?? tl.chapterCards[0];
    const wipeDur = Math.min(700, card.endMs - card.startMs);
    renderAt(card.startMs + Math.round(wipeDur * 0.42));
    await save('P25_silkRippleHem', null);
    renderAt(card.startMs + Math.round(wipeDur * 0.94));
    await save('P25_goldBloom', null);
    renderAt(card.startMs - 60);
    await save('P25_navyVeilDip', null);
  }

  // ── P3.2 the presenter column — gapBars: hero numerals, honest reach ──────
  {
    const b = beatByKey('c2-gap') ?? beatsOf('gapBars')[0];
    renderAt(b.startMs + Math.round((b.endMs - b.startMs) * 0.62));
    await save('P32_presenterColumn', null);
  }

  // ── P4.3 the hero numerals — statCards ────────────────────────────────────
  {
    const b = beatByKey('c1-claim') ?? beatsOf('statCards')[0];
    renderAt(b.startMs + Math.round((b.endMs - b.startMs) * 0.55));
    await save('P43_statHero', null);
  }
  {
    const b = beatByKey('c2-asia') ?? beatsOf('gapBars')[1] ?? beatsOf('gapBars')[0];
    renderAt(b.startMs + 1450);
    await save('P43_gapBloom', null);
  }

  // ── P4.2 the thumbnail candidates — AFTER only (the harness is new) ───────
  if (phase === 'after') {
    for (const v of [0, 1, 2]) {
      execSync(
        ['node', 'tools/frame-dump.mjs', '--thumb', String(v),
          '--out', path.join(outDir, `${prefix}P42_thumbnail_v${v}.png`)].join(' '),
        { stdio: 'inherit', cwd: REPO }
      );
      saved.push(`P42_thumbnail_v${v}`);
    }
  }

  fs.writeFileSync(path.join(outDir, `_report_${phase}.json`), JSON.stringify({
    phase,
    shots: saved,
    note: 'P2.1 stride 380px/880ms; P2.2 toe roll + pelvis sink; P2.3 stretch 1.09 + compression 0.98 + smear 0.35; P2.4 wrist 3px two overshoots; P2.5 three-sine hem + one-frame bloom + navy veil; P3.2 column 0.86W-1.0W + reach clamp; P4.3 hero numerals; P4.2 thumb harness',
  }, null, 2));
  console.log(`\nphase ${phase} → ${outDir}  (${saved.length} files)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
