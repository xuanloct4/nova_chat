#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then echo "❌ Chưa có Node.js."; read -p "Nhấn Enter..."; exit 1; fi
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
  MODEL=$(node -e 'try{console.log(JSON.parse(require("fs").readFileSync("local-ai-config.json","utf8")).model||"auto")}catch{console.log("auto")}' 2>/dev/null)
  echo "🧠 Model Nova: $MODEL"
  if [ "$MODEL" = "auto" ]; then
    COUNT=$(ollama list 2>/dev/null | awk 'NR>1{c++} END{print c+0}')
    [ "$COUNT" -eq 0 ] && echo "⚠️ Chưa có model Ollama. Mở Local AI Setup trong Nova và cài Qwen3 8B hoặc Qwen3 14B."
  elif ! ollama list 2>/dev/null | awk 'NR>1{print $1}' | grep -Fxq "$MODEL"; then
    echo "⚠️ Chưa thấy $MODEL trong Ollama. Nếu Nova báo thiếu model, chạy: ollama pull $MODEL"
  fi
else
  echo "⚠️ Chưa cài Ollama. Nova vẫn mở nhưng sẽ báo rõ AI chưa chạy; v17 không giả bằng câu trả lời mẫu."
fi
echo "🚀 Nova Local AI v17: http://127.0.0.1:8788/OWNER_DEMO_GIA_MOI.html"
(sleep 1; open "http://127.0.0.1:8788/OWNER_DEMO_GIA_MOI.html") &
node nova-local-ai-server.mjs
