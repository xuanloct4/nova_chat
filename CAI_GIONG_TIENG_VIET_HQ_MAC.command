#!/bin/bash
set -e
cd "$(dirname "$0")"

echo ""
echo "🇻🇳 NOVA — CÀI PIPER OFFLINE (GIỌNG DỰ PHÒNG)"
echo "==========================================="
echo "Piper TTS • OFFLINE • chất lượng thấp hơn Microsoft Neural"
echo ""

if ! command -v python3 >/dev/null 2>&1; then
  echo "❌ Chưa có Python 3."
  read -p "Nhấn Enter để đóng..."
  exit 1
fi

if [ ! -d ".nova-tts-venv" ]; then
  python3 -m venv .nova-tts-venv
fi

PY="$PWD/.nova-tts-venv/bin/python"
PIP="$PWD/.nova-tts-venv/bin/pip"
PIPER="$PWD/.nova-tts-venv/bin/piper"
VOICE_DIR="$PWD/local-tts/piper"

echo "📦 Cài Piper TTS..."
"$PY" -m pip install --upgrade pip
"$PIP" install --upgrade piper-tts

mkdir -p "$VOICE_DIR"
cd "$VOICE_DIR"

MODEL="vi_VN-vais1000-medium.onnx"
CONFIG="vi_VN-vais1000-medium.onnx.json"

echo "⬇️ Tải giọng tiếng Việt..."

# Try Piper downloader first.
"$PY" -m piper.download_voices vi_VN-vais1000-medium || true

download_one () {
  OUT="$1"
  shift
  [ -s "$OUT" ] && return 0

  for URL in "$@"; do
    if curl -L --fail --retry 2 --progress-bar "$URL" -o "$OUT.tmp"; then
      mv "$OUT.tmp" "$OUT"
      return 0
    fi
    rm -f "$OUT.tmp"
  done
  return 1
}

if [ ! -s "$MODEL" ]; then
  download_one "$MODEL" \
    "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx" \
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx"
fi

if [ ! -s "$CONFIG" ]; then
  download_one "$CONFIG" \
    "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx.json" \
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx.json"
fi

cd ../..

if [ ! -x "$PIPER" ] || [ ! -s "$VOICE_DIR/$MODEL" ] || [ ! -s "$VOICE_DIR/$CONFIG" ]; then
  echo "❌ Cài chưa hoàn tất. Kiểm tra Internet rồi chạy lại."
  read -p "Nhấn Enter để đóng..."
  exit 1
fi

echo ""
echo "✅ GIỌNG TIẾNG VIỆT HQ ĐÃ SẴN SÀNG!"
echo "Chạy START_NOVA_LOCAL_AI_MAC.command rồi vào Cài đặt giọng nói."
echo ""
read -p "Nhấn Enter để đóng..."
