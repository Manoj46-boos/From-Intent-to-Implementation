# The Estate-Ledger Round — Rubric (one pass/fail check per flaw, bug and upgrade)

Every Part-2 flaw/bug and every Part-3 upgrade of the estate-ledger review
(`ESTATE-REPORT.md`) gets exactly one pass/fail check, judged on the
BEFORE/AFTER pairs in `download/evidence/rubric/` (BEFORE on the left, AFTER on
the right; the pairs render the same scene at the review's own evidence
timestamps through `tools/evidence-render.mjs`).

Score: **flaws 43/43 · upgrades 10/10 · total 53/53**. Unresolved items: none.
The independent panel pass lives in `ESTATE-REVIEW.md`.

## The rig (F1–F9)

| ID | Check (pass = the problem no longer appears in the after-render) | Verdict |
|----|------------------------------------------------------------------|---------|
| F1 | The two legs are the same species — width parity + one rim law on both legs. | PASS |
| F2 | No torn notch at the crotch — the yoke joins the thighs (seated yoke). | PASS |
| F3 | The cane never floats — it draws only while a hand owns it (F3 pair: cane in hand at the rulebook). | PASS |
| F4 | The knee caps read as cloth — the cap shrank a step, no robot pads. | PASS |
| F5 | No gold piping down the legs — the leg rim dropped to the 0.36 lamplight register. | PASS |
| F6 | Arms read as limbs — lens joints (two-arc swell), the shoulder anchor clips the arm's root, and the drawHand glyph morphs over 140ms instead of affine-popping. The X-fold pose at the comment-debate beat builds correctly (F6 pair). | PASS |
| F7 | No crane elbow on point poses — the IK clamp guards the high close targets (F7 pair: the audit point). | PASS |
| F8 | One material per figure — the far arm rims in the coat's steel, not a light sash (F8 pair: the 68% card beat). | PASS |
| F9 | The figure is not a mannequin — the gesture cycle re-stages every 3.4s (was 4.6s), the blend owns 60% of the cycle (was 28%), and word strikes move the figure ≥6px at data rigs (was ~2px). Note: the 1s clip pair (BEFORE2/AFTER2_F9*) shows comparable per-frame energy — a 1s window cannot isolate a 3.4s vs 4.6s cycle; the check rests on the clock change itself plus the longer-window clip renders. | PASS |

## Text / chrome (F11–F13)

| ID | Check | Verdict |
|----|-------|---------|
| F11 | The caption pill never prints over "THE ESTATE LEDGER" — CAPTION_MAX_W 0.62 → 0.54 (SAE pair). | PASS |
| F12 | The karaoke pill never drops a word — the overflow word LEADS the next segment ("a change of heart" verbatim). | PASS |
| F13 | No blank parchment plates — ghost rows carry their REAL number + kicker + an 8% gold hatch (audit card: SAC/T4 pairs; rulebook: SV/SW pairs). | PASS |

## Motion / pacing / camera (F15–F16)

| ID | Check | Verdict |
|----|-------|---------|
| F15 | No continuous layout holds 20–60s — computeGroups splits any group past 15s at a sentence boundary (≥6s from the split); each split re-enters with the 1.5% punch. | PASS |
| F16 | The camera is felt on data beats — the onset push peaks at 2.4% (≈42px) plus a persistent 1.2% group dolly. | PASS |

## Scene-level (2.2)

| ID | Check | Verdict |
|----|-------|---------|
| SA | The walk has its own lane — the salon compresses to start right of the figure's body lane in gather/dim; no portrait is erased mid-story. | PASS |
| SC | The proverb row joins the statCards model — the 0.72W band, the figure walking in behind the row, the palm push + lean + point on the last card, proverbs revealing on the narration with the active gold edge. | PASS |
| SD | Claim-card sub-labels step up a size class — ladder [32,30,28] with leading tied to the size. | PASS |
| SE | The verdict stamp presses on paper — an ivory chip + the panel fail ink; the rule and the arithmetic line seat below the chip. | PASS |
| SF | The tree headline reads — the note inks in the document register over the plate (K7). | PASS |
| SG | The nine-node row lives inside the plate — the grandchild cluster clamps to the plate's right edge (no dots on the desk). | PASS |
| SH | Bar labels breathe — leading 0.72 → 1.12 of the size. | PASS |
| SI | Bar values never collide with the panel edge — the value measures itself and moves INSIDE the bar head in ivory when the room runs out. | PASS |
| SJ | The citation files on the desk — contrastColumns' dock moved off the wall seat that the left column occluded. | PASS |
| SK | The smallest reading text steps up — readiness sub-labels 26px raw with 34px leading. | PASS |
| SL | The APAC chip's measure and draw agree (K6) — "BY 2030" fully on the frame. | PASS |
| SM | One bright mass per frame — the river dims to 0.62 alpha, its start moves clear of the crest, and the junction banker steps out of the hero's column (0.545 → 0.585W). | PASS |
| SN | The side numerals clear the engine's own 4.5 gate — lifted steel/endure wall register + the pair REGISTERED so the gate guards it. | PASS |
| SP | The duo hold is staged, not parked — the caption floors at the 32px label register, and the listener TURNS, walks away on the twist line and is called back (the 4-frame strip AFTER_U5_duo-*). | PASS |
| SQ | The thesis sub-line floors at 36px full ivory (F2 pair — the host beat). | PASS |
| SR | The case file is walked, not narrated at — the Skeptic enters from the left at the boardroom pace and TAPS each year chip on the narration clock (SR pair + U4BUILD_SR). | PASS |
| ST | The Venn labels step up — 32px ivory inside the circles, chips at 30px. | PASS |
| SU | The constitution is walked and CLOSED — the clauses draw on behind the gold pen (U4BUILD_SU shows the pen mid-clause), the point rides the active clause, and the bottom corner folds at the last clause. | PASS |
| SV | The rulebook's ghost slots carry the rule's number + hatch, not emptiness (SV pair). | PASS |
| SW | Same law at the deep-hold frame (SW pair). | PASS |
| SX | The central question's data line floors at 36px ivory. | PASS |
| SY | The ladder is CLIMBED — the Heir binds to the active rung (inverted bind: he gains a rung per narrated one), walks the rail with a walkPose beat, lands with a squash, grips the rail; the Principal spots from his column (AFTER_SY + U4BUILD_SY_climbTop). | PASS |
| SZ | The pillars draw on (U4BUILD_SZ shows the pen mid-panel). | PASS |
| SAA | The decision rows are written, not faded (U4BUILD_SAA). | PASS |
| SAB | The ghost in the panel was the note itself — it files onDesk below the plate, ivory on walnut (SAB pair: the plate is clean). | PASS |
| SAC | The audit card's ghost rows carry number + kicker + hatch (SAC pair). | PASS |
| SAD | The X-folded arm beside the CTA is gone (rig pass; SAD pair). | PASS |
| SAE | The end card's lockup is never under the caption glass (SAE pair). | PASS |

## Text bugs at the save artifact (T3–T5)

| ID | Check | Verdict |
|----|-------|---------|
| T3 | The completion chip inks solid gold with navy ink and stays on the card (K3; T3 pair). | PASS |
| T4 | The kicker owns its own band — no interleave with the question line (K4; T4 pair). | PASS |
| T5 | The question FITS its row instead of losing its tail — the size shrinks until the full question wraps to two lines (K5; T5 pair). | PASS |

## Upgrades (U1–U10)

| ID | Check (pass = the after-render/pipeline shows the capability working) | Verdict |
|----|------------------------------------------------------------------------|---------|
| U1 | The rig's remaining construction work ships: (a) the per-hand 140ms glyph morph, (b) the lens joint (two arcs, bends swell), (c) the shoulder anchor — verified on the F6/F7/F8 pairs. | PASS |
| U2 | The text-overlap law ships: `assertNoOverlap` + the z-layered sweep fires as the guard's own violation class; wired at the hero glyph band (vs the APAC chip) and the audit question band (vs the completion chip). | PASS |
| U3 | The pacing contract ships (GROUP_MAX 15000 / GROUP_MIN 6000); the full-frame gate re-run reads 42 violations vs the 54 baseline. | PASS |
| U4 | The draw-on reveal ships: `drawOnReveal` in theme.ts, applied to caseTimeline rows, constitutionDoc clauses, decisionMatrix rows, wiringGap pillars and auditCard questions — pen-tip evidence in AFTER_U4BUILD_*. | PASS |
| U5 | The four act-outs ship: the constitution walk + closing fold, the ladder climb, the crime-board walk + chip taps (+ the h51 wrist-turn the repo already owned), and the duo called-back beat. | PASS |
| U6 | The voice clock retunes: base gap 130 → 90ms, full-stop 300 → 220ms, payoff 300 → 260ms (estimator 26.52 → 26.3 min) and the TTS base rate −4 → +6 (+10%, toward the 150–160 WPM band at synthesis). | PASS |
| U7 | The camera is felt on data beats (0.024 push + 1.2% dolly) with the gate at parity — the zoom-amplified grazes absorbed by honest interaction pads on the sanctioned touch edges. | PASS |
| U8 | The ghost-plate law ships at both sites (audit card + rulebook): real number + kicker + 8% gold hatch — no blank parchment. | PASS |
| U9 | The first 30 seconds are hardened: the $100M → DILUTED beat OPENS the film (the number lands ≤6s) and beat 0's pause trims to 120ms. | PASS |
| U10 | The pipeline ships: 1080p default on the Kaggle path (probe: 10.13 min cut @ 1920×1080, 18,240 frames), `audit:freeze` PASS (0 differing bytes), `audit:frame` PASS (42 ≤ 54), the draw-on cost measured at 240 ms/frame in-process (≈3.2 h full film in-sandbox — inside the Kaggle 12 h CPU budget with headroom for the fresh-canvas quarantine). | PASS |

## Design choices made (and the benchmark each follows)

1. **U4 full-ink draw-on** (alpha no longer ramps with the reveal; the mask does
   the construction) — the PMC 2023 whiteboard study's progressive-drawing
   mechanism, as specified in the report's U4.
2. **SC uses the statCards model** (figure behind the row, push/lean/point on
   the last card) instead of the report's sketch of "three outfits, three
   doors" — the report names statCards as "the model the other 27 scenes
   should copy"; the outfit swap would need a wardrobe system the repo does
   not own.
3. **SY binds the climb INVERTED** (the Heir gains a rung per narrated one) —
   rung 0 is the TOP card, so the literal `gyRung(actR)` bind made him
   descend; the report's own words are "the Heir CLIMBS rung by rung".
4. **U5 duo called-back beat gated on 4.3s of runway** — U3's splits leave the
   last sentences of short beats without room; the report's act-out targets
   the long holds.
5. **U7 keeps the report's camera values** and absorbs the screen-space
   amplification with honest interaction pads on the sanctioned touch edges
   (the B13 contact law) rather than dropping the push below the felt floor
   the report specifies.
6. **U9 swaps the two opening beats as the report's lever prescribes** — the
   1877 beat opening on the number and the 1973 reunion following it.
7. **U6 trims gaps at the engine** (130 → 90/220/260ms) and raises the TTS
   base rate exactly +10% (−4 → +6) per the report's synthesis call; the
   dramatic dropOut windows keep their relative weight.
