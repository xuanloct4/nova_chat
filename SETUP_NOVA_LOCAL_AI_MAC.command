#!/bin/bash
set -e
cd "$(dirname "$0")"
echo "🤖 NOVA LOCAL AI — SETUP 0đ API"
echo ""
if ! command -v node >/dev/null 2>&1; then
  echo "❌ Chưa có Node.js."; read -p "Nhấn Enter để đóng..."; exit 1
fi
if ! command -v ollama >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    read -p "Chưa có Ollama. Cài bằng Homebrew? (y/N): " A
    [[ "$A" == "y" || "$A" == "Y" ]] && brew install ollama
  else
    echo "❌ Chưa có Ollama. Hãy cài Ollama rồi chạy lại."
  fi
fi
if command -v ollama >/dev/null 2>&1; then
  curl -s --max-time 2 http://127.0.0.1:11434/api/tags >/dev/null 2>&1 || (nohup ollama serve >/tmp/nova-ollama.log 2>&1 & sleep 2)
  if ! ollama list 2>/dev/null | grep -q "qwen3:8b"; then
    read -p "Tải model Qwen3 8B (nhẹ hơn, đủ dùng)? Chỉ tải lần đầu. (y/N): " A
    [[ "$A" == "y" || "$A" == "Y" ]] && ollama pull qwen3:8b
  fi
  if ! ollama list 2>/dev/null | grep -q "qwen3:14b"; then
    read -p "Máy đủ mạnh? Tải thêm Qwen3 14B để Nova thông minh hơn rõ rệt? (y/N): " A
    [[ "$A" == "y" || "$A" == "Y" ]] && ollama pull qwen3:14b
  fi
fi
if ! command -v ffmpeg >/dev/null 2>&1 && command -v brew >/dev/null 2>&1; then
  read -p "Cài FFmpeg để tạo video Local Basic? (y/N): " A
  [[ "$A" == "y" || "$A" == "Y" ]] && brew install ffmpeg
fi
echo ""
echo "🎨 ComfyUI cần chạy tại http://127.0.0.1:8188 và có ít nhất 1 checkpoint ảnh."
echo "✅ Setup cơ bản xong. Chạy START_NOVA_LOCAL_AI_MAC.command"
read -p "Nhấn Enter để đóng..."
