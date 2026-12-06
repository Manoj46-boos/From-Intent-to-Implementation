# Independent Review — the Frame-Audit fix set

Three review rounds by a separate panel reviewer that did not write the fixes.
Round 1: all 12 evidence sheets read, every pair pixel-diffed, plus code
cross-checks. Rounds 2-3: re-verification of the items the panel failed, on
honestly re-dumped pairs (BEFORE rendered from the pre-fix source via
`git stash`).

## Final score

| Category | Score |
|---|---|
| Part-2 flaws & bugs (A1-A10, S11-S50) | **50 / 50 PASS** |
| Part-3 upgrades (U1-U7) | **7 / 7 PASS** |
| Unresolved items | **none** |

Panel verdict (round 3): "Ship: the last viewer-visible defect (the mitten
pressing the data) is now pixel-verified as fixed at the exact frame a
high-RPM audience pauses on, and the evidence hygiene failure that blocked S24
has been properly remediated rather than papered over."

## What the panel caught (and what changed because of it)

The independent review was not a rubber stamp — it materially improved the
fix set:

1. **A6 clock bug** — the first face-reaction fix keyed the accent pulse to
   the group-local word clock while `g.t` is beat-local: the pulse never
   fired and the pair was pixel-identical. Re-keyed to the beat-local
   `g.wordTimes`; the panel's round-2 diff confirmed the face cluster is the
   ONLY thing that changes in the pair.
2. **S33 label regression** — the first fix collapsed the readinessSplit
   sub-labels to one line, which spilled into neighbouring segments
   ("HIGHLY PREPAREDPREPARED"). Reverted to the two-line stack drawn RAW at
   the designed 24px.
3. **S50 missed edit** — the endScreen title-padding change was planned but
   not applied in the first pass. Applied and verified.
4. **Evidence hygiene** — the S24/S45/A2/A6 BEFORE frames had accidentally
   been rendered from the already-fixed source (pixel-identical pairs). All
   BEFORE frames for those items were re-rendered from the pre-fix source
   via `git stash`, and the sheet set rebuilt.
5. **S18 evidence timestamp** — the report's own 405s sample is a HOST beat
   (no seal code path); the honest sample is the bigText beat at 11:22, and
   the seal seat moved to 0.735W/0.27H because the 0.80W seat sat under the
   presenter's raised arm.
6. **A5 weight** — the 1.6px finger-line floor was real in code but
   invisible at the drawn mitt sizes; the panel's pixel measurement drove
   the weight to silhouette level (max(2.4, mw·0.22) ≈ 3px), verified at
   pixel level in round 3.
7. **U7 gate** — "the sweep guard is a documented command" was not enough;
   the gate is now a wired npm script (`audit:frame` → `tools/frame-gate.mjs`,
   fails above the 54-violation baseline) alongside `audit:freeze` and
   `audit:cut`.

## Pipeline verification (measured, not asserted)

- `npm run audit:cut` — the FIRST-UPLOAD CUT probes **10.23 min / 18,420
  frames**; the full film is unchanged at **26.52 min / 47,739 frames**, 30
  fps, en (neural VO), 1080p/720p options — same length, language and
  resolution as the repo.
- A complete render of the cut was produced and verified by ffprobe at
  **614.0 s** (seven chunked segments, losslessly conconnected — the chunked
  path is documented in `tools/render-chunks.sh` for sandbox/Kaggle runs).
- `npm run audit:frame` — full-film guard sweep: **54 violations = baseline,
  PASS** (the fixes removed the 20 contrast-1-0 flags; all remaining classes
  are pre-existing from the audited cut).
- `npm run audit:freeze` — the shared canvas survives the leave walk:
  **0 differing bytes** vs a fresh-canvas render.
- Render-speed benchmark (300 frames @720p, encode included): original
  engine 38.9 s vs fixed engine 39.2 s — **+0.8%**, well inside Kaggle
  limits (full-film extrapolation ≈ 1.7 h at 720p, ≈ 3.9 h at 1080p on this
  sandbox's CPU).
- `--finalize` loudnorm delivery pass verified on a rendered clip.

Evidence sheets: `evidence/rubric/r_*.png` (LEFT = BEFORE, RIGHT = AFTER on
every pair).
