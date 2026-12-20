/**
 * probe-clasp-audit.cjs — (U6 / F-41) THE REGRESSION PROBE.
 *
 * The clasp bug class shipped four "panel-verified" rounds because nothing
 * pinned the rig math: the handshake's two hands never met, and no test
 * asserted it. This probe renders the staged handshake's shake window
 * through the REAL engine (same compile, same fonts) and asserts, on the
 * rig's own solved geometry (figureArmRegistry):
 *
 *   A1 (CLASP-1) both hands land ON the clasp: |Δhand| ≤ 20px at the
 *               pump's top and bottom clocks.
 *   A2 (F-19)   the grip PUMPS: the clasp pair travels ≥ 10px vertical
 *               between the pump's extremes (2.5Hz handshake, not the
 *               old ±4px 4.2Hz tremor).
 *   A3 (F-17)   no silent reach failure: every reach clamp recorded for
 *               the duo during the shake is ≤ 60px (telemetry from the
 *               rig itself, not the staging layer's word).
 *   A4 (F-38)   the guard's exemption report is PRINTED — exemptions are
 *               visible QA facts.
 *
 * Usage: node tools/probe-clasp-audit.cjs [--key c6-roles]
 * Exit 0 = all assertions pass; exit 1 = the bug class is back.
 */
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync, spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

const REPO = path.resolve(path.dirname(__filename), '..');
const BUILD = path.join(REPO, '.estate-build');
const require2 = createRequire(__filename);

const arg = (name, def = undefined) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};

// ── ensure the engine build exists (delegates to frame-dump's compile —
// the ONE compile list lives in tools/engine-files.mjs, F-40) ──────────────
if (!fs.existsSync(path.join(BUILD, 'director.js'))) {
  console.log('(probe) compiling the engine via frame-dump (the shared compile list)…');
  spawnSync('node', [path.join(REPO, 'tools', 'frame-dump.mjs'), '--at', '1000', '--out', path.join(BUILD, 'warm.png')], { stdio: 'inherit', cwd: REPO });
}

// ── fonts (the same OFL faces the studio bundles) ───────────────────────────
const { createCanvas, registerFont } = require2(path.join(REPO, 'node_modules', 'canvas'));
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

const { SCRIPT, FIRST_UPLOAD_CUT } = require2(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require2(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require2(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require2(path.join(BUILD, 'director.js'));
const stickmanV3 = require2(path.join(BUILD, 'stickman-v3.js'));
const collision = require2(path.join(BUILD, 'collision.js'));
const theme = require2(path.join(BUILD, 'theme.js'));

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
const tl = buildTimeline(manifest, 30, SCRIPT);

const key = arg('key', 'c6-roles');
const beat = tl.beats.find((b) => String(b.beat.scene.sceneKey) === key && String(b.beat.scene.type) === 'duoCounsel');
if (!beat) {
  console.error(`(probe) no duoCounsel beat with sceneKey ${key}`);
  process.exit(2);
}
if (String(beat.beat.scene.mode ?? '') !== 'roles') {
  console.error(`(probe) beat ${key} is not a 'roles' duo beat (mode=${beat.beat.scene.mode}) — pick the handshake beat`);
  process.exit(2);
}

const OPTS = {
  captions: 'karaoke',
  channelName: 'The Estate Ledger',
  nextVideoTitle: 'The Trust Nobody Audits',
  watermark: true,
  progressBar: true,
};

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

// the shake window: beat-local 500–1700ms. The pump (F-19) runs 2.5Hz
// (400ms period) with the arc peaking at ts-250 = 100 (top, beatT 850)
// and ts-250 = 300 (bottom, beatT 1050) — half a period apart. A third
// clock (1250) sits one full period after the top: the period evidence.
const SH0 = 500, SH1 = 1700;
const CLOCKS = [850, 1050, 1250];

const samples = [];
let worstClamp = { tag: '', deficit: 0, kind: '' };
const exemptions = new Map();

console.log(`(probe) rendering ${key} shake window (beat ${Math.round(beat.startMs)}–${Math.round(beat.endMs)}ms)…`);
for (const bt of CLOCKS) {
  const tAbs = beat.startMs + bt;
  collision.resetGuard('probe');
  collision.collisionGuard.enabled = true;
  stickmanV3.figureReachClamps.length = 0;
  drawFrame(ctx, tl, tAbs, OPTS);
  const host = stickmanV3.figureArmRegistry.get('host');
  const second = stickmanV3.figureArmRegistry.get('second');
  if (!host || !second) {
    console.error(`(probe) FAIL: figureArmRegistry missing tags at ${bt}ms — got [${[...stickmanV3.figureArmRegistry.keys()].join(', ')}]`);
    process.exit(1);
  }
  samples.push({
    beatT: bt,
    hostHand: { x: Math.round(host.hx), y: Math.round(host.hy) },
    secondHand: { x: Math.round(second.hx), y: Math.round(second.hy) },
    dx: Math.round(Math.abs(host.hx - second.hx)),
    dy: Math.round(Math.abs(host.hy - second.hy)),
  });
  console.log(`  beatT ${bt}ms  host(${samples.at(-1).hostHand.x},${samples.at(-1).hostHand.y})  second(${samples.at(-1).secondHand.x},${samples.at(-1).secondHand.y})  |Δ| = ${samples.at(-1).dx}px / ${samples.at(-1).dy}px`);
  // (F-17) reach telemetry — the clamps the rig itself recorded
  for (const c of stickmanV3.figureReachClamps) {
    if (c.kind === 'reach' && c.deficit > worstClamp.deficit) worstClamp = { tag: c.tag, deficit: c.deficit, kind: c.kind };
  }
  for (const [k, v] of collision.exemptionReport()) exemptions.set(k, (exemptions.get(k) ?? 0) + v);
}

// ── assertions ──────────────────────────────────────────────────────────────
let failed = 0;
const A1 = samples.every((s) => s.dx <= 20 && s.dy <= 20);
if (!A1) { failed++; console.error(`FAIL A1 (CLASP-1): the two hands do not meet on the clasp — ${JSON.stringify(samples)}`); }
else console.log('PASS A1 (CLASP-1): both hands land ON the clasp (|Δ| ≤ 20px) at both pump clocks');

const pumpTravel = Math.abs(samples[0].hostHand.y - samples[1].hostHand.y);
const A2 = pumpTravel >= 10;
if (!A2) { failed++; console.error(`FAIL A2 (F-19): the clasp pumps only ${pumpTravel}px between extremes — the handshake reads as a tremor (< 10px travel)`); }
else console.log(`PASS A2 (F-19): the grip pumps ${pumpTravel}px between extremes (±13px arc law, 400ms period)`);

const A3 = worstClamp.deficit <= 60;
if (!A3) { failed++; console.error(`FAIL A3 (F-17): a reach clamp of ${Math.round(worstClamp.deficit)}px fired for "${worstClamp.tag}" — the contact is unreachable, the staging must close`); }
else console.log(`PASS A3 (F-17): worst reach clamp during the shake = ${Math.round(worstClamp.deficit)}px ${worstClamp.tag ? `(${worstClamp.tag})` : '(none)'} — inside the honest envelope`);

console.log(`A4 (F-38) exemption report (aggregated over the shake window): ${
  exemptions.size ? [...exemptions.entries()].map(([k, v]) => `${k}×${v}`).join(', ') : 'none'}`);

console.log(theme.typeFloorSummary());

if (failed) {
  console.error(`(probe) ${failed} assertion(s) FAILED — the clasp bug class is back. Fix before shipping.`);
  process.exit(1);
}
console.log('(probe) ALL ASSERTIONS PASS — the clasp math is pinned.');
