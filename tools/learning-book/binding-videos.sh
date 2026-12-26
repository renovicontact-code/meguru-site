#!/bin/bash
# 学びのページを本に綴じる映像（選んだ本の12種）を、サイト用に書き出す。
#   使い方: tools/learning-book/binding-videos.sh <元の mp4 のフォルダ>
#   元のファイル名は、本の id（financial-1.mp4 など。名前との対応は src/lib/echo-book.ts）。
# 出力: public/echo-books/binding/<id>.mp4（画質を保ったまま軽くした映像。音は元のまま）
#       public/echo-books/binding/<id>.mp3（アプリの中のブラウザで、映像と別に鳴らす音）
#       public/echo-books/binding/<id>.webp（スマホで映像の上下に出す、ぼかす前の絵）
set -euo pipefail
src=$1
out="$(cd "$(dirname "$0")/../.." && pwd)/public/echo-books/binding"
mkdir -p "$out"
export src out
encode() {
  ffmpeg -v error -y -i "$src/$1.mp4" -map 0:v:0 -map 0:a:0 -map_metadata -1 -c:v libx264 -preset slow -profile:v high -crf 20 -pix_fmt yuv420p -g 48 -c:a copy -movflags +faststart "$out/$1.mp4"
  ffmpeg -v error -y -i "$src/$1.mp4" -vn -map_metadata -1 -c:a libmp3lame -b:a 128k "$out/$1.mp3"
  ffmpeg -v error -y -ss 1.4 -i "$src/$1.mp4" -frames:v 1 -vf scale=640:-2 -c:v libwebp -quality 62 "$out/$1.webp"
}
export -f encode
for form in financial human relationship experience; do for n in 1 2 3; do echo "$form-$n"; done; done | xargs -P 2 -I{} bash -c 'encode {}'
