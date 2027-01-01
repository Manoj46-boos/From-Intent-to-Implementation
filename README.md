# The Estate Ledger — Video Studio

Renders the complete YouTube script — **“Family Governance & Succession: The Soft Side of Wealth”** (a standalone film) — as a premium, frame-by-frame explainer film, and outputs a YouTube-ready MP4.

This is the successor studio to the K-Shaped Economy engine, rebuilt around a completely new visual identity:

## What this film looks like

| Register | The old film (K-Shaped) | **This film (The Estate Ledger)** |
|---|---|---|
| World | “Premium White” — ivory newsroom, ink figures on paper | **“Midnight Trust” — the estate study at dusk**: deep navy walls, warm lamp pools, gilded figures, ivory documents on a dark desk |
| Figure | Ink stickman with a gold scarf | **The Principal in gilded ink** — tapered gold-gradient limbs, ivory head with gold rim, tailored coat, lapel hairline, pocket square, gold watch |
| Motion | Pops, spring overshoots, K-wipes | **Slow silk**: long expo tails, lamp bloom, light sweeps across gold, camera dollies with a 1.5% cut punch, letterboxed statement beats |
| Transitions | K wipe | **The silk wipe** — a full-height curtain with a gold hem carries every chapter change |
| Score | 92 BPM shaker-and-piano groove | **The Estate Suite, 66 BPM** — felt piano, string pad, sub-bass breath, cello answers; no drums |
| Type | Fraunces + Inter | **Cormorant Garamond** (engraved serif display) + **Manrope** (precise UI sans), both SIL OFL, bundled |
| Color | Teal/coral/gold on white | Champagne gold, heirloom ivory, deep emerald, muted burgundy on midnight navy — never black, every frame warm-lit |

## The film

- **The debut is the first-upload cut** (`FIRST_UPLOAD_CUT` — the default render target, `node tools/kaggle-render.mjs`): cold open → broken statistic → 2026 data → one case file → the audit. **Measured 12.5 min (12:29, 22,481 frames) on the Edge-TTS word clock** with the current script + `en-US-AndrewMultilingualNeural`; the length gate ships re-banded to that measured cut (an 11.5–13.5 min envelope), so the documented runbook renders green on a fresh clone without undocumented flags (U1/F-51, F-QC3). A zero-subscriber channel defends a 10-minute shape; the top quartile of 5–15-minute videos clears ~41% average percentage viewed against ~33% for 15–60 minutes (AIR Media-Tech, 2025). The **~26.5-minute full ledger** (30 fps, 1080p, 720p option) ships as the follow-up once the channel has a retention baseline — render it with `node tools/kaggle-render.mjs --cut full --full`.
- **9 chapters** mirroring the script’s retention architecture: the 1973 reunion cold open → the broken 70% statistic → the verified 2026 survey data → Gucci vs Hermès → the Pritzker exception → the operating system → preparing heirs → the case against → **the five-question audit** (the save artifact)
- **~300 spoken sentences** of neural voiceover (free Microsoft/Edge voices, per-beat vocal direction: calm/urgent/reveal); measured per-word Edge-TTS boundaries drive the karaoke captions
- **The Estate Suite** — an original score composed in code (royalty-free, monetizable), with dramatic-silence windows ducked before each payoff line
- Karaoke captions synced word-by-word, chapter cards riding the silk wipe, progress rail with chapter diamonds, source tags on every card
- Three adaptive audio emitters (gold dust, cold ash, paper motes) and a full offline QA harness

## Making the film (3 clicks)

Same workflow as the previous studio:

1. `npm install` (once)
2. `npm run dev` → open `http://localhost:3000` in Chrome/Edge
3. **Prepare the film** → **▶ Play** to preview → **Render the full MP4** (streams to disk; WebCodecs when available, MediaRecorder fallback)

## Offline frame harness (no browser)

```bash
node tools/frame-dump.mjs --rebuild --at 48000 --out frame.png
node tools/frame-dump.mjs --scene auditCard --nth 2 --frac 0.5 --out audit.png
node tools/frame-dump.mjs --strip 15000,48000,110000 --out-dir evidence/
node tools/frame-dump.mjs --sweep 30000 --out-dir evidence/   # full-film QA sweep
```

The harness compiles the engine TS (`.estate-build/`), renders through node-canvas with the same bundled fonts, and is what every visual fix in the engine was verified against.

## Layout

```
src/lib/engine/        the film engine (design system, rig, scenes, score, timeline, director)
src/lib/engine/script-data.ts   the script — every chapter and beat
Family_Governance_Succession_SCRIPT.md   the source script (the studio renders it)
tools/frame-dump.mjs   the offline evidence harness
public/fonts/          Cormorant Garamond + Manrope (SIL OFL — license files in repo)
```

## The Kaggle delivery runbook (free tools, one cell per line)

The full render path is browser-free and runs on a free Kaggle CPU session; the same order works in any Linux shell.

```bash
# Kaggle CPU, one cell per line:
!pip install huggingface_hub
!npm i canvas @andresaya/edge-tts typescript
!EDGE_TTS=1 node tools/kaggle-render.mjs                 # debut cut, 12.5 min measured on the Edge-TTS clock (the default)
!EDGE_TTS=1 node tools/kaggle-render.mjs --cut full      # 26.4-min follow-up film
!EDGE_TTS=1 node tools/kaggle-render.mjs --segments 16   # OOM-proof variant: 16 fresh-process segments, auto-concat (U14)
!node tools/kaggle-render.mjs --finalize                 # loudnorm I=-14 TP=-1.5 LRA=11
!python3 -c "from kaggle_secrets import UserSecretsClient; import os; os.environ['HF_TOKEN'] = UserSecretsClient().get_secret('HF_TOKEN')"
!node tools/kaggle-render.mjs --hf-upload   # token read from Kaggle Secrets, never in the cell
```

Notes: keep `--finalize` and `--hf-upload` on the SAME MP4 path (the tool re-encodes then uploads); the render REUSES one canvas per run and recreates it only on a context failure (the duoCounsel-walk node-canvas bug stays quarantined, without the per-frame allocation churn — U14/F-44), and awaits pipe drain, so memory stays flat on the 47k-frame full render. A measured render always writes `.estate-manifest.json` — the offline QA harness (`tools/frame-dump.mjs`) consumes it by default, so QA evidence renders on the SHIPPED word clock (U7/F-54). Optional flags: `--fps 60` (60 fps delivery), `--mezz` (a CRF 6 all-intra `.mezz.mov` master beside the delivery MP4 — U14/F-43), `--segments N` (split the film into N fresh-child-process windows — memory returns to the OS between segments, the guard verdict runs per segment, completed parts are the resume cache, and the parts concat stream-copy into the delivery MP4; the mastering pass runs once on the assembled film — U14/OOM). The debut cut (`FIRST_UPLOAD_CUT`) is the first upload; the full ledger ships as the follow-up once the channel has a retention baseline.

## The 3D character layer (U4 — free tools, Kaggle GPU)

The signature 3D Principal — the 2D film's own rig metrics, pose table, palette and three-light law, rebuilt as real capsule geometry with 2-bone IK data contact — ships as a single-file Blender pipeline:

```bash
# local / any Blender-as-module box (Python 3.11):
pip install bpy numpy
python3 tools/estate3d/estate3d_pipeline.py --out frames3d --res 854x480 --samples 16 --seconds 7   # CPU smoke test (7 s: walk-in, bars, hand contact)
python3 tools/estate3d/estate3d_pipeline.py --out frames3d --res 1920x1080 --samples 64              # full shot list at delivery quality
npm run render:3d                                                                                   # the pipeline slot (smoke test)
# or with a Blender install (no pip): blender -b -P tools/estate3d/estate3d_pipeline.py -- --out frames3d --seconds 7
```

The pipeline (`tools/estate3d/estate3d_pipeline.py`, tested on Blender 4.5 / Cycles CPU) builds the Principal as capsule geometry on a 22-bone armature (part-based skinning, IK shins and forearms, connected feet), an analytic gait, a low desk and a bar-chart stage, the three-light law as real lamps, a SHOTS table (walk-in → bars → hand contact → turn), and encodes to MP4 with ffmpeg. `--frames 0,60,120` renders stills instead. The earlier `tools/estate_3d_upgrade.py` / `tools/estate-ledger-3d.py` scripts were removed: they placed the limbs at one scale inside a body at another and read Blender's own argv as pipeline options, so they could not render.

Kaggle cells (one per step, GPU T4/P100 session) live in `tools/estate3d/kaggle_cells.txt`; the Hugging Face upload reads the token from Kaggle Secrets — no token in code, no token on a command line. `tools/estate3d/chrome_overlay.mjs` renders the 2D engine's karaoke captions and progress rail on a transparent canvas for an ffmpeg overlay over the 3D frames.

## Fonts

Cormorant Garamond and Manrope are bundled under the SIL Open Font License; the license files ship alongside the TTFs. Everything else — figures, score, effects — is original code in this repo.
