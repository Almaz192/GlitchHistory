#!/usr/bin/env bash
# Half-size stills of a composition at given frames, then one contact sheet.
# usage: scripts/stills.sh <CompId> <out-prefix> <frame> [frame ...]
#   e.g. scripts/stills.sh Gen01 ../videos/01-million/stills/g01 0 46 78   (paths relative to app/)
# Bundles once into $STUDIO_TMP/<CompId>-bundle (<ROOT>/remotion-tmp, see tools/env.sh) (set NOBUNDLE=1 to reuse it). Sheet: <out-prefix>_sheet.png
set -e
cd "$(dirname "$0")/.."
source ../tools/env.sh   # this channel's env (What If / Glitch History load the shared one from ../Generations)
comp=$1; pre=$2; shift 2
B="$STUDIO_TMP/$comp-bundle"
[ -n "$NOBUNDLE" ] || npx remotion bundle src/index.ts --out-dir $B --log=error >/dev/null
ins=""; n=0
for f in "$@"; do
  npx remotion still $B $comp ${pre}_$f.png --frame=$f --scale=0.5 --props='{"post":{"dpr":0.5}}' --log=error >/dev/null
  ins="$ins -i ${pre}_$f.png"; n=$((n+1))
done
cols=$(( n < 6 ? n : 6 )); rows=$(( (n + cols - 1) / cols ))
layout=""; for ((i=0;i<n;i++)); do layout="$layout|$(( (i%cols)*270 ))_$(( (i/cols)*480 ))"; done
filt=""; for ((i=0;i<n;i++)); do filt="$filt[$i:v]scale=270:480,drawtext=fontfile=public/fonts/LuckiestGuy-Regular.ttf:text='$(echo "$@" | cut -d' ' -f$((i+1)))':x=8:y=8:fontsize=26:fontcolor=white:borderw=3:bordercolor=black[s$i];"; done
st=""; for ((i=0;i<n;i++)); do st="$st[s$i]"; done
if [ $n -gt 1 ]; then ffmpeg -v error -y $ins -filter_complex "${filt}${st}xstack=inputs=$n:layout=${layout:1}:fill=black" ${pre}_sheet.png
else ffmpeg -v error -y $ins -vf scale=270:480 ${pre}_sheet.png; fi
echo "sheet: ${pre}_sheet.png"
