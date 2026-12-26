#!/usr/bin/env bash
# แปลงการ์ดคำสอน 1.jpg-112.jpg (ต้นฉบับ 1867x2599 จาก Google Drive ของทีม) เป็นภาพสำหรับแอป
# ใช้: bash scripts/build-teaching-cards.sh <โฟลเดอร์ต้นฉบับ> public/teachings/v1
# ต่อใบ: N-1080.avif (จอ 3x), N-720.avif (จอ 2x), N-720.webp (เครื่องเก่าที่เปิด AVIF ไม่ได้)
# ภาพถูกแคชในเครื่องผู้ใช้ 1 ปี (public/_headers) ถ้าแก้ภาพ ต้องออกโฟลเดอร์ v2 แล้วแก้ CARD_DIR ใน TeachingsView.tsx
set -euo pipefail
src=$1
out=$2
mkdir -p "$out"

convert_card() {
  local in=$1 out=$2 n
  n=$(basename "$in" .jpg)
  avif() {
    ffmpeg -v error -nostdin -y -i "$in" -vf "scale='min($1,iw)':-2:flags=lanczos,format=yuv420p" \
      -c:v libaom-av1 -still-picture 1 -crf 24 -cpu-used 4 -threads 2 -frames:v 1 "$out/$n-$1.avif"
  }
  avif 1080
  avif 720
  ffmpeg -v error -nostdin -y -i "$in" -vf "scale=720:-2:flags=lanczos" \
    -c:v libwebp -quality 80 -preset text -compression_level 6 "$out/$n-720.webp"
}
export -f convert_card

find "$src" -maxdepth 1 -name '*.jpg' -print0 |
  xargs -0 -P 4 -I{} bash -c 'convert_card "$1" "$2"' _ {} "$out"
