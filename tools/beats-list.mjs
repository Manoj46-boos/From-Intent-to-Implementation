/** beats-list.mjs — dump every beat: index, type, start, end, vo head. */
import path from 'node:path';
import fs from 'node:fs';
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

const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}.${String(Math.floor(ms % 1000)).padStart(3, '0')}`;
tl.beats.forEach((b, i) => {
  const vo = String(b.beat.vo ?? '').slice(0, 60).replace(/\n/g, ' ');
  const extra = b.beat.scene && b.beat.scene.type ? JSON.stringify(Object.keys(b.beat.scene)).slice(0, 80) : '';
  console.log(`#${String(i).padStart(3, '0')} ${fmt(b.startMs)}→${fmt(b.endMs)} ${String(b.beat.scene?.type).padEnd(16)} ${vo}`);
});
console.log(`TOTAL beats: ${tl.beats.length}, duration ${fmt(tl.durationMs)}`);
