#!/bin/sh
# Chạy thử app trên máy: ./chay-thu-Mac-Linux.sh rồi mở http://localhost:8000
cd "$(dirname "$0")"
echo "Mở trình duyệt tại http://localhost:8000 (Ctrl+C để tắt)"
(command -v open >/dev/null && open http://localhost:8000) || (command -v xdg-open >/dev/null && xdg-open http://localhost:8000) || true
python3 -m http.server 8000
