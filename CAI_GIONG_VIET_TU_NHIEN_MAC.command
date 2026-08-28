#!/bin/bash
set -e
cd "$(dirname "$0")"
clear
echo "🇻🇳 NOVA — CÀI GIỌNG VIỆT TỰ NHIÊN"
echo "Microsoft Neural: Hoài My + Nam Minh • không cần API key • cần Internet"
echo ""
if ! command -v python3 >/dev/null 2>&1; then
  echo "❌ Chưa có Python 3."
  read -p "Nhấn Enter để đóng..."
  exit 1
fi
if [ ! -d ".nova-neural-venv" ]; then
  python3 -m venv .nova-neural-venv
fi
PY="$PWD/.nova-neural-venv/bin/python"
PIP="$PWD/.nova-neural-venv/bin/pip"
echo "📦 Đang cài bộ máy giọng Neural..."
"$PY" -m pip install --upgrade pip >/dev/null
"$PIP" install --upgrade edge-tts
echo ""
echo "✅ ĐÃ CÀI XONG GIỌNG VIỆT TỰ NHIÊN!"
echo "• Nữ: Hoài My Neural"
echo "• Nam: Nam Minh Neural"
echo "• Không cần API key"
echo "• Cần có Internet lúc Nova đọc"
echo ""
echo "Bây giờ mở START_NOVA_LOCAL_AI_MAC.command"
read -p "Nhấn Enter để đóng..."
