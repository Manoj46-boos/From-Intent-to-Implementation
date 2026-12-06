/**
 * evidence-pairs.mjs — renders the critique report's cited frames, named
 * by fix-id, so every Part-2 flaw gets a BEFORE/AFTER pair from the SAME
 * scene + timestamp (the report's own evidence times, estimator timeline,
 * same as frame-dump.mjs).
 *
 * Usage:
 *   node tools/evidence-pairs.mjs --tag before --out-dir evidence/before
 *   node tools/evidence-pairs.mjs --tag after  --out-dir evidence/after
 *   node tools/evidence-pairs.mjs --tag before --ids S11,S25 --out-dir ...
 *   (--rebuild forces a fresh tsc pass; default reuses .estate-build)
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
const flag = (name) => process.argv.includes(`--${name}`);

if (flag('rebuild') || !fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'easing', 'theme', 'stage', 'collision', 'composition', 'effects', 'particles',
    'stickman', 'stickman-v3', 'charts', 'textfx', 'scene-context', 'scene-props',
    'score', 'audio', 'timeline', 'script-data', 'scenes-host', 'scenes-data', 'scenes-text',
    'scene-registry', 'director',
  ].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(
    ['node_modules/.bin/tsc', ...files,
      '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
      '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--strict'].join(' '),
    { stdio: 'inherit', cwd: REPO }
  );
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
  captions: 'karaoke', channelName: 'The Estate Ledger',
  nextVideoTitle: 'The Trust Nobody Audits \u00b7 Episode 6',
  watermark: true, progressBar: true,
};

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

function beatTime(type, nth = 0, frac = 0.55) {
  const hits = tl.beats.filter((b) => String(b.beat.scene.type) === type);
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) throw new Error(`no beat of type ${type}`);
  return b.startMs + (b.endMs - b.startMs) * frac;
}

// ── the item table: id → absolute ms (the report's own evidence times) ──────
const ITEMS = [
  // engine-wide
  { id: 'A1', t: 42000 },                    // particles absent on a host frame
  { id: 'A2', t: 185479 },                    // verdict slam furniture (slam+50ms: ring + jolt)
  { id: 'A3', t: 480000 },                    // neck seam, duoCounsel medium shot
  { id: 'A4', t: 340000 },                   // far arm, contrastColumns staging
  { id: 'A5', t: 110000 },                    // near palm resting ON the ivory 90% card
  { id: 'A6', t: 149089 },                   // face reaction at the '2022' word strike
  { id: 'A7', t: 375000 },                   // TYPE_FLOOR crowding, readinessSplit
  { id: 'A8', t: 81800 },                    // chapter card double exposure
  { id: 'A8b', t: 82400 },                   //  . . .  second look
  { id: 'A9', t: 60000 },                    // white-egg halo behind the host head
  { id: 'A10', t: 1200000 },                 // duoCounsel leave walk zone
  // scenes
  { id: 'S11', t: 300 },                     // $100M card over portrait plate
  { id: 'S12', t: 1530000 },                 // presenter ON the portrait wall (c8)
  { id: 'S13', t: 1000 },                    // filler plates / duplicate busts
  { id: 'S14', t: 20000 },                   // dim-phase grey wall
  { id: 'S15a', t: 875000 },                 // host hold motion-pair 1
  { id: 'S15b', t: 878600 },                 // host hold motion-pair 2 (+3.6s)
  { id: 'S16', scene: 'host', nth: 0, frac: 0.55 }, // ch0 host wall plate family
  { id: 'S17', t: 78000 },                   // prop doc enters alone
  { id: 'S18', t: 690000 },                  // statementSeal (bigText beat 11:22)
  { id: 'S19', scene: 'quoteCard', nth: 1, frac: 0.6 }, // bottom-heavy plate
  { id: 'S20', t: 100000 },                  // proverb cards cross the desk edge
  { id: 'S21', t: 120000 },                  // hero numeral crowding (90%)
  { id: 'S21b', t: 300000 },                 // 1/3 plate edge-to-edge
  { id: 'S22', t: 120000, sub: 'second-card' },
  { id: 'S24', t: 181000 },                  // citeCollapse deep hold (30s in)
  { id: 'S24b', t: 160000 },                 // citeCollapse early collapse
  { id: 'S25a', t: 200000 },                 // treeCollapse walk strip
  { id: 'S25b', t: 200600 },
  { id: 'S25c', t: 201200 },
  { id: 'S25d', t: 201800 },
  { id: 'S26', t: 201500 },                  // dots pop off the seen fist
  { id: 'S27', t: 210000 },                  // thread fan scribble
  { id: 'S28', t: 200900 },                  // dots behind the walking figure
  { id: 'S29', t: 510000 },                  // passRates floating range bars
  { id: 'S30', t: 460000 },                  // gapBars floating plates
  { id: 'S31', t: 325000 },                  // contrastColumns plate/presenter
  { id: 'S32', t: 340000, sub: 'grid' },     // contrastColumns shared grid
  { id: 'S33', t: 375000, sub: 'stack' },    // readinessSplit cramped stack
  { id: 'S34', t: 430000 },                  // APAC chip on the $124T
  { id: 'S35', t: 430000, sub: 'ribbon' },   // heirs ribbon from the body
  { id: 'S36', t: 740000 },                  // PRITZKER row collisions
  { id: 'S37', t: 554000 },                  // CASE FILE kicker drift (GUCCI)
  { id: 'S38', t: 660000 },                  // h51Lock spacing
  { id: 'S39', t: 1005000 },                 // orgBodies third card to 0.976W
  { id: 'S40', scene: 'threeCircle', nth: 0, frac: 0.6 }, // unlabelled center
  { id: 'S41', t: 1130000 },                 // folder covers headline tail
  { id: 'S42', t: 1260000 },                 // heirsLadder rungs behind presenter
  { id: 'S43', t: 1050000 },                 // ruleCards overprint garble
  { id: 'S44', t: 1075000 },                 // ruleCards blank parchment half
  { id: 'S45a', t: 795000 },                 // reckoning claims (9s in)
  { id: 'S45b', t: 806000 },                 // reckoning near-collide (70%)
  { id: 'S46', t: 1200000, sub: 'hands' },   // duoCounsel mid-air hands
  { id: 'S47', t: 1490000 },                 // auditCard kicker/text collision
  { id: 'S48', t: 1470000 },                 // auditCard blank lower half
  { id: 'S49', t: 1555000 },                 // commentPrompt mid-clause wrap
  { id: 'S50', t: 1592000 },                 // endScreen titles fill to edge
];

const tag = arg('tag', 'before');
const outDir = arg('out-dir', path.join(REPO, 'evidence', tag));
const idsFilter = arg('ids') ? arg('ids').split(',') : null;
fs.mkdirSync(outDir, { recursive: true });

let n = 0;
for (const item of ITEMS) {
  if (idsFilter && !idsFilter.includes(item.id)) continue;
  const t = item.t ?? beatTime(item.scene, item.nth ?? 0, item.frac ?? 0.55);
  ctx.clearRect(0, 0, W, H);
  drawFrame(ctx, tl, t, OPTS);
  const file = path.join(outDir, `${item.id}.png`);
  fs.writeFileSync(file, canvas.toBuffer('image/png'));
  console.log(`${item.id} @ ${Math.round(t)}ms -> ${file}`);
  n++;
}
console.log(`(${tag}) rendered ${n} evidence frames; timeline ${(tl.durationMs / 60000).toFixed(1)} min`);
