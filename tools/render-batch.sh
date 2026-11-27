#!/bin/bash
# render-batch.sh — render the audit frame set for the current code state.
# Usage: render-batch.sh <out-dir>
set -e
OUT="$1"
cd /home/z/my-project/repo
mkdir -p "$OUT"

declare -A FRAMES=(
  [host_talk]=57358
  [host_body]=61041
  [host_late]=1332389
  [portraitWall_gather]=10198
  [portraitWall_dim]=13907
  [chapterCard_ch1]=81814
  [chapterCard_ch5]=864682
  [statCards_c1]=128466
  [statCards_c2]=305076
  [statCards_c6]=1181500
  [statCards_c7]=1353510
  [citeCollapse]=171949
  [treeCollapse_a]=221785
  [treeCollapse_b]=229193
  [failureBars]=273256
  [gapBars]=317161
  [contrastColumns]=341789
  [readinessSplit]=385043
  [wealthRiver_pinch]=430904
  [wealthRiver_late]=436956
  [duoCounsel_defer_talk]=483665
  [duoCounsel_defer_handoff]=486892
  [duoCounsel_definition]=826427
  [duoCounsel_leave]=1292075
  [passRates]=519106
  [caseTimeline]=575912
  [h51Lock]=667974
  [poolGrid]=776189
  [reckoning]=800904
  [threeCircle]=901503
  [orgBodies]=1009985
  [decisionMatrix]=1052017
  [ruleCards]=1087551
  [purposeSentence]=1129181
  [wiringGap]=1317248
  [tailChart]=1436003
  [auditCard_intro]=1469029
  [auditCard_walk]=1494715
  [auditCard_verdict]=1520505
  [bigText_position]=542265
)

REBUILD=""
if [ "$2" == "--rebuild" ]; then REBUILD="--rebuild"; fi

for name in "${!FRAMES[@]}"; do
  t="${FRAMES[$name]}"
  node tools/frame-dump.mjs --at "$t" --out "$OUT/$name.png" $REBUILD > /dev/null 2>&1 && echo "ok $name" || echo "FAIL $name"
done
echo "done -> $OUT"
