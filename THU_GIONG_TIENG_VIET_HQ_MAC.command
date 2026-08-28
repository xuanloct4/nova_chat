#!/bin/bash
set -e
cd "$(dirname "$0")"

PIPER=".nova-tts-venv/bin/piper"
MODEL="local-tts/piper/vi_VN-vais1000-medium.onnx"
CONFIG="local-tts/piper/vi_VN-vais1000-medium.onnx.json"
OUT="/tmp/nova-vi-hq-test.wav"

if [ ! -x "$PIPER" ] || [ ! -s "$MODEL" ] || [ ! -s "$CONFIG" ]; then
  echo "❌ Chưa cài giọng Việt HQ."
  echo "Chạy CAI_GIONG_TIENG_VIET_HQ_MAC.command trước."
  read -p "Nhấn Enter để đóng..."
  exit 1
fi

echo "Xin chào! Mình là Nova. Đây là giọng tiếng Việt Neural chạy trực tiếp trên máy của bạn." | \
"$PIPER" --model "$MODEL" --config "$CONFIG" --output_file "$OUT"

afplay "$OUT"
rm -f "$OUT"
