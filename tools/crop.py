#!/usr/bin/env python3
"""crop.py — crop full-resolution regions from the render PNGs for close inspection."""
import sys, os
from PIL import Image

REN = "/home/z/my-project/render"

def crop(state, name, box, out, scale=1.0):
    p = os.path.join(REN, state, name + ".png")
    im = Image.open(p).convert("RGB")
    c = im.crop(box)
    if scale != 1.0:
        c = c.resize((int(c.width * scale), int(c.height * scale)), Image.LANCZOS)
    c.save(out, quality=90)
    print("crop:", out, c.size)

if __name__ == "__main__":
    a = sys.argv[1:]
    state, name, x0, y0, x1, y1, out = a[0], a[1], int(a[2]), int(a[3]), int(a[4]), int(a[5]), a[6]
    scale = float(a[7]) if len(a) > 7 else 1.0
    crop(state, name, (x0, y0, x1, y1), out, scale)
