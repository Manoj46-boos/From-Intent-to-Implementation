#!/usr/bin/env python3
"""assemble.py — build the BEFORE_/AFTER_ deliverable set for all 23 audit defects."""
import os, shutil
from PIL import Image

REN = "/home/z/my-project/render"
OUT = "/home/z/my-project/download/frame-audit"
os.makedirs(OUT, exist_ok=True)

# (defect id, label, scene frame name, BEFORE state, AFTER state)
PAIRS = [
    ("B1",  "elbow-inversion",    "statCards_c1",      "old_b19", "cur"),
    ("B2",  "ball-hand",          "gapBars",           "old_b19", "cur"),
    ("B3",  "glasses-wires",      "host_body",         "old_b19", "cur"),
    ("B4",  "screaming-mouth",    "host_talk",         "old_b19", "cur"),
    ("B5",  "bobblehead-ratio",   "host_body",         "old_b19", "cur"),
    ("B6",  "floating-pocket-square", "gapBars",       "old_b19", "cur"),
    ("B7",  "parallel-lapel-stripes", "host_body",     "old_b19", "cur"),
    ("B8",  "detached-deltoid-caps",  "gapBars",       "old_b19", "cur"),
    ("B9",  "no-neck-pin-head",   "host_body",         "old_b19", "cur"),
    ("B10", "presenter-paints-content", "contrastColumns", "old_b1015", "cur"),
    ("B10b", "presenter-paints-content", "h51Lock",   "old_b1015", "cur"),
    ("B10c", "presenter-paints-content", "poolGrid",  "old_b1015", "cur"),
    ("B10d", "presenter-paints-content", "readinessSplit", "old_b1015", "cur"),
    ("B11", "feet-on-the-plate",  "failureBars",       "old_b1015", "cur"),
    ("B12", "prop-covers-headline", "bigText_position", "old_b1015", "cur"),
    ("B13", "touch-misses-target", "wealthRiver_pinch", "old_b1015", "cur"),
    ("B14", "handoff-over-void",  "duoCounsel_defer_handoff", "old_b1015", "cur"),
    ("B15", "voice-marks-clip-head", "duoCounsel_definition", "old_b1015", "cur"),
    ("B16", "desk-paints-over-film", "portraitWall_dim", "cur", "fixed"),
    ("B17", "shoes-ghost-desk",   "reckoning",         "cur", "fixed"),
    ("B18", "citation-crosses-card", "statCards_c1",   "cur", "fixed"),
    ("B19", "label-clips-card-foot", "statCards_c6",   "cur", "fixed"),
    ("B20", "verdict-swallowed",  "wiringGap",         "orig", "fixed"),
    ("B21", "chip-collides-caps", "host_late",         "cur", "fixed"),
    ("B22", "stray-panel-behind-card", "chapterCard_ch1", "cur", "fixed"),
    ("B23", "grey-pearl-dots",    "treeCollapse_b",    "cur", "fixed"),
]

STATE_DIR = {
    "old_b19": os.path.join(REN, "old_b19"),
    "old_b1015": os.path.join(REN, "old_b1015"),
    "orig": os.path.join(REN, "orig"),
    "cur": os.path.join(REN, "cur"),
    "fixed": os.path.join(REN, "fixed"),
}

count = 0
for (did, label, frame, bstate, astate) in PAIRS:
    if did == "B20":
        bsrc = os.path.join(STATE_DIR[bstate], "wiringGap_orig.png")
    else:
        bsrc = os.path.join(STATE_DIR[bstate], frame + ".png")
    asrc = os.path.join(STATE_DIR[astate], frame + ".png")
    bdst = os.path.join(OUT, f"BEFORE_{did}_{label}_{frame}.png")
    adst = os.path.join(OUT, f"AFTER_{did}_{label}_{frame}.png")
    shutil.copyfile(bsrc, bdst)
    shutil.copyfile(asrc, adst)
    count += 2
print(f"copied {count} frames -> {OUT}")

# the panel review sheets
sheets = os.path.join(REN, "sheets")
sheet_out = os.path.join(OUT, "panel-sheets")
os.makedirs(sheet_out, exist_ok=True)
for f in sorted(os.listdir(sheets)):
    shutil.copyfile(os.path.join(sheets, f), os.path.join(sheet_out, f))
print(f"copied {len(os.listdir(sheet_out))} panel sheets -> {sheet_out}")
