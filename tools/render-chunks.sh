#!/bin/bash
# render-chunks.sh — chunked full render of the FIRST-UPLOAD CUT (U1).
# Each chunk fits the sandbox's per-command limit; segments concat losslessly.
set -e
cd "$(dirname "$0")/.."  # (UPG-X09) checkout-relative
DUR=614          # cut duration in seconds (probe: 613.999)
CHUNK=88         # seconds per chunk
FPS=30
mkdir -p evidence/render/segments
i=$1            # chunk index (1-based)
START=$(( (i-1)*CHUNK ))
END=$(( START+CHUNK ))
if [ $END -gt $DUR ]; then END=$DUR; fi
FROM=$(( START*1000 ))
TO=$(( END*1000 ))
OUT=evidence/render/segments/seg$(printf '%02d' $i).mp4
echo "chunk $i: ${START}s-${END}s ($FROM-$TO ms)"
node tools/kaggle-render.mjs --cut first --from $FROM --to $TO --w 1280 --h 720 --fps $FPS --out "$OUT" 2>&1 | grep -vE "^\[theme" | tail -2
