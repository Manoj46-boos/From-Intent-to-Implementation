/** find-vo.mjs — locate beats whose VO matches a regex; print beat idx + scene type. */
import path from 'node:path';
import { createRequire } from 'node:module';
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BUILD = path.join(REPO, '.estate-build');
const require = createRequire(path.join(REPO, 'tools', 'x.mjs'));
const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const rx = new RegExp(process.argv[2], 'i');
SCRIPT.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    if (rx.test(beat.vo)) console.log(`ch${ci} b${bi} type=${beat.scene?.type}  "${beat.vo.slice(0,110)}"`);
  });
});
