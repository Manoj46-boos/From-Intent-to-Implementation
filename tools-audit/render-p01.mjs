/**
 * render-p01.mjs — the Phase 0 / Phase 1 evidence harness (The Frame
 * Audit, the rig-surgery + signature-identity plan).
 *
 * Renders one anchored shot per fix, phase-aware: --phase before stamps
 * BEFORE_ prefixes (the pre-fix engine), --phase after stamps AFTER_
 * (the fixed engine). Figure crops anchor to the rig's TRUE drawn head
 * (figureHeadRegistry), so the framing survives the P0.6 desk-law move.
 *
 * Usage:
 *   node tools-audit/render-p01.mjs --phase before --out evidence/auditP/before
 *   node tools-audit/render-p01.mjs --phase after  --out evidence/auditP/after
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
const { accentPulse } = require(path.join(BUILD, 'stickman.js'));
const { figureHeadRegistry } = require(path.join(BUILD, 'stickman-v3.js'));
// (P0.1) the arm registry lands with the elbow-law change; the BEFORE
// phase runs against the pre-fix engine, where it does not exist yet.
const figureArmRegistry = (() => {
  try { return require(path.join(BUILD, 'stickman-v3.js')).figureArmRegistry ?? new Map(); }
  catch { return new Map(); }
})();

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
function groupSpanOf(key) {
  const hits = tl.beats.filter((b) => String(b.beat.scene.sceneKey ?? '') === key);
  if (!hits.length) throw new Error(`no beat with sceneKey ${key}`);
  return { startMs: hits[0].startMs, endMs: hits[hits.length - 1].endMs };
}
function wordTimesOf(beat) {
  const out = [];
  for (const s of beat.sentences) {
    for (const w of s.words) out.push(s.startMs + w.t);
  }
  return out;
}

const outDir = arg('out', path.join(REPO, 'evidence', 'auditP', arg('phase', 'before')));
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
  const report = { phase };

  // ── the canonical solo host beats ──────────────────────────────────────────
  const hostPresent = beatByKey('c5-host') ?? beatsOf('host')[0];      // presentR
  const hostCounsel = beatByKey('c0-host') ?? beatsOf('host')[0];      // counsel

  // P0.1 the elbow law — the presentR gesture arm, full solve check
  {
    renderAt(hostPresent.startMs + 2200);
    await save('P01_elbowLaw', headCrop('host', 900, 900, 40));
    report.P01_head = figureHeadRegistry.get('host') ?? null;
    report.P01_arm = figureArmRegistry.get('host') ?? null;
  }

  // P0.2 the hand — wrist-built mitt on the presentR palm glyph
  {
    renderAt(hostPresent.startMs + 2200);
    const arm = figureArmRegistry.get('host');
    const head = figureHeadRegistry.get('host');
    const hx = arm ? arm.hx : (head ? head.x + 160 : 400);
    const hy = arm ? arm.hy : (head ? head.y + 220 : 500);
    await save('P02_handMitt', [hx - 210, hy - 190, 420, 380]);
    report.P02_hand = { hx: Math.round(hx), hy: Math.round(hy) };
  }

  // P0.3 the face — mid-word, the speaking mouth + the spectacle temples
  {
    const wts = wordTimesOf(hostCounsel).filter((w) => w >= hostCounsel.startMs + 800);
    let best = null;
    for (const wt of wts) {
      const acc = accentPulse(wt + 55, wts);
      if (!best || acc > best.acc) best = { wt, acc };
    }
    renderAt(best ? best.wt + 55 : hostCounsel.startMs + 1400);
    const head = figureHeadRegistry.get('host');
    await save('P03_faceV2', head
      ? [head.x - 260, head.y - 230, 520, 470]
      : headCrop('host', 520, 470));
    report.P03_head = head ?? null;
  }

  // P0.4 the proportions — the whole figure, adult tailored ratio
  {
    renderAt(hostCounsel.startMs + 2400);
    await save('P04_proportions', headCrop('host', 760, 1060, 260));
  }

  // P0.5 the pocket square + the lapel — the chest hardware
  {
    renderAt(hostCounsel.startMs + 2400);
    const head = figureHeadRegistry.get('host');
    await save('P05_lapelPocket', head
      ? [head.x - 330, head.y + 90, 660, 560]
      : [100, 380, 660, 560]);
  }

  // P0.6 the desk law — the presenter at the desk's far edge (full frame)
  {
    renderAt(hostCounsel.startMs + 2400);
    await save('P06_deskLaw_host', null);
    const duo = beatByKey('c2-duo') ?? beatsOf('duoCounsel')[0];
    renderAt(duo.startMs + 1900);
    await save('P06b_deskLaw_duo', null);
    const roles = beatByKey('c6-roles') ?? beatsOf('duoCounsel')[1];
    if (roles) {
      renderAt(roles.startMs + 2000);
      await save('P06c_deskLaw_skeptic', null);
    }
  }

  // P1.1 the casting accessories — cane / satchel / tube
  {
    renderAt(hostCounsel.startMs + 2400);
    await save('P11_cane', headCrop('host', 760, 1060, 260));
    const roles = beatByKey('c6-roles') ?? beatsOf('duoCounsel')[1];
    renderAt(roles.startMs + 2000);
    await save('P11_satchel', headCrop('second', 760, 1060, 260));
    const defer = beatByKey('c2-duo') ?? beatsOf('duoCounsel')[0];
    renderAt(defer.startMs + 1200);
    await save('P11_tube', headCrop('second', 760, 1060, 260));
    report.P11_heads = {
      host: figureHeadRegistry.get('host') ?? null,
      second: figureHeadRegistry.get('second') ?? null,
    };
  }

  // P1.2 the tailoring — lapel fill, cuff hairlines, hem step, under-arm
  {
    renderAt(hostCounsel.startMs + 2400);
    const head = figureHeadRegistry.get('host');
    await save('P12_tailoring', head
      ? [head.x - 360, head.y + 60, 720, 640]
      : [80, 360, 720, 640]);
  }

  // P1.3 the contact rim — the skeptic's jab lands ON its target
  {
    const roles = beatByKey('c6-roles') ?? beatsOf('duoCounsel')[1];
    renderAt(roles.startMs + 2000);
    const arm = figureArmRegistry.get('second');
    if (arm) {
      await save('P13_contactRim', [arm.hx - 260, arm.hy - 220, 520, 440]);
      report.P13_hand = { hx: Math.round(arm.hx), hy: Math.round(arm.hy) };
    } else {
      await save('P13_contactRim', headCrop('second', 620, 520));
    }
  }

  // P1.4 the portraits — the salon hang with the lineage plates
  {
    const span = groupSpanOf('c0-reunion');
    renderAt(span.startMs + 900);
    await save('P14_portraits', [80, 110, 1560, 600]);
  }

  fs.writeFileSync(path.join(outDir, `_report_${phase}.json`), JSON.stringify(report, null, 2));
  console.log(`\nphase ${phase} → ${outDir}  (${saved.length} files)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
