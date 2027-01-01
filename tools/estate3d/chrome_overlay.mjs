// chrome_overlay.mjs — captions + progress rail from the existing 2D engine, rendered on a
// TRANSPARENT canvas so they can be laid over the 3D render (ffmpeg overlay). The 2D engine's
// karaoke caption system (measured Edge-TTS word clock) is reused as-is; nothing else is drawn.
//
// usage: node chrome_overlay.mjs --repo <repo> --manifest <manifest.json> --cut first
//        --from 0 --to 7000 --fps 30 --w 1920 --h 1080 --out-dir <dir>
// output: <dir>/c_00000.png ... (RGBA) + prints the ffmpeg overlay command
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const repo = path.resolve(arg('repo'));
const require = createRequire(path.join(repo, 'package.json'));
const { createCanvas, registerFont } = require('canvas');
for (const [f, family, weight] of [
  ['CormorantGaramond-500.ttf', 'Cormorant Garamond', 500], ['CormorantGaramond-600.ttf', 'Cormorant Garamond', 600],
  ['CormorantGaramond-700.ttf', 'Cormorant Garamond', 700], ['Manrope-400.ttf', 'Manrope', 400],
  ['Manrope-600.ttf', 'Manrope', 600], ['Manrope-700.ttf', 'Manrope', 700], ['Manrope-800.ttf', 'Manrope', 800],
]) registerFont(path.join(repo, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };
const B = (f) => require(path.join(repo, '.estate-build', f + '.js'));
const { SCRIPT, FIRST_UPLOAD_CUT } = B('script-data');
const { buildTimeline } = B('timeline');
const { drawCaptions, drawProgressBar } = B('textfx');

const manifest = JSON.parse(fs.readFileSync(path.resolve(arg('manifest')), 'utf8'));
const cut = arg('cut', 'first');
const fps = Number(arg('fps', 30));
const W = Number(arg('w', 1920)), H = Number(arg('h', 1080));
const tl = buildTimeline(manifest, fps, cut === 'first' ? FIRST_UPLOAD_CUT : SCRIPT);
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
const outDir = path.resolve(arg('out-dir', 'chrome'));
fs.mkdirSync(outDir, { recursive: true });
const from = Number(arg('from', 0)), to = Number(arg('to', tl.durationMs));
const n = Math.ceil((to - from) / 1000 * fps);
const sx = W / 1920, sy = H / 1080;
let written = 0;
for (let i = 0; i < n; i++) {
  const t = from + (i / fps) * 1000;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.scale(sx, sy);
  drawCaptions(ctx, 1920, 1080, tl.captionLines, t, { scale: 1, style: 'karaoke' });
  drawProgressBar(ctx, 1920, 1080, t, tl.durationMs, tl.chapters.map((c) => ({ startMs: c.startMs, index: c.index })));
  ctx.restore();
  const file = path.join(outDir, `c_${String(i).padStart(5, '0')}.png`);
  fs.writeFileSync(file, canvas.toBuffer('image/png'));
  written++;
}
console.log(`chrome: ${written} RGBA frames -> ${outDir} (timeline ${(tl.durationMs / 60000).toFixed(2)} min, ${W}x${H})`);
console.log('overlay with:  ffmpeg -framerate 30 -i <3d>/frames/f_%04d.png -framerate 30 -i ' + outDir +
  '/c_%05d.png -filter_complex "[0:v][1:v]overlay=format=auto" -c:v libx264 -crf 18 -pix_fmt yuv420p out.mp4');
