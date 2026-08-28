#!/bin/bash
cd "$(dirname "$0")"
clear
printf "\\n🎙️ NOVA OWNER — GIỌNG TỰ NHIÊN + LOCAL AI\\n"
printf "==========================================\\n\\n"

NODE="$(command -v node 2>/dev/null || true)"
[ -z "$NODE" ] && [ -x /opt/homebrew/bin/node ] && NODE=/opt/homebrew/bin/node
[ -z "$NODE" ] && [ -x /usr/local/bin/node ] && NODE=/usr/local/bin/node

if [ -z "$NODE" ]; then
  echo "❌ Chưa tìm thấy Node.js trên máy."
  echo "Nova vẫn mở được file HTML, nhưng giọng local tự nhiên cần Node.js để chạy server trên máy."
  read -p "Nhấn Enter để đóng..."
  exit 1
fi

# Chuẩn bị giọng Việt Neural tự nhiên lần đầu (không cần API key).
if command -v python3 >/dev/null 2>&1 && [ ! -x ".nova-neural-venv/bin/edge-tts" ]; then
  echo "🎙️ Lần đầu: đang chuẩn bị giọng Việt Hoài My + Nam Minh..."
  python3 -m venv .nova-neural-venv >/dev/null 2>&1 || true
  if [ -x ".nova-neural-venv/bin/pip" ]; then
    .nova-neural-venv/bin/pip install -q --disable-pip-version-check edge-tts || echo "⚠️ Chưa cài được giọng Neural (có thể do mất mạng). Nova vẫn mở bình thường."
  fi
fi

if command -v ollama >/dev/null 2>&1; then
  curl -s --max-time 2 http://127.0.0.1:11434/api/tags >/dev/null 2>&1 || (nohup ollama serve >/tmp/nova-ollama.log 2>&1 & sleep 2)
fi

if curl -s --max-time 1 http://127.0.0.1:8788/api/local/status >/dev/null 2>&1; then
  echo "✅ Nova local server đã chạy."
  open "http://127.0.0.1:8788/OWNER_DEMO_GIA_MOI.html"
  exit 0
fi

(sleep 1.2; open "http://127.0.0.1:8788/OWNER_DEMO_GIA_MOI.html") &
echo "✅ Đang mở Nova Owner..."
echo "🎙️ Giọng Việt ưu tiên: Microsoft Neural Hoài My / Nam Minh (cần Internet, không cần API key)."
echo ""
exec "$NODE" nova-local-ai-server.mjs
