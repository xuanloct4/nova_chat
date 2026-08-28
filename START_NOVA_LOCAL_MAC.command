#!/bin/bash
cd "$(dirname "$0")"
if command -v python3 >/dev/null 2>&1; then
  echo "Nova local: http://localhost:8080"
  echo "Dùng bản public cho Firebase thật. Nếu Firebase báo unauthorized-domain, thêm localhost trong Authentication > Settings > Authorized domains."
  (sleep 1; open "http://localhost:8080") &
  cd public
  python3 -m http.server 8080
else
  echo "Máy chưa có Python 3."
  read -p "Nhấn Enter để đóng..."
fi
