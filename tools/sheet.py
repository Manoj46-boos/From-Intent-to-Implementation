#!/usr/bin/env python3
"""sheet.py — build labeled BEFORE/AFTER contact sheets from the render dirs."""
import os, sys
from PIL import Image, ImageDraw, ImageFont

REN = "/home/z/my-project/render"
OUT = "/home/z/my-project/render/sheets"
os.makedirs(OUT, exist_ok=True)

PW, PH = 900, 506   # panel size (1920x1080 * 0.469)

def load(state, name):
    p = os.path.join(REN, state, name + ".png")
    if not os.path.exists(p):
        raise FileNotFoundError(p)
    im = Image.open(p).convert("RGB").resize((PW, PH), Image.LANCZOS)
    return im

def label_bar(text, h=34, bg=(20, 24, 34), fg=(240, 235, 220)):
    bar = Image.new("RGB", (PW, h), bg)
    d = ImageDraw.Draw(bar)
    try:
        f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 20)
    except Exception:
        f = ImageFont.load_default()
    d.text((10, (h - 20) // 2), text, fill=fg, font=f)
    return bar

def sheet(path, pairs, title):
    """pairs: list of (left_state, right_state, name, caption)"""
    n = len(pairs)
    W = PW * 2 + 30
    H = n * (PH + 34) + 56
    im = Image.new("RGB", (W, H), (12, 14, 22))
    d = ImageDraw.Draw(im)
    try:
        ft = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 26)
        fc = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 17)
    except Exception:
        ft = fc = ImageFont.load_default()
    d.text((14, 12), title, fill=(212, 175, 90), font=ft)
    y = 56
    for (ls, rs, name, cap) in pairs:
        try:
            li = load(ls, name)
            ri = load(rs, name)
        except FileNotFoundError as e:
            d.text((14, y + 10), f"MISSING {e}", fill=(220, 80, 80), font=fc)
            y += PH + 34
            continue
        im.paste(label_bar(f"{ls.upper()}: {name}"), (10, y))
        im.paste(label_bar(f"{rs.upper()}: {name}"), (PW + 20, y))
        im.paste(li, (10, y + 34))
        im.paste(ri, (PW + 20, y + 34))
        if cap:
            d.text((14, y + PH + 36), cap, fill=(160, 168, 190), font=fc)
        y += PH + 34 + 22
    im.save(path, quality=88)
    print("sheet:", path, f"{W}x{H}")

if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    CUR = "cur"
    O19 = "old_b19"
    O15 = "old_b1015"

    jobs = {}
    jobs["s1"] = ("B1-B9 figure pairs I", [
        (O19, CUR, "statCards_c1", "B1 elbow @ statCards presentR / B18 citation / B19 labels"),
        (O19, CUR, "citeCollapse", "B1 elbow + B6 pocket + B7 lapel @ citeCollapse"),
        (O19, CUR, "gapBars", "B2 hand / B6 pocket / B8 deltoid @ gapBars point"),
    ])
    jobs["s2"] = ("B3/B4/B5/B9 host pairs", [
        (O19, CUR, "host_body", "B5 ratio + B3 glasses + B7 lapel + B9 neck (full body)"),
        (O19, CUR, "host_talk", "B4 mouth + B21 chip (host talking)"),
    ])
    jobs["s3"] = ("B10 occlusion pairs I", [
        (O15, CUR, "contrastColumns", "B10 columns vs presenter column / B11 feet"),
        (O15, CUR, "h51Lock", "B10 gauge arc vs torso"),
        (O15, CUR, "poolGrid", "B10 dot grid left third"),
    ])
    jobs["s4"] = ("B10-B13 pairs II", [
        (O15, CUR, "wealthRiver_pinch", "B13 pinch on ribbon / B10 numerals"),
        (O15, CUR, "readinessSplit", "B10 9% segment + labels"),
        (O15, CUR, "threeCircle", "B13 rim touch"),
    ])
    jobs["s5"] = ("B10-B12 pairs III", [
        (O15, CUR, "decisionMatrix", "B10 owner chips"),
        (O15, CUR, "ruleCards", "B10/B1 rule deck"),
        (O15, CUR, "failureBars", "B11 feet vs plate"),
    ])
    jobs["s6"] = ("B11-B15 pairs IV", [
        (O15, CUR, "tailChart", "B11/B10 tail chart"),
        (O15, CUR, "bigText_position", "B12 prop vs headline"),
        (O15, CUR, "orgBodies", "B10 body chips"),
    ])
    jobs["s7"] = ("B13-B15 pairs V", [
        (O15, CUR, "duoCounsel_defer_handoff", "B14 hand-off grip"),
        (O15, CUR, "duoCounsel_leave", "B14 leave overlap"),
        (O15, CUR, "duoCounsel_definition", "B15 voice marks"),
    ])
    jobs["s8"] = ("B16-B23 BEFORE states I", [
        (CUR, CUR, "portraitWall_dim", "B16 meter card lower half vs desk / B17 shoes"),
        (CUR, CUR, "portraitWall_gather", "B16 $100M numeral zone"),
        (CUR, CUR, "reckoning", "B17 shoes at 0.80H behind desk front"),
    ])
    jobs["s9"] = ("B16-B23 BEFORE states II", [
        (CUR, CUR, "chapterCard_ch1", "B22 white plate behind chapter card"),
        (CUR, CUR, "chapterCard_ch5", "B22 chapter card ch5"),
        (CUR, CUR, "treeCollapse_a", "B23 grey pearls"),
    ])
    jobs["s10"] = ("B16-B23 BEFORE states III", [
        (CUR, CUR, "host_body", "B21 chip vs caps"),
        (CUR, CUR, "wiringGap", "B20 verdict line"),
        (CUR, CUR, "statCards_c1", "B18/B19 citation + labels"),
    ])
    if which == "all":
        for k in jobs:
            t, pairs = jobs[k]
            sheet(os.path.join(OUT, f"{k}.jpg"), pairs, t)
    else:
        t, pairs = jobs[which]
        sheet(os.path.join(OUT, f"{which}.jpg"), pairs, t)
