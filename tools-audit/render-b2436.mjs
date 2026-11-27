/**
 * render-b2436.mjs — the B24..B36 audit evidence harness.
 * Renders the defect shot list anchored to SCENE KEYS (not absolute ms),
 * so the evidence stays aligned across the B36 chapter-card duration change.
 * Also prints a colorimetric report (B30 coat/wall separation).
 *
 * Usage:
 *   node tools-audit/render-b2436.mjs --phase before --out evidence/auditB/before
 *   node tools-audit/render-b2436.mjs --phase after  --out evidence/auditB/after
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
const { poseAt, accentPulse } = require(path.join(BUILD, 'stickman.js'));
const { figureHeadRegistry } = require(path.join(BUILD, 'stickman-v3.js'));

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

// ── beat lookup helpers ──────────────────────────────────────────────────────
const beatsOf = (type) => tl.beats.filter((b) => String(b.beat.scene.type) === type);
const beatByKey = (key) => tl.beats.find((b) => String(b.beat.scene.sceneKey ?? '') === key);
/** the beat whose group sceneKey matches (scene groups share the key) */
function groupSpanOf(key) {
  const hits = tl.beats.filter((b) => String(b.beat.scene.sceneKey ?? '') === key);
  if (!hits.length) throw new Error(`no beat with sceneKey ${key}`);
  return { startMs: hits[0].startMs, endMs: hits[hits.length - 1].endMs };
}
/** word onsets for a beat (absolute ms), like the director builds them */
function wordTimesOf(beat) {
  const out = [];
  for (const s of beat.sentences) {
    for (const w of s.words) out.push(s.startMs + w.t);
  }
  return out;
}

const outDir = arg('out', path.join(REPO, 'evidence', 'auditB', arg('phase', 'before')));
const phase = arg('phase', 'before');
const prefix = phase === 'after' ? 'AFTER_' : 'BEFORE_';
fs.mkdirSync(outDir, { recursive: true });

const saved = [];
async function save(name, crops = []) {
  const buf = canvas.toBuffer('image/png');
  const p = path.join(outDir, `${prefix}${name}.png`);
  fs.writeFileSync(p, buf);
  saved.push(p);
  for (let ci = 0; ci < crops.length; ci++) {
    const [cx, cy, cw, ch] = crops[ci];
    const src = await loadImage(buf);
    const z = createCanvas(Math.min(cw * 2, 1600), Math.min(ch * 2, 1600));
    const zc = z.getContext('2d');
    zc.imageSmoothingEnabled = true;
    zc.imageSmoothingQuality = 'high';
    const sw = Math.min(cw, 800), sh = Math.min(ch, 800);
    zc.drawImage(src, cx, cy, sw, sh, 0, 0, sw * 2, sh * 2);
    const zp = path.join(outDir, `${prefix}${name}_zoom${ci}.png`);
    fs.writeFileSync(zp, z.toBuffer('image/png'));
    saved.push(zp);
  }
  console.log(`shot ${name} done`);
}

// ── the colorimetric probe (B30) ─────────────────────────────────────────────
function samplePx(x, y) {
  const d = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
  return [d[0], d[1], d[2]];
}
function relLum([r, g, b]) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a, b) {
  const l1 = relLum(a), l2 = relLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

async function main() {
  const report = {};

  // ── B24 the walk (feet skate) — portraitWall gather entrance ─────────────
  {
    const span = groupSpanOf('c0-reunion');
    // walkIn runs its clock 900ms ahead of the beat, 2400ms walk → mid-walk
    for (const [tag, off] of [['f0', 150], ['f1', 700], ['f2', 1250], ['f3', 1800]]) {
      renderAt(span.startMs + off);
      await save(`B24_walkSkate_${tag}`, [[Math.max(0, 320), 300, 900, 640]]);
    }
  }

  // ── B24b the second walk register — the claim-card push-in ───────────────
  {
    const stat = beatsOf('statCards');
    const b = stat[0];
    renderAt(b.startMs + 700);
    await save('B24b_statCardsWalk', [[1150, 200, 760, 760]]);
  }

  // ── B25 the land squash — portraitWall arrival (landAt t=1500) ───────────
  {
    const span = groupSpanOf('c0-reunion');
    renderAt(span.startMs + 1560);
    await save('B25_landSquash', [[Math.max(0, 300), 380, 800, 540]]);
  }

  // ── B26 + B27 the strike stretch + the wrist follow-through ──────────────
  {
    // the first long speaking host beat
    const hosts = beatsOf('host').filter((b) => b.sentences.length > 1);
    const b = hosts[0];
    const wts = wordTimesOf(b).filter((w) => w >= b.startMs + 400);
    // find the onset with the strongest accent just after it fires
    let best = null;
    for (const wt of wts) {
      const acc = accentPulse(wt + 60, wts);
      if (!best || acc > best.acc) best = { wt, acc };
    }
    const tShot = best.wt + 60;
    renderAt(tShot);
    await save('B26_strikeStretch', [[1050, 260, 820, 620]]);
    await save('B27_wristFollow', [[1050, 260, 820, 620]]);
    report.B26_onset = { tMs: Math.round(tShot), acc: Math.round(best.acc * 1000) / 1000 };
  }

  // ── B28 the anticipation — the pre-gesture counter-lean ──────────────────
  {
    const hosts = beatsOf('host').filter((b) => b.sentences.length > 1);
    const b = hosts[0];
    // poseAt runs t+200; the pre-window (amplified post-fix) is active when
    // (t+200) mod 4600 ∈ [0.72·4600−260, 0.72·4600] → probe the deep point
    const cycle = 4600;
    const deep = 0.72 * cycle - 40 - 200; // beat-local t where the coil bottoms
    // find a beat-local time inside the speaking window that hits (deep mod cycle)
    let shotT = null;
    for (let off = 400; off < b.endMs - b.startMs - 400; off += 10) {
      const m = (off + 200) % cycle;
      if (Math.abs(m - (0.72 * cycle - 40)) < 30) { shotT = off; break; }
    }
    if (shotT !== null) {
      renderAt(b.startMs + shotT);
      await save('B28_anticipation', [[880, 140, 900, 780]]);
      report.B28 = { tMs: Math.round(b.startMs + shotT) };
    }
  }

  // ── B29 the smear — the claim-card push (smear 0.85) ─────────────────────
  {
    const stat = beatsOf('statCards');
    const b = stat[0];
    const wts = wordTimesOf(b).filter((w) => w >= b.startMs + 1200 && w <= b.startMs + 2200);
    let best = null;
    for (const wt of wts) {
      const acc = accentPulse(wt + 60, wts);
      if (!best || acc > best.acc) best = { wt, acc };
    }
    renderAt(best ? best.wt + 60 : b.startMs + 1400);
    await save('B29_smearGhost', [[1000, 200, 880, 700]]);
  }

  // ── B30 the coat on the wall — value separation probe ────────────────────
  {
    const hosts = beatsOf('host').filter((b) => b.sentences.length > 1);
    const b = hosts[0];
    renderAt(b.startMs + 2200);
    await save('B30_coatOnWall', []);
    // sample the figure's TRUE coat and the wall beside it — anchored to
    // the drawn head registry, not a guessed coordinate
    const head = figureHeadRegistry.get('host') ?? figureHeadRegistry.get('presenter');
    if (head) {
      // the coat: the darkest navy pixel on the torso line (head.y + 5.2r)
      const torsoY = Math.round(head.y + head.r * 5.2);
      let coat = null, coatLum = 1e9;
      for (let dx = -70; dx <= 70; dx += 2) {
        const px2 = samplePx(head.x + dx, torsoY);
        const l = relLum(px2);
        if (l < coatLum) { coatLum = l; coat = px2; }
      }
      // the wall: the same height, 200px clear of the figure's centerline
      const wall = samplePx(head.x + (head.x < W / 2 ? 260 : -260), torsoY);
      report.B30 = {
        head: { x: Math.round(head.x), y: Math.round(head.y), r: Math.round(head.r) },
        coatPx: coat, wallPx: wall,
        coatHex: '#' + coat.map((v) => v.toString(16).padStart(2, '0')).join(''),
        wallHex: '#' + wall.map((v) => v.toString(16).padStart(2, '0')).join(''),
        contrast: Math.round(contrast(coat, wall) * 100) / 100,
      };
    }
  }

  // ── B31 the wall plate motif — statCards right flank ─────────────────────
  {
    const stat = beatsOf('statCards');
    const b = stat[0];
    renderAt(b.startMs + 2400);
    await save('B31_wallPlate', [[1480, 130, 440, 420]]);
  }

  // ── B32 the ancestor portraits — the salon hang ──────────────────────────
  {
    const span = groupSpanOf('c0-reunion');
    renderAt(span.startMs + 900);
    await save('B32_ancestorPortraits', [[80, 120, 1500, 560]]);
  }

  // ── B33 the chrome stack — a dense data beat, full frame ─────────────────
  {
    const wr = beatByKey('c2-river');
    const b = wr ?? beatsOf('wealthRiver')[0];
    renderAt(b.startMs + 1500);
    await save('B33_chromeStack', []);
  }

  // ── B34 the statement holds with no figure ───────────────────────────────
  {
    const qc = beatByKey('c3-odyssseus') ?? beatsOf('quoteCard')[0];
    renderAt(qc.startMs + 1400);
    await save('B34_quoteCard_noFigure', []);
    const sc = beatByKey('c1-stamp') ?? beatsOf('stampCard')[0];
    renderAt(sc.startMs + 1200);
    await save('B34_stampCard_noFigure', []);
  }

  // ── B35 the bare charts ──────────────────────────────────────────────────
  {
    const tc = beatByKey('c7-tail') ?? beatsOf('tailChart')[0];
    renderAt(tc.startMs + 1800);
    await save('B35_tailChart', [[80, 120, 1450, 700]]);
    const pr = beatsOf('passRates')[0];
    if (pr) {
      renderAt(pr.startMs + 1800);
      await save('B35_barRow', [[100, 120, 1500, 700]]);
    }
    const rs = beatsOf('readinessSplit')[0];
    if (rs) {
      renderAt(rs.startMs + 1800);
      await save('B35_gauge', [[100, 120, 1500, 700]]);
    }
  }

  // ── B36 the chapter card hold ────────────────────────────────────────────
  {
    const card = tl.chapterCards[0];
    renderAt(card.startMs + 700);
    await save('B36_chapterCard_hold', []);
    report.B36 = { chapterCardDurMs: card.endMs - card.startMs, filmMin: Math.round(tl.durationMs / 6000) / 10 };
  }

  fs.writeFileSync(path.join(outDir, `_report_${phase}.json`), JSON.stringify(report, null, 2));
  console.log(`\nphase ${phase} → ${outDir}  (${saved.length} files)`);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
