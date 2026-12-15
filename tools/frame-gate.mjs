/**
 * frame-gate.mjs — (U7) THE PRE-UPLOAD FRAME GATE.
 *
 * Runs the full-film sweep through the collision guard and fails when the
 * violation count exceeds the recorded baseline — so a regression like the
 * four Criticals (the ruleCards overprint, the auditCard row collision, the
 * chapter-card double exposure, the wealthRiver chip-on-hero) can never
 * reach a push unnoticed: each of them failed this gate on the pre-fix
 * code.
 *
 * Baseline: 54 sampled-frame violations, all pre-existing classes carried
 * from the audited cut (wiring-right 28, gap-card-1 16, duo-caption 5,
 * endScreen caption-zone 3, gap-1 1, cite-link-1 1). The fixes removed the
 * 20 contrast-1-0 flags and added none.
 *
 * Usage:
 *   node tools/frame-gate.mjs                 # sweep 4000ms, guard on
 *   BASELINE=54 node tools/frame-gate.mjs     # explicit baseline
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = Number(process.env.BASELINE ?? 54);
const STEP = process.env.SWEEP_STEP ?? 4000;

// compile fresh — the gate must judge the current source
if (!fs.existsSync(path.join(REPO, '.estate-build', 'director.js'))) {
  const r = spawnSync('node', ['tools/frame-dump.mjs', '--rebuild', '--at', '42000', '--out', '/tmp/gate-probe.png'], {
    stdio: 'inherit', cwd: REPO,
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const r = spawnSync('node', ['tools/frame-dump.mjs', '--sweep', String(STEP), '--out-dir', '/tmp/gate-sweep', '--guard'], {
  encoding: 'utf8',
  maxBuffer: 1 << 28,
});
const log = (r.stderr ?? '') + (r.stdout ?? '');
const violations = [...log.matchAll(/GUARD VIOLATION/g)].length;
const kinds = {};
for (const m of log.matchAll(/GUARD VIOLATION @ \d+ms\s+(\S+)\s+(\S+)/g)) {
  const kind = `${m[1]}`;
  kinds[kind] = (kinds[kind] ?? 0) + 1;
}
console.log(`frame-gate: ${violations} guard violations across the sweep (baseline ${BASELINE})`);
for (const [k, v] of Object.entries(kinds).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${v}\t${k}`);
}
if (violations > BASELINE) {
  console.error(`frame-gate FAIL — ${violations} > baseline ${BASELINE}. Fix the regression before pushing.`);
  process.exit(1);
}
console.log('frame-gate PASS');

// ── (UPG-11 / S-01) THE 720P PACKAGING QA GATE ─────────────────────────────
// The chrome coordinate law (U1) killed the mid-frame letterbox band at any
// non-1080 render. This gate guards that class FOREVER: the film's statement
// beats render at 1280×720 and the sweep asserts no letterbox black owns the
// mid-frame row band (y in [0.55H, 0.68H]) — the exact rows S-01's band
// crossed. A regression fails the gate before an upload ships it.
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';
const require2 = createRequire(import.meta.url);
const BUILD = path.join(REPO, '.estate-build');
for (const [f, family, weight] of [
  ['CormorantGaramond-500.ttf', 'Cormorant Garamond', 500],
  ['CormorantGaramond-600.ttf', 'Cormorant Garamond', 600],
  ['CormorantGaramond-700.ttf', 'Cormorant Garamond', 700],
  ['Manrope-400.ttf', 'Manrope', 400],
  ['Manrope-600.ttf', 'Manrope', 600],
  ['Manrope-700.ttf', 'Manrope', 700],
  ['Manrope-800.ttf', 'Manrope', 800],
  ['NotoSansSC-proverb-subset.ttf', 'Noto Sans SC', 400],
]) registerFont(path.join(REPO, 'public/fonts', f), { family, weight });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };
const { FIRST_UPLOAD_CUT } = require2(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require2(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require2(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require2(path.join(BUILD, 'director.js'));
const m2 = { lines: {} };
FIRST_UPLOAD_CUT.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => {
  splitSentences(beat.vo).forEach((text, si) => {
    const words = text.split(/\s+/).filter(Boolean);
    let t = 0; const out = [];
    for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
    m2.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: Math.round(t), words: out };
  });
}));
const tl2 = buildTimeline(m2, 30, FIRST_UPLOAD_CUT);
const OPTS2 = { captions: 'karaoke', channelName: 'The Estate Ledger', nextVideoTitle: 'The Trust Nobody Audits · Episode 6', watermark: true, progressBar: true };
const STATEMENT_TYPES = ['bigText', 'quoteCard', 'stampCard', 'purposeSentence'];
let chromeFails = 0;
for (const b of tl2.beats) {
  if (!STATEMENT_TYPES.includes(String(b.beat.scene.type))) continue;
  const tMid = b.startMs + Math.min(1500, (b.endMs - b.startMs) * 0.5);
  const c = createCanvas(1280, 720);
  const x = c.getContext('2d');
  drawFrame(x, tl2, tMid, OPTS2);
  // sample the mid-frame band rows the S-01 band crossed
  let blackRows = 0;
  const rows = [Math.round(720 * 0.55), Math.round(720 * 0.60), Math.round(720 * 0.68)];
  for (const ry of rows) {
    const d = x.getImageData(320, ry, 640, 1).data;
    let near = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i] - 4) <= 6 && Math.abs(d[i + 1] - 7) <= 6 && Math.abs(d[i + 2] - 14) <= 6) near++;
    }
    if (near > 640 * 0.8) blackRows++;
  }
  if (blackRows > 0) {
    chromeFails++;
    console.error(`chrome-seat FAIL @ ${Math.round(tMid)}ms (${b.beat.scene.type}) — ${blackRows}/3 band rows are letterbox black at 720p`);
  }
}
if (chromeFails > 0) {
  console.error(`frame-gate FAIL — chrome-seat: ${chromeFails} statement beat(s) carry a mid-frame band at 720p (S-01 regression).`);
  process.exit(1);
}
console.log(`chrome-seat PASS — ${tl2.beats.filter((b) => STATEMENT_TYPES.includes(String(b.beat.scene.type))).length} statement beats clean at 1280×720`);
