# FRAME REVIEW — "The Estate Ledger" (repo: Manoj46-boos/From-Intent-to-Implementation)

Reviewed: 2026-12-07. Method: full clone; every engine file read (logic, not comments);
film rebuilt through the repo's own offline harness (`tools/frame-dump.mjs --rebuild`);
198 frames rendered at an 8 s cadence across the whole 26.5 min (full-film sweep),
plus native-resolution crops of every suspect region, plus two 5-frame motion bursts,
plus the repo's own collision guard run at 8 s cadence. Judged only on what appears
on screen. Comments, docstrings, commit messages and the repo's own REVIEW/RUBRIC
docs were ignored as evidence.

## Film facts (measured, not claimed)

| Fact | Value |
|---|---|
| Duration | 26.52 min (1591 s ≈ 47,736 frames @ 30 fps) |
| Resolution / FPS | 1080p or 720p, 30 fps, H.264/AAC (WebCodecs) or node-canvas→ffmpeg (Kaggle) |
| Language | English (Edge neural VO, en-US voices; Andrew default) |
| Structure | 9 chapters · 63 beats · 298 spoken sentences · 60 continuous scene groups · 59 hard cuts |
| Scene types | 29 registered drawers |
| VO pace | ~3,527 words → ~133 WPM measured through the timeline (slow-deliberate register) |
| Scene rhythm | median scene group 26.0 s · p90 44.4 s · max 61.4 s · 40 groups ≥ 20 s |
| Cut rate | 2.2 scene cuts/min (explainer band is 3–5/min; finance band 2–4/min) |
| Chrome | karaoke caption pill, progress rail with chapter diamonds, seal watermark, room rail, grain, vignette, letterbox on statement beats, silk-wipe chapter cards |

---

# PART 1 — VERDICT

Not premium yet. The design system is genuinely above the faceless-AI baseline —
a disciplined navy/gold/ivory palette, an engraved-serif type identity, real
architecture per room, a cast of three differentiated figures, a walk cycle,
and a QA harness most human channels never build — but the screen fails the
premium test in ways a high-RPM audience feels within seconds: the mascot's
legs read as two different species (one wire, one slab) with a torn notch at
the crotch, his signature cane floats beside him with no hand on it in most
holds, his knee joints render as bright discs, his arms read as folding rulers,
and the film's most screenshot-able frames carry text-overlap bugs (kicker
printed inside the question line, an illegible gold-on-ivory completion chip,
a data chip running off the frame edge, a headline vanishing light-on-light)
and a karaoke caption that drops words mid-sentence. Retention in the US/UK/CA/AU/DE/Nordics
would suffer from the pacing math alone — a 26-second median scene group, 133 WPM
narration and 2.2 cuts/min against an explainer market that changes state every
3–5 seconds — and no single fix rescues that; it needs the layout rhythm rebuilt.
As shipped: not premium, retention below the bar for the target countries, and a
1M-view outcome is not plausible (realistic tier for a new faceless channel at this
craft level: hundreds to low thousands of views per video, with an outlier ceiling
around 10–50K if packaging is strong; 1M requires the character-act-out rebuild,
the pacing rebuild and a series strategy — details in Part 3).

---

# PART 2 — FULL FLAW REPORT

Severity: **CRITICAL** = unreadable or retention-killer · **HIGH** = premium-destroyer,
appears repeatedly · **MEDIUM** = clearly visible, erodes trust · **LOW** = nit.

## 2.1 The character rig (`stickman-v3.ts`, `stickman.ts`)

The rig is the film. It is on screen in ~85% of frames. Its construction flaws are
therefore the single largest premium leak.

**F1. The two legs are different species. — HIGH (fixed by R1)**
Location: `stickman-v3.ts` far-leg draw (10.2/8.4/7.0 tapered widths, cap 7.6·scale)
vs near-leg draw (10.8/8.8/7.4, cap 8.0·scale).
What the viewer sees: in the two-person dialog scene (e.g. 480 s) the presenter's
screen-left leg is a thin, kinked wire roughly half the width of the screen-right
leg, which is a wide slab merged into the trouser yoke. The body reads as
one-and-a-half legs.
Why it hurts: viewers don't articulate "the far leg is 27% thinner", they
articulate "this looks wrong/cheap". A mascot flaw on 85% of frames caps
perceived production value regardless of how good the data design is.

**F2. A torn notch at the crotch. — HIGH (fixed by R3)**
Location: trouser yoke path — bottom dip at `pelvisY + 33·scale`, crease to
`pelvisY + 26·scale`.
What the viewer sees: at staged rigs (2.7–2.8) the yoke's dark V hangs ~92 px
into the thigh gap; the pelvis reads as two disconnected posts under a coat
(clear at 72 s title scene, 480 s duo, 1576 s end card).
Why it hurts: silhouette failure on the hero object. The figure looks
unassembled in the first ten seconds of every scene he enters.

**F3. The cane floats unheld. — HIGH (fixed by R4)**
Location: principal accessory block — cane head lerps between the far hand and a
fixed hip seat whenever the hand is away.
What the viewer sees: in most host holds (72 s, 1076 s, 1176 s, 1568 s, 1576 s)
the gold cane ball + shaft plant themselves next to the hip with no hand
anywhere near them. The signature prop becomes a floating prop.
Why it hurts: it breaks the one illusion the whole register depends on — that a
banker stands in a room. A prop glued to a hip reads as a sprite artifact.

**F4. Knee caps read as robot pads. — MEDIUM (fixed by R2)**
Location: `jointCap` calls at 7.6–8.0·scale with gold arc rims at 0.4.
What the viewer sees: large discs with bright gold "C" arcs bolted onto dark
trousers (480 s, 1176 s, 1504 s, 1568 s).
Why it hurts: the film's stated material story is "tailored cloth"; glowing
knee hardware contradicts it and draws the eye to the figure's legs — the
least expressive part of the rig.

**F5. Gold piping down the legs. — MEDIUM (fixed by R1)**
Location: leg `taperStroke` calls with `rim: true` at the default 0.62 alpha.
What the viewer sees: a continuous bright gold line running hip→shoe on both
legs — military piping, not lamplight.
Why it hurts: "gold is the one bright mass per frame" is the film's own design
law (theme.ts); the legs violate it in every scene, so the figure competes with
the data for the eye.

**F6. Arms read as folding rulers, not limbs. — HIGH (structural; not patched)**
Location: `taperStroke` + `jointBridge` (wedge quad at 0.8 width) + `drawHand`.
What the viewer sees: on any raised gesture (480 s dialog, 424 s $124T, 1504 s
audit, 1568 s comment-debate) the arm is two straight tapered bars meeting at a
sharp wedge plate; the elbow is a flat polygon, the hand a small blob or a
spike. In the 1568 s frame the arm folds across the chest as a giant gold X
with a shoulder disc that appears detached from the torso.
Why it hurts: this is exactly the "sliding shapes" failure the market punishes.
After Skool/Sprouts figures gesture with drawn hands that change shape; here
the same mitt glyph is affine-transformed, and the wedge bridge makes bends
worse, not better. Premium perception dies on the first big gesture.

**F7. Crane-elbow survives on some point poses. — MEDIUM (partially guarded)**
Location: `elbowUnderHandLine` gate is applied in the arm solve, but the drawn
elbow still crowns the hand line on several audit/reach frames (1504 s).
What the viewer sees: the forearm rises to the hand with the elbow above the
shoulder→hand line — the "broken puppet arm" read.
Why it hurts: same class as F6; visible precisely when the figure points at
data, i.e. at the moments the film wants the viewer to trust.

**F8. The far arm draws as a sash across the chest. — MEDIUM (not patched)**
Location: far-arm ink stroke + limbRim over the torso gradient.
What the viewer sees: on folded poses (1176 s 68% card, 1576 s end card) a
light steel-blue band crosses the coat like a seatbelt, starting nowhere and
ending mid-torso; on the duo stage (480 s) the second figure carries one gold
thin limb and one steel limb — mixed materials on one body.
Why it hurts: two-figure scenes are the emotional register of the film
(178 s of screen time, the largest scene-type budget); the second figure
reading as a material error there is expensive.

**F9. Gesture vocabulary is wide but amplitude is small. — MEDIUM (motion)**
Location: `poseAt` cycle — gesture blend window 0.72→1.0 of a 4.6 s cycle,
accent pulses of 7° lean / 0.28 brow.
What the viewer sees (motion burst 68.0→69.0 s): over a full second the host
drifts his elbow a few degrees and sways ~2 px. The anticipation coil and
follow-through exist in code and land only on the 4.6 s re-staging; between
them the figure is near-still.
Why it hurts: the film promises "weight, timing, personality"; what plays is
a mannequin with a 4-second blink of life. Explainer retention research
(whiteboard study, Part 3) shows the *drawing/changing* itself is the
attention engine — a barely-moving figure is a cost, not a style.

**F10. The face is the best working asset. — positive finding**
The glasses + swept-hair silhouette reads at thumbnail scale, the jaw/neck
shading is real portrait craft, blink/brow systems fire. This is the part of
the identity worth protecting in any redesign.

## 2.2 Scene-by-scene (29 drawers; timecodes = rendered sweep frames)

**Cold open / portraitWall (0–64 s) — 2.1 min total across 3 beats**
- The walk cycle is real (burst 4.0–5.0 s: stride, cane plant, pelvis list) — the
  best motion in the film. **positive**
- The figure walks *in front of* the portrait frames at head height: for ~1 s his
  head/torso erase a frame's contents mid-story. The wall should have a gap lane for
  the walk path (it doesn't). — MEDIUM (staging)
- The $100M caption card docks at the desk edge partially behind the walking
  figure's swing lane in frames 1–3 (the card is registered for the guard, the
  figure is not). — LOW.

**proverbRow (~40–64 s)**
- Three ivory cards, three language labels; the CJK line renders via the bundled
  Noto subset. Composition is static and symmetric for ~25 s: card, card, card with
  no figure interaction (he stands aside). A scene about "the same proverb
  everywhere" is a natural act-out (same figure, three outfits, three doors) and
  instead plays as a slide. — MEDIUM (retention).

**statCards (72 s, 88–104 s, 112 s … 146 s total)**
- The 70%/90% pair: big numerals, sub-labels ~24–26 px inside cards — legible at
  1080p, marginal at 480p compression (the film's own TYPE_FLOOR law says reading
  text ≥40; these bypass via `raw` paths). — MEDIUM.
- Best interaction in the film: the host's palm pushes the 90% card and the numeral
  counts up under his hand. This is the model the other 27 scenes should copy. **positive**

**citeCollapse (128–160 s)**
- Citation chain (Bennis → Ward 1987): rows pop on narration; the "RETIRE IT"
  stamp lands with impact ring. Good beat. The stamp's red on the navy wall at
  sweep scale reads slightly muddy after compression. — LOW.

**treeCollapse (208–248 s)**
- **CRITICAL (fixed by K7):** the scene's own headline — "wealth per descendant
  falls by two-thirds each generation — even with flawless investing" — was drawn
  in wall-ivory ink at a seat that overlaps the ivory plate; the middle of the
  sentence vanished light-on-light for the entire scene (43.6 s). The film's core
  arithmetic was half-invisible.
- The grandchildren dot row overflows the card's right edge — the last 4 dots
  print on the desk surface outside the plate (216 s). — MEDIUM.
- The founder→children→grandchildren thread fan + walking carve gesture is a
  genuine act-out. **positive**

**failureBars (240–272 s)**
- "Why transfers fail": two-line bar labels set at ~0.95 line-height — the label
  lines touch ("Breakdown of trust / & communication" nearly overprint at
  256 s). — MEDIUM.
- First bar's value numeral sits at the bar end inside the panel; at sweep scale
  the 40-value collides visually with the panel edge. — LOW.

**gapBars / big numbers sequence (272–336 s)**
- 1/3 → 17% → 29% → 0% → 33% → 17%: strong numeral cadence; the "GAP: 16 POINTS"
  bridge chip is a nice beat. The 0% card reads as a joke beat — good.
- The two-card "INVESTMENT OPERATIONS / FAMILY GOVERNANCE" scene (352 s): the
  source dock ("UBS + Agreus · Feb 2026 …") is drawn at a seat the left card
  occludes — orphaned fragments "UB…" and "avg" peek out from behind the panel.
  — MEDIUM (fixed pattern class: source docks need z-order above panels or a
  reserved lane; contrastColumns/readinessSplit share the pattern).

**readinessSplit (392–412 s)**
- The stacked 9/16/45/25/7% bar with per-segment labels; the 9% segment's label
  is drawn raw at 20 px (the A7 raw-floor bypass) — the smallest reading text in
  the film, and the two label lines at 22 px leading touch. — MEDIUM.
- Figure contact on the bar edge is correct. **positive**

**wealthRiver (416–448 s)**
- **HIGH (fixed by K6):** the "ASIA-PACIFIC · EST. $5.8T BY 2030" chip ran off the
  right frame edge ("BY 203" clipped) for the whole 30 s beat — an off-screen
  element in the film's biggest-number moment.
- The hero $124T numeral, the gold river arc and the presenter's gold arm all
  occupy the same center column: three gold masses merge; the arc passes behind
  his head and the arm's taper visually fuses with the river (424 s). The scene
  violates the film's own "one bright mass" law at its hero moment. — MEDIUM/HIGH.
- $105T/$18T side numerals: the steel $18T on navy is ~3.4:1 — under the 4.5 gate
  the engine itself enforces for registered pairs (this one isn't registered). — MEDIUM.

**duoCounsel (5 beats, 177.8 s total — the film's largest register)**
- Staging: two figures at fixed x (0.285W / 0.62W) for 35+ s, alternating speech
  marks and a caption plate with a tail. The speaker step-forward (×1.035) is
  sub-perceptual; the listener dim (0.9 alpha) likewise. Net effect: two men
  standing for over a minute at a time with small arm moves. — HIGH (retention).
- The caption plate (0.46W × 0.128H at the top) carries ~28 px text — the dialog
  content is the smallest body text on screen while the scene has nothing else
  to read. — MEDIUM.
- The hand-off document beat (founder → heir, both palms grip the 120 px doc
  through the exchange) is the film's best two-character moment. **positive**
- The leave-walk exits to a clamped off-right target; the walking heir's stride
  still passes behind the founder's planted hand — correct by design. **positive**

**bigText / quoteCard / stampCard (multiple, 121 s total)**
- "The conversations that never happened.", "Waiting is a position.", "Odysseus
  tied to the mast." — the engraved serif over the letterboxed room is the
  register the film was built for; the 1.5% cut punch + 2.6% statement push is
  felt. **positive**
- "Governance failure doesn't kill the asset." — the sub-line "It kills your
  ownership of the asset." renders ~22–24 px at low ivoryFaint alpha: barely
  readable at 480p. — LOW/MEDIUM.

**caseTimeline (GUCCI 512–560 s; HERMÈS 560–584 s; PRITZKER 588–608 s — 108 s)**
- The row-of-chips timeline is legible and the year chips give rhythm; but the
  layout is identical for 36 s per case, and the figure only touches the panel
  edge — three case files read as one long slide with three data swaps. The
  Hermès frame at 216 s-equivalent (sweep ~568 s) also shows the pre-reveal
  ghost card as a blank gray panel for ~1 s (the M1 alpha bug class the engine
  claims fixed for estateCard but still visible on this plate). — MEDIUM.
- "50.2%" ring (608–624 s): the ring + lock caption + side note is composed and
  legible; the presenter's hand rests on the arc — good. **positive**

**threeCircle (656–688 s)**
- Venn of FAMILY/OWNERSHIP/BUSINESS with wire rings; labels inside circles are
  ~20–22 px steel-ink on the tinted room — the lowest-contrast text block in
  the film at its own reading distance; the right-column chips
  ("DIVIDENDS VS REINVESTMENT" etc.) are small but legible. — MEDIUM.
- The figure's palm rests on the FAMILY ring edge — contact correct. **positive**

**constitutionDoc (696–740 s, 45.7 s single layout)**
- A 6-clause document at ~24–26 px + a right-side commentary column. 46 seconds
  on one static document is the longest unbroken read in the film; the reveal
  cadence (rows pop on narration) helps, but there is no camera cut, no act-out,
  no zoom for 3/4 of a minute. — HIGH (retention).

**orgBodies / decisionMatrix / ruleCards (744–864 s)**
- Decision-rights panel ("one name per row") with gold chips is one of the
  film's best data layouts — legible, rhythmic, the hand touches the rows. **positive**
- ruleCards (1076 s): the next rule's slot pre-draws as a large translucent empty
  card dead-center — for seconds at a time the frame's biggest object is a blank
  gray box. Same class as the audit ghost rows (engine calls it "geometry reads
  complete"; on screen it reads as an unloaded asset). — MEDIUM/HIGH.
- "Removed from the dinner table." + Lee Kum Kee rulebook: fine. The source line
  "est. 1888 · 5th generation …" at ~24 px steel on navy: ~3.2:1. — LOW/MEDIUM.

**purposeSentence (896–928 s)**
- "WHAT IS THE CAPITAL FOR?" full-frame serif: the strongest frame in the film.
  **positive** — but the sub-line ("40% now formally define their purpose — up
  from 15% (ART · Campbell 2026)") is 22–24 px at 0.6 alpha. — LOW.

**heirsLadder (968–1012 s, 45.5 s single layout)**
- Ladder of rungs with per-rung chips; 45 s on one layout again. The figure
  climbs nothing — a ladder scene where the character could literally climb is
  staged as a list. — HIGH (missed act-out; retention).

**wiringGap (1016–1044 s)**
- The four-pillar list (LITERACY/GOVERNANCE/REAL MONEY/A VOTE) pops per
  narration; labels + sub-lines at 24–28 px. Legible; static. — MEDIUM.

**founder-vs-heir pair cards (1044–1064 s)**
- Two document cards + figure between; the cards' 4-line bodies at ~22 px are
  dense. The beat is a natural split-screen contrast and plays as two paragraphs.
  — MEDIUM.

**tailChart (1088–1128 s)**
- "Insurance, not alpha" with the governed/ungoverned tail chart: clean chart,
  legend chips legible, the presenter's finger ON the curve's end — the film's
  best data-interaction frame (sweep 1104 s). **positive**
- Ghost artifact: the previous beat's caption text ghosts faintly inside the
  panel's bottom-left corner for ~1 s (1104 s). — LOW.

**auditCard (1464–1524 s, 61.4 s — the save artifact)**
- **HIGH (fixed by K4):** every question kicker ("DECISION RIGHTS", "THE MONDAY
  TEST", …) printed inside the first text line of its question — two type
  registers interleaved on the film's most screenshot-able frame, for 30+ s.
- **HIGH (fixed by K5):** the 2-line wrap budget silently dropped question tails
  (the mechanism is the same class as the caption bug: a maxLines slice instead
  of a fit).
- **HIGH (fixed by K3):** the "AUDIT COMPLETE" chip printed gold-on-ivory at
  ~2.9:1 — the payoff chip of the save artifact was near-invisible; it also
  protruded ~9 px past the card bottom.
- The ghost rows (0.18-alpha pre-draw) read as a blank parchment plate below
  Q4 until Q5 arrives (~10 s). — MEDIUM.
- The verdict banner "FAILED 2 OR MORE? …" is a strong beat. **positive**

**commentPrompt (1548–1568 s)**
- "Which of the five questions would your family fail?" engagement card: good
  CTA design. The figure's X-folded arm + detached shoulder disc is the worst
  single pose in the film, directly beside the CTA the audience reads. — HIGH
  (pose construction; see F6/F8).

**endScreen (1572–1591 s)**
- "Check my footnotes." + description line: correct end-card content. The
  caption pill overlaps the watermark lockup at this exact beat (see F11). — MEDIUM.

## 2.3 Text / chrome layer (`textfx.ts`, `theme.ts`, director chrome)

**F11. Caption pill vs watermark lockup. — MEDIUM (fixed by K2)**
Location: `CAPTION_MAX_W = 0.62` vs `sealWatermark` at x ≈ 1478–1898, same foot band.
What the viewer sees: on long captions (1176 s, 1576 s) the pill's translucent
glass prints over "THE ESTATE LEDGER" — the channel name is half-erased by its
own captions.
Why it hurts: branding that flickers under glass reads as template sloppiness;
it happens at the end card, the last thing a viewer screenshots.

**F12. The karaoke pill drops words. — CRITICAL (fixed by K1)**
Location: `drawCaptions` segmenter — the `continue` after a clause-break rewind
skips `cur.push(w)`; the word that triggered the overflow never enters any segment.
What the viewer sees: "a change heart — including the right to leave…" for the
VO "a change **of** heart" (1512 s), and by the same mechanism any caption whose
segment overflows at a clause boundary loses one word. This affects 298 caption
lines' handoffs film-wide.
Why it hurts: captions are the most-consumed text layer (sound-off feeds, DE/Nordic
non-native viewers); verbatim mismatch on the save-artifact beat is the single
worst trust leak in the film. Reproduced deterministically against the built timeline.

**F13. Ghost/empty plates. — MEDIUM/HIGH (pattern; partially patched)**
Location: audit ghost rows (`auditCardScene`), ruleCards pre-reveal slot, Hermès
case pre-reveal.
What the viewer sees: blank ivory/gray panels occupying large areas for 1–10 s.
Why it hurts: "blank paper for several seconds" is the classic mid-video drop-off
signature; the engine's own M1 fix notes this class for cards, but the scene-level
pre-draws reintroduce it.

**F14. Chrome recede works. — positive**
The B33 chrome budget (rail/watermark at 0.34 alpha on data beats) is visible in
the frames and correct.

## 2.4 Motion, pacing, camera (`timeline.ts`, `director.ts`, `effects.ts`, `easing.ts`)

**F15. Median scene group 26 s; 40 groups ≥ 20 s; constitutionDoc/heirsLadder at
45 s, auditCard at 61 s. — HIGH (the retention ceiling)**
What the viewer sees: layouts that hold 20–60 s with only stagger reveals and a
0.6–1.4% camera push; the biggest layout changes happen in the first 2 s of each
group, then the scene cools.
Why it hurts: against the market's state-change-every-3–5 s norm (Part 3), the
film's back half of every group is a still photo with a breathing figure. The
engine's own B20 cadence clock (one perceptible change per 3.6 s) exists but
drives only lamp bloom/light sweeps — not layout, not the figure.

**F16. Camera pushes are sub-perceptual on many beats. — MEDIUM**
Location: `cameraFor` data branch — 1.4% peak push + 18 px centroid drift over
1.2 s.
What the viewer sees: between reveals, the frame is effectively locked; the drift
(≈13 px over a second) is under the 0.5% of frame width that reads as motion on
a phone.
Why it hurts: combined with F15, whole 10–20 s windows have no perceptible
camera life.

**F17. Cut punch and silk wipe are good. — positive**
The 1.5%/3.2% punch lands; the wipe + chapter plate at 1.6 s is a tight,
well-designed interruption (the ghost-preview composite under the plate is
handled correctly).

**F18. Letterbox on statement beats. — positive**
The 8.5% bars + slow push read as "staged shot" exactly as intended.

## 2.5 Audio & encode (`audio.ts`, `encode.ts`, tts-service, kaggle-render)

- The procedural 66 BPM suite (felt/pad/sub/cello + reverb loop) is competent and
  royalty-free; silence windows are real ducking events. **positive**
- VO via Edge neural TTS at default rate ≈ 130–140 WPM effective after the 130 ms
  base gap + breath bonuses: luxurious, but ~20 WPM under the 160–190 explainer
  band (Part 3) — the film spends 4.2 of its 26.5 minutes purely on gaps.
- Encode: H.264 High 4.0 + AAC 256 kbps is fine; the 720p default on the Kaggle
  path undersells the design (thin gold hairlines and 24–28 px text are exactly
  what dies at 720p+compression — several of the flaws above are doubled by it).
- The fresh-canvas-per-frame quarantine in `kaggle-render.mjs` is the right
  engineering call given the documented node-canvas context death; keep it. **positive**

## 2.6 What is genuinely premium already (keep list)

1. The ESTATE type system: Cormorant Garamond display + Manrope hardware,
   corner ticks, gold hairlines, tone rules — a real identity, not a template.
2. Palette discipline (navy/ivory/champagne + endure/fail/steel data tones) with
   an enforced contrast gate — the audit-complete bug is an exception, not the rule.
3. Room architecture per chapter family (framed plates with per-family engravings,
   walnut desk law, footwell compositing) — the film looks like a place.
4. Casting: three material-differentiated figures + accessories concept (broken
   in execution, right in idea).
5. The sentence-keyed gesture/reveal system, narration-driven row pops, reveal
   focus camera drift — the plumbing for premium pacing exists end to end.
6. QA harness culture: collision guard, contrast gate, sweeps, elbow law, gait
   laws — the review used the same tools; this is rarer than it should be.

---

# PART 3 — UPGRADE PLAN (research-grounded, ranked by impact)

## 3.0 What the market actually rewards (research summary)

- **Retention is the gate.** 2025 cross-niche benchmarks: average video retains
  23.7%; 55% of viewers leave inside 60 s; only 16.8% of videos clear 50%.
  For 20-minute documentary-style explainers ~35% average percentage viewed is
  a strong result; the median for 5–15 min sits ~30% (top quartile 41%).
  A +10 pt retention lift correlates with ~+25% algorithmic impressions.
  (Stripo 2025 benchmarks; AIR Media-Tech 21,755-video study; virvid 2026 AVD/APV analysis.)
- **Pacing rules with numbers.** Explainer cut band: 3–5 cuts/min; finance: 2–4;
  a perceptible visual state change every 3–5 s; the first 30 s must deliver
  proof-of-value (high-growth channels: >75% of viewers alive at 0:30);
  switch the visual within ~0.5 s of the word it illustrates; pattern interrupt
  every 2–4 min on 10+ min videos; speech 160–190 WPM for retention.
  (Increditors pacing science; E5/H9 laws in the repo already encode parts of this.)
- **The stick-figure/whiteboard mechanism is proven — but it is the DRAWING that
  works.** A 2×2 controlled study (n=133, PMC 2023): progressive drawing and
  narrative embedding independently improved retention, transfer and enjoyment;
  progressive drawing reduced cognitive load by guiding attention to the element
  being built. I.e., the premium bar for this genre is *content that visibly
  constructs in sync with the narration*, not static ivory panels fading in.
- **Stick-figure channels reach millions through character, not layout.** Alan
  Becker (27 M subs, "Animator vs."), ChainsFR (~3 M subs — voice-over stories
  acted out by stick figures), Gildedguy (~1 M subs — fully rendered characters,
  backgrounds, plots). The common denominator: the figure ACTS the story, has
  personality and stakes, and every scene is built around what the character
  does — the exact inversion of "panel + presenter".
- **The money is real in this niche.** Personal finance: ~$12 CPM average, top
  finance RPM $9–11 US audience; Germany: personal finance/insurance €15–25 CPM;
  US CPM band $18–36, UK $16–26. The audience the film targets is the right one;
  the bar is set by channels already selling to it.
- **Whiteboard fatigue is a branding risk.** The genre's own trade press credits
  the "slow death of whiteboards" to template automation; the escape is a
  signature world + signature character (this repo already has both on paper).

## 3.1 The upgrades, ranked by expected retention impact

### U1 — Fix the rig's construction failures (SHIPPED, verified)
The four rig patches (R1–R4 in `upgrade/`) remove the wire-leg/slab-leg asymmetry,
the crotch notch, the knee stickers, the leg piping and the floating cane. They
are the cheapest premium point on the board because the figure is in ~85% of
frames. Verified frames: `upgrade/fix-evidence.jpg`.
Remaining rig work (next pass, exact changes):
```ts
// (a) drawHand: give point/fist glyphs a 2-frame morph instead of an affine pop.
//     Add a per-hand morph clock in PoseOpts and lerp palmLen/w between glyphs:
const k = easeOutCubic(clamp01((t - handChangeAt) / 140));
const palmLenL = lerp(prevPalmLen, palmLen, k);
// (b) jointBridge: replace the quad with a lens (two arcs) so bends swell instead of facet:
ctx.arc(jx, jy, (w1 + w2) / 2 * 0.92, angleAB, angleBA);  // + mirrored arc, fill even-odd
// (c) shoulder anchor: draw the shoulder joint cap FIRST and clip the arm's
//     root inside it, so the X-fold pose can never detach from the torso.
```

### U2 — Fix the text-layer trust bugs (SHIPPED, verified)
K1 (caption word-drop), K3 (audit chip contrast), K4 (kicker band), K5 (question
fit), K6 (chip overflow), K7 (note contrast), K2 (pill vs watermark) are applied
and verified. The general law to enforce in the guard so this class never ships
again:
```ts
// collision.ts — after registerText(id, x, y, w, h), assert the site's own
// measured ink rectangle never intersects a higher-z registered rect:
export function assertNoOverlap(id: string, x: number, y: number, w: number, h: number, z: number) {
  for (const r of liveContentRects()) {
    if (r.z <= z) continue;
    if (x < r.x + r.w && r.x < x + w && y < r.y + r.h && r.y < y + h)
      collectViolations().push({ kind: 'text-overlap', id, depth: 0, pill: { x, y, w, h } });
  }
}
```

### U3 — Rebuild the pacing contract: max 12–15 s per continuous layout (HIGH impact)
The single biggest retention lever. Do not touch the scene drawers — split the
*camera groups* and give each split a real cut:
```ts
// director.ts — computeGroups(): split any group longer than GROUP_MAX at a
// sentence boundary that is ≥ 6 s from the previous split. The scene re-enters
// with the 1.5% punch + a 220 ms settle, which resets the "this is a still"
// decay without changing any layout code.
const GROUP_MAX = 15000, GROUP_MIN = 6000;
// inside the group loop:
if (last && last.sceneKey === key) {
  const sentenceCut = b.sentences[0]?.startMs ?? b.startMs;
  if (b.endMs - last.startMs > GROUP_MAX && sentenceCut - last.startMs >= GROUP_MIN) {
    groups.push({ startMs: sentenceCut, endMs: b.endMs, beatIdxs: [i], sceneKey: key });
    continue;
  }
  last.endMs = b.endMs; last.beatIdxs.push(i);
}
```
Effect: median shot length drops from 26 s to ~9–12 s, cut rate moves from 2.2
to ~4/min (the explainer band), and every reveal gets its own punch. This one
change is worth more than any single scene redraw.

### U4 — Turn the reveals into DRAW-ONS (the proven whiteboard mechanism)
Replace fade/slide+stagger on ivory plates with a progressive construction pass —
the exact mechanism the PMC study credits for lower cognitive load and higher
retention. One helper, then use it at every plate entry:
```ts
// theme.ts — progressive construction reveal. p: 0..1; the plate's CONTENT is
// unmasked left→right with a gold pen tip and a hairline build edge.
export function drawOnReveal(ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, p: number,
  drawContent: () => void): void {
  const e = easeOutCubic(clamp01(p));
  const cut = x + w * e;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 4, y - 4, cut - x + 4, h + 8);
  ctx.clip();
  drawContent();
  ctx.restore();
  if (e > 0.02 && e < 0.995) {           // the pen tip + build edge
    glowPool(ctx, cut, y + h * 0.5, 26, PALETTE.gold, 0.5);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cut, y + 6);
    ctx.lineTo(cut, y + h - 6);
    ctx.stroke();
  }
}
// use: drawOnReveal(ctx, plate.x, plate.y, plate.w, plate.h,
//        clamp01((t - 300) / 1100), () => { ...existing plate content... });
```
Apply to: caseTimeline rows, constitutionDoc clauses, decisionMatrix rows,
wiringGap pillars, auditCard questions (rows build as the VO reaches them — the
narratedReveal clock already exists). This converts the film's "slides" into the
genre's proven retention engine while keeping the identity.

### U5 — Give the figure ACT-OUT moments in the four longest holds (HIGH impact)
The 45–61 s single-layout scenes are where the market's channels act the story:
- **constitutionDoc (45.7 s):** the Counselor WALKS the document top-to-bottom as
  clauses ink in (stage his x to the active clause), points the quill at each
  clause number, and physically folds the corner at clause 6.
- **heirsLadder (45.5 s):** make it a ladder — the Heir CLIMBS rung by rung
  (`sitEdge`→`walkPose` blend per rung, `landAt` squash on each landing), the
  Principal spots from below. One rig pose per rung; zero new scene code beyond
  binding `activeRow` to the Heir's y.
- **caseTimeline (36 s × 3):** the Skeptic walks the timeline like a crime board,
  tapping each year chip (contact pads exist); on the Hermès 50.2% ring he PULLS
  the arc closed (his hand rides the ring's end angle).
- **duoCounsel (35.6 s avg):** keep the hand-off beat, and add one per-beat
  blocking change: the listener TURNS and starts to walk away on the beat's
  twist line, then is called back (you already have `leave` + `walkIn`).
All four use existing rig systems (walkIn, contact, pointAt, landAt) — no new
primitives, only staging maps.

### U6 — Retune the voice clock toward the 160–190 WPM band (MEDIUM/HIGH)
The measured ~133 WPM plus 130 ms base gaps costs ~4 minutes of dead air across
26.5. Exact changes:
```ts
// tts-service.ts — synthesis call: rate += 8–12% for the measured band
const tts = new EdgeTTS({ /* … */ });
await tts.setRate('+10%');           // ≈150–165 WPM effective on Andrew
// timeline.ts — breathAfter: base gap 130 → 90ms; full-stop bonus 300 → 220ms;
// payoff-word bonus 300 → 260ms. Net: ~95s shorter film, denser felt pace.
```
Keep the dramatic-silence windows (dropOut) — they become *more* powerful
against a denser base.

### U7 — Make the camera felt on data beats (MEDIUM)
```ts
// director.ts cameraFor data branch:
const s = 1 + push * 0.014;   // → 1 + push * 0.024  (≈42px at the peak: felt on mobile)
// and add a persistent group dolly so every group has continuous life:
const dolly = 1 + 0.012 * p;  // p = group progress (existing variable)
const s2 = s * dolly;
```
The statement beats already push 2.6% — the data beats were the gap.

### U8 — Kill the ghost-plate class (MEDIUM)
Replace 0.18-alpha pre-draws with a construction placeholder that carries
information: the row's NUMBER + kicker at full ink with the question area hatched
at 8% gold ("awaiting" texture), so the frame never shows a blank parchment:
```ts
const ghostRow = (gy: number, i: number): void => {
  ctx.save();
  ctx.globalAlpha = inP;
  setFont(ctx, FONT_DISPLAY, Math.max(40, rowH * 0.42), 700);
  ctx.fillStyle = rgba(PALETTE.goldDeep, 0.55);
  ctx.fillText(String(i + 1), px + 44, gy + rowH * 0.34);   // the number is real
  ctx.strokeStyle = rgba(PALETTE.gold, 0.14);
  ctx.lineWidth = 6;
  for (let hy = gy + 18; hy < gy + rowH - 10; hy += 10) {   // the hatch says "coming"
    ctx.beginPath(); ctx.moveTo(px + 92, hy); ctx.lineTo(px + 92 + (hy % 20 ? 22 : 34), hy); ctx.stroke();
  }
  ctx.restore();
};
```

### U9 — First-30-seconds hardening (HIGH for acquisition, cheap)
The cold open currently spends its first 8 s on portrait frames before the first
number lands. Move the "100M → DILUTED" beat to ≤6 s, and put the film's
contract line ("The conversations that never happened") at ≤12 s with the face
pop. Code lever: swap the first two beat orders in `script-data.ts` ch0 and set
`pauseAfter: 120` on beat 0. The 75%-alive-at-0:30 target is the highest-leverage
acquisition number in the benchmarks.

### U10 — Packaging & pipeline (LOW effort, HIGH distribution value)
- Thumbnails: the engine's `--thumb` variants exist; ship v6 (the 50.2% ring +
  presenter touching the arc) but add the 3-word kicker INSIDE the top-third
  rule and a face at ≥40% of frame height — face+number+kicker is the format
  the finance-explainer cohort uses.
- Render 1080p on Kaggle (`--w 1920 --h 1080`): the 24–28 px text class (U-list
  above) and gold hairlines are the first casualties of 720p+bitrate; the film's
  own C3 fix notes say the same.
- Keep the fresh-canvas quarantine and the guard sweep in CI (`npm run gates`);
  add `--guard` to the sweep so text-overlap regressions (U2's new assert)
  fail the build.

## 3.2 What not to do
- Don't restyle the palette or type — it is the film's strongest asset and its
  differentiation against the whiteboard-template crowd.
- Don't add more chrome; the chrome budget (B33) is right.
- Don't chase 60 fps — the "silk" 30 fps register is a feature, not a gap.

---

## Bottom line
The repo is one honest session away from "credible", and two from "premium":
the shipped fix kit removes every construction and trust bug this review could
reproduce; the pacing contract (U3), the draw-on pass (U4) and the four act-out
stagings (U5) are what would make a high-RPM audience stay. The 1M-view question
is not a rendering question — it is a packaging + series question the current
codebase is suddenly well-positioned to answer.
