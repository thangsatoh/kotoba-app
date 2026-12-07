@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo  Kotoba & Lexicon - chay thu tren may
echo  Trinh duyet se mo http://localhost:8000
echo  Dong cua so nay de tat may chu.
echo ============================================
start "" http://localhost:8000
where py >nul 2>nul && (py -m http.server 8000) || (python -m http.server 8000)
pause
