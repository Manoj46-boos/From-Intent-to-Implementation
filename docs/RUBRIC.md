# The Frame-Audit Rubric — one pass/fail check per flaw, bug and upgrade

Every Part-2 flaw/bug (A = engine-wide, S = scene) and every Part-3 upgrade (U)
gets exactly one pass/fail check, scored on the AFTER render at the report's own
evidence timestamps (estimator timeline, same as `tools/frame-dump.mjs`). The
BEFORE/AFTER pairs live in `evidence/rubric/r_*.png` (LEFT = BEFORE, RIGHT = AFTER
on every pair).

Score: **flaws 50/50 · upgrades 7/7 · total 57/57** (independent review below in
`REVIEW.md`; unresolved items: none).

## Engine-wide (A1–A10)

| ID | Check (pass = the problem no longer appears in the after-render) | Verdict |
|----|------------------------------------------------------------------|---------|
| A1 | The atmosphere emitters render — `drawParticles` is called per frame in the director; dust motes are visible in the after-render's air (`r_zoom2.png` A1 row). | PASS |
| A2 | The film's slams land with impact furniture — `microShake` + `impactRing` fire at the stampCard verdict, the citeCollapse verdict and the reckoning synthesis; the expansion ring is visible at slam+50 ms (`r_recheck.png` A2 row). Evidence note: the first dump sampled slam+271 ms, after the 220 ms shake and past the ring's readable window; the pair was re-dumped at slam+50 ms from the ORIGINAL code for BEFORE. | PASS |
| A3 | The neck reaches the collar — the wedge tucks under the chevron (ry·1.86); no navy slit at the rigs the film stages (`r_criticals.png` A3 row). | PASS |
| A4 | The far arm reads at data rigs — rim alpha 0.6, far ink #2A3B5E; the far limb contour is visible behind the torso (`r_zoom1.png` A4 row). | PASS |
| A5 | The hand reads fingers at rig 2.6–2.8 — finger lines floored at 1.6 px and weighted off the mitt, near hands creasing in ink on the ivory cards; the far hand's creases catch a parchment hairline (dark-on-dark was the second way fingers vanished) (`r_recheck.png` A5 row — the near palm pressed on the proverb card). | PASS |
| A6 | The face enlarges on content — the `* 0` is gone; the feature frame pops 16% on a word strike carrying a digit, keyed to the BEAT-LOCAL word clock (the first fix mixed the group-local clock and never fired — caught by the panel review) (`r_recheck.png` A6 row, the "2022" strike). | PASS |
| A7 | The type floors stop rewriting measured layouts — `setFont(…, { raw: true })` for the designed 20–24 px stacks (readinessSplit sub-labels, orgBodies sub-lines, org titles, case tight rows); warns fire once per site, layouts render uncrowded (`r_data.png` S33/S39). | PASS |
| A8 | The chapter-card window no longer double-exposes two scenes — the incoming preview draws at 0.28 alpha behind a 0.5 navy glass veil; one slide reads through the plate (`r_criticals.png` A8 row, `r_misc.png` S37's chapter window). | PASS |
| A9 | The white egg is gone — the hot core pool runs 0.10 alpha over r·0.42; the stage light stays, the blob behind the skull is gone (`r_zoom1.png` A9 row). | PASS |
| A10 | The engine survives its own leave walk — the footwell blit clamps inside `drawDeskFootwell`; `tools/leave-freeze-test.mjs` walks the c6-leave beat on ONE shared canvas and the late frame diffs 0 bytes against a fresh-canvas render. | PASS |

## Scene flaws (S11–S50)

| ID | Check | Verdict |
|----|-------|---------|
| S11 | The $100M card clears the salon — frame heights cap at 0.26H and each frame's y clamps 10 px above the card band (`r_character.png` S11). | PASS |
| S12 | The c8 legacy presenter stands in a real clear lane — the hang compresses to 0.66× and the stance moves to 0.78W; the salon registers for the layout engine in legacy (`r_character.png` S12). | PASS |
| S13 | The salon carries the real Vanderbilt line (CORNELIUS → THE 120) and seven distinct busts (six hair shapes + beard/pearls/glasses) (`r_character.png` S13). | PASS |
| S14 | The dim phase keeps a living room — portraits floor at 0.55 alpha, plates legible (`r_holds.png` S14). | PASS |
| S15 | One perceptible state change lands inside the 3.6 s cadence act — bloom 1.7, sweep 0.55-alpha over 0.22H, pulse life 1.4 s (`r_engine.png` S15 pair a/b). | PASS |
| S16 | ch0 hangs the ESTATE wall plate — the reunion chapter reads one room (`r_engine.png` S16). | PASS |
| S17 | The prop rides the figure — the document attaches only after the walk lands; no lone folder poking from the frame edge (`r_text.png` S17). | PASS |
| S18 | The statement seal is visible and UNCOVERED — 0.65 base alpha dimming to 0.42 under the palm, and the seat moved to 0.735W/0.27H: the 0.80W seat sat under the presenter's raised arm and the report's own 405 s sample turned out to be a host beat (no seal code path); the honest evidence is the bigText beat at 11:22 (`r_s18final.png`). | PASS |
| S19 | The quote block centers in the plate; short quotes step up a size class — no blank lower third (`r_holds.png` S19). | PASS |
| S20 | The proverb cards stand ON the desk — bottoms 0.65H, contact shadows on the surface (`r_text.png` S20). | PASS |
| S21 | The hero numeral clears its card — size cap 0.25H, baseline seats deeper, drawn size fit-guarded against cw−64 (`r_data.png` S21/S21b). | PASS |
| S22 | The non-hero card is legible — 0.172W plate, label ladder floors at 26 px (`r_text.png` S22). | PASS |
| S23 | The interaction staging still renders as designed (walk behind row → palm push → point on the hero edge) after the retiming — visible in the S21/S29/S31 after-frames. | PASS |
| S24 | The collapse never empties the frame — links floor at 0.55 alpha and the survivor GROWS 10% into the verdict; the deep hold reads three cards + verdict (`r_s24.png`; the first evidence dump accidentally rendered BOTH sides from the fixed code — re-dumped BEFORE from the pre-fix source). | PASS |
| S25 | The walk runs at the boardroom cap — 0.36W in ~2.4 s, the whole route re-timed (walk1 0.255 px/ms, stride 0.29, wide swipe 0.29) (`r_tree.png` strip). | PASS |
| S26 | Dots pop on the SEEN fist — dotPop is driven by the clamped hand (`fistX2`), and each carved dot fires a 6 px gold glint (`r_tree.png` S26). | PASS |
| S27 | The thread fan draws as lineage — one pass before dots/labels, alpha 0.32, width 2.2, control point at the true midpoint; no crossings, no overshoot (`r_tree.png` S27). | PASS |
| S28 | No dot materializes behind the body — the pop position IS the fist position (`r_tree.png` S26/S28). | PASS |
| S29 | The range bars read from a zero baseline — bars start at true w0 with a tick + ruler hairline (`r_data.png` S29). | PASS |
| S30 | The numeral plates stand on the desk — bottoms 0.655H, contact shadows, the bridge rides the surface band (`r_data.png` S30). | PASS |
| S31 | The right plate clears the presenter — colW 0.345W, right col at 0.475W (right edge 0.82W) (`r_data.png` S31). | PASS |
| S32 | The grid is shared — one rowH from the denser column; rows align across the seam (`r_data.png` S31 AFTER). | PASS |
| S33 | The left-edge stack breathes — two-line sub-labels drawn RAW at their designed 24 px (a one-line variant spilled into neighbouring segments and read as overprint — caught by the panel review), the source dock files onDesk (`r_recheck.png` S33). | PASS |
| S34 | The APAC chip never touches the hero — the seat measures the drawn hero's right edge and the chip adapts its size to the lane (`r_criticals.png` S34). | PASS |
| S35 | The river pours from under the number, not the banker's chest — start (0.487W, 0.375H), pinch re-solved on the true curve (`r_criticals.png` S34 AFTER shows the fork). | PASS |
| S36 | The Pritzker rows fit — text budget tied to row height (one ellipsized line under 62 px), card right edge clamped at 0.76W (`r_misc.png` S36). | PASS |
| S37 | The CASE FILE kicker sits at one fixed seat for every brand (`r_misc.png` S37). | PASS |
| S38 | The h51 text column seats one step right of the figure's bulk (`r_misc.png` S38). | PASS |
| S39 | The org row solves cw FROM the 0.72W band — the third card ends at 0.72W, titles shrink-to-fit (`r_misc.png` S39). | PASS |
| S40 | The center zone carries its name — a solid gold THE SUCCESSOR chip seats at the Venn centroid (`r_misc.png` S40). | PASS |
| S41 | The headline owns its tail — the competing prop is retired; the palm acts on the seal (`r_holds.png` S41). | PASS |
| S42 | The rungs clear the presenter (0.455W ladder) and the parchment stops grazing his arm (presenter 0.60W, note column rides along) (`r_misc.png` S42). | PASS |
| S43 | The note and the source print as two readable lines — the note files through the dock at the wall seat, the source onDesk at 0.718H (`r_criticals.png` S43). | PASS |
| S44 | The rulebook's geometry reads complete from the cut — 0.18-alpha ghost rows for unrevealed slots (`r_holds.png` S44). | PASS |
| S45 | The claims live on a beat map — flank → step in at 40% → near-collide at 70%, the host's lane respected (`r_s45.png`; evidence re-dumped honestly as above). | PASS |
| S46 | The skeptic's jab lands short of the founder's hand lane (0.43W) — no mid-air hand-meet (`evidence` sample S46). | PASS |
| S47 | The audit row's type budget is tied to rowH — qStart ≤ ry+40, leading ≤ 30, 2-line cap, lift only with headroom (`r_criticals.png` S47). | PASS |
| S48 | The audit card's blank half is gone — ghost rows pre-draw the 5-question geometry (`r_holds.png` S48). | PASS |
| S49 | The conversion prompt wraps on clauses — no mid-clause break (`r_text.png` S49). | PASS |
| S50 | The watch-next titles fit with real padding — fitText at wnW−110 instead of the canvas maxWidth glyph-squeeze (`r_recheck.png` S50; the first pass missed this edit — caught by the panel review). | PASS |

## Upgrades (U1–U7)

| ID | Check (pass = the after-render/pipeline shows the new capability working) | Verdict |
|----|---------------------------------------------------------------------------|---------|
| U1 | The 10-minute cut ships: `node tools/kaggle-render.mjs --cut first --probe` → **10.23 min / 18,420 frames**; the full film is unchanged at 26.52 min / 47,739 frames, same language (en) and 1080p/720p options. A complete render of the cut was produced (`--cut first --full`, 614.0 s verified by ffprobe). | PASS |
| U2 | The four Criticals each carry their report patch: (a) ruleCards two-dock fix, (b) auditCard type budget, (c) chapter-card ghost + veil, (d) wealthRiver hero-measured chip — all four pass in `r_criticals.png`. | PASS |
| U3 | The dead holds are filled — citeCollapse survivor-grow, ruleCards/auditCard ghost rows, reckoning reveal→collide→synthesis beat map (`r_s24.png`, `r_holds.png`, `r_engine2.png`). | PASS |
| U4 | Character integrity pass — neck seam, far-arm rim 0.6/#2A3B5E, hand finger floor, face-reaction system ON, halo tune (`r_zoom1.png`, `r_zoom2.png`, `r_criticals.png`). | PASS |
| U5 | Motion pass — the 0.29 px/ms boardroom cap across walkIn callers (treeCollapse route, statCards, gapBars, h51 lock + wrist clock, host entry/block moves, statement walks), dots pop on the seen fist + glints, thread z-order, particles ON, impact furniture at the three slams + hero glint, settleSquash routed through deskSettle (`r_tree.png`, `r_zoom1.png`, `r_engine.png`). | PASS |
| U6 | Layout-law sweep — contrastColumns 0.345W/0.475W + shared rowH, orgBodies 0.72W solve, gapBars desk law, readinessSplit onDesk dock + raw stack, portraitWall registration + legacy lane, passRates zero baseline (`r_data.png`, `r_misc.png`, `r_character.png`). | PASS |
| U7 | Kaggle → HF production line — `--finalize` (loudnorm I=-14 TP=-1.5 LRA=11 + x264 crf18 faststart; verified on a rendered clip), `--hf-upload` → `tools/hf-upload.py`, `--probe`, the `npm run audit:frame` gate (`tools/frame-gate.mjs`: full-film sweep, fails above the 54-violation baseline; measured 54 = PASS), `npm run audit:freeze` (A10, PASS), `npm run audit:cut` (10.23 min probe), and the engine-side footwell clamp so the fresh-canvas quarantine is belt-and-braces. | PASS |

## Fix round 2 (the full-render guard + the OOM class)

| ID | Check (pass/fail, on rendered output) | Verdict |
|----|---------------------------------------|---------|
| CO-1-r2 | The promise document's staging rides the card's own film-clock window: the 100 ms guard probe over the cold open (film 12–41 s, `frame-dump` engine, estimator clock) reports **0 figure-over-content frames** after the fix (the pre-fix run flagged the presenter's clamped palm inside the $100M meter's registered pad at film 21.3–21.8 s, depth up to 49 px); the presenter visibly presents the card from its ink-on (~15 s) to its exit (~34.6 s) across BOTH dim beats and the gather beat (`fix_sheet` frames at 15/18/21.5/25/30/35 s). | PASS |
| BUG-2K | The promise window can never decouple again: ONE resolver (`promiseFilmWindow`) publishes the card's window through the frame context; the card block and the scene staging both read it. The full frame gate stays green (9 pre-existing sampled violations ≤ the 54 baseline; `node tools/frame-gate.mjs`). | PASS |
| U14-OOM | The full render survives small-RAM boxes: `--segments N` splits the film into fresh-child-process windows (memory returns to the OS between segments, the guard verdict runs per segment, completed parts are the resume cache, concat is a stream copy, the duration gate verifies the assembly, the mastering pass runs once on the assembled film). A full 24,213-frame debut-cut render (1080p/30, estimator clock, video-only) completed segmented with **GUARD: clean on every segment** and the assembled duration verified by ffprobe. | PASS |
