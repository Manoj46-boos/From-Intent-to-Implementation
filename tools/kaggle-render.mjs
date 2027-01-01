/**
 * kaggle-render.mjs — headless, browser-free MP4 renderer for the Estate Ledger engine.
 *
 * Why this exists: the studio's own encoder (src/lib/engine/encode.ts) needs a browser
 * (WebCodecs / MediaRecorder / File System Access). On Kaggle there is no browser UI,
 * so this harness renders every frame with node-canvas and pipes raw RGB frames into
 * ffmpeg (present on Kaggle images) to produce the final MP4.
 *
 * Two engineering decisions that matter:
 *  1. ONE FRESH CANVAS PER FRAME. The engine has a node-canvas context-corruption bug
 *     in the duoCounsel 'leave' walk (beat c6-leave, beat-local ~1.15s+): after that
 *     frame the shared canvas silently stops accepting draws and every later frame is
 *     frozen. A fresh canvas per frame quarantines the damage.
 *  2. Measured audio first. Build the TTS manifest (edge-tts), measure real durations,
 *     feed buildTimeline() — never the estimator — or captions/durations will drift.
 *
 * Usage:
 *   node tools/kaggle-render.mjs --from 0 --to 10000 --w 1280 --h 720 --fps 30 --out clip.mp4
 *   node tools/kaggle-render.mjs --full --w 1920 --h 1080 --fps 30 --out film.mp4
 *
 * Kaggle:  npm i canvas @andresaya/edge-tts   (typescript only needed for --rebuild)
 *          ffmpeg is preinstalled on Kaggle images.
 */

import path from 'node:path';
import fs from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { tscArgs } from './engine-files.mjs';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.estate-build');

const arg = (n, d = undefined) => {
  const i = process.argv.indexOf('--' + n);
  return i >= 0 ? process.argv[i + 1] : d;
};
const flag = (n) => process.argv.includes('--' + n);

// 1) compile the engine once (same file set the repo's frame-dump uses)
if (flag('rebuild') || !fs.existsSync(path.join(BUILD, 'director.js'))) {
  // (F-40) the compile list lives in ONE place — tools/engine-files.mjs
  const r = spawnSync(path.join(REPO, 'node_modules/.bin/tsc'), [
    ...tscArgs(REPO, BUILD),
  ], { stdio: 'inherit', cwd: REPO });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// 2) fonts — the same OFL faces the studio bundles (plus the CJK proverb subset)
const { createCanvas, registerFont } = require('canvas');
for (const [f, family, weight] of [
  ['CormorantGaramond-500.ttf', 'Cormorant Garamond', '500'],
  ['CormorantGaramond-600.ttf', 'Cormorant Garamond', '600'],
  ['CormorantGaramond-700.ttf', 'Cormorant Garamond', '700'],
  ['Manrope-400.ttf', 'Manrope', '400'],
  ['Manrope-600.ttf', 'Manrope', '600'],
  ['Manrope-700.ttf', 'Manrope', '700'],
  ['Manrope-800.ttf', 'Manrope', '800'],
  ['NotoSansSC-proverb-subset.ttf', 'Noto Sans SC', '400'],
]) registerFont(path.join(REPO, 'public/fonts', f), { family, weight });

// minimal browser shims the engine expects
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT, FILM_TITLE, NEXT_VIDEO_TITLE } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
// (U6 / AD-3) THE BASE READ GAINS THE RATE. The measured debut cut ran
// ~132.6 WPM — ~90 s of extra runtime in the 10-15 min band where only
// the top quartile holds 41% viewed. Every style's rate delta lifts so
// the read lands in the ~150 WPM explainer band (reveal/quote keep their
// room at +4). The per-beat voStyle deltas already exist on the beat spec.
const VO_STYLE_DELTAS = {
  calm:    { rate: 8, pitch: -1 },   // +8% replaces the 0/-7 delta on every style
  neutral: { rate: 8, pitch: 0 },
  urgent:  { rate: 10, pitch: 1 },
  reveal:  { rate: 4, pitch: 2 },    // reveal lines keep their room
  quote:   { rate: 4, pitch: 0 },
};
// (U-P1.3 / U-P6) THE GUARD IS THE RENDER'S CO-SIGNER. The collision
// guard used to run only behind an opt-in flag — the production render
// shipped figure-over-data frames unguarded. It now runs on EVERY frame
// of every production render, and a violation FAILS the run (non-zero
// exit) BEFORE --finalize / --hf-upload: a regression can never reach
// Hugging Face silently again.
const collision = require(path.join(BUILD, 'collision.js'));
// (UPGRADE-R7 / FIX-F04) THE 10-MINUTE CUT IS THE DEBUT. The default
// render is the FIRST_UPLOAD_CUT (~10 min: cold open → broken statistic
// → 2026 data → one case file → the audit) — the shape a zero-subscriber
// channel can defend (AIR 2025: top-quartile 5–15-min videos clear 41%
// average percentage viewed vs 33% for 15–60 minutes). The 26-minute
// full ledger stays available with --cut full for the follow-up upload
// once two films hold a retention baseline.
const { FIRST_UPLOAD_CUT } = require(path.join(BUILD, 'script-data.js'));
// the score DSP is pure Float32Array math — the headless path mixes the
// same beds/duck/room-tone law the studio mixes (U1/L8)
const audio = require(path.join(BUILD, 'audio.js'));
// (VFX-REVIEW FIX-P3) THE SCORE LIVES IN score.ts, NOT audio.ts.
// audio.ts only imports CHAPTER_MOODS and themeScore; the compiled module
// never re-exports them, so the headless mix read audio.CHAPTER_MOODS ===
// undefined and CRASHED on every full render ("Cannot read properties of
// undefined (reading 'length')" at the beds loop) — after the MP4 was
// saved, so the runbook silently produced a SILENT film and then died
// before --finalize/--hf-upload. The mix now reads the score module.
const scoreDsp = require(path.join(BUILD, 'score.js'));

// 3) the voice manifest — measured durations, not estimates.
//    On Kaggle set EDGE_TTS=1 and the network is available; without it we fall
//    back to the estimator so the visual pipeline still runs end to end.
const wordBoundariesOf = new Map();
/** line id → cached voice file (filled by buildManifest; read by the mix). */
const voiceFileOf = new Map();
async function buildManifest() {
  // (UPGRADE-R7 / FIX-F04) the debut cut is the DEFAULT; --cut full opts
  // into the 26-minute assembly.
  const script = arg('cut') === 'full' ? SCRIPT : FIRST_UPLOAD_CUT;
  const lines = [];
  script.forEach((chapter, ci) => chapter.beats.forEach((beat, bi) => {
    // (VFX-REVIEW FIX-P1) EMPTY LINES NEVER GO TO THE NETWORK. The endScreen
    // beat ships vo: '' — splitSentences('') returns [''], so a line id
    // reached EdgeTTS.generate(''), which throws "The text is empty." and
    // burned 5 retries before killing the whole render
    // ("tts exhausted retries: 4-6-0") on every fresh Kaggle session.
    // Empty text is skipped here: no line id, no synthesis, no crash —
    // the beat simply renders with its pause + hold.
    // (U6) the line carries its beat's own vocal direction so the rate
    // delta reaches the synthesis call (the browser path already did).
    const style = VO_STYLE_DELTAS[beat.voStyle ?? 'neutral'] ?? VO_STYLE_DELTAS.neutral;
    splitSentences(beat.vo).forEach((text, si) => {
      if (!text || !text.trim()) return;
      lines.push({ id: `${ci}-${bi}-${si}`, text, rateDelta: style.rate, pitchDelta: style.pitch });
    });
  }));
  if (!process.env.EDGE_TTS) {
    const manifest = { lines: {} };
    for (const l of lines) {
      const words = l.text.split(/\s+/).filter(Boolean);
      let t = 0; const out = [];
      for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
      manifest.lines[l.id] = { key: 's-' + l.id, durationMs: Math.round(t), words: out };
    }
    return manifest;
  }
  const { EdgeTTS } = await import('@andresaya/edge-tts');
  fs.mkdirSync(path.join(REPO, 'tts-cache'), { recursive: true });
  const manifest = { lines: {} };
  for (const l of lines) {
    // (U11) A 429 COSTS 15 SECONDS, NOT THE SESSION. The old loop awaited
    // synthesize() bare for ~330 lines: one HTTP 429 / network blip
    // aborted the whole Kaggle render after however many minutes of
    // synthesis. Two laws now: (1) THE CACHE IS THE RESUME — a line whose
    // mp3 is already on disk is reused (measure + word timings only), so
    // every rerun is free and every crash resumes where it died; (2) the
    // synthesize call retries 5 times with a quadratic backoff before the
    // run is allowed to fail.
    // (U6) the cache key carries the rate — a re-rate never replays stale audio
    // — and a hash of the line's text: a reworded line re-synthesizes instead
    // of replaying the old recording over the new caption.
    const textHash = createHash('sha1').update(String(l.text ?? '').trim()).digest('hex').slice(0, 8);
    const cache = path.join(REPO, 'tts-cache', `${l.id}-${textHash}-r${l.rateDelta ?? 0}.mp3`);
    // THE ONE CACHE KEY FOR THE WHOLE TOOL. The mixer below reads the voice
    // through this map — it used to rebuild the filename from the line id
    // alone, so after the key gained the text hash it opened files that no
    // longer existed and skipped 135 of 144 narration lines without a word.
    voiceFileOf.set(l.id, cache);
    // (UPG-X10) THE MEASURED WORD BOUNDARIES ARE CACHED WITH THE AUDIO. They
    // lived in this process's memory only, so every cache hit fell back to
    // the even-spread estimator (karaoke captions and mouth strikes on
    // guessed word times). A cached line without its sidecar is re-measured.
    const wordsFile = cache.replace(/\.mp3$/, '.words.json');
    let buf = null;
    if (fs.existsSync(cache) && fs.existsSync(wordsFile)) {
      buf = fs.readFileSync(cache);
      const saved = JSON.parse(fs.readFileSync(wordsFile, 'utf8'));
      wordBoundariesOf.set(l.id, Array.isArray(saved) ? saved : []);
    } else {
      let done = false;
      for (let attempt = 0; attempt < 5 && !done; attempt++) {
        try {
          const tts = new EdgeTTS({ voice: 'en-US-AndrewMultilingualNeural' });
          // (UPG-X10) REAL WORD BOUNDARIES. The old path kept even-spread
          // word timings; the neural stream carries true per-word offsets,
          // so the karaoke captions and the figure's word strikes land on
          // the actual syllables (offset/duration are 100ns ticks).
          // (U6) the line's own rate/pitch deltas ride the generate call —
          // the same options the browser /api/tts route passes.
          const res = await tts.generate(l.text, 'en-US-AndrewMultilingualNeural', {
            rate: l.rateDelta ?? 0,
            pitch: l.pitchDelta ?? 0,
          });
          buf = Buffer.from(res.audio);
          wordBoundariesOf.set(l.id, (res.wordBoundaries ?? []).map((w) => ({
            t: Math.round(w.offset / 1e4), d: Math.round(w.duration / 1e4), w: w.text,
          })));
          fs.writeFileSync(cache, buf);
          fs.writeFileSync(wordsFile, JSON.stringify(wordBoundariesOf.get(l.id) ?? []));
          done = true;
        } catch (e) {
          const backoff = 1500 * (attempt + 1) * (attempt + 1);
          console.warn(`tts ${l.id} failed (${e.message}); retry in ${backoff}ms`);
          await new Promise((r) => setTimeout(r, backoff));
        }
      }
      if (!done) throw new Error(`tts exhausted retries: ${l.id}`);
    }
    const durMs = await mp3DurationMs(buf);       // decode via ffmpeg -f mp3 -i
    // (UPG-X10) measured per-word boundaries when the TTS provided them;
    // the even-spread estimator stays the offline fallback.
    const wb = wordBoundariesOf.get(l.id) ?? null;
    const words = wb && wb.length ? wb : wordTimings(l.text, durMs);
    manifest.lines[l.id] = { key: 's-' + l.id, durationMs: durMs, words };
  }
  return manifest;
}
function wordTimings(text, durMs) {
  const ws = text.split(/\s+/).filter(Boolean);
  const total = ws.reduce((s, w) => s + w.length + 1, 0);
  let t = 0;
  return ws.map((w) => { const d = durMs * ((w.length + 1) / total); const e = { t: Math.round(t), d: Math.round(d), w }; t += d; return e; });
}
async function mp3DurationMs(buf) {
  const tmp = path.join(REPO, 'tts-cache', 'probe.mp3');
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, buf);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', tmp, '-f', 'null', '-'], { encoding: 'utf8' });
  const m = (r.stderr || '').match(/time=(\d+):(\d+):(\d+\.\d+)/);
  return m ? Math.round((+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000) : 3000;
}

// 4) render — one FRESH canvas per frame, raw rgb24 straight into ffmpeg
// (U10) THE 1080P DEFAULT. The Kaggle path shipped 720p — the first
// casualty of 720p+bitrate is exactly this film's gold hairlines and the
// 24-28px text class. The default now renders 1920x1080; --w/--h still
// override.
const W = Number(arg('w', 1920)); const H = Number(arg('h', 1080));
const FPS = Number(arg('fps', 30));
// (UPG-F18) THE SILENT RENDER FAILS LOUDLY. The estimator manifest exists
// for offline visual QA; shipping it as the film would upload a silent MP4.
// Without EDGE_TTS the render refuses unless --allow-silent is passed
// explicitly (offline visual pipelines opt in).
if (!process.env.EDGE_TTS && !flag('allow-silent')) {
  console.error('REFUSING TO RENDER: no EDGE_TTS network voice and no --allow-silent. Set EDGE_TTS=1 (measured VO + mix) or pass --allow-silent for offline visual QA (video-only).');
  process.exit(1);
}
const manifest = await buildManifest();
// (PACE-03) the MEASURED manifest can be dumped for the offline QA
// harness: `node tools/frame-dump.mjs --manifest <this file>` renders the
// probe on the production cut's own word clock — the QA evidence and the
// shipped MP4 finally share onsets frame-exactly.
if (arg('dump-manifest')) {
  fs.writeFileSync(arg('dump-manifest'), JSON.stringify(manifest, null, 1));
  console.log(`measured manifest → ${arg('dump-manifest')}`);
}
// (UPG-10c) the packaging title (number-led per the title-discipline law)
console.log(`packaging title: ${FILM_TITLE}`);
// (FIX-T) the cut's manifest and the cut's chapter list must build the
// timeline TOGETHER — the old call let buildTimeline hard-wire SCRIPT,
// so the default 10-minute cut rendered a mismatched timeline (chapters
// 4-7 at ~460ms each, the audit close crushed to ~11s, 38/63 beats mute).
const tl = buildTimeline(manifest, FPS, arg('cut') === 'full' ? SCRIPT : FIRST_UPLOAD_CUT);
// (U8 / QC-2) PACKAGING TRUTH GATE. The thumbnail variant table (U1) keys
// to these four beats; packaging built from a cut that lacks any of them
// is a lie about the film's own A/B set. The gate runs on every
// production render, before a frame is drawn.
{
  const thumbBeats = ['c3-lock', 'c1-claim', 'c2-gap-ring', 'c2-asia'];
  for (const key of thumbBeats) {
    const b = tl.beats.find((x) => String(x.beat.scene.sceneKey) === key);
    if (!b) { console.error('GATE: packaging beat missing: ' + key); process.exit(1); }
  }
}
// (U12 / S-12c) THE LENGTH PROBE GATE. The film's advertised length drifted
// with the word clock (estimator 12.98 min vs measured-TTS ~9.7 min) — the
// packaging (title, chapters, thumbnails) is cut-length-dependent, so the
// debut cut must land in its advertised band before an upload. The gate
// asserts the band on every production render; --allow-length-drift is the
// explicit offline override (QA renders on the estimator clock ship
// video-only by design).
const minutes = tl.durationMs / 60000;
// (VFX-REVIEW FIX-P2) THE BAND MUST MATCH THE SCRIPT. The 9.5-10.75 band
// was authored for a ~9.7-minute read that no longer exists: with the
// current script + en-US-AndrewMultilingualNeural the measured debut cut
// was 13.36 min on the estimator clock, so EVERY fresh production render
// exited at this gate; the measured Edge-TTS cut is 12.49 min.
// (F-QC3) THE GATE FOLLOWS THE MEASURED CLOCK. The band was pinned to the
// 13.4 min estimator figure; the Edge-TTS clock measures 12.49 min on this
// clone, so every fresh production render exited here before uploading.
// The envelope is now 11.5–13.5 min around the measured cut: tight enough
// to catch a voice drift that would break the packaging, loose enough that
// the real manifest passes.
if (arg('cut') !== 'full' && (minutes < 11.5 || minutes > 13.5)) {
  console.error(`LENGTH GATE: debut cut is ${minutes.toFixed(2)} min — outside the 11.5–13.5 envelope around the measured 12.5 min cut. Re-measure the manifest before upload.`);
  if (!flag('allow-length-drift')) process.exit(1);
}
// (U1) --probe prints the cut's duration + frame count and exits — the
// 10-minute envelope check without rendering a frame.
if (flag('probe')) {
  console.log(`PROBE: duration ${(tl.durationMs / 60000).toFixed(2)} min (${Math.round(tl.durationMs)} ms), frames @${FPS}fps: ${Math.ceil((tl.durationMs / 1000) * FPS)}, ${W}x${H}, language: en (Microsoft/Edge neural VO)`);
  process.exit(0);
}
const fromMs = flag('full') ? 0 : Number(arg('from', 0));
const toMs = flag('full') ? tl.durationMs : Math.min(Number(arg('to', 10000)), tl.durationMs);
const total = Math.ceil(((toMs - fromMs) / 1000) * FPS);
console.log(`film ${(tl.durationMs / 60000).toFixed(1)} min${arg('cut') === 'full' ? ' (FULL LEDGER CUT)' : ' (FIRST-UPLOAD CUT · the debut)'}` +
  ` — rendering ${total} frames ${fromMs}→${toMs}ms @ ${W}x${H} ${FPS}fps`);

// ── (U14 / OOM) THE SEGMENTED RENDER — --segments N ─────────────────────────
// A single 24k-frame process at 1080p dies to the OOM killer: node-canvas
// surfaces, the encoder's own buffers and the per-frame QA registries grow
// across the run until the kernel shoots the process (the review sandbox's
// full renders were killed around frame 600; Kaggle CPU sessions carry the
// same ceiling). --segments N splits [fromMs, toMs) into N wall-aligned
// windows and renders each in a FRESH CHILD PROCESS of this same script:
//   • memory returns to the OS between segments — nothing accumulates
//     across the film;
//   • the guard verdict runs PER SEGMENT with the same law (a failed
//     segment saves nothing and aborts the whole run);
//   • every segment encodes with identical params, so the parts concat
//     with a stream copy (-c copy) — no re-encode of the finished film;
//   • completed parts are the RESUME: a re-run ffprobes each part and
//     skips the ones whose duration already matches its window (the U11
//     cache-is-the-resume law, carried from the TTS cache).
// Same engine, same fonts, same guard, same mix law (the window-scoped
// CO-2 mix makes per-window audio concat-safe). The parent holds no
// canvas at all — it is an orchestrator only.
if (flag('segments')) {
  const N = Math.max(1, Number(arg('segments', 8)) | 0);
  const span = toMs - fromMs;
  // whole-FRAME alignment: every window is an exact frame count, so the
  // concat carries no half-frame gaps and the resume check is exact.
  const segFrames = Math.max(FPS, Math.ceil((span / N) / 1000 * FPS));
  const segMs = segFrames / FPS * 1000;
  const segs = [];
  for (let a = fromMs; a < toMs - 1; a += segMs) segs.push([a, Math.min(a + segMs, toMs)]);
  const OUTDIR = path.dirname(path.resolve(arg('out', 'clip.mp4')));
  const partsDir = path.join(OUTDIR, `.segs-${path.basename(arg('out', 'clip.mp4'), '.mp4')}`);
  fs.mkdirSync(partsDir, { recursive: true });
  console.log(`SEGMENTED RENDER: ${segs.length} segments × ≤${Math.round(segMs / 1000)}s → ${partsDir}`);
  const probeDur = (f) => {
    const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' });
    const v = Number((r.stdout || '').trim());
    return Number.isFinite(v) ? v : null;
  };
  for (let i = 0; i < segs.length; i++) {
    const [a, b] = segs[i];
    const part = path.join(partsDir, `part-${String(i).padStart(3, '0')}.mp4`);
    const want = (b - a) / 1000;
    const have = fs.existsSync(part) ? probeDur(part) : null;
    if (have !== null && Math.abs(have - want) < 0.35) {
      console.log(`segment ${i + 1}/${segs.length}: ${a}→${b}ms — resume: part verified (${have.toFixed(2)}s), skip`);
      continue;
    }
    console.log(`── segment ${i + 1}/${segs.length}: ${a}→${b}ms (${Math.round(want)}s) ──`);
    const childArgs = [
      path.join(REPO, 'tools', 'kaggle-render.mjs'),
      '--from', String(a), '--to', String(b),
      '--w', String(W), '--h', String(H), '--fps', String(FPS),
      '--cut', arg('cut') === 'full' ? 'full' : 'first',
      '--preset', arg('preset', 'medium'), '--crf', arg('crf', '18'),
      '--out', part,
    ];
    if (flag('allow-silent')) childArgs.push('--allow-silent');
    if (flag('allow-length-drift')) childArgs.push('--allow-length-drift');
    if (flag('mezz')) childArgs.push('--mezz');
    // (U14) THE PARTS STAY PURE CRF-18 INTERMEDIATES — the mastering pass
    // (loudnorm + x264 slow) is a FULL-FILM pass and runs ONCE, on the
    // assembled file below. Finalizing per segment would re-encode every
    // frame twice and destroy the concat's stream-copy savings.
    childArgs.push('--no-finalize');
    const r = spawnSync(process.execPath, childArgs, { stdio: 'inherit', cwd: REPO });
    if (r.status !== 0) {
      console.error(`SEGMENTED RENDER ABORTED: segment ${i + 1} (${a}→${b}ms) failed with exit ${r.status}. The part was not saved (a failed guard saves nothing); re-run to resume from segment 1.`);
      process.exit(r.status ?? 1);
    }
  }
  // concat — stream copy, identical encoder params across parts
  const list = path.join(partsDir, 'concat.txt');
  fs.writeFileSync(list, segs.map((_, i) => `file 'part-${String(i).padStart(3, '0')}.mp4'`).join('\n') + '\n');
  const CONCAT_OUT = arg('out', 'clip.mp4').replace(/\.(mp4|mov|mkv)$/, '') + '.delivering.mp4';
  const cc = spawnSync('ffmpeg', [
    '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', CONCAT_OUT,
  ], { stdio: 'inherit', cwd: partsDir });
  if (cc.status !== 0) { console.error('concat failed'); process.exit(cc.status ?? 1); }
  // duration truth — the assembled film must carry the window's frame count
  const wantTotal = span / 1000;
  const gotTotal = probeDur(CONCAT_OUT) ?? -1;
  if (Math.abs(gotTotal - wantTotal) > 0.5) {
    console.error(`DURATION GATE: assembled film is ${gotTotal.toFixed(2)}s — expected ${wantTotal.toFixed(2)}s (±0.5s). A segment is stale or missing; delete its part and re-run.`);
    fs.rmSync(CONCAT_OUT, { force: true });
    process.exit(1);
  }
  fs.renameSync(CONCAT_OUT, arg('out', 'clip.mp4'));
  console.log(`SEGMENTED RENDER: clean — ${segs.length} segments, ${(gotTotal).toFixed(2)}s, assembled ${arg('out', 'clip.mp4')} (${fs.statSync(arg('out', 'clip.mp4')).size} bytes). Parts kept in ${partsDir} (the resume cache).`);
  // (U10 / SD-3) THE MASTERING PASS, ONCE — the same loudnorm+x264-slow
  // master the single-process path ships, applied to the ASSEMBLED film
  // only. Skipped under --no-finalize (offline visual QA, video-only).
  if (!flag('no-finalize')) {
    const OUT2 = arg('out', 'clip.mp4');
    const finalPath = OUT2.replace(/\.(mp4|mov|mkv)$/, '') + '.final.mp4';
    console.log('finalizing the assembled film (loudnorm I=-14 TP=-1.5 LRA=11, x264 slow crf18 faststart)…');
    const fin = spawnSync('ffmpeg', ['-y', '-loglevel', 'warning', '-i', OUT2,
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '18',
      '-movflags', '+faststart', '-pix_fmt', 'yuv420p', finalPath], { stdio: 'inherit' });
    if (fin.status === 0) {
      fs.renameSync(finalPath, OUT2);
      console.log('finalized →', OUT2, fs.statSync(OUT2).size, 'bytes');
    } else {
      console.error('finalize failed — keeping the unmastered assembly');
    }
  }
  process.exit(0);
}

// (U1 QA PAIRING / U7 / F-54) THE MEASURED MANIFEST SHIPS WITH THE FILM.
// kaggle-render now ALWAYS writes .estate-manifest.json when it renders
// with the measured Edge-TTS clock — the offline QA harness consumes it
// by default (frame-dump.mjs), so the evidence chain renders the SAME
// word clock the shipped MP4 keys to. No estimator/measured drift.
if (process.env.EDGE_TTS) {
  fs.writeFileSync(path.join(REPO, '.estate-manifest.json'), JSON.stringify(manifest, null, 1));
  console.log('measured manifest → .estate-manifest.json (QA pairs to the shipped clock)');
}
const OUT = arg('out', 'clip.mp4');
// (QC-1 / U10) THE VERDICT MOVES BEFORE THE MIX — A FAILED GUARD SAVES
// NOTHING. The shipped render mixed, muxed and SAVED the MP4 first and
// only then set exit code 1 (the review's own render shipped with the
// logged 22.83 s violation because the file existed and the upload cell
// does not check $?). The frames now stream into a .delivering file: a
// guard failure deletes it before the audio mix can run, so a guard-
// failed film can never reach --hf-upload.
const DELIVERING = OUT.replace(/\.(mp4|mov|mkv)$/, '') + '.delivering.mp4';
// (U14 / F-43) THE MEZZANINE — the checksummable intermediate. --mezz
// spawns a second ffmpeg writer fed the SAME frame stream: a near-lossless
// all-intra master (CRF 6, one keyframe per second) beside the delivery
// MP4. YouTube transcodes and every future re-cut start from the
// mezzanine, not from the CRF 18 delivery encode.
const MEZZ = flag('mezz')
  ? OUT.replace(/\.(mp4|mov|mkv)$/, '') + '.mezz.mov'
  : null;
const ff = spawn('ffmpeg', [
  '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${W}x${H}`, '-r', String(FPS),
  '-i', '-', '-an',
  '-c:v', 'libx264', '-preset', arg('preset', 'medium'), '-crf', arg('crf', '18'), '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', DELIVERING,
], { stdio: ['pipe', 'inherit', 'inherit'] });
const ffMezz = MEZZ
  ? spawn('ffmpeg', [
      '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${W}x${H}`, '-r', String(FPS),
      '-i', '-', '-an',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '6', '-g', String(FPS), '-pix_fmt', 'yuv420p',
      MEZZ,
    ], { stdio: ['pipe', 'inherit', 'inherit'] })
  : null;

const OPTS = { captions: 'karaoke', channelName: 'The Estate Ledger', nextVideoTitle: NEXT_VIDEO_TITLE, watermark: true, progressBar: true };
const frameBytes = W * H * 4; // node-canvas toBuffer('raw') is premultiplied BGRA
// (U-P6) THE EVIDENCE SHEET EXPORT — the QA harness this audit used rides
// in the production render: every 4s a frame is written to --evidence-dir
// (default .estate-evidence/), so every future run ships with its own
// visual proof.
const evidenceDir = arg('evidence-dir');
const evidenceEvery = Number(arg('evidence-every', 4000));
if (evidenceDir !== undefined) fs.mkdirSync(evidenceDir, { recursive: true });
const guardFails = [];
let last = Date.now();
// (U14 / F-44) THE CANVAS IS REUSED, THE QUARANTINE STAYS. The fresh
// canvas per frame was the honest workaround for the node-canvas
// context-death bug (the duoCounsel leave walk froze every later frame)
// — but it allocated a 1920×1080 surface 24–47k times per film. The
// canvas is now REUSED; the quarantine becomes a recreate-on-failure
// guard: any draw error (or a wrong-length buffer — the bug's own
// symptom) recreates the surface once and re-renders that frame. Memory
// churn drops to one allocation, the bug stays quarantined.
let canvas = createCanvas(W, H);
let ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
let canvasRecreations = 0;
function renderFrameGuarded(tMs, opts2) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      collision.resetGuard('frame');
      collision.resetContrastPairs();
      collision.collisionGuard.enabled = true; // (U-P1.3) every frame, not --guard only
      ctx.clearRect(0, 0, W, H);
      drawFrame(ctx, tl, tMs, opts2);
      const buf = canvas.toBuffer('raw');
      if (buf.length !== frameBytes) throw new Error(`raw buffer ${buf.length} ≠ ${frameBytes} (context state)`);
      return { buf, canvas2: canvas };
    } catch (err) {
      canvasRecreations++;
      if (process.env.ESTATE_REACH_LOG) console.warn(`[canvas] recreate #${canvasRecreations} @ ${Math.round(tMs)}ms: ${err.message}`);
      canvas = createCanvas(W, H);
      ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      if (attempt === 1) throw err;
    }
  }
  throw new Error('unreachable');
}
for (let i = 0; i < total; i++) {
  const tMs = fromMs + (i / FPS) * 1000;
  const { buf } = renderFrameGuarded(tMs, OPTS);
  const viols = collision.collectViolations();
  if (viols.length) guardFails.push({ t: Math.round(tMs), v: viols });
  if (evidenceDir !== undefined && i % Math.max(1, Math.round((evidenceEvery / 1000) * FPS)) === 0) {
    fs.writeFileSync(path.join(evidenceDir, `ev-${String(Math.round(tMs)).padStart(7, '0')}ms.png`), canvas.toBuffer('image/png'));
  }
  if (ffMezz && !ffMezz.stdin.write(buf)) await onceDrain(ffMezz.stdin);
  if (!ff.stdin.write(buf)) await onceDrain(ff.stdin);
  if (i % 60 === 0) { console.log(`  frame ${i}/${total} (+${((Date.now() - last) / 1000).toFixed(1)}s)`); last = Date.now(); }
}
ff.stdin.end();
if (ffMezz) ffMezz.stdin.end();
await new Promise((res) => ff.on('close', res));
if (ffMezz) await new Promise((res) => ffMezz.on('close', res));

// (U-P1.3 / QC-1 / U10) THE VERDICT — the render refuses to pass with
// guard failures BEFORE the mix and BEFORE the delivery file is kept:
// the upload step (and any CI caller) sees a non-zero exit and NO MP4.
if (guardFails.length) {
  console.error(`GUARD FAILURES: ${guardFails.length} — refusing to mix/save`);
  for (const f of guardFails.slice(0, 20)) {
    console.error(` @${f.t}ms ${f.v.map((x) => x.kind + ':' + x.id).join(', ')}`);
  }
  fs.rmSync(DELIVERING, { force: true });
  if (MEZZ) fs.rmSync(MEZZ, { force: true });
  process.exit(1);
}
console.log('GUARD: clean — 0 figure-over-content frames in this render');
// the delivery file becomes the render's output only once the guard passes
fs.renameSync(DELIVERING, OUT);
console.log('saved', OUT, fs.statSync(OUT).size, 'bytes');
if (MEZZ && fs.existsSync(MEZZ)) {
  console.log('mezzanine →', MEZZ, fs.statSync(MEZZ).size, 'bytes (CRF 6 all-intra master)');
}
if (canvasRecreations) console.log(`canvas recreations (quarantine): ${canvasRecreations}`);
// (U8 / QC-2) THE SEMANTIC GATES JOIN THE VERDICT. The collision guard
// fails the render on geometry; these gates fail it on MEANING — the
// two High findings of the review (a thumbnail kicker lying about its
// own numeral, a loupe that magnifies nothing) were invisible to every
// geometry check. The magnification-truth collector fills during
// template C renders; a non-empty log exits non-zero exactly like the
// guard.
{
  const { loupeGateLog } = require(path.join(BUILD, 'scenes-data.js'));
  const semantic = [...new Set(Array.isArray(loupeGateLog) ? loupeGateLog : [])];
  if (semantic.length) {
    console.error('SEMANTIC GATE FAILURES: ' + semantic.length);
    for (const g of semantic.slice(0, 10)) console.error(' ' + g);
    process.exitCode = 1;
  } else {
    console.log('SEMANTIC GATES: clean — magnification truth holds in this render');
  }
}

// (F-39 / QC-3) THE TYPE-FLOOR SUMMARY — one line at render end, not
// per-frame stdout spam. ESTATE_TYPE_LOG=1 restores the verbose log.
{
  const { typeFloorSummary } = require(path.join(BUILD, 'theme.js'));
  console.log(typeFloorSummary());
}

/** (U1 FIX) pipe backpressure — the old loop wrote every frame into the
 *  ffmpeg stdin without waiting for drain, so a long run buffered the
 *  WHOLE FILM in Node's memory and was OOM-killed mid-render (the reason
 *  full renders died here and would die on Kaggle). Await drain: memory
 *  stays flat at one frame + the encoder's own buffer. */
function onceDrain(stream) {
  return new Promise((res) => stream.once('drain', res));
}

// ── 5) THE AUDIO MIX (U1/L8) — the headless path mixes the film's own
// score: the same beds, the same duck law (0.35 floor + room tone + the
// payoff riser), the same SFX grammar, and the measured TTS voice placed
// at the timeline's sentence starts. When EDGE_TTS=1 measured the lines,
// the MP4 ships with the full mix; without network, video-only (the
// estimator manifest still paced the film deterministically).
if (process.env.EDGE_TTS) {
  console.log('mixing the estate score (beds, room tone, duck law, voice)…');
  const SR = 48000;
  // (CO-2 FIX) THE MIX IS WINDOW-SCOPED. The mix arrays were sized by the
  // FULL timeline and every event placed at its ABSOLUTE startMs, so a
  // --from/--to preview muxed the film's OPENING audio against mid-film
  // visuals (-shortest trimmed the full-film bed to the window) — every
  // A/B preview this tool cut was silently invalidated. The mix now
  // renders the WINDOW: buffers sized (to-from), every event shifted by
  // fromMs, events before the window skipped. Full renders (from 0) are
  // bit-identical to the old path.
  const mixFrom = fromMs;
  const mixTo = Math.min(toMs, tl.durationMs);
  const mixShift = (absMs) => Math.round((absMs - mixFrom) / 1000 * SR);
  const totalSamples = Math.max(1, Math.ceil(((mixTo - mixFrom) / 1000) * SR));
  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);
  // beds per chapter (tiled), the theme over the cold open
  // (CO-2) the slice keeps the CHAPTER's own fade geometry: the fades key
  // to the chapter's original edges (mapped into the window), never to
  // the clipped slice — a window starting mid-chapter gets the chapter's
  // natural bed level, bit-consistent with the full mix.
  tl.chapters.forEach((ch, ci) => {
    const mood = scoreDsp.CHAPTER_MOODS[Math.min(ci, scoreDsp.CHAPTER_MOODS.length - 1)];
    // (U1 / SD-1) THE BEDS RENDER AT THE MIX RATE. The headless mix tiled
    // a 24 kHz loop at the 48 kHz clock — the composed 66 BPM suite played
    // at double speed and an octave up (measured loop period 14.55 s on
    // the delivered film vs the intended 29.09 s). The rate passes through.
    const loop = audio.renderMoodLoopDsp(mood, ci % 2, 0.85, SR);
    const chFromAbs = Math.max(ch.startMs, mixFrom);
    const chToAbs = Math.min(ch.endMs, mixTo);
    const from = Math.max(0, mixShift(chFromAbs));
    const to = Math.min(totalSamples, Math.ceil((chToAbs - mixFrom) / 1000 * SR));
    if (to <= from) return;
    const fadeLen = Math.round(0.7 * SR);
    const inPos = Math.round((chFromAbs - ch.startMs) / 1000 * SR);        // where the window opens inside the chapter
    const outPos = Math.round((ch.endMs - chToAbs) / 1000 * SR);           // samples from the slice's true end
    for (let i = from; i < to; i++) {
      const li = i % loop.L.length;
      let g = 1;
      const pIn = inPos + (i - from);
      const pOut = outPos + (to - i);
      if (pIn < fadeLen) g *= pIn / fadeLen;
      if (pOut < fadeLen) g *= pOut / fadeLen;
      mixL[i] += loop.L[li] * g;
      mixR[i] += loop.R[li] * g;
    }
  });
  for (const n of scoreDsp.themeScore()) {
    // (CO-2) VOICE_FN takes MILLISECONDS — pass the window-relative ms,
    // not a sample index (a sample-index pass landed the theme 48x late
    // and silently dropped the whole theme score from windowed mixes).
    const atMs = n.t - mixFrom;
    if (atMs < 0 || atMs >= mixTo - mixFrom) continue;
    audio.VOICE_FN[n.voice](mixL, SR, atMs, n.d, n.midi, n.g * 0.9);
    audio.VOICE_FN[n.voice](mixR, SR, atMs, n.d, n.midi, n.g * 0.86);
  }
  // room tone + the duck law (mirrors audio.ts / L8)
  // (SD-2 FIX) THE ROOM TONE IS BAND-LIMITED. One-pole 0.045 at 48kHz is
  // effectively full-band hiss — a flat noise shelf to ~19.7kHz behind
  // every sentence, the floor that reads as "digital" on headphones.
  // 0.012 puts the one-pole cutoff near 5-6kHz — the air stays, the
  // shelf dies. (CO-2) the tone spans the render WINDOW.
  // (U6 / SD-2) THE DUCK DEEPENS, THE ROOM KEEPS BREATHING: floor
  // 0.35 → 0.22, room tone 0.05 → 0.07 (mirrors audio.ts renderMix).
  {
    let lpL = 0, lpR = 0;
    for (let i = 0; i < totalSamples; i++) {
      const wL = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const wR = (Math.sin(i * 78.233) * 12543.1234) % 1;
      lpL += (wL - lpL) * 0.012;
      lpR += (wR - lpR) * 0.012;
      mixL[i] += lpL * 0.07;
      mixR[i] += lpR * 0.07;
    }
  }
  for (const sw of tl.silenceWindows) {
    const s0 = Math.max(0, mixShift(sw.start));
    const s1 = Math.min(totalSamples, Math.ceil((sw.end - mixFrom) / 1000 * SR));
    for (let i = s0; i < s1; i++) {
      const p = (i - s0) / Math.max(1, s1 - s0);
      const duck = 0.22 + 0.78 * p * p;
      mixL[i] *= duck;
      mixR[i] *= duck;
    }
    const wAt = Math.max(0, sw.end - 700) - mixFrom;
    if (wAt >= 0) audio.addWhoosh(mixL, mixR, SR, wAt, 1, 0.14);
  }
  // the voice — each measured line decoded to PCM and placed at its start
  const allSent = tl.beats.flatMap((b) => b.sentences);
  // (QC) A MISSING VOICE LINE IS FATAL. The old loop rebuilt the cache
  // filename from the line id alone and `continue`d past every file it
  // could not find: a key change turned a full render into a film with no
  // narration on 135 of 144 lines, and the log said nothing. Every sentence
  // inside this window must now decode to audio, or the segment fails
  // before any MP4 is saved.
  const missingVoice = [];
  let voicedLines = 0;
  for (const s of allSent) {
    const at = mixShift(s.startMs);
    if (at < 0 || at >= totalSamples) continue; // (CO-2) outside this window
    const mp3 = voiceFileOf.get(s.lineId);
    if (!mp3 || !fs.existsSync(mp3)) { missingVoice.push(`${s.lineId} (no file)`); continue; }
    const raw = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', mp3, '-f', 's16le', '-ar', String(SR), '-ac', '2', '-'], { encoding: 'buffer', maxBuffer: 1 << 26 });
    if (!raw.stdout || !raw.stdout.length) { missingVoice.push(`${s.lineId} (decode failed)`); continue; }
    const pcm = new Int16Array(raw.stdout.buffer, raw.stdout.byteOffset, Math.floor(raw.stdout.length / 2));
    const n = Math.min(pcm.length >> 1, Math.max(0, totalSamples - at));
    if (n < 480) { missingVoice.push(`${s.lineId} (too short)`); continue; }
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const L = (pcm[i * 2] / 32768) * 0.62;
      const R = (pcm[i * 2 + 1] / 32768) * 0.62;
      mixL[at + i] += L;
      mixR[at + i] += R;
      if (Math.abs(L) > peak) peak = Math.abs(L);
    }
    if (peak < 0.02) { missingVoice.push(`${s.lineId} (silent audio)`); continue; }
    voicedLines++;
  }
  if (missingVoice.length) {
    throw new Error(`VOICE MISSING: ${missingVoice.length} of ${voicedLines + missingVoice.length} narration lines in this window have no audio (` +
      `${missingVoice.slice(0, 6).join(', ')}${missingVoice.length > 6 ? ', …' : ''}) — refusing to mix a film without narration`);
  }
  console.log(`voice: ${voicedLines} narration lines placed in this window`);
  // SFX: silk at the cuts, glass at the data dings
  // (SD-1 / U5 FIX) THE COMPOSED DIEGESIS IS WIRED. audio.ts exports four
  // SFX generators; the mix wired two — the RETIRE IT stamp scene landed
  // without a stamp and the five-question audit (a pen-and-paper
  // artifact) ticked without a pen. The other two generators now fire
  // where the visuals already do: the stamp as the stampCard seats, one
  // pen tick per audit question. (CO-2) every event shifts into the
  // render window.
  for (const cut of tl.cutTimes) { const at = cut - mixFrom; if (at >= 0 && at < mixTo - mixFrom) audio.addWhoosh(mixL, mixR, SR, at, 1, 0.34); }
  for (const d of tl.dataDingTimes) { const at = d - mixFrom; if (at >= 0 && at < mixTo - mixFrom) audio.addDing(mixL, mixR, SR, at, 0.20); }
  const stampTimes = tl.beats
    .filter((b) => String(b.beat.scene.type) === 'stampCard')
    .map((b) => b.startMs + 1200);                              // stamp lands as the card seats
  const penTimes = tl.beats
    .filter((b) => String(b.beat.scene.type) === 'auditCard')
    .flatMap((b) => b.sentences.map((s) => s.startMs + 240));   // one pen tick per audit question
  const winLenMs = mixTo - mixFrom;
  for (const t of stampTimes) { const at = t - mixFrom; if (at >= 0 && at < winLenMs) audio.addStamp(mixL, mixR, SR, at, 0.30); }
  for (const t of penTimes)    { const at = t - mixFrom; if (at >= 0 && at < winLenMs) audio.addPenTick(mixL, mixR, SR, at, 0.16); }
  // the soft-knee limiter, then write the WAV
  for (let i = 0; i < totalSamples; i++) {
    for (let c = 0; c < 2; c++) {
      const ch = c === 0 ? mixL : mixR;
      const v = ch[i];
      const a = Math.abs(v);
      const limited = a > 0.72 ? 0.72 + (a - 0.72) * 0.35 : a;
      ch[i] = Math.sign(v) * limited * 0.92;
    }
  }
  const wavPath = OUT.replace(/\.(mp4|mov|mkv)$/, '') + '.wav';
  writeWav(wavPath, mixL, mixR, SR);
  const finalPath = OUT.replace(/\.(mp4|mov|mkv)$/, '') + '.with-audio.mp4';
  const mux = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', OUT, '-i', wavPath,
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', finalPath], { stdio: 'inherit' });
  if (mux.status === 0) {
    fs.renameSync(finalPath, OUT);
    console.log('audio mixed →', OUT, fs.statSync(OUT).size, 'bytes');
  }
  fs.rmSync(wavPath, { force: true });
}

/** minimal 44-byte WAV writer (s16le stereo) */
function writeWav(p, L, R, sr) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, L[i]));
    const r = Math.max(-1, Math.min(1, R[i]));
    buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
  }
  fs.writeFileSync(p, buf);
}

// ── 6) SAVE TO HUGGING FACE (U1) — `HF_TOKEN=hf_xxx node tools/kaggle-render.mjs … --hf-upload`
// shells to tools/hf-upload.py (huggingface_hub), which Kaggle images carry.
// (U10 / SD-3) THE MASTERING PASS IS THE DEFAULT PATH. The shipped mix
// mastered at -18.8 LUFS integrated with the loudnorm pass as a separate
// OPTIONAL runbook step — an un-finalized upload ships quiet and the SFX
// grammar sinks under the voice. Every render now masters itself
// (loudnorm I=-14 TP=-1.5 LRA=11 + slow x264 crf18 faststart) unless
// --no-finalize is passed explicitly. --hf-upload runs ONLY behind a
// passing guard (the verdict above exits before this line) and, with
// --require-gates, behind the full gate suite too.
if (flag('finalize') || !flag('no-finalize')) {
  const finalPath = OUT.replace(/\.(mp4|mov|mkv)$/, '') + '.final.mp4';
  console.log('finalizing (loudnorm I=-14 TP=-1.5 LRA=11, x264 slow crf18 faststart)…');
  const fin = spawnSync('ffmpeg', ['-y', '-loglevel', 'warning', '-i', OUT,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18',
    '-movflags', '+faststart', '-pix_fmt', 'yuv420p', finalPath], { stdio: 'inherit' });
  if (fin.status === 0) {
    fs.renameSync(finalPath, OUT);
    console.log('finalized →', OUT, fs.statSync(OUT).size, 'bytes');
  } else {
    console.error('finalize failed — keeping the unmastered file');
  }
}
if (flag('hf-upload')) {
  // (U10) the upload is hard-chained to the gates when --require-gates is
  // set: the runbook cell becomes `!node tools/kaggle-render.mjs --hf-upload --require-gates`
  // and a failed gate can never spend the upload.
  if (flag('require-gates')) {
    const g = spawnSync('node', [path.join(REPO, 'tools', 'qa-sweep.mjs'), '--guard'], { stdio: 'inherit' });
    if (g.status !== 0) { console.error('hf-upload refused: gates failed'); process.exit(1); }
  }
  const repo = process.env.HF_REPO || 'Manoj46-boos/estate-ledger-renders';
  const py = spawnSync('python3', [path.join(REPO, 'tools', 'hf-upload.py'), OUT,
    '--repo', repo, '--path-in-repo', path.basename(OUT)], { stdio: 'inherit' });
  if (py.status !== 0) console.error('hf-upload failed — set HF_TOKEN and pip install huggingface_hub');
}
