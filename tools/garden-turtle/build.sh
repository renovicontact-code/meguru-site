#!/bin/bash
# 庭を横切る亀の絵を、はじめから全部つくりなおす： bash build.sh [render|finish|all]
#   render … Blender（bpy）で8つの姿を描く（1つ1〜6分。work/final/ にできていれば、とばす）
#   finish … 筆のタッチをつけ、WebP に書き出し、日当たりの地図・置くための数字・見くらべる絵をつくる（全部で3分ほど）
# bpy の入った Python は、環境変数 BPY で変えられる
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/.."; RAW="$ROOT/work/final"; OUT="$ROOT/out"
BPY="${BPY:-python3}"
mkdir -p "$RAW" "$OUT/png" "$OUT/webp"
cd "$HERE"
what="${1:-all}"

if [ "$what" != finish ]; then
  for side in right left; do for k in 0 1 2 3; do
    [ -f "$RAW/$side-$k.npz" ] && continue
    ROUGH=1.25 nice -n 10 "$BPY" -W ignore render.py $k $side "$RAW/tmp.npz" 1.8 48 > "$RAW/log.txt" 2>&1
    mv "$RAW/tmp.npz" "$RAW/$side-$k.npz"; echo "$(date +%T) $side-$k"
  done; done
fi
[ "$what" = render ] && exit 0

for side in right left; do for k in 0 1 2 3; do nice -n 10 python3 finish.py "$RAW/$side-$k.npz" "$OUT/png" $side $k; done; done
nice -n 10 python3 export.py "$OUT/png" "$OUT/webp"
nice -n 10 python3 lightmap.py "$OUT"
nice -n 10 python3 measure.py "$RAW" "$OUT/webp" "$OUT/light-lawn.json"
nice -n 10 python3 show.py "$OUT/webp" "$OUT"
nice -n 10 python3 check.py
