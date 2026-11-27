/** render-plan.mjs — compute the exact render times for the audit frames. */
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.estate-build');

globalThis.document = { createElement: () => ({}) };
globalThis.OffscreenCanvas = class { constructor() {} };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));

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

const CARD_DUR = 1400;
// chapter card windows: card ci covers [chStart - CARD_DUR, chStart]
tl.chapters.forEach((c) => {
  if (c.index > 0) {
    console.log(`chapterCard ${c.index}: [${c.startMs - CARD_DUR}, ${c.startMs}] mid=${c.startMs - CARD_DUR / 2} "${c.title}"`);
  }
});

const want = process.argv.slice(2);
for (const w of want) {
  const [type, nthS, fracS] = w.split(':');
  const nth = Number(nthS ?? 0);
  const frac = Number(fracS ?? 0.6);
  const hits = tl.beats.filter((b) => String(b.beat.scene.type) === type);
  const b = hits[Math.min(nth, hits.length - 1)];
  if (!b) { console.log(`${type}: NOT FOUND`); continue; }
  const t = Math.round(b.startMs + (b.endMs - b.startMs) * frac);
  console.log(`${type}#${nth} f${frac} -> ${t}ms  (beat ${b.startMs}-${b.endMs} ch${b.chapter})`);
}
