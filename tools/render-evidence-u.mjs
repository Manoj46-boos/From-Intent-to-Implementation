/**
 * render-evidence-u.mjs — the U8..U21 fix-evidence harness.
 *
 * Renders the per-fix BEFORE/AFTER frames for the Tier-1/2/3 premium pass:
 * each fix owns named shots (scene, nth occurrence, frac or absolute
 * offset), full frames plus zoom crops. Run once on the pre-fix tree and
 * once on the post-fix tree:
 *
 *   node tools/render-evidence-u.mjs --phase before --out <dir> [--only U8,U9]
 *   node tools/render-evidence-u.mjs --phase after  --out <dir> [--only U8,U9]
 *
 * Shots are keyed by (sceneType, nth, frac) or an absolute-ms resolver so
 * the same timeline moment is captured on both sides of a fix.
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
  registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
}
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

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

// ── beat lookup helpers ──────────────────────────────────────────────────────
function beatsOfType(type) {
  return tl.beats.filter((b) => String(b.beat.scene.type) === type);
}
function beatT(type, nth = 0, frac = 0.55) {
  const hits = beatsOfType(type);
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) throw new Error(`no beat of type ${type}`);
  return Math.round(b.startMs + (b.endMs - b.startMs) * frac);
}
/** absolute ms = beat start + offset (for landing/strike/onset moments) */
function beatOffset(type, nth, offMs) {
  const hits = beatsOfType(type);
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) throw new Error(`no beat of type ${type}`);
  return Math.round(b.startMs + offMs);
}
/** the nth sentence onset inside a beat (the reveal clock) */
function sentenceOnset(type, nth, si) {
  const hits = beatsOfType(type);
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) throw new Error(`no beat of type ${type}`);
  const s = b.sentences[Math.min(si, b.sentences.length - 1)];
  return Math.round(s.startMs + 340);
}
/** the next cadence-pulse peak inside a beat (act clock 3600ms, peak ~420ms in) */
/** the LAST beat of a type (the film's final run of that scene) */
function lastBeatT(type, frac = 0.55) {
  const hits = beatsOfType(type);
  const b = hits[hits.length - 1];
  if (!b) throw new Error(`no beat of type ${type}`);
  return Math.round(b.startMs + (b.endMs - b.startMs) * frac);
}
function pulsePeak(type, nth, actOffset = 1) {
  const hits = beatsOfType(type);
  const b = hits[Math.min(nth, hits.length - 1)];
  const base = Math.ceil((b.startMs + actOffset * 3600) / 3600) * 3600;
  return Math.round(base + 420);
}

// ── the U-fix shot list ──────────────────────────────────────────────────────
// crop: [x, y, w, h] rendered at 2x zoom beside nothing (single file each).

/** find the nth duoCounsel beat with a given scene `mode` prop */
function duoBeatWithMode(mode, nth = 0) {
  const hits = tl.beats.filter(
    (b) => String(b.beat.scene.type) === 'duoCounsel' && String(b.beat.scene.mode ?? '') === mode
  );
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) throw new Error(`no duoCounsel beat with mode ${mode}`);
  return b;
}
function duoModeT(mode, nth, frac) {
  const b = duoBeatWithMode(mode, nth);
  return Math.round(b.startMs + (b.endMs - b.startMs) * frac);
}

const SHOTS = [
  // U8 — the ledger desk: cards land ON the desk plane
  { fix: 'U8', name: 'ledger-desk_statCards',      at: () => beatT('statCards', 0, 0.62), crops: [[0, 560, 1920, 520]] },
  { fix: 'U8', name: 'ledger-desk_caseTimeline',   at: () => beatT('caseTimeline', 0, 0.62), crops: [[0, 560, 1920, 520]] },
  // U9 — the figure scale law: the presenter stops being a stamp
  // (wealthRiver carries the law's biggest visible delta: 2.3 → 2.6)
  { fix: 'U9', name: 'presenter-scale_statCards',  at: () => beatT('statCards', 0, 0.75), crops: [[1280, 120, 640, 960]] },
  { fix: 'U9', name: 'presenter-scale_wealthRiver', at: () => beatT('wealthRiver', 0, 0.62), crops: [[640, 300, 640, 780]] },
  // U10 — the reach law: walk to the object, no straight-arm park
  // (micro-harness: a staged engage target 700px beyond the arm — the
  // exact skewer the report cites — before and after the law)
  { fix: 'U10', name: 'reach-law_citeCollapse',    at: () => beatT('citeCollapse', 0, 0.7), crops: [[1240, 80, 680, 1000]] },
  { fix: 'U10', name: 'reach-law_heirsLadder',     at: () => beatT('heirsLadder', 0, 0.6), crops: [[1240, 80, 680, 1000]] },
  { fix: 'U10', name: 'reach-law_walk',            micro: 'reachWalk', crops: [[250, 60, 1670, 1020]] },
  { fix: 'U10', name: 'reach-law_engaged',         micro: 'reachEngaged', crops: [[250, 60, 1670, 1020]] },
  // U11 — closed anatomy: neck wedge / shoulder caps / pelvis / joints
  { fix: 'U11', name: 'anatomy_host-full',         at: () => beatT('host', 0, 0.5) },
  { fix: 'U11', name: 'anatomy_neck-shoulder',     at: () => beatT('host', 0, 0.5), crops: [[300, 60, 620, 480]] },
  { fix: 'U11', name: 'anatomy_pelvis-knee',       at: () => beatT('host', 0, 0.5), crops: [[300, 520, 620, 560]] },
  // U12 — hair identity: the casting survives 320px
  { fix: 'U12', name: 'hair_duoCounsel',           at: () => beatT('duoCounsel', 0, 0.55), crops: [[180, 60, 900, 480]] },
  { fix: 'U12', name: 'hair_skeptic',              at: () => duoModeT('roles', 0, 0.55), crops: [[900, 100, 1020, 640]] },
  // U13 — hand compensation: the mitt at data rigs
  { fix: 'U13', name: 'hand_statCards',            at: () => beatOffset('statCards', 0, 1450), crops: [[1000, 240, 680, 560]] },
  // U14 — face floor at rig < 2.4 (micro-harness figure, rig 2.2)
  { fix: 'U14', name: 'face-floor_micro-rig2.2',   micro: 'face', crops: [[250, 40, 400, 420]] },
  // U15 — grounding and light: shadow, halo, gold sole rim
  { fix: 'U15', name: 'ground-light_wealthRiver',  at: () => beatT('wealthRiver', 0, 0.62), crops: [[560, 620, 900, 380]] },
  { fix: 'U15', name: 'ground-light_host-halo',    at: () => beatT('host', 0, 0.5) },
  // U16 — secondary motion: hem sway + watch settle + head lag
  { fix: 'U16', name: 'secondary_host-torso',      at: () => sentenceOnset('host', 0, 2), crops: [[300, 80, 700, 760]] },
  // U17 — squash & stretch above the perception floor
  { fix: 'U17', name: 'squash_micro-land',         micro: 'land', crops: [[180, 160, 540, 460]] },
  { fix: 'U17', name: 'stretch_statCards-push',    at: () => beatOffset('statCards', 0, 1256), crops: [[1000, 240, 680, 460]] },
  // U18 — sentence-keyed reveals + the completed save artifact
  { fix: 'U18', name: 'reveals_decisionMatrix',    at: () => sentenceOnset('decisionMatrix', 0, 2) },
  { fix: 'U18', name: 'reveals_statCards-early',   at: () => sentenceOnset('statCards', 0, 1) },
  { fix: 'U18', name: 'artifact_auditCard-end',    at: () => lastBeatT('auditCard', 0.94) },
  // U19 — perceptible ambience: the room breathes, the figure shifts
  { fix: 'U19', name: 'ambience_pulse-peak',       at: () => pulsePeak('statCards', 0, 2) },
  { fix: 'U19', name: 'ambience_weight-shift',     at: () => pulsePeak('statCards', 0, 2), crops: [[1280, 120, 640, 960]] },
  // U20 — the camera edits: push + drift on the sentence onset
  { fix: 'U20', name: 'camera_onset-push',         at: () => sentenceOnset('statCards', 0, 2) },
  // U21 — narrator state changes above the perception floor
  { fix: 'U21', name: 'narrator_host-accent',      at: () => sentenceOnset('host', 0, 1), crops: [[300, 60, 640, 700]] },
];

// the U14 micro-harness: a direct drawStickmanV3 call at rig 2.2 — the rig
// the face-floor law governs (after U9 no film beat stages below 2.4).
function renderMicroFace() {
  const { drawStickmanV3 } = require(path.join(BUILD, 'stickman-v3.js'));
  const { POSES } = require(path.join(BUILD, 'stickman.js'));
  const { paintBg } = require(path.join(BUILD, 'theme.js'));
  const c = createCanvas(900, 500);
  const g = c.getContext('2d');
  paintBg(g, 900, 500, 800, 'steel');
  drawStickmanV3(g, 450, 470, 2.2, 800, {
    pose: POSES.counsel,
    talk: 0.6,
    beatT: 800,
    subject: false,
    figureTag: 'micro',
    shadow: 0.4,
  });
  return c.toBuffer('image/png');
}

// the U10 micro-harness: a deskPresenter staging whose engage target sits
// ~700px beyond the arm — the straight-arm park the reach law exists to
// kill. Two moments: mid-walk (the reroute) and engaged (hand ON object).
function renderMicroReach(t) {
  const { deskPresenter } = require(path.join(BUILD, 'scenes-cast.js'));
  const { paintBg, drawChapterRoom } = require(path.join(BUILD, 'theme.js'));
  const W = 1920, H = 1080;
  const c = createCanvas(W, H);
  const g = c.getContext('2d');
  const ctx = {
    ctx: g, W, H, t,
    speaking: false, gWordTimes: [], wordTexts: [],
    sentenceId: undefined, prevSentenceId: undefined, sentenceT: undefined,
    chapterTone: 'ledger',
  };
  paintBg(g, W, H, t, 'ledger');
  drawChapterRoom(g, W, H, 'ledger', t);
  // the far target — a small card plate at mid-left, 700px from the stage
  g.save();
  g.fillStyle = 'rgba(242,235,219,0.92)';
  g.strokeStyle = 'rgba(212,175,55,0.7)';
  g.lineWidth = 2;
  g.beginPath();
  g.rect(W * 0.30, H * 0.42, 150, 96);
  g.fill();
  g.stroke();
  g.restore();
  deskPresenter(ctx, {
    x: W * 0.80,
    rig: 2.7,
    gesture: 'presentL',
    pointAt: { x: W * 0.30, y: H * 0.42, w: 150, h: 96, hand: 'palm' },
  });
  return c.toBuffer('image/png');
}

// the U17 micro-harness: the land-squash at rig 2.7 with no desk in the
// way — the knee fold and root drop are the classic principles, shown at
// the exact rig the film stages (landAt 110ms = the pulse's peak).
function renderMicroLand() {
  const { drawStickmanV3 } = require(path.join(BUILD, 'stickman-v3.js'));
  const { POSES } = require(path.join(BUILD, 'stickman.js'));
  const { paintBg } = require(path.join(BUILD, 'theme.js'));
  const c = createCanvas(900, 640);
  const g = c.getContext('2d');
  paintBg(g, 900, 640, 300, 'steel');
  drawStickmanV3(g, 450, 590, 2.7, 300, {
    pose: POSES.counsel,
    talk: 0,
    beatT: 300,
    subject: false,
    figureTag: 'micro-land',
    shadow: 0.4,
    landAt: 110,
  });
  return c.toBuffer('image/png');
}

const phase = arg('phase', 'before');
const outDir = arg('out', path.join(REPO, 'evidence-u', phase));
const only = arg('only', '');
const onlySet = only ? new Set(only.split(',').map((s) => s.trim())) : null;
fs.mkdirSync(outDir, { recursive: true });

async function main() {
  for (const shot of SHOTS) {
    if (onlySet && !onlySet.has(shot.fix)) continue;
    const prefix = phase === 'after' ? 'AFTER_' : 'BEFORE_';
    let buf;
    if (shot.micro === 'face') {
      buf = renderMicroFace();
    } else if (shot.micro === 'reachWalk') {
      buf = renderMicroReach(700);
    } else if (shot.micro === 'reachEngaged') {
      buf = renderMicroReach(1800);
    } else if (shot.micro === 'land') {
      buf = renderMicroLand();
    } else {
      const tMs = shot.at();
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#0A1220';
      ctx.fillRect(0, 0, W, H);
      drawFrame(ctx, tl, tMs, OPTS);
      buf = canvas.toBuffer('image/png');
    }
    const file = path.join(outDir, `${prefix}${shot.fix}_${shot.name}.png`);
    fs.writeFileSync(file, buf);
    if (shot.crops) {
      const src = await loadImage(buf);
      for (let ci = 0; ci < shot.crops.length; ci++) {
        const [cx, cy, cw, ch] = shot.crops[ci];
        const z = createCanvas(cw * 2, ch * 2);
        const zc = z.getContext('2d');
        zc.imageSmoothingEnabled = true;
        zc.imageSmoothingQuality = 'high';
        zc.drawImage(src, cx, cy, cw, ch, 0, 0, cw * 2, ch * 2);
        fs.writeFileSync(
          path.join(outDir, `${prefix}${shot.fix}_${shot.name}_crop${ci}.png`),
          z.toBuffer('image/png')
        );
      }
    }
    console.log(`${phase} ${shot.fix} ${shot.name} done`);
  }
  console.log(`phase ${phase} → ${outDir}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
